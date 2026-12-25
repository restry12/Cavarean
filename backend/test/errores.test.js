// Errores que le pasan a la gente: /api/error, lo que falla en el servidor, el panel y /salud.
// Lo de arriba corre siempre. Lo de abajo levanta el backend contra una base LOCAL ya migrada:
//   PRUEBA_DATABASE_URL=postgres://postgres@localhost:5432/saberes_prueba node --test test/errores.test.js
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

process.env.DATABASE_URL ||= "postgres://prueba@localhost:1/prueba"; // errores.js importa la conexión (no se conecta)
const { SIN_TEXTO, limpiarMensaje } = await import("../src/errores.js");

test("limpiarMensaje: lo conocido se guarda, porque sirve para arreglarlo", () => {
  for (const [nombre, mensaje] of [
    ["TypeError", "Cannot read properties of undefined (reading 'titulo')"],
    ["TypeError", "undefined is not an object (evaluating 'guia.pasos.length')"],
    ["ReferenceError", "Can't find variable: pintarLista"],
    ["TypeError", "Failed to fetch"],
    ["Error", 'relation "public.errores" does not exist'],
    ["Error", 'duplicate key value violates unique constraint "usuarios_telefono_idx"'],
  ]) assert.equal(limpiarMensaje(nombre, mensaje), `${nombre}: ${mensaje}`);
});

test("limpiarMensaje: lo que dijo la persona nunca queda", () => {
  for (const [mensaje, queda] of [
    [`Unexpected token 'M', "Me llamo Rosa Pérez" is not valid JSON`, "Unexpected token"],
    ['invalid input syntax for type integer: "Rosa Pérez"', "invalid input syntax for type integer"],
    ["Failed to execute 'querySelector' on 'Document': '#Rosa Pérez' is not a valid selector.", "Failed to execute 'querySelector' on 'Document'"],
    ["connect ECONNREFUSED 10.0.0.1:5432", "connect ECONNREFUSED"],
    ["x912345678 is not defined", SIN_TEXTO],
    ["Rosa Pérez, +56 9 1234 5678, código 482193", SIN_TEXTO],
    ["Bearer Zk3x-9aQ", SIN_TEXTO],
    [undefined, SIN_TEXTO],
  ]) assert.equal(limpiarMensaje("Error", mensaje), `Error: ${queda}`);
  assert.equal(limpiarMensaje("Rosa Pérez", "Load failed"), "Error: Load failed");
});

// ---------- Con el backend de verdad y una base local ----------
const BD = process.env.PRUEBA_DATABASE_URL;
const skip = !BD && "falta PRUEBA_DATABASE_URL (una base local migrada)";
const SERVIDOR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src/servidor.js");
const CLAVE = "clave-de-prueba-del-panel-local-123";
const COMMIT = "0123456789abcdef0123456789abcdef01234567";

async function levantar(extra = {}) {
  const puerto = 20000 + Math.floor(Math.random() * 20000);
  const hijo = spawn(process.execPath, [SERVIDOR], {
    cwd: mkdtempSync(path.join(tmpdir(), "saberes-prueba-")), // sin .env con llaves de verdad
    env: {
      PATH: process.env.PATH, DATABASE_URL: BD, PORT: String(puerto), NODE_ENV: "test", ADMIN_CLAVE: CLAVE,
      ZAVUDEV_API_KEY: "", OPENROUTER_API_KEY: "", SABERES_PROXY_KEY: "", ...extra,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let salida = "";
  hijo.stdout.on("data", (d) => { salida += d; });
  hijo.stderr.on("data", (d) => { salida += d; });
  for (let i = 0; i < 100 && !salida.includes("SABERES backend en"); i++) await new Promise((r) => setTimeout(r, 100));
  if (!salida.includes("SABERES backend en")) { hijo.kill(); throw new Error(`El backend no partió:\n${salida}`); }
  const red = `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
  let n = 0;
  return {
    async pedir(metodo, ruta, { body, admin, ip } = {}) {
      const r = await fetch(`http://localhost:${puerto}${ruta}`, {
        method: metodo, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
        headers: { "X-Forwarded-For": ip || `${red}.${++n % 250}`, ...(body !== undefined && { "Content-Type": "application/json" }), ...(admin && { Authorization: `Admin ${CLAVE}` }) },
      });
      return { status: r.status, datos: await r.json() };
    },
    cerrar: () => hijo.kill(),
  };
}

test("con el backend: errores de la gente", { skip }, async (t) => {
  const pg = (await import("pg")).default;
  const bd = new pg.Client({ connectionString: BD });
  await bd.connect();
  const s = await levantar({ RENDER_GIT_COMMIT: COMMIT });
  t.after(async () => { s.cerrar(); await bd.query("delete from public.errores where version = $1", [COMMIT]); await bd.end(); });

  const linea = 1 + Math.floor(Math.random() * 90000); // un lugar nuevo en cada corrida
  const error = (extra = {}) => ({
    tipo: "codigo", nombre: "TypeError", mensaje: "guia.pasos is not iterable", archivo: "app.js", linea,
    pantalla: "ensenar", version: COMMIT, navegador: "Safari en iPhone o iPad", ...extra,
  });
  const avisar = (body, ip) => s.pedir("POST", "/api/error", { body, ip });
  const enPanel = async (donde) => (await s.pedir("GET", "/api/admin", { admin: true })).datos.errores.filter((e) => e.donde === donde);
  const LUGAR = `public/app.js:${linea}`;

  await t.test("/salud dice el commit que corre", async () => {
    assert.deepEqual((await s.pedir("GET", "/salud")).datos, { ok: true, version: COMMIT });
  });

  await t.test("sin sesión: los repetidos suman en una sola fila, con lo último que se vio", async () => {
    assert.deepEqual(await avisar(error()), { status: 200, datos: { ok: true } });
    await avisar(error());
    await avisar(error({ pantalla: "inicio", navegador: "Chrome en Android" }));
    const [e, ...mas] = await enPanel(LUGAR);
    assert.equal(mas.length, 0);
    assert.equal(e.veces, 3);
    assert.equal(e.mensaje, "TypeError: guia.pasos is not iterable");
    assert.deepEqual([e.origen, e.pantalla, e.navegador, e.version], ["pagina", "inicio", "Chrome en Android", COMMIT]);
    assert.ok(new Date(e.ultima_vez) > new Date(e.primera_vez));
  });

  await t.test("resuelto: sale de la lista; si vuelve a pasar, se abre solo", async () => {
    const [{ id }] = await enPanel(LUGAR);
    const resolver = () => s.pedir("POST", "/api/admin-accion", { admin: true, body: { accion: "resolver", id } });
    assert.equal((await resolver()).status, 200);
    assert.equal((await resolver()).status, 404);
    assert.deepEqual(await enPanel(LUGAR), []);
    await avisar(error());
    const [e] = await enPanel(LUGAR);
    assert.equal(e.id, id);
    assert.equal(e.veces, 4);
    assert.ok(e.reabierto_en);
  });

  await t.test("resolver pide la llave del equipo", async () => {
    const [{ id }] = await enPanel(LUGAR);
    assert.equal((await s.pedir("POST", "/api/admin-accion", { body: { accion: "resolver", id } })).status, 401);
  });

  await t.test("aunque la página mande datos de la persona, no llegan a la base", async () => {
    const secretos = ["Rosa", "Pérez", "912345678", "482193", "Zk3x9aQ"];
    const sucio = "Rosa Pérez +56912345678 código 482193 Bearer Zk3x9aQ";
    await avisar({ ...error({ linea: linea + 1 }), mensaje: sucio, nombre: sucio, pantalla: sucio, version: sucio, navegador: sucio, relato: sucio, telefono: sucio });
    await avisar({ ...error(), archivo: `app.js?guia=${sucio}`, mensaje: `Unexpected token 'R', "${sucio}" is not valid JSON`, version: COMMIT });
    await avisar({ tipo: "microfono", codigo: sucio, pantalla: "ensenar", version: COMMIT });
    assert.equal((await avisar({ tipo: "api", ruta: `ensenar?t=${sucio}`, estado: 502 })).status, 400);
    assert.equal((await enPanel(`public/app.js:${linea + 1}`)).length, 1, "el error sí quedó, sin los datos");
    const todo = JSON.stringify((await bd.query("select * from public.errores")).rows);
    for (const x of secretos) assert.ok(!todo.includes(x), `quedó «${x}»`);
    await bd.query("delete from public.errores where donde = $1", [`public/app.js:${linea + 1}`]);
  });

  await t.test("fallas de la API y del micrófono, en palabras simples", async () => {
    await avisar({ tipo: "api", ruta: "ensenar", estado: 502, pantalla: "ordenando", version: COMMIT });
    await avisar({ tipo: "api", ruta: "ensenar", estado: "tiempo", pantalla: "ordenando", version: COMMIT });
    await avisar({ tipo: "microfono", codigo: "not-allowed", pantalla: "ensenar", version: COMMIT });
    const mensajes = (await s.pedir("GET", "/api/admin", { admin: true })).datos.errores.map((e) => e.mensaje);
    for (const m of ["/api/ensenar respondió 502", "/api/ensenar no contestó a tiempo", "Micrófono: la persona no dio permiso"]) assert.ok(mensajes.includes(m), m);
  });

  await t.test("avisos raros o muy grandes: 4xx, sin guardar nada", async () => {
    const cuantos = async () => (await bd.query("select coalesce(sum(veces), 0)::int n from public.errores where version = $1", [COMMIT])).rows[0].n;
    const antes = await cuantos();
    for (const b of [{}, { tipo: "otro" }, { tipo: "api", ruta: "ensenar", estado: "?" }]) assert.equal((await avisar({ ...b, version: COMMIT })).status, 400);
    assert.equal((await avisar([])).status, 400);
    assert.equal((await avisar("{no es json")).status, 400);
    assert.equal((await avisar(error({ mensaje: "x".repeat(3000) }))).status, 413);
    assert.equal(await cuantos(), antes);
  });

  await t.test("avisos inventados: ni en el panel ni en la limpieza tapan los errores de verdad", async () => {
    const { borrarErroresViejos } = await import("../src/errores.js");
    const db = await import("../src/db.js");
    await bd.query(`insert into public.errores (id, origen, mensaje, ultima_vez) values ('e-real', 'servidor', 'de verdad', now() - interval '2 days')
      on conflict (id) do update set ultima_vez = excluded.ultima_vez, resuelto_en = null`);
    await bd.query(`insert into public.errores (id, origen, mensaje) select 'e-falso-' || n, 'pagina', 'inventado ' || n from generate_series(1, 600) n`);
    const enElPanel = async () => (await s.pedir("GET", "/api/admin", { admin: true })).datos.errores.some((e) => e.id === "e-real");
    assert.ok(await enElPanel(), "se ve aunque haya 600 más nuevos");
    await borrarErroresViejos();
    assert.ok(await enElPanel(), "sigue después de la limpieza");
    await bd.query("delete from public.errores where id = 'e-real' or id like 'e-falso-%'");
    await db.pool?.end?.();
  });

  await t.test("límite por IP", async () => {
    const ip = `10.251.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
    const r = [];
    for (let i = 0; i < 61; i++) r.push((await avisar(error(), ip)).status);
    assert.deepEqual([r.filter((x) => x === 200).length, r.at(-1)], [60, 429]);
  });

  await t.test("lo que falla en el servidor también queda, con su archivo y su línea", async () => {
    // Postgres no acepta el carácter nulo: un error de verdad, que ninguna ruta espera
    assert.equal((await s.pedir("POST", "/api/admin-accion", { admin: true, body: { accion: "atender", id: "Rosa\u0000" } })).status, 500);
    const e = (await s.pedir("GET", "/api/admin", { admin: true })).datos.errores.find((x) => x.origen === "servidor" && x.version === COMMIT);
    assert.equal(e?.mensaje, "Error: invalid byte sequence for encoding [22021]");
    assert.match(e.donde, /^backend\/src\/[\w/]+\.js:\d+$/);
    assert.equal(e.pantalla, "POST /api/admin-accion");
  });
});
