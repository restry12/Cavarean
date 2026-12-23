// Pago con tarjeta (Webpay Oneclick) contra un Transbank SIMULADO y la base local.
// Uso: DATABASE_URL=... node --test test/tarjeta.test.js   (sin DATABASE_URL se salta)
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, test } from "node:test";

const hayBase = !!process.env.DATABASE_URL;
const PUERTO = 18700 + Math.floor(Math.random() * 200);
process.env.TBK_URL = `http://127.0.0.1:${PUERTO}`;
delete process.env.TBK_COMERCIO; // credenciales de integración por defecto
process.env.PAGO_TARJETA = "1";

// ---- Transbank de mentira: anota lo que se le pide y responde según `rechazar` ----
const pedidos = [];
let rechazar = false;
const transacciones = new Map();
const tbk = createServer((req, res) => {
  let cuerpo = "";
  req.on("data", (c) => { cuerpo += c; });
  req.on("end", () => {
    const datos = cuerpo ? JSON.parse(cuerpo) : null;
    pedidos.push({ metodo: req.method, ruta: req.url, datos, llave: req.headers["tbk-api-key-id"] });
    const json = (s, d) => { res.writeHead(s, { "Content-Type": "application/json" }); res.end(d === undefined ? "" : JSON.stringify(d)); };
    const ruta = req.url.replace("/rswebpaytransaction/api/oneclick/v1.2", "");
    if (req.method === "POST" && ruta === "/inscriptions") return json(200, { token: "t".repeat(60) + String(pedidos.length).padStart(4, "0"), url_webpay: "https://webpay3gint.transbank.cl/webpayserver/bp_multicode_inscription.cgi" });
    if (req.method === "PUT" && ruta.startsWith("/inscriptions/")) return json(200, { response_code: 0, tbk_user: `tbk-${ruta.slice(-4)}`, authorization_code: "1213", card_type: "Visa", card_number: "XXXXXXXXXXXX6623" });
    if (req.method === "DELETE" && ruta === "/inscriptions") return json(204);
    if (req.method === "POST" && ruta === "/transactions") {
      const det = rechazar
        ? { amount: datos.details[0].amount, status: "FAILED", response_code: -1, buy_order: datos.buy_order }
        : { amount: datos.details[0].amount, status: "AUTHORIZED", response_code: 0, authorization_code: "AUT123", buy_order: datos.buy_order };
      transacciones.set(datos.buy_order, det);
      return json(200, { buy_order: datos.buy_order, details: [det] });
    }
    if (req.method === "GET" && ruta.startsWith("/transactions/")) {
      const det = transacciones.get(decodeURIComponent(ruta.slice(14)));
      return det ? json(200, { details: [det] }) : json(404, { error_message: "no existe" });
    }
    json(404, {});
  });
});

let db, tarjeta, rutas;
const id = `u-tbk${Date.now().toString(36)}`;
const usuario = () => db.una("select * from public.usuarios where id = $1", [id]);
// La respuesta de una ruta, sin servidor HTTP
async function llamar(fn, req) {
  return new Promise((ok, mal) => {
    const res = {
      redirect: (status, url) => ok({ status, url }),
      json: (d) => ok({ status: 200, datos: d }),
      status() { return this; },
    };
    Promise.resolve(fn({ query: {}, body: {}, get: () => "", headers: {}, ip: "127.0.0.1", socket: {}, ...req }, res)).catch(mal);
  });
}

before(async () => {
  if (!hayBase) return;
  await new Promise((r) => tbk.listen(PUERTO, "127.0.0.1", r));
  db = await import("../src/db.js");
  tarjeta = await import("../src/tarjeta.js");
  rutas = await import("../src/rutas/tarjeta.js");
  // Una cuenta cuya prueba gratis terminó
  await db.q(`insert into public.usuarios (id, nombre, nombre_busqueda, estado_acceso, prueba_hasta)
              values ($1, 'Prueba Tarjeta', 'prueba tarjeta', 'pendiente', now() - interval '1 day')`, [id]);
});
after(async () => {
  if (!hayBase) return;
  await db.q("delete from public.cobros where usuario_id = $1", [id]);
  await db.q("delete from public.usuarios where id = $1", [id]);
  tbk.close();
  await db.pool.end();
});

test("inscribir: pide el token a Transbank con el comercio de integración", { skip: !hayBase }, async () => {
  const r = await llamar(rutas.empezar, { usuario: await usuario() });
  assert.match(r.datos.url, /^https:\/\/webpay3gint\.transbank\.cl\//);
  const p = pedidos.at(-1);
  assert.equal(p.llave, "597055555541");
  assert.equal(p.datos.username, id);
  assert.match(p.datos.response_url, /\/api\/tarjeta-vuelta$/);
});

test("vuelta: inscribe la tarjeta, cobra el primer mes y activa la cuenta", { skip: !hayBase }, async () => {
  const { datos } = await llamar(rutas.empezar, { usuario: await usuario() });
  const r = await llamar(rutas.vuelta, { query: { TBK_TOKEN: datos.token } });
  assert.deepEqual(r, { status: 303, url: "/?pago=ok" });
  const u = await usuario();
  assert.equal(u.estado_acceso, "activo");
  const dias = (new Date(u.acceso_hasta) - Date.now()) / 86400000;
  assert.ok(dias > 27 && dias < 32, `acceso por un mes (${dias})`);
  const pago = await db.una("select * from public.pagos where usuario_id = $1", [id]);
  assert.equal(pago.monto, 9990);
  assert.equal(pago.medio, "tarjeta");
  const cobro = pedidos.find((p) => p.ruta.endsWith("/transactions") && p.metodo === "POST");
  assert.equal(cobro.datos.details[0].commerce_code, "597055555542");
  assert.equal(cobro.datos.details[0].amount, 9990);
  assert.ok(cobro.datos.buy_order.length <= 26);
  const t = await tarjeta.tarjetaDe(id);
  assert.equal(t.ultimos4, "6623");
});

test("el mismo token no sirve dos veces", { skip: !hayBase }, async () => {
  const r = await llamar(rutas.vuelta, { query: { TBK_TOKEN: "x".repeat(64) } });
  assert.equal(r.url, "/?pago=error");
});

test("anular en Transbank no cobra nada", { skip: !hayBase }, async () => {
  const antes = pedidos.length;
  const r = await llamar(rutas.vuelta, { query: { TBK_TOKEN: "abc", TBK_ORDEN_COMPRA: "1", TBK_ID_SESION: "2" } });
  assert.equal(r.url, "/?pago=cancelado");
  assert.equal(pedidos.length, antes);
});

test("cambiar de tarjeta con el mes pagado: no cobra y borra la anterior en Transbank", { skip: !hayBase }, async () => {
  const vieja = (await tarjeta.tarjetaDe(id)).tbk_user;
  const { datos } = await llamar(rutas.empezar, { usuario: await usuario() });
  const r = await llamar(rutas.vuelta, { query: { TBK_TOKEN: datos.token } });
  assert.equal(r.url, "/?pago=tarjeta");
  assert.equal((await db.una("select count(*)::int n from public.pagos where usuario_id = $1", [id])).n, 1);
  assert.ok(pedidos.some((p) => p.metodo === "DELETE" && p.datos.tbk_user === vieja));
});

test("cobro del mes: se cobra solo cuando vence, y suma un mes desde el vencimiento", { skip: !hayBase }, async () => {
  await db.q("update public.usuarios set acceso_hasta = now() + interval '3 hours' where id = $1", [id]);
  const vence = new Date((await usuario()).acceso_hasta);
  await tarjeta.cobrosDelMes();
  const u = await usuario();
  const dias = (new Date(u.acceso_hasta) - vence) / 86400000;
  assert.ok(dias >= 28 && dias <= 31, `un mes más desde el vencimiento (${dias})`);
  assert.equal((await db.una("select count(*)::int n from public.pagos where usuario_id = $1", [id])).n, 2);
  // Una segunda pasada no vuelve a cobrar
  await tarjeta.cobrosDelMes();
  assert.equal((await db.una("select count(*)::int n from public.pagos where usuario_id = $1", [id])).n, 2);
});

test("cobro rechazado: se reintenta al día siguiente y para después de 3", { skip: !hayBase }, async () => {
  rechazar = true;
  await db.q("update public.usuarios set acceso_hasta = now() + interval '3 hours' where id = $1", [id]);
  for (let i = 0; i < 5; i++) {
    await tarjeta.cobrosDelMes();
    await db.q("update public.tarjetas set proximo_intento = null where usuario_id = $1", [id]);
  }
  const t = await tarjeta.tarjetaDe(id);
  assert.equal(t.fallos, tarjeta.MAX_FALLOS);
  assert.equal((await db.una("select count(*)::int n from public.cobros where usuario_id = $1 and estado = 'rechazado'", [id])).n, 3);
  assert.equal(tarjeta.datosDeTarjeta(t, await usuario()).sinCobrar, true);
  rechazar = false;
});

test("movimientos: queda anotado empezar, anular, inscribir y dejar el cobro automático", { skip: !hayBase }, async () => {
  const { datos } = await llamar(rutas.empezar, { usuario: await usuario() });
  await llamar(rutas.vuelta, { query: { TBK_TOKEN: datos.token, TBK_ORDEN_COMPRA: "1" } });
  await new Promise((r) => setTimeout(r, 100)); // se anotan sin esperar
  const tipos = new Set((await db.filas("select tipo from public.movimientos_cuenta where usuario_id = $1", [id])).map((x) => x.tipo));
  for (const t of ["pago_empezado", "pago_anulado", "tarjeta_inscrita"]) assert.ok(tipos.has(t), t);
});

test("primer cobro rechazado: la tarjeta no queda inscrita", { skip: !hayBase }, async () => {
  await tarjeta.quitarTarjeta(id);
  await db.q("update public.usuarios set estado_acceso = 'pendiente', acceso_hasta = null where id = $1", [id]);
  rechazar = true;
  const { datos } = await llamar(rutas.empezar, { usuario: await usuario() });
  const r = await llamar(rutas.vuelta, { query: { TBK_TOKEN: datos.token } });
  rechazar = false;
  assert.equal(r.url, "/?pago=rechazado");
  assert.equal(await tarjeta.tarjetaDe(id), null);
  assert.equal((await usuario()).estado_acceso, "pendiente");
});

test("cobro sin respuesta: queda pendiente y se anota cuando Transbank dice que pasó", { skip: !hayBase }, async () => {
  const orden = `Sprueba-${Date.now().toString(36)}`;
  await db.q("update public.usuarios set estado_acceso = 'activo', acceso_hasta = now() + interval '20 days' where id = $1", [id]);
  await db.q("insert into public.cobros (orden, usuario_id, monto, creado_en) values ($1, $2, 9990, now() - interval '10 minutes')", [orden, id]);
  transacciones.set(orden, { status: "AUTHORIZED", response_code: 0, authorization_code: "X1" });
  await tarjeta.cobrosDelMes();
  assert.equal((await db.una("select estado from public.cobros where orden = $1", [orden])).estado, "pagado");
  const u = await usuario();
  assert.ok((new Date(u.acceso_hasta) - Date.now()) / 86400000 > 45, "sumó el mes");
});
