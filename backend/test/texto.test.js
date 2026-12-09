// aUsted: lo que la persona dijo de sí misma, dicho por SABERES en «usted» (sin red ni base)
import assert from "node:assert/strict";
import { test } from "node:test";

process.env.DATABASE_URL ||= "postgres://prueba@localhost:1/prueba"; // util.js importa la conexión (no se conecta)
const { aUsted } = await import("../src/util.js");

test("aUsted: pasa la primera persona a «usted»", () => {
  assert.equal(aUsted("tener mi propio restaurante"), "tener su propio restaurante");
  assert.equal(aUsted("Mi sueño era viajar con mis nietos"), "Su sueño era viajar con sus nietos");
  assert.equal(aUsted("dedicarme a pintar"), "dedicarse a pintar");
  assert.equal(aUsted("irme al sur conmigo misma"), "irse al sur consigo misma");
  assert.equal(aUsted("una casa para mí"), "una casa para usted");
  assert.equal(aUsted("jubilándome tranquila"), "jubilándose tranquila");
});

test("aUsted: no toca lo que no es primera persona", () => {
  assert.equal(aUsted("ser profesora"), "ser profesora");
  assert.equal(aUsted("que mi hija duerme tranquila"), "que su hija duerme tranquila");
  assert.equal(aUsted("una vida firme y un uniforme enorme"), "una vida firme y un uniforme enorme");
  assert.equal(aUsted("cantar en el coro de Mitilene"), "cantar en el coro de Mitilene");
  // «me» suelto quedaría mal con una regla simple («que la/lo vieran»): se deja igual
  assert.equal(aUsted("que me vieran bailar"), "que me vieran bailar");
});
