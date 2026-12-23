// Soledad de punta a punta (docs/API.md), contra un backend corriendo con ACCESO_LIBRE=1 y su misma base LOCAL
// (adelanta fechas por SQL y borra lo que haya en public.bienestar):
//   BASE=http://localhost:8787 ADMIN_CLAVE=<la del backend> PRUEBA_DATABASE_URL=<la base local del backend> node --test test/bienestar.test.js
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import pg from "pg";
import { RUTAS_API } from "../../lib/reenviar.js";

const BASE = (process.env.BASE || "http://localhost:8787").replace(/\/+$/, "");
const BD = process.env.PRUEBA_DATABASE_URL;
const opciones = { skip: !BD && "falta PRUEBA_DATABASE_URL (la base local del backend)" };
if (BD && !["localhost", "127.0.0.1"].includes(new URL(BD).hostname)) throw new Error("PRUEBA_DATABASE_URL debe ser una base local: estas pruebas borran respuestas.");
const prueba = (nombre, fn) => test(nombre, opciones, fn);
const pool = BD && new pg.Pool({ connectionString: BD });
const sql = async (t, v) => (await pool.query(t, v)).rows;
before(() => BD && sql("delete from public.bienestar"));
after(() => pool?.end());

let ip = 0;
const RED = `10.${Math.floor(Math.random() * 250)}`;
async function api(metodo, ruta, { body, token, llave } = {}) {
  const headers = { "X-Forwarded-For": `${RED}.${Math.floor(++ip / 250)}.${ip % 250}` };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  if (llave) headers.Authorization = `Admin ${llave}`;
  const r = await fetch(`${BASE}/api/${ruta}`, { method: metodo, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, datos: await r.json() };
}
const letras = (n) => String(n).replace(/\d/g, (d) => "abcdefghij"[d]);
const sufijo = letras(String(Date.now()).slice(-6));

let n = 0;
async function persona({ dias = 5, certificado = true, compartido } = {}) {
  const { status, datos } = await api("POST", "registro", { body: {
    respuestas: { nombre: `Sol ${letras(++n)} ${sufijo}`, clave: `aromo${letras(n)}${sufijo}`, telefono: "ninguno" }, ...(compartido && { compartido }) } });
  assert.equal(status, 200, JSON.stringify(datos));
  await sql("update public.usuarios set creado_en = now() - make_interval(days => $2) where id = $1", [datos.id, dias]);
  if (certificado) await certificar(datos);
  return datos;
}
const certificar = (u) => sql(`insert into public.certificados (usuario_id, propietario_clave, aprendiz, curso_titulo, autor)
  values ($1, 'usuario:' || $1, 'Sol', 'Pan', 'Rosa')`, [u.id]);
const estado = async (u) => {
  const { status, datos } = await api("GET", "bienestar", { token: u.token });
  assert.equal(status, 200, JSON.stringify(datos));
  return datos;
};
const permiso = async (u, respuesta) => {
  const { status, datos } = await api("POST", "bienestar-permiso", { token: u.token, body: { respuesta } });
  assert.equal(status, 200, JSON.stringify(datos));
  return datos;
};
const responder = (u, body = {}) => api("POST", "bienestar", { token: u.token, body: { faltaCompania: 1, dejadoDeLado: 2, lejos: 2, ...body } });
const saltar = (u) => api("POST", "bienestar", { token: u.token, body: { saltar: true } });
const guardadas = (u) => sql("select * from public.bienestar where usuario_id = $1 order by creado_en", [u.id]);
// Pasan los días: todo lo de la persona queda más atrás
const pasan = async (u, dias) => {
  await sql(`update public.usuarios set bienestar_preguntado_en = bienestar_preguntado_en - make_interval(hours => $2) where id = $1`, [u.id, dias * 24]);
  await sql("update public.bienestar set creado_en = creado_en - make_interval(hours => $2) where usuario_id = $1", [u.id, dias * 24]);
};
const NADA = { participa: false, mostrar: null, conAcompana: false };
const INVITA = { ...NADA, mostrar: "permiso" };
const PREGUNTA = { participa: true, mostrar: "preguntas", conAcompana: false };

prueba("sin sesión: 401; las rutas pasan por el proxy", async () => {
  for (const [m, r] of [["GET", "bienestar"], ["POST", "bienestar"], ["POST", "bienestar-permiso"]]) assert.equal((await api(m, r, m === "POST" ? { body: {} } : {})).status, 401);
  for (const r of ["bienestar", "bienestar-permiso", "admin-bienestar"]) assert.ok(RUTAS_API.has(r), r);
});

// ---------- Permiso ----------
prueba("invitación: cuenta de 3 días o más y una guía terminada", async () => {
  assert.deepEqual(await estado(await persona({ dias: 2 })), NADA);
  assert.deepEqual(await estado(await persona({ dias: 3 })), INVITA);
  const u = await persona({ certificado: false });
  assert.deepEqual(await estado(u), NADA);
  await certificar(u);
  assert.deepEqual(await estado(u), INVITA);
});

prueba("«Ahora no»: espera 30 días, y a la segunda vez no se vuelve a invitar", async () => {
  const u = await persona();
  assert.deepEqual(await permiso(u, "ahora-no"), { ok: true, participa: false });
  await Promise.all([permiso(u, "ahora-no"), permiso(u, "ahora-no")]); // repetido: cuenta una vez
  assert.deepEqual(await estado(u), NADA);
  await pasan(u, 29);
  assert.deepEqual(await estado(u), NADA);
  await pasan(u, 1);
  assert.deepEqual(await estado(u), INVITA);
  await permiso(u, "ahora-no");
  await pasan(u, 400);
  assert.deepEqual(await estado(u), NADA);
  // Desde Configuración puede aceptar igual
  assert.deepEqual(await permiso(u, "si"), { ok: true, participa: true });
  assert.deepEqual(await estado(u), PREGUNTA);
});

prueba("«Ahora no» desde dos pestañas a la vez cuenta una sola vez", async () => {
  const u = await persona();
  await Promise.all(Array.from({ length: 5 }, () => permiso(u, "ahora-no")));
  await pasan(u, 30);
  assert.deepEqual(await estado(u), INVITA);
});

prueba("«No, gracias»: no se vuelve a invitar", async () => {
  const u = await persona();
  assert.deepEqual(await permiso(u, "no"), { ok: true, participa: false });
  await pasan(u, 400);
  assert.deepEqual(await estado(u), NADA);
});

prueba("permiso: una respuesta rara es 400 y no cambia nada", async () => {
  const u = await persona();
  for (const respuesta of [undefined, null, true, "", "SI", "toString", "__proto__", ["si"], { si: 1 }]) {
    assert.equal((await api("POST", "bienestar-permiso", { token: u.token, body: { respuesta } })).status, 400, String(respuesta));
  }
  assert.deepEqual(await estado(u), INVITA);
});

prueba("a quien ya participa, «Ahora no» o aceptar de nuevo no le cambian nada", async () => {
  const u = await persona();
  await permiso(u, "si");
  assert.equal((await responder(u)).status, 200);
  assert.deepEqual(await permiso(u, "ahora-no"), { ok: true, participa: true });
  assert.deepEqual(await permiso(u, "si"), { ok: true, participa: true });
  assert.equal((await guardadas(u)).length, 1);
});

prueba("aparato compartido: ni se invita ni se pregunta, y sí se puede retirar", async () => {
  const u = await persona({ compartido: true });
  assert.deepEqual(await estado(u), NADA);
  await permiso(u, "si");
  assert.deepEqual(await estado(u), { ...PREGUNTA, mostrar: null });
  assert.deepEqual(await permiso(u, "no"), { ok: true, participa: false });
});

// ---------- Responder ----------
prueba("sin permiso: 403 y no se guarda nada, tampoco al saltar", async () => {
  const u = await persona();
  for (const r of [await responder(u), await saltar(u)]) {
    assert.equal(r.status, 403);
    assert.ok(r.datos.error);
    assert.equal(r.datos.sinPago, undefined);
  }
  assert.equal((await guardadas(u)).length, 0);
  assert.deepEqual(await estado(u), INVITA);
});

prueba("responder: guarda, dice solo si el apoyo va primero, y espera 28 días", async () => {
  const u = await persona();
  await permiso(u, "si");
  // La primera vez no se pregunta si SABERES le ha ayudado: si llega, no se guarda
  assert.deepEqual(await responder(u, { acompana: 3 }), { status: 200, datos: { ok: true, apoyoPrimero: false } });
  const [f] = await guardadas(u);
  assert.deepEqual([f.falta_compania, f.dejado_de_lado, f.lejos, f.puntaje, f.acompana], [1, 2, 2, 5, null]);
  assert.deepEqual(await estado(u), { participa: true, mostrar: null, conAcompana: true });
  await pasan(u, 27);
  assert.deepEqual((await estado(u)).mostrar, null);
  assert.equal((await responder(u)).status, 409);
  await pasan(u, 1);
  assert.deepEqual(await estado(u), { participa: true, mostrar: "preguntas", conAcompana: true });
  assert.deepEqual(await responder(u, { lejos: 3, acompana: 2 }), { status: 200, datos: { ok: true, apoyoPrimero: true } });
  assert.deepEqual((await guardadas(u)).map((x) => [x.puntaje, x.acompana]), [[5, null], [6, 2]]);
  await pasan(u, 28);
  assert.equal((await responder(u)).status, 200); // «acompana» es opcional
});

prueba("responder: respuestas inválidas o incompletas son 400", async () => {
  const u = await persona();
  await permiso(u, "si");
  for (const malo of [{ lejos: undefined }, { lejos: 0 }, { lejos: 4 }, { lejos: 1.5 }, { lejos: "2" }, { faltaCompania: null }, { dejadoDeLado: [2] }, { acompana: 0 }, { acompana: 4 }, { acompana: "2" }, { saltar: "true", lejos: null }]) {
    assert.equal((await responder(u, malo)).status, 400, JSON.stringify(malo));
  }
  assert.equal((await guardadas(u)).length, 0);
});

prueba("saltar: no se pregunta por 30 días", async () => {
  const u = await persona();
  await permiso(u, "si");
  assert.deepEqual(await saltar(u), { status: 200, datos: { ok: true } });
  assert.equal((await guardadas(u)).length, 0);
  await pasan(u, 29);
  assert.deepEqual(await estado(u), { ...PREGUNTA, mostrar: null });
  await pasan(u, 1);
  assert.deepEqual(await estado(u), PREGUNTA);
});

prueba("dos pestañas a la vez: una sola respuesta", async () => {
  const u = await persona();
  await permiso(u, "si");
  const r = await Promise.all(Array.from({ length: 6 }, () => responder(u)));
  assert.deepEqual(r.map((x) => x.status).sort(), [200, 409, 409, 409, 409, 409]);
  assert.equal((await guardadas(u)).length, 1);
});

// ---------- Retirar y borrar ----------
// Corre fn con la fila de la cuenta tomada por otra transacción, y espera a que el pedido quede detenido en ella
async function enCarrera(u, antes, pedido) {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await antes(c);
    const { rows: [{ pid }] } = await c.query("select pg_backend_pid() as pid");
    const respuesta = pedido();
    for (let i = 0; ; i++) {
      if ((await sql("select 1 from pg_stat_activity where $1 = any(pg_blocking_pids(pid))", [pid])).length) break;
      assert.ok(i < 200, "el pedido no esperó");
      await new Promise((ok) => setTimeout(ok, 20));
    }
    await c.query("commit");
    return await respuesta;
  } finally { c.release(true); }
}

prueba("retirar el permiso borra sus respuestas, y solo las suyas", async () => {
  const [a, b] = [await persona(), await persona()];
  for (const u of [a, b]) { await permiso(u, "si"); await responder(u); }
  assert.deepEqual(await permiso(a, "no"), { ok: true, participa: false });
  assert.deepEqual([(await guardadas(a)).length, (await guardadas(b)).length], [0, 1]);
  assert.deepEqual([await estado(a), await estado(b)], [NADA, { participa: true, mostrar: null, conAcompana: true }]);
  assert.equal((await responder(a)).status, 403);
  // Si vuelve a aceptar, parte de cero
  await permiso(a, "si");
  assert.deepEqual(await estado(a), PREGUNTA);
});

prueba("carrera: una respuesta que llega mientras se retira el permiso no se guarda", async () => {
  const u = await persona();
  await permiso(u, "si");
  const r = await enCarrera(u, (c) => c.query("update public.usuarios set bienestar_desde = null where id = $1", [u.id]), () => responder(u));
  assert.equal(r.status, 403);
  assert.equal((await guardadas(u)).length, 0);
});

prueba("carrera: retirar espera a la respuesta que se está guardando y también la borra", async () => {
  const u = await persona();
  await permiso(u, "si");
  const r = await enCarrera(u, async (c) => {
    await c.query("select 1 from public.usuarios where id = $1 for update", [u.id]);
    await c.query("insert into public.bienestar (usuario_id, falta_compania, dejado_de_lado, lejos) values ($1, 3, 3, 3)", [u.id]);
  }, () => api("POST", "bienestar-permiso", { token: u.token, body: { respuesta: "no" } }));
  assert.equal(r.status, 200);
  assert.equal((await guardadas(u)).length, 0);
});

prueba("carrera: con la cuenta borrándose no se guarda nada", async () => {
  const u = await persona();
  await permiso(u, "si");
  const r = await enCarrera(u, (c) => c.query("delete from public.usuarios where id = $1", [u.id]), () => responder(u));
  assert.equal(r.status, 403);
  assert.equal((await guardadas(u)).length, 0);
});

prueba("borrar la cuenta borra las respuestas", async () => {
  const u = await persona();
  await permiso(u, "si");
  await responder(u);
  assert.equal((await api("POST", "borrar-cuenta", { token: u.token, body: { confirmo: true, guias: "borrar" } })).status, 200);
  assert.equal((await guardadas(u)).length, 0);
});

prueba("«medicion» y este permiso no se tocan entre sí", async () => {
  const u = await persona();
  await permiso(u, "si");
  await responder(u);
  assert.equal((await api("POST", "medicion", { token: u.token, body: { activa: false } })).status, 200);
  assert.equal((await guardadas(u)).length, 1);
  assert.equal((await estado(u)).participa, true);
  await permiso(u, "no");
  assert.equal((await api("GET", "cuenta", { token: u.token })).datos.medicion, false);
  await permiso(u, "si");
  assert.equal((await api("GET", "cuenta", { token: u.token })).datos.medicion, false);
  const v = await persona();
  await permiso(v, "no");
  assert.equal((await api("GET", "cuenta", { token: v.token })).datos.medicion, true);
});

// ---------- Equipo ----------
const CLAVE = process.env.ADMIN_CLAVE;
const conClave = { skip: opciones.skip || (!CLAVE && "falta ADMIN_CLAVE") };
const NULO = { personas: null, promedio: null, conSoledad: null };

test("ninguna otra respuesta trae datos de bienestar de una persona", conClave, async () => {
  const u = await persona();
  await permiso(u, "si");
  await responder(u, { faltaCompania: 3, dejadoDeLado: 3, lejos: 3 });
  const respuestas = [
    await api("GET", "cuenta", { token: u.token }), await api("GET", "mi-plan", { token: u.token }),
    await api("POST", "perfil", { token: u.token, body: { oficio: "Costurera" } }),
    await api("POST", "admin-cuentas", { llave: CLAVE, body: { buscar: u.nombre } }), await api("GET", "admin", { llave: CLAVE }),
    await api("POST", "admin-pago", { llave: CLAVE, body: { usuarioId: u.id, monto: 0, medio: "otro", meses: 1 } }),
    await api("POST", "admin-cuenta", { llave: CLAVE, body: { usuarioId: u.id, estado: "activo" } }),
  ];
  assert.equal(respuestas[3].datos.length, 1);
  for (const r of respuestas) {
    assert.equal(r.status, 200, JSON.stringify(r.datos));
    assert.doesNotMatch(JSON.stringify(r.datos), /bienestar|puntaje|falta_?compania|dejado_?de|lejos|acompana/i);
  }
});

test("resumen: solo con la llave del equipo", conClave, async () => {
  const u = await persona();
  for (const con of [{}, { token: u.token }, { llave: `${CLAVE}x` }]) {
    const r = await api("GET", "admin-bienestar", con);
    assert.equal(r.status, 401);
    assert.deepEqual(Object.keys(r.datos), ["error"]);
  }
});

test("resumen: con 9 no se ve nada, con 10 sí; por región y edad; y no es en vivo", conClave, async () => {
  await sql("delete from public.bienestar");
  await sql("delete from public.bienestar_resumen");
  const ver = async () => {
    const { status, datos } = await api("GET", "admin-bienestar", { llave: CLAVE });
    assert.equal(status, 200, JSON.stringify(datos));
    return datos;
  };
  const vacio = await ver();
  assert.deepEqual(Object.keys(vacio), ["minimo", "participantes", "promedio", "conSoledad", "porEdad", "porRegion", "cambio", "acompana", "historia", "actualizado"]);
  assert.equal(vacio.participantes, null);

  const crear = (desde, hasta) => sql(`with p as (
      insert into public.usuarios (id, nombre, comuna, edad, bienestar_desde)
      select 'u-sol-' || $1 || i, 'Sol', 'Viña', 71, now() from generate_series($2::int, $3::int) i returning id)
    insert into public.bienestar (usuario_id, falta_compania, dejado_de_lado, lejos) select id, 2, 2, 2 from p`, [sufijo, desde, hasta]);
  await crear(1, 9);
  assert.deepEqual(await ver(), vacio);
  await crear(10, 10);
  const r = await ver();
  assert.deepEqual([r.minimo, r.participantes, r.promedio, r.conSoledad], [10, 10, 6, 100]);
  assert.deepEqual(r.porEdad.find((g) => g.grupo === "70 a 79"), { grupo: "70 a 79", personas: 10, promedio: 6, conSoledad: 100 });
  assert.deepEqual(r.porRegion.find((g) => g.grupo === "Valparaíso"), { grupo: "Valparaíso", personas: 10, promedio: 6, conSoledad: 100 });
  assert.deepEqual(r.porRegion.find((g) => g.grupo === "Sin dato"), { grupo: "Sin dato", ...NULO });
  assert.deepEqual(r.historia, [{ dia: r.actualizado, participantes: 10, promedio: 6, conSoledad: 100 }]);
  assert.doesNotMatch(JSON.stringify(r), /u-sol/);

  // Una persona más, o una menos, no cambia lo que se ve: comparando se sabría qué respondió
  await crear(11, 11);
  assert.deepEqual(await ver(), r);
  await sql("update public.usuarios set bienestar_desde = null where id = $1", [`u-sol-${sufijo}1`]);
  assert.deepEqual(await ver(), r);
  await crear(12, 20);
  const despues = await ver();
  assert.equal(despues.historia.length, 2);
  assert.equal(despues.participantes, 19, "10 respuestas nuevas: se renueva, y quien retiró el permiso ya no cuenta");
  await sql("delete from public.usuarios where id like $1", [`u-sol-${sufijo}%`]);
});

// ---------- Limpieza ----------
prueba("limpieza: borra lo de más de 13 meses", async () => {
  const u = await persona();
  await sql(`insert into public.bienestar (usuario_id, falta_compania, dejado_de_lado, lejos, creado_en) values
    ($1, 1, 1, 1, now() - interval '13 months 1 day'), ($1, 2, 2, 2, now() - interval '12 months 20 days')`, [u.id]);
  await sql("select public.limpiar_bienestar()");
  assert.deepEqual((await guardadas(u)).map((x) => x.puntaje), [6]);
});
