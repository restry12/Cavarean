// Muchas personas con el mismo primer nombre: cada una entra a SU cuenta, y nadie queda afuera.
// Levanta el backend contra una base LOCAL ya migrada (igual que codigo.test.js):
//   PRUEBA_DATABASE_URL=postgres://postgres@localhost:5432/saberes_prueba node --test test/mismo-nombre.test.js
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const BD = process.env.PRUEBA_DATABASE_URL;
const skip = !BD && "falta PRUEBA_DATABASE_URL (una base local migrada)";
const SERVIDOR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src/servidor.js");

process.env.DATABASE_URL ||= "postgres://prueba@localhost:1/prueba"; // util.js importa la conexión (no se conecta)
const { hashClave, norm } = await import("../src/util.js");

async function levantar() {
  const puerto = 4400 + Math.floor(Math.random() * 20);
  const hijo = spawn(process.execPath, [SERVIDOR], {
    cwd: mkdtempSync(path.join(tmpdir(), "saberes-prueba-")), // sin ningún .env con llaves de verdad
    env: {
      PATH: process.env.PATH, DATABASE_URL: BD, PORT: String(puerto), NODE_ENV: "test", ACCESO_LIBRE: "1",
      ZAVUDEV_API_KEY: "", SABERES_PROXY_KEY: "", OPENROUTER_API_KEY: "",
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
    async api(ruta, body, token) {
      const headers = { "Content-Type": "application/json", "X-Forwarded-For": `${red}.${++ip % 250}` };
      if (token) headers.Authorization = `Bearer ${token}`;
      const r = await fetch(`http://localhost:${puerto}/api/${ruta}`, { method: "POST", headers, body: JSON.stringify(body) });
      return { status: r.status, datos: await r.json() };
    },
    cerrar: () => hijo.kill(),
  };
}

// Un primer nombre distinto en cada prueba, para no mezclarse con otras ni con corridas anteriores
const azar = (n) => Array.from({ length: n }, () => "abcdefghij"[Math.floor(Math.random() * 10)]).join("");
const nombreNuevo = () => `Tomas${azar(8)}`;
const NO_ENCONTRE = "No encontré una cuenta con ese nombre y esa palabra clave.";

test("muchas personas con el mismo primer nombre", { skip }, async (t) => {
  const pg = (await import("pg")).default;
  const bd = new pg.Client({ connectionString: BD });
  await bd.connect();
  const s = await levantar();
  t.after(async () => { s.cerrar(); await bd.end(); });

  const deRelleno = await hashClave("relleno");
  // `dias`: hace cuántos días creó su cuenta. Devuelve el id
  async function cuenta(nombre, clave, dias = 0) {
    const r = await bd.query(
      `insert into public.usuarios (nombre, nombre_busqueda, clave_hash, creado_en)
       values ($1, $2, $3, now() - make_interval(days => $4)) returning id`,
      [nombre, norm(nombre), clave === "relleno" ? deRelleno : await hashClave(clave), dias]);
    return r.rows[0].id;
  }
  const tocayas = async (nombre, cuantas) => { for (let i = 0; i < cuantas; i++) await cuenta(`${nombre} Soto${azar(6)}`, "relleno"); };
  const entrar = (nombre, clave) => s.api("entrar", { nombre, clave });
  const registrar = (nombre, clave) => s.api("registro", { respuestas: { nombre, clave, telefono: "ninguno" } });

  await t.test("la cuenta más antigua entra con su nombre completo aunque después llegaran 30 más", async () => {
    const N = nombreNuevo();
    const id = await cuenta(`${N} Rojas`, "clavel", 90);
    await tocayas(N, 30);
    const r = await entrar(`${N} Rojas`, "es Clavel");
    assert.equal(r.status, 200, JSON.stringify(r.datos));
    assert.equal(r.datos.id, id);
  });

  await t.test("quien se registró solo con su primer nombre entra igual, diga o no su apellido", async () => {
    const N = nombreNuevo();
    const id = await cuenta(N, "copihue", 90);
    await tocayas(N, 30);
    assert.equal((await entrar(N, "copihue")).datos.id, id);
    assert.equal((await entrar(`${N} Pérez`, "copihue")).datos.id, id);
  });

  await t.test("con el apellido escrito un poco distinto también entra", async () => {
    const N = nombreNuevo();
    const id = await cuenta(`${N} González`, "boldo", 90);
    await tocayas(N, 30);
    assert.equal((await entrar(`${N} Gonzales`, "boldo")).datos.id, id);
  });

  await t.test("son pocas: basta el primer nombre", async () => {
    const N = nombreNuevo();
    const id = await cuenta(`${N} Rojas`, "canelo", 90);
    await tocayas(N, 7);
    assert.equal((await entrar(N, "canelo")).datos.id, id);
  });

  await t.test("son muchas: con solo el primer nombre se le piden los apellidos, sin decir si ese nombre existe", async () => {
    const N = nombreNuevo();
    await cuenta(`${N} Rojas`, "quillay", 90);
    await tocayas(N, 30);
    const comun = await entrar(N, "quillay");
    assert.deepEqual(comun, { status: 404, datos: { error: `${NO_ENCONTRE} Pruebe con su nombre y sus apellidos.` } });
    assert.deepEqual(await entrar(nombreNuevo(), "quillay"), comun, "un nombre que nadie tiene recibe la misma respuesta");
  });

  await t.test("mismo nombre y misma palabra que una cuenta antigua: el registro pide otra palabra", async () => {
    const N = nombreNuevo();
    await cuenta(`${N} Rojas`, "peumo", 90);
    await cuenta(N, "arrayan", 90);
    await tocayas(N, 30);
    for (const clave of ["peumo", "arrayan"]) {
      const r = await registrar(`${N} Rojas`, clave);
      assert.equal(r.status, 400, clave);
      assert.equal(r.datos.campo, "clave");
    }
    const nueva = await registrar(`${N} Rojas`, "lenga");
    assert.equal(nueva.status, 200, JSON.stringify(nueva.datos));
    assert.equal((await entrar(`${N} Rojas`, "lenga")).datos.id, nueva.datos.id);
  });

  await t.test("son muchas: quien se registra solo con su primer nombre tiene que decir también su apellido", async () => {
    const N = nombreNuevo();
    await tocayas(N, 30);
    const solo = await registrar(N, "maiten");
    assert.equal(solo.status, 400);
    assert.equal(solo.datos.campo, "nombre");
    assert.match(solo.datos.error, /apellido/);
    assert.equal((await registrar(`${N} Vera`, "maiten")).status, 200);
  });

  await t.test("30 personas con el mismo nombre y apellido: con los dos apellidos se puede registrar y entrar", async () => {
    const N = nombreNuevo();
    const antigua = await cuenta(`${N} Soto`, "notro", 90);
    for (let i = 0; i < 30; i++) await cuenta(`${N} Soto`, "relleno");
    assert.equal((await entrar(`${N} Soto`, "notro")).datos.id, antigua);
    assert.equal((await registrar(`${N} Soto`, "tepa")).datos.campo, "nombre");
    const nueva = await registrar(`${N} Soto Vera`, "tepa");
    assert.equal(nueva.status, 200, JSON.stringify(nueva.datos));
    assert.equal((await entrar(`${N} Soto Vera`, "tepa")).datos.id, nueva.datos.id);
  });

  await t.test("dos personas con la misma palabra: el primer nombre no abre la cuenta de ninguna, el completo abre la suya", async () => {
    const N = nombreNuevo();
    const rojas = await cuenta(`${N} Rojas`, "ulmo", 90);
    const vera = await cuenta(`${N} Vera`, "ulmo", 10);
    assert.equal((await entrar(N, "ulmo")).status, 404);
    assert.equal((await entrar(`${N} Rojas`, "ulmo")).datos.id, rojas);
    assert.equal((await entrar(`${N} Vera`, "ulmo")).datos.id, vera);
  });

  await t.test("dos personas con la misma palabra: decir los dos apellidos no abre la cuenta de la otra", async () => {
    const N = nombreNuevo();
    const munoz = await cuenta(`${N} Muñoz`, "sol", 90);
    await tocayas(N, 9);
    const soto = await cuenta(`${N} Soto`, "sol", 1);
    for (const nombre of [`${N} Muñoz Soto`, `${N} Soto Muñoz`]) assert.equal((await entrar(nombre, "sol")).status, 404, nombre);
    assert.equal((await entrar(`${N} Muñoz`, "sol")).datos.id, munoz);
    assert.equal((await entrar(`${N} Soto`, "sol")).datos.id, soto);
  });

  await t.test("son muchas: con un apellido que no se parece no se entra a la cuenta de otra persona", async () => {
    const N = nombreNuevo();
    for (let i = 0; i < 9; i++) await cuenta(`${N} Soto${azar(14)}`, "relleno");
    await cuenta(`${N} Vera`, "sol", 1);
    assert.equal((await entrar(`${N} Fuentes`, "sol")).status, 404);
  });

  await t.test("un taller donde todas dicen solo su primer nombre no bloquea a las demás", async () => {
    const N = nombreNuevo();
    const id = await cuenta(`${N} Rojas`, "litre", 90);
    await tocayas(N, 11);
    for (let i = 0; i < 24; i++) assert.equal((await entrar(N, "litre")).status, 404);
    assert.equal((await entrar(`${N} Rojas`, "litre")).datos.id, id);
  });

  await t.test("adivinar la palabra de alguien con su nombre completo sí se bloquea", async () => {
    const N = nombreNuevo();
    await cuenta(`${N} Rojas`, "maqui", 90);
    await tocayas(N, 11);
    const r = [];
    for (let i = 0; i < 21; i++) r.push((await entrar(`${N} Rojas`, `mala${azar(4)}`)).status);
    assert.deepEqual([r[0], r.at(-1)], [404, 429]);
  });

  await t.test("cambiar la palabra clave: tampoco puede ser la de otra persona con su nombre, por antigua que sea", async () => {
    const N = nombreNuevo();
    await cuenta(`${N} Rojas`, "tineo", 90);
    await cuenta(`${N} Rojas`, "luma", 80);
    await tocayas(N, 30);
    const { token } = (await entrar(`${N} Rojas`, "luma")).datos;
    assert.ok(token);
    const repetida = await s.api("cambiar-clave", { clave: "tineo" }, token);
    assert.equal(repetida.status, 400);
    assert.equal(repetida.datos.campo, "clave");
    assert.equal((await s.api("cambiar-clave", { clave: "luma" }, token)).status, 200, "la suya no cuenta como repetida");
  });
});
