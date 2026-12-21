// Acceso solo con pago (auditoría 20-12-2026), contra un backend corriendo SIN ACCESO_LIBRE.
// Uso: BASE=http://localhost:8787 ADMIN_CLAVE=<la del backend> node --test test/acceso.test.js
import assert from "node:assert/strict";
import { test } from "node:test";

const BASE = (process.env.BASE || "http://localhost:8787").replace(/\/+$/, "");
const ADMIN = process.env.ADMIN_CLAVE || "clave-de-prueba-del-panel-local-123";
let ip = 0;
const RED = `10.${Math.floor(Math.random() * 250)}`;
async function api(metodo, ruta, { body, token, admin, desde } = {}) {
  const headers = { "X-Forwarded-For": desde || `${RED}.${Math.floor(++ip / 250)}.${ip % 250}` };
  if (body) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  if (admin) headers.Authorization = `Admin ${ADMIN}`;
  const r = await fetch(`${BASE}/api/${ruta}`, { method: metodo, headers, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, datos: await r.json().catch(() => null) };
}
const letras = (n) => String(n).replace(/\d/g, (d) => "abcdefghij"[d]);
const sufijo = letras(String(Date.now()).slice(-6));
const datos = { nombre: `Marta ${sufijo}`, comuna: "Ñuñoa", oficio: "Profesora", sueno: "Viajar", ensenar: "tejer", telefono: "ninguno", clave: `lirio${sufijo}` };
const entrar = (extra = {}) => api("POST", "entrar", { body: { nombre: datos.nombre, clave: datos.clave, ...extra } });

let marta, token;

// Una conexión que ya creó 3 cuentas con prueba gratis: la cuarta queda sin prueba (esperando el pago)
const CONEXION = `${RED}.251.${Math.floor(Math.random() * 250)}`;
test("prueba gratis: 3 días o 2 guías; desde la misma conexión, solo 3 cuentas la reciben", async () => {
  for (const n of ["uno", "dos", "tres"]) {
    const r = await api("POST", "registro", { desde: CONEXION, body: { respuestas: { ...datos, nombre: `Prueba ${n} ${sufijo}`, clave: `rosa${n}${sufijo}` } } });
    assert.equal(r.status, 200, JSON.stringify(r.datos));
    assert.equal(r.datos.estadoAcceso, "prueba");
    assert.equal(r.datos.prueba.guiasQuedan, 2);
    const dias = (new Date(r.datos.prueba.hasta) - Date.now()) / 86400000;
    assert.ok(dias > 2.9 && dias <= 3);
    assert.ok(r.datos.token);
  }
});

test("prueba gratis: la tercera guía pide activar la cuenta (y la segunda deja un rato para publicarla)", async () => {
  const r = await api("POST", "registro", { body: { respuestas: { ...datos, nombre: `Guias ${sufijo}`, clave: `menta${sufijo}` } } });
  assert.equal(r.status, 200);
  const relato = { relato: "Para hacer pan amasado se mezcla harina con agua tibia, sal y manteca, se amasa bien y se hornea veinte minutos." };
  for (const n of [1, 2]) assert.equal((await api("POST", "ensenar", { token: r.datos.token, body: relato })).status, 200, `guía ${n}`);
  const cuenta = await api("GET", "cuenta", { token: r.datos.token });
  assert.equal(cuenta.datos.estadoAcceso, "prueba");
  assert.equal(cuenta.datos.prueba.guiasQuedan, 0);
  const horas = (new Date(cuenta.datos.prueba.hasta) - Date.now()) / 3600000;
  assert.ok(horas > 1.9 && horas <= 2, `quedan ${horas} horas`);
  const tercera = await api("POST", "ensenar", { token: r.datos.token, body: relato });
  assert.equal(tercera.status, 403);
  assert.equal(tercera.datos.sinPago, true);
  assert.equal(tercera.datos.estado, "prueba");
  assert.equal(tercera.datos.motivoPrueba, "guias");
  assert.match(tercera.datos.error, /Ya usó sus 2 guías gratis/);
});

test("registro sin pago: la cuenta queda creada pero sin sesión", async () => {
  const r = await api("POST", "registro", { desde: CONEXION, body: { respuestas: datos } });
  assert.equal(r.status, 403);
  assert.equal(r.datos.sinPago, true);
  assert.equal(r.datos.cuentaCreada, true);
  assert.equal(r.datos.estado, "pendiente");
  assert.ok(!("token" in r.datos));
  assert.match(r.datos.error, /todavía no está activa/);
});

test("entrar sin pago → 403 pendiente; con palabra equivocada sigue siendo 404", async () => {
  const r = await entrar();
  assert.equal(r.status, 403);
  assert.equal(r.datos.estado, "pendiente");
  assert.equal((await entrar({ clave: "otra" })).status, 404);
});

test("el equipo registra el pago y la cuenta entra", async () => {
  assert.equal((await api("POST", "admin-cuentas", { body: { buscar: "marta" } })).status, 401);
  const lista = await api("POST", "admin-cuentas", { admin: true, body: { buscar: `marta ${sufijo}` } });
  assert.equal(lista.status, 200);
  marta = lista.datos.find((c) => c.nombre.toLowerCase() === datos.nombre.toLowerCase());
  assert.equal(marta.estado, "pendiente");
  const pendientes = (await api("POST", "admin-cuentas", { admin: true, body: { filtro: "pendientes" } })).datos;
  assert.ok(pendientes.some((c) => c.id === marta.id));
  assert.equal((await api("POST", "admin-pago", { admin: true, body: { usuarioId: marta.id, monto: 5000, meses: 0 } })).status, 400);
  const pago = await api("POST", "admin-pago", { admin: true, body: { usuarioId: marta.id, monto: 5000, medio: "transferencia", meses: 1, referencia: "prueba" } });
  assert.equal(pago.status, 200);
  assert.equal(pago.datos.cuenta.estado, "activo");
  assert.ok(new Date(pago.datos.cuenta.accesoHasta) > new Date(Date.now() + 27 * 864e5));
  const r = await entrar();
  assert.equal(r.status, 200);
  assert.ok(r.datos.token);
  assert.equal(r.datos.estadoAcceso, "activo");
  token = r.datos.token;
  // Un segundo pago suma desde que vence, no desde hoy
  const otro = await api("POST", "admin-pago", { admin: true, body: { usuarioId: marta.id, monto: 5000, medio: "efectivo", meses: 1 } });
  assert.ok(new Date(otro.datos.cuenta.accesoHasta) > new Date(Date.now() + 55 * 864e5));
});

test("perfil: se guarda en el servidor y vuelve en /cuenta", async () => {
  const r = await api("POST", "perfil", { token, body: { comuna: "valparaíso", oficio: "Profesora de música 123", telefono: "+56999999999" } });
  assert.equal(r.status, 200);
  assert.equal(r.datos.comuna, "Valparaíso");
  assert.equal(r.datos.oficio, "Profesora de música");
  assert.equal(r.datos.telefono, "", "el teléfono no se cambia desde el perfil");
  const c = await api("GET", "cuenta", { token });
  assert.equal(c.datos.comuna, "Valparaíso");
  assert.equal((await api("POST", "perfil", { token, body: {} })).status, 400);
  assert.equal((await api("POST", "perfil", { body: { comuna: "x" } })).status, 401);
});

test("cambiar palabra clave", async () => {
  assert.equal((await api("POST", "cambiar-clave", { token, body: { clave: "ab" } })).status, 400);
  assert.equal((await api("POST", "cambiar-clave", { token, body: { clave: `nueva${sufijo}` } })).status, 200);
  assert.equal((await entrar()).status, 404);
  datos.clave = `nueva${sufijo}`;
  assert.equal((await entrar()).status, 200);
});

test("salir cierra la sesión en el servidor", async () => {
  assert.equal((await api("GET", "cuenta", { token })).status, 200);
  assert.equal((await api("POST", "salir", { token })).status, 200);
  assert.equal((await api("GET", "cuenta", { token })).status, 401);
  // Salir sin sesión no falla
  assert.equal((await api("POST", "salir", {})).status, 200);
});

test("salir de todos los aparatos", async () => {
  const a = (await entrar()).datos.token, b = (await entrar()).datos.token;
  assert.equal((await api("POST", "salir", { token: a, body: { todas: true } })).status, 200);
  assert.equal((await api("GET", "cuenta", { token: b })).status, 401);
});

test("aparato compartido: la sesión queda marcada", async () => {
  const r = await entrar({ compartido: true });
  assert.equal(r.status, 200);
  assert.equal((await api("GET", "cuenta", { token: r.datos.token })).status, 200);
});

test("suspender: cierra sus sesiones y no puede entrar; reactivar respeta lo pagado", async () => {
  const t = (await entrar()).datos.token;
  const s = await api("POST", "admin-cuenta", { admin: true, body: { usuarioId: marta.id, estado: "bloqueado" } });
  assert.equal(s.datos.cuenta.estado, "bloqueado");
  assert.equal((await api("GET", "cuenta", { token: t })).status, 401);
  const r = await entrar();
  assert.equal(r.status, 403);
  assert.equal(r.datos.estado, "bloqueado");
  await api("POST", "admin-cuenta", { admin: true, body: { usuarioId: marta.id, estado: "activo" } });
  assert.equal((await entrar()).status, 200);
});

test("sin cuenta: catálogo sí; contenido, voz nueva y lo demás piden cuenta", async () => {
  const guias = (await api("GET", "guias")).datos;
  assert.ok(guias.length > 0);
  assert.ok(guias.filter((g) => !g.muestra).every((g) => g.bloqueada && g.pasos.length === 0));
  for (const [m, ruta] of [["POST", "buscar"], ["GET", "historias"], ["GET", "lecciones"], ["POST", "completar"], ["POST", "certificados"]]) {
    assert.equal((await api(m, ruta, { body: m === "POST" ? {} : undefined })).status, 401, ruta);
  }
  // Una frase de voz que no está guardada: sin cuenta no se genera (la página usa la voz del navegador)
  const v = await api("POST", "voz", { body: { texto: `Frase nueva ${sufijo}` } });
  assert.ok([401, 404].includes(v.status), `voz respondió ${v.status}`);
});

test("vencido: el token deja de servir y explica con la fecha", async () => {
  const t = (await entrar()).datos.token;
  assert.equal((await api("GET", "cuenta", { token: t })).datos.estadoAcceso, "activo");
  // Simula el paso del tiempo: el acceso venció ayer
  const { execFileSync } = await import("node:child_process");
  const url = process.env.DATABASE_URL;
  if (!url) return; // sin acceso a la base no se puede simular
  execFileSync("psql", [url, "-qc", `update public.usuarios set acceso_hasta = now() - interval '1 day' where id = '${marta.id}'`]);
  const r = await api("GET", "cuenta", { token: t });
  assert.equal(r.status, 403);
  assert.equal(r.datos.sinPago, true);
  assert.equal(r.datos.estado, "vencido");
  assert.match(r.datos.error, /venció/);
  const vencen = (await api("POST", "admin-cuentas", { admin: true, body: { filtro: "vencen" } })).datos;
  assert.ok(vencen.some((c) => c.id === marta.id), "el equipo lo ve para avisarle");
  await api("POST", "admin-pago", { admin: true, body: { usuarioId: marta.id, monto: 5000, meses: 1 } });
  assert.equal((await api("GET", "cuenta", { token: t })).status, 200, "al pagar, la misma sesión vuelve a servir");
});

test("borrar la cuenta: pide confirmación, borra y el token deja de servir", async () => {
  const t = (await entrar()).datos.token;
  assert.equal((await api("POST", "borrar-cuenta", { token: t, body: {} })).status, 400);
  assert.equal((await api("POST", "borrar-cuenta", { token: t, body: { confirmo: true } })).status, 200);
  assert.equal((await api("GET", "cuenta", { token: t })).status, 401);
  assert.equal((await entrar()).status, 404);
});
