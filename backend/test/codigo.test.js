// Entrar con WhatsApp: /pedir-codigo y /verificar-codigo.
// Lo de arriba corre siempre (sin red ni base). Lo de abajo levanta el backend contra una base LOCAL ya migrada:
//   PRUEBA_DATABASE_URL=postgres://postgres@localhost:5432/saberes_prueba npm run probar
// (variable aparte a propósito: estas pruebas escriben en la base, y DATABASE_URL puede ser la de producción).
// El backend se levanta sin llave de Zavu, así que el código sale en su consola y de ahí lo lee la prueba.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

process.env.DATABASE_URL ||= "postgres://prueba@localhost:1/prueba"; // zavu.js importa la conexión (no se conecta)
const { celularChileno } = await import("../src/util.js");
const { mandarCodigo } = await import("../src/zavu.js");

test("celularChileno: acepta como lo escribe la gente y deja +569XXXXXXXX", () => {
  for (const t of ["9 1234 5678", "912345678", "+56 9 1234 5678", "+56912345678", "56912345678", "(+56) 9-1234-5678", "0056912345678"]) {
    assert.equal(celularChileno(t), "+56912345678", t);
  }
});

test("celularChileno: rechaza lo que no es un celular de Chile", () => {
  for (const t of ["", null, "1234 5678", "2 2123 4567", "+56 2 2123 4567", "+54 9 11 1234 5678", "9 1234 567", "9 1234 56789", "ninguno"]) {
    assert.equal(celularChileno(t), "", String(t));
  }
});

// Cambia variables de entorno y fetch solo durante fn
async function con(variables, fn, fetchFalso) {
  const antes = Object.fromEntries(Object.keys(variables).map((k) => [k, process.env[k]]));
  const fetchAntes = globalThis.fetch;
  for (const [k, v] of Object.entries(variables)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  if (fetchFalso) globalThis.fetch = fetchFalso;
  try { return await fn(); } finally {
    globalThis.fetch = fetchAntes;
    for (const [k, v] of Object.entries(antes)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
}

test("mandarCodigo: con llave y plantilla manda la plantilla de Zavu con el código en la variable 1", async () => {
  const enviados = [];
  const ok = await con({ ZAVUDEV_API_KEY: "zv_test_prueba", ZAVU_PLANTILLA_CODIGO: "tpl_codigo", NODE_ENV: "production" },
    () => mandarCodigo("+56912345678", "012345"),
    async (url, opciones) => { enviados.push({ url, opciones }); return Response.json({ message: { id: "m1" } }); });
  assert.equal(ok, true);
  assert.equal(enviados.length, 1);
  assert.equal(enviados[0].url, "https://api.zavu.dev/v1/messages");
  assert.equal(enviados[0].opciones.headers.Authorization, "Bearer zv_test_prueba");
  assert.deepEqual(JSON.parse(enviados[0].opciones.body), {
    to: "+56912345678", messageType: "template", content: { templateId: "tpl_codigo", templateVariables: { 1: "012345" } },
  });
});

test("mandarCodigo: si Zavu falla devuelve false (no lanza)", async () => {
  const variables = { ZAVUDEV_API_KEY: "zv_test_prueba", ZAVU_PLANTILLA_CODIGO: "tpl_codigo" };
  assert.equal(await con(variables, () => mandarCodigo("+56912345678", "111111"), async () => new Response("no", { status: 400 })), false);
  assert.equal(await con(variables, () => mandarCodigo("+56912345678", "111111"), async () => { throw new Error("sin red"); }), false);
});

test("mandarCodigo: sin plantilla, en producción no manda nada; en desarrollo no llama a Zavu", async () => {
  let llamadas = 0;
  const contar = async () => { llamadas++; return Response.json({}); };
  assert.equal(await con({ ZAVUDEV_API_KEY: "zv_live_x", ZAVU_PLANTILLA_CODIGO: undefined, NODE_ENV: "production" },
    () => mandarCodigo("+56912345678", "111111"), contar), false);
  const log = console.log;
  console.log = () => {};
  try {
    assert.equal(await con({ ZAVUDEV_API_KEY: undefined, ZAVU_PLANTILLA_CODIGO: undefined, NODE_ENV: "development" },
      () => mandarCodigo("+56912345678", "111111"), contar), true);
  } finally { console.log = log; }
  assert.equal(llamadas, 0);
});

// ---------- Con el backend de verdad y una base local ----------
const BD = process.env.PRUEBA_DATABASE_URL;
const skip = !BD && "falta PRUEBA_DATABASE_URL (una base local migrada)";
const SERVIDOR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src/servidor.js");

async function levantar(extra = {}) {
  const puerto = 20000 + Math.floor(Math.random() * 20000);
  const hijo = spawn(process.execPath, [SERVIDOR], {
    // Carpeta vacía: dotenv no encuentra ningún .env con llaves de verdad
    cwd: mkdtempSync(path.join(tmpdir(), "saberes-prueba-")),
    env: {
      PATH: process.env.PATH, DATABASE_URL: BD, PORT: String(puerto), NODE_ENV: "test",
      // Estas pruebas son del código por WhatsApp, no del pago: el cobro se prueba en acceso.test.js
      // (y aquí abajo, «con el cobro activado»)
      ACCESO_LIBRE: "1",
      ZAVUDEV_API_KEY: "", ZAVU_PLANTILLA_CODIGO: "", SABERES_PROXY_KEY: "", OPENROUTER_API_KEY: "", ...extra,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let salida = "";
  hijo.stdout.on("data", (d) => { salida += d; });
  hijo.stderr.on("data", (d) => { salida += d; });
  for (let i = 0; i < 100 && !salida.includes("SABERES backend en"); i++) await new Promise((r) => setTimeout(r, 100));
  if (!salida.includes("SABERES backend en")) { hijo.kill(); throw new Error(`El backend no partió:\n${salida}`); }
  const red = `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
  let ip = 0;
  return {
    async api(ruta, body, { ipFija } = {}) {
      const r = await fetch(`http://localhost:${puerto}/api/${ruta}`, {
        method: "POST", headers: { "Content-Type": "application/json", "X-Forwarded-For": ipFija || `${red}.${++ip % 250}` },
        body: JSON.stringify(body),
      });
      return { status: r.status, datos: await r.json() };
    },
    // El último código que el backend "mandó" a ese número (sale en su consola)
    codigo(tel) {
      const todos = [...salida.matchAll(/\[código para entrar → (\+\d+)\] (\d{6})/g)].filter((m) => m[1] === tel);
      return todos.at(-1)?.[2];
    },
    salida: () => salida,
    cerrar: () => hijo.kill(),
  };
}

let numero = 0;
const base = 10000000 + Math.floor(Math.random() * 80000000);
const nuevoCelular = () => { const n = String(base + ++numero * 7); return { escrito: `9 ${n.slice(0, 4)} ${n.slice(4)}`, tel: `+569${n}` }; };

test("con el backend: entrar y crear cuenta con WhatsApp", { skip }, async (t) => {
  const pg = (await import("pg")).default;
  const bd = new pg.Client({ connectionString: BD });
  await bd.connect();
  const s = await levantar();
  // Simula que pasó el tiempo
  const envejecer = (tel, columna, intervalo) => bd.query(`update public.codigos_whatsapp set ${columna} = now() - interval '${intervalo}' where telefono = $1`, [tel]);
  t.after(async () => { s.cerrar(); await bd.end(); });

  await t.test("número que no es celular chileno → 400 campo telefono", async () => {
    const r = await s.api("pedir-codigo", { telefono: "2 2123 4567" });
    assert.equal(r.status, 400);
    assert.equal(r.datos.campo, "telefono");
  });

  let cuenta;
  const rosa = nuevoCelular();
  await t.test("cuenta nueva: código → pide el nombre → cuenta con token", async () => {
    const pedido = await s.api("pedir-codigo", { telefono: rosa.escrito });
    assert.equal(pedido.status, 200);
    assert.deepEqual(pedido.datos, { ok: true, telefono: rosa.tel.replace(/^\+56(9)(\d{4})(\d{4})$/, "+56 $1 $2 $3"), minutos: 10, espera: 45 });
    const codigo = s.codigo(rosa.tel);
    assert.match(codigo, /^\d{6}$/);
    assert.ok(!JSON.stringify(pedido.datos).includes(codigo), "el código nunca va en la respuesta");

    const sinNombre = await s.api("verificar-codigo", { telefono: rosa.escrito, codigo });
    assert.deepEqual(sinNombre, { status: 200, datos: { necesitaNombre: true } });
    // Pedir el nombre no gasta el código, y un nombre sin letras se vuelve a pedir
    const nombreMalo = await s.api("verificar-codigo", { telefono: rosa.tel, codigo, nombre: "123" });
    assert.equal(nombreMalo.status, 400);
    assert.equal(nombreMalo.datos.campo, "nombre");

    const creada = await s.api("verificar-codigo", { telefono: rosa.tel, codigo, nombre: "rosa del carmen" });
    assert.equal(creada.status, 200);
    assert.equal(creada.datos.nombre, "Rosa del Carmen");
    assert.equal(creada.datos.telefono, rosa.tel);
    assert.equal(creada.datos.nueva, true);
    assert.equal(creada.datos.comuna, "");
    assert.ok(creada.datos.token?.length >= 40);
    assert.match(creada.datos.bienvenida, /^¡Listo, Rosa! Ya tiene su cuenta en SABERES\./);
    assert.ok(!("clave_hash" in creada.datos) && !("codigo_hash" in creada.datos));
    cuenta = creada.datos;

    // El código se usa una sola vez
    const otraVez = await s.api("verificar-codigo", { telefono: rosa.tel, codigo, nombre: "Rosa" });
    assert.equal(otraVez.status, 400);
    assert.equal(otraVez.datos.vencido, true);
  });

  await t.test("la sesión que entrega sirve en las rutas con sesión", async () => {
    const r = await fetch(s.salida().match(/http:\/\/localhost:\d+/)[0] + "/api/gracias", { headers: { Authorization: `Bearer ${cuenta.token}` } });
    assert.equal(r.status, 200);
  });

  await t.test("cuenta que ya existe: entra directo, sin pedir el nombre", async () => {
    assert.equal((await s.api("pedir-codigo", { telefono: rosa.tel })).status, 200);
    const r = await s.api("verificar-codigo", { telefono: rosa.tel, codigo: s.codigo(rosa.tel) });
    assert.equal(r.status, 200);
    assert.equal(r.datos.id, cuenta.id);
    assert.equal(r.datos.necesitaNombre, undefined);
    assert.equal(r.datos.nueva, undefined);
    assert.ok(r.datos.token && r.datos.token !== cuenta.token);
  });

  await t.test("pedir-codigo responde igual haya o no cuenta con ese número", async () => {
    const otro = nuevoCelular();
    await envejecer(rosa.tel, "creado_en", "1 minute");
    const conCuenta = await s.api("pedir-codigo", { telefono: rosa.tel });
    const sinCuenta = await s.api("pedir-codigo", { telefono: otro.tel });
    assert.equal(conCuenta.status, sinCuenta.status);
    assert.deepEqual(Object.keys(conCuenta.datos).sort(), Object.keys(sinCuenta.datos).sort());
    assert.deepEqual({ ...conCuenta.datos, telefono: "" }, { ...sinCuenta.datos, telefono: "" });
  });

  await t.test("código equivocado: 5 intentos y deja de servir, aunque después llegue el bueno", async () => {
    const p = nuevoCelular();
    await s.api("pedir-codigo", { telefono: p.tel });
    const bueno = s.codigo(p.tel);
    const malo = bueno === "000000" ? "111111" : "000000";
    for (let i = 0; i < 4; i++) {
      const r = await s.api("verificar-codigo", { telefono: p.tel, codigo: malo });
      assert.equal(r.status, 400);
      assert.equal(r.datos.campo, "codigo");
      assert.equal(r.datos.vencido, undefined, `intento ${i + 1}`);
    }
    const quinto = await s.api("verificar-codigo", { telefono: p.tel, codigo: malo });
    assert.equal(quinto.datos.vencido, true);
    const despues = await s.api("verificar-codigo", { telefono: p.tel, codigo: bueno });
    assert.equal(despues.status, 400);
    assert.equal(despues.datos.vencido, true);
  });

  await t.test("código de menos de 6 números → 400 sin gastar intentos", async () => {
    const p = nuevoCelular();
    await s.api("pedir-codigo", { telefono: p.tel });
    for (let i = 0; i < 6; i++) assert.equal((await s.api("verificar-codigo", { telefono: p.tel, codigo: "12" })).datos.campo, "codigo");
    assert.deepEqual((await s.api("verificar-codigo", { telefono: p.tel, codigo: s.codigo(p.tel) })).datos, { necesitaNombre: true });
  });

  await t.test("código vencido (10 min) no sirve", async () => {
    const p = nuevoCelular();
    await s.api("pedir-codigo", { telefono: p.tel });
    await envejecer(p.tel, "vence_en", "1 second");
    const r = await s.api("verificar-codigo", { telefono: p.tel, codigo: s.codigo(p.tel), nombre: "Juan" });
    assert.equal(r.datos.vencido, true);
  });

  await t.test("otro código antes de 45 s → 429; después, el nuevo reemplaza al anterior", async () => {
    const p = nuevoCelular();
    await s.api("pedir-codigo", { telefono: p.tel });
    const primero = s.codigo(p.tel);
    const apurado = await s.api("pedir-codigo", { telefono: p.tel });
    assert.equal(apurado.status, 429);
    assert.equal(s.codigo(p.tel), primero, "no se mandó otro WhatsApp");
    await envejecer(p.tel, "creado_en", "46 seconds");
    assert.equal((await s.api("pedir-codigo", { telefono: p.tel })).status, 200);
    const segundo = s.codigo(p.tel);
    if (segundo !== primero) {
      assert.equal((await s.api("verificar-codigo", { telefono: p.tel, codigo: primero })).status, 400);
    }
    assert.deepEqual((await s.api("verificar-codigo", { telefono: p.tel, codigo: segundo })).datos, { necesitaNombre: true });
  });

  await t.test("máximo 5 códigos por número cada hora, aunque cambie la IP", async () => {
    const p = nuevoCelular();
    for (let i = 0; i < 5; i++) {
      await envejecer(p.tel, "creado_en", "1 minute");
      assert.equal((await s.api("pedir-codigo", { telefono: p.tel })).status, 200, `código ${i + 1}`);
    }
    await envejecer(p.tel, "creado_en", "1 minute");
    const sexto = await s.api("pedir-codigo", { telefono: p.tel });
    assert.equal(sexto.status, 429);
    assert.match(sexto.datos.error, /varios códigos/);
  });

  await t.test("cuenta con palabra clave y ese número: con su nombre entra a la misma; desde ahí, la palabra clave ya no la abre", async () => {
    const p = nuevoCelular();
    const sufijo = String(Date.now()).slice(-6).replace(/\d/g, (d) => "abcdefghij"[d]);
    const reg = await s.api("registro", { respuestas: { nombre: `Luisa ${sufijo}`, telefono: p.escrito, clave: `copihue${sufijo}` } });
    assert.equal(reg.status, 200);
    await s.api("pedir-codigo", { telefono: p.tel });
    const codigo = s.codigo(p.tel);
    assert.deepEqual((await s.api("verificar-codigo", { telefono: p.tel, codigo })).datos, { necesitaNombre: true });
    const r = await s.api("verificar-codigo", { telefono: p.tel, codigo, nombre: "luisa" });
    assert.equal(r.status, 200);
    assert.equal(r.datos.id, reg.datos.id);
    assert.equal(r.datos.nueva, undefined);
    // Antes de verificar entraba con «copihue…»; con el WhatsApp verificado, adivinar esa palabra ya no sirve
    const entra = await s.api("entrar", { nombre: "Luisa", clave: `es copihue${sufijo}` });
    assert.equal(entra.status, 404);
  });

  await t.test("un número dicho por otra persona (otro nombre) no abre su cuenta: se crea una nueva", async () => {
    const p = nuevoCelular();
    const sufijo = String(Date.now()).slice(-6).replace(/\d/g, (d) => "abcdefghij"[d]);
    const reg = await s.api("registro", { respuestas: { nombre: `Marta ${sufijo}`, telefono: p.tel, clave: `luna${sufijo}` } });
    await s.api("pedir-codigo", { telefono: p.tel });
    const r = await s.api("verificar-codigo", { telefono: p.tel, codigo: s.codigo(p.tel), nombre: "Pedro" });
    assert.equal(r.status, 200);
    assert.notEqual(r.datos.id, reg.datos.id);
    assert.equal(r.datos.nueva, true);
    assert.equal((await s.api("entrar", { nombre: "Marta", clave: `luna${sufijo}` })).datos.id, reg.datos.id);
  });
});

test("con el backend en producción sin plantilla: 503 con sinWhatsapp, para ofrecer la palabra clave", { skip }, async (t) => {
  const s = await levantar({ NODE_ENV: "production" });
  t.after(() => s.cerrar());
  const r = await s.api("pedir-codigo", { telefono: "9 1234 5678" });
  assert.equal(r.status, 503);
  assert.equal(r.datos.sinWhatsapp, true);
  assert.match(r.datos.error, /palabra clave/);
});

// Con el cobro activado, un número nuevo entra con su prueba gratis (sin prueba, la cuenta espera el pago: acceso.test.js)
test("con el cobro activado: un número nuevo verifica su código y entra con su prueba gratis", { skip }, async (t) => {
  const s = await levantar({ ACCESO_LIBRE: "", PAGO_TARJETA: "1" });
  t.after(() => s.cerrar());
  const { escrito, tel } = nuevoCelular();
  assert.equal((await s.api("pedir-codigo", { telefono: escrito })).status, 200);
  let r = await s.api("verificar-codigo", { telefono: escrito, codigo: s.codigo(tel) });
  if (r.datos.necesitaNombre) r = await s.api("verificar-codigo", { telefono: escrito, codigo: s.codigo(tel), nombre: "Pedro Prueba" });
  assert.equal(r.status, 200);
  assert.equal(r.datos.estadoAcceso, "prueba");
  assert.ok(r.datos.token);
});

test("plan Gratis (sin PAGO_TARJETA): un número nuevo entra en el plan Gratis", { skip }, async (t) => {
  const s = await levantar({ ACCESO_LIBRE: "" });
  t.after(() => s.cerrar());
  const { escrito, tel } = nuevoCelular();
  assert.equal((await s.api("pedir-codigo", { telefono: escrito })).status, 200);
  let r = await s.api("verificar-codigo", { telefono: escrito, codigo: s.codigo(tel) });
  if (r.datos.necesitaNombre) r = await s.api("verificar-codigo", { telefono: escrito, codigo: s.codigo(tel), nombre: "Pedro Gratis" });
  assert.equal(r.status, 200);
  assert.equal(r.datos.estadoAcceso, "gratis");
  assert.equal(r.datos.gratis.guiasQuedan, 2);
});
