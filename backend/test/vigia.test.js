// herramientas/vigia-produccion.mjs contra una producción y un GitHub de mentira (sin red ni base)
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import http from "node:http";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("../../herramientas/vigia-produccion.mjs", import.meta.url));
const [NUEVO, MEDIO, VIEJO, RAMA] = ["a", "b", "c", "d"].map((x) => x.repeat(40));

// main: NUEVO (une RAMA) → MEDIO → VIEJO. minutos: hace cuánto se subió NUEVO; MEDIO y RAMA son de hace días
async function revisar({ minutos = 600, sitio = NUEVO, backend = NUEVO, app = NUEVO, guias = [{ id: "g-1" }], salud = 200 } = {}) {
  const hace = (m) => new Date(Date.now() - m * 60000).toISOString();
  const commit = (sha, m, ...padres) => ({ sha, parents: padres.map((p) => ({ sha: p })), commit: { message: `Cambio ${sha[0]}`, committer: { date: hace(m) } } });
  const rutas = {
    "/salud": () => [salud, { ok: salud === 200, ...(backend && { version: backend }) }],
    "/": () => [200, `<title>SABERES</title>${app}`],
    "/app.js": () => [200, `// ${app}`],
    "/api/guias": () => [200, guias],
    "/api/version": () => (sitio ? [200, { version: sitio }] : [404, { error: "Ruta no encontrada." }]),
    "/repos/restry12/Cavarean/commits": () => [200, [commit(NUEVO, minutos, MEDIO, RAMA), commit(RAMA, 5000, VIEJO), commit(MEDIO, 6000, VIEJO), commit(VIEJO, 9000)]],
  };
  for (const s of [NUEVO, MEDIO, VIEJO]) {
    rutas[`/restry12/Cavarean/${s}/public/app.js`] = () => [200, `// ${s}`];
    rutas[`/restry12/Cavarean/${s}/public/index.html`] = () => [200, `<title>SABERES</title>${s}`];
  }
  const servidor = http.createServer((req, res) => {
    const ruta = req.url.split("?")[0], [estado, cuerpo] = Object.hasOwn(rutas, ruta) ? rutas[ruta]() : [404, ""];
    res.writeHead(estado).end(typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo));
  });
  await new Promise((r) => servidor.listen(0, r));
  const base = `http://localhost:${servidor.address().port}`;
  const env = { PATH: process.env.PATH, SITIO: base, BACKEND: base, GITHUB_API: base, GITHUB_RAW: base, ESPERA_MS: "10" };
  const r = await new Promise((ok) => execFile(process.execPath, [SCRIPT], { env }, (e, out, err) => ok({ codigo: e?.code ?? 0, texto: out + err })));
  servidor.close();
  return r;
}
const espera = async (caso, codigo, ...textos) => {
  const r = await revisar(caso);
  assert.equal(r.codigo, codigo, r.texto);
  for (const t of textos) assert.match(r.texto, t);
};

test("vigía: todo al día → sale bien", () => espera({}, 0, /Producción está al día/));

test("vigía: ninguno dice su versión y la página es vieja (lo que pasó en diciembre)", () =>
  espera({ sitio: null, backend: null, app: VIEJO }, 1, /La página no dice qué versión corre.*distinto al de main/, /la página corre ccccccc .*faltan 2 cambios/, /El backend no dice qué versión corre/));

test("vigía: la página no dice su versión, pero es igual a main", () => espera({ sitio: null }, 0, /igual al de main/));

test("vigía: uno se quedó atrás", async () => {
  await espera({ sitio: MEDIO }, 1, /✗ La página corre bbbbbbb .*falta 1 cambio/);
  await espera({ backend: VIEJO }, 1, /✗ El backend corre ccccccc .*faltan 2 cambios/);
  await espera({ backend: "e".repeat(40) }, 1, /✗ El backend corre eeeeeee, que no está/);
});

test("vigía: recién subido hay plazo para publicar, pero no para lo que ya estaba atrasado", async () => {
  await espera({ minutos: 5, sitio: MEDIO, backend: MEDIO }, 0, /puede estar publicándose/);
  await espera({ minutos: 5, sitio: NUEVO, backend: VIEJO }, 1, /✗ El backend corre ccccccc/);
});

test("vigía: caído o sin guías", async () => {
  await espera({ salud: 503 }, 1, /✗ El backend respondió con error 503/);
  await espera({ guias: [] }, 1, /✗ La lista de guías llegó vacía/);
});
