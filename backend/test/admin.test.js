// Llave del panel del equipo (sin red ni base)
import assert from "node:assert/strict";
import { test } from "node:test";
process.env.DATABASE_URL ||= "postgres://prueba@localhost:1/prueba"; // admin.js importa la conexión (no se conecta)
const { llaveAdminValida, llavesDeIndicadores, quienMira, soloEquipo } = await import("../src/rutas/admin.js");

const CLAVE = "una-llave-larga-del-equipo-123";

test("panel: acepta solo la llave exacta con el esquema Admin", () => {
  assert.equal(llaveAdminValida(`Admin ${CLAVE}`, CLAVE), true);
  assert.equal(llaveAdminValida(`admin ${CLAVE}`, CLAVE), true);
  assert.equal(llaveAdminValida(`Admin ${CLAVE}x`, CLAVE), false);
  assert.equal(llaveAdminValida(`Bearer ${CLAVE}`, CLAVE), false);
  assert.equal(llaveAdminValida(CLAVE, CLAVE), false);
  assert.equal(llaveAdminValida("", CLAVE), false);
  assert.equal(llaveAdminValida(undefined, CLAVE), false);
});

test("panel: apagado sin llave o con una llave corta", () => {
  assert.equal(llaveAdminValida("Admin ", ""), false);
  assert.equal(llaveAdminValida("Admin corta", "corta"), false);
  assert.equal(llaveAdminValida(`Admin ${CLAVE}`, undefined), false);
});

test("llave que solo mira: ve los indicadores y nada más", async (t) => {
  const antes = { ...process.env };
  t.after(() => { process.env = antes; });
  assert.deepEqual(llavesDeIndicadores({ INDICADORES_CLAVES: `muni:${CLAVE},corta:abc,sinnombre` }), [{ quien: "muni", clave: CLAVE }]);
  assert.equal(llaveAdminValida(`Admin ${CLAVE}`, undefined), false, "no es una llave del equipo");
  assert.equal(typeof soloEquipo, "function");
  assert.notEqual(soloEquipo, quienMira);
});
