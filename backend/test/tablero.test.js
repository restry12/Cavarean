// POST /api/admin-indicadores de punta a punta, contra un backend con ACCESO_LIBRE=1 y su misma base (local):
//   BASE=http://localhost:8787 PRUEBA_DATABASE_URL=<la base del backend> ADMIN_CLAVE=<la del backend> node --test test/tablero.test.js
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import pg from "pg";

const BASE = (process.env.BASE || "http://localhost:8787").replace(/\/+$/, ""), BD = process.env.PRUEBA_DATABASE_URL, CLAVE = process.env.ADMIN_CLAVE;
const opciones = { skip: (!BD || !CLAVE) && "faltan PRUEBA_DATABASE_URL y ADMIN_CLAVE" };
const pool = BD && new pg.Pool({ connectionString: BD });
const sql = async (t, v) => (await pool.query(t, v)).rows;
const marca = `tab${Date.now().toString(36)}`, personas = Array.from({ length: 6 }, (_, i) => `u-${marca}-${i}`), G = `g-${marca}`;
after(async () => {
  if (!pool) return;
  await sql("delete from public.usuarios where id = any($1)", [personas]).catch(() => {});
  await sql("delete from public.guias where id = $1", [G]).catch(() => {});
  await pool.end();
});
async function pedir(body, clave = CLAVE) {
  const r = await fetch(`${BASE}/api/admin-indicadores`, { method: "POST", headers: { "Content-Type": "application/json", "X-Forwarded-For": `10.77.${Math.floor(Math.random() * 250)}.9`, ...(clave && { Authorization: `Admin ${clave}` }) }, body: JSON.stringify(body) });
  return { status: r.status, datos: await r.json() };
}

test("solo con la llave del equipo, también el ejemplo", opciones, async () => {
  assert.equal((await pedir({}, "")).status, 401);
  assert.equal((await pedir({ ejemplo: true }, "una-llave-que-no-es-la-del-equipo")).status, 401);
  assert.equal((await pedir({ dias: 5 })).status, 400);
});

test("lo medido llega a las cifras, sin decir de quién es", opciones, async () => {
  const f = { dias: 7, comuna: "Futrono" }; // nadie más usa esta comuna en las pruebas
  const antes = (await pedir({ dias: 7 })).datos;
  await sql("insert into public.guias (id, titulo, categoria, autor, pasos, estado) values ($1, 'Pan de prueba', 'cocina', 'Eva', array['a','b','c'], 'publicada')", [G]);
  for (const [i, u] of personas.entries()) {
    await sql("insert into public.usuarios (id, nombre, comuna, edad) values ($1, 'Nombre Secreto', 'Futrono', 71)", [u]);
    const v = randomUUID(), s = randomUUID();
    await sql("insert into public.visitas (id, usuario_id, activo_ms, aparato, voz) values ($1, $2, 180000, 'tablet', true)", [v, u]);
    await sql("insert into public.visita_pantallas values ($1, 'guia', 120000), ($1, 'inicio', 60000)", [v]);
    await sql("insert into public.guia_sesiones (id, visita_id, usuario_id, guia_id, activo_ms, pasos_total, paso_max, ayudas, terminada_en) values ($1, $2, $3, $4, 120000, 3, $5, 1, $6)", [s, v, u, G, i < 3 ? 3 : 1, i < 3 ? new Date() : null]);
    await sql("insert into public.guia_pasos values ($1, 1, 60000, 1)", [s]);
    await sql("insert into public.respuestas_aprendizaje (usuario_id, guia_id, momento, valor) values ($1, $2, 'comprension', 100), ($1, $2, 'antes', 2), ($1, $2, 'despues', 4)", [u, G]);
    if (i === 3) {
      const r = await pedir(f);
      assert.equal(r.datos.pocas, true, "con 4 personas no se muestra nada");
      assert.equal(r.datos.ahora, undefined);
    }
  }
  const { status, datos: r } = await pedir(f);
  assert.equal(status, 200);
  assert.deepEqual([r.ejemplo, r.ahora.activas, r.ahora.msPersona, r.ahora.msGuia, r.ahora.terminan, r.ahora.comprension], [false, 6, 180000, 120000, 50, 100]);
  assert.equal(r.ahora.indice, (100 * 40 + 50 * 10) / 50);
  assert.deepEqual(r.aprendizaje.cambio, { n: 6, antes: 2, despues: 4 });
  assert.deepEqual(r.guias.map((g) => [g.titulo, g.abiertas, g.pasos.map((p) => p.dejaron)]), [["Pan de prueba", 6, [3, 0, 0]]]);
  assert.deepEqual(r.porRegion.map((x) => [x.nombre, x.personas]), [["Los Ríos", 6]]);
  assert.equal(r.calor.flat().reduce((a, b) => a + b), 6);
  assert.doesNotMatch(JSON.stringify(r), new RegExp(`Secreto|u-${marca}`));
  assert.equal((await pedir({ dias: 7 })).datos.ahora.activas, antes.ahora.activas + 6);
});

test("plan: quien terminó su convenio y paga por su cuenta es Persona, como en «Mi plan»", opciones, async () => {
  const cuentas = async () => Object.fromEntries((await pedir({ dias: 7 })).datos.porPlan.map((p) => [p.nombre, p.cuentas]));
  const antes = await cuentas(), VIGENTE = `V${marca.toUpperCase()}`, TERMINADO = `T${marca.toUpperCase()}`;
  await sql("insert into public.codigos_acceso (codigo, organizacion, cupos, acceso_hasta) values ($1, 'Vigente', 9, now() + interval '60 days'), ($2, 'Terminado', 9, now() - interval '5 days')", [VIGENTE, TERMINADO]);
  try {
    const poner = (u, codigo, dias) => sql("update public.usuarios set estado_acceso = 'activo', codigo_acceso = $2, acceso_hasta = now() + make_interval(days => $3) where id = $1", [u, codigo, dias]);
    await poner(personas[0], VIGENTE, 60 - 1); // su organización paga
    await poner(personas[1], TERMINADO, 20); // terminó el convenio y paga
    await poner(personas[2], null, 20); // siempre pagó
    const ahora = await cuentas();
    assert.deepEqual([ahora.Convenio - antes.Convenio, ahora.Persona - antes.Persona, ahora.Gratis - antes.Gratis], [1, 2, -3]);
  } finally {
    await sql("update public.usuarios set codigo_acceso = null where id = any($1)", [personas]);
    await sql("delete from public.codigos_acceso where codigo = any($1)", [[VIGENTE, TERMINADO]]);
  }
});

test("llave que solo mira: los indicadores sí; la bandeja, las cuentas y los pagos no", { skip: opciones.skip || (!process.env.INDICADORES_CLAVE && "falta INDICADORES_CLAVE") }, async () => {
  const mira = process.env.INDICADORES_CLAVE;
  assert.equal((await pedir({ dias: 7 }, mira)).status, 200);
  for (const [metodo, ruta] of [["GET", "admin"], ["POST", "admin-accion"], ["POST", "admin-cuentas"], ["POST", "admin-pago"], ["POST", "admin-cuenta"]]) {
    const r = await fetch(`${BASE}/api/${ruta}`, { method: metodo, headers: { "Content-Type": "application/json", Authorization: `Admin ${mira}` }, body: metodo === "POST" ? "{}" : undefined });
    assert.deepEqual([ruta, r.status, (await r.json()).soloIndicadores], [ruta, 403, true]);
  }
  assert.ok((await sql("select 1 from public.auditoria where accion = 'ver los indicadores' and quien like '%(solo mira)' limit 1")).length);
});

test("lo nuevo sale de la base: origen, WhatsApp, pagos, convenios y borrar una cuenta", opciones, async () => {
  const f = { dias: 7, comuna: "Futrono" }, O = `Org ${marca}`, C = `C${marca.toUpperCase()}`;
  const total = (await pedir({ dias: 7 })).datos;
  await sql("insert into public.codigos_acceso (codigo, organizacion, cupos, usados, acceso_hasta) values ($1, $2, 9, 6, now() + interval '60 days')", [C, O]);
  try {
    await sql("update public.visitas set origen = 'redes', campana = 'feria' where usuario_id = any($1)", [personas]);
    for (const u of personas) {
      await sql("insert into public.mensajes_whatsapp (usuario_id, tipo, resultado, ms) values ($1, 'audio', 'guia', 9000)", [u]);
      await sql("insert into public.pagos (usuario_id, monto, medio, periodo_desde, periodo_hasta) values ($1, 9990, 'tarjeta', now() - interval '1 day', now() + interval '29 days')", [u]);
    }
    await sql("update public.usuarios set codigo_acceso = $2 where id = any($1)", [personas, C]);
    const { datos: r } = await pedir(f);
    assert.deepEqual(r.llegada, { origenes: [{ nombre: "redes", visitas: 6, cuentas: 0 }], campanas: [{ nombre: "feria", visitas: 6, cuentas: 0 }] });
    assert.deepEqual([r.ahora.mensajes, r.ahora.wspSirven, r.ahora.wspMs, r.whatsapp.personas], [6, 100, 9000, 6]);
    assert.deepEqual([r.negocio.ingresos, r.negocio.mensual, r.negocio.empezaron, r.negocio.porTarjeta], [6 * 9990, 6 * 9990, 6, 6]);
    assert.deepEqual([r.ahora.diasPersona, r.frecuencia.map((x) => x.personas)], [1, [6, 0, 0, 0]]);
    const { datos: o } = await pedir({ dias: 7, convenio: O });
    assert.deepEqual([o.ahora.activas, o.convenios.map((c) => [c.nombre, c.cupos, c.usados, c.vigente, c.personas])], [6, [[O, 9, 6, true, 6]]]);
    assert.doesNotMatch(JSON.stringify(o), new RegExp(C), "el código para entrar no sale nunca");
    assert.equal((await pedir({ dias: 7 })).datos.negocio.ingresos, total.negocio.ingresos + 6 * 9990);
  } finally {
    await sql("update public.usuarios set codigo_acceso = null where id = any($1)", [personas]);
    await sql("delete from public.codigos_acceso where codigo = $1", [C]);
  }
});

test("queda anotado quién miró, y el ejemplo no toca la base", opciones, async () => {
  assert.ok((await sql("select 1 from public.auditoria where accion = 'ver los indicadores' limit 1")).length);
  const { datos } = await pedir({ ejemplo: true, dias: 90 });
  assert.equal(datos.ejemplo, true);
  assert.ok(datos.ahora.activas > 100 && datos.bienestar.participantes >= 10);
});
