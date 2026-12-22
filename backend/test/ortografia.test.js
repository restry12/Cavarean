// Ortografía de lo que se guarda en el perfil: tildes, mayúsculas y comunas oficiales
import assert from "node:assert/strict";
import { test } from "node:test";
import { comunaOficial, nombrePropio, textoLimpio } from "../src/ortografia.js";

test("nombres: mayúscula en cada palabra y sus tildes", () => {
  assert.equal(nombrePropio("maria jose gonzalez"), "María José González");
  assert.equal(nombrePropio("JUAN PEREZ"), "Juan Pérez");
  assert.equal(nombrePropio("valeria nuñez de la fuente"), "Valeria Núñez de la Fuente");
  assert.equal(nombrePropio("Camilo Lenis"), "Camilo Lenis");
});

test("comunas: siempre el nombre oficial", () => {
  assert.equal(comunaOficial("Maipu"), "Maipú");
  assert.equal(comunaOficial("nunoa"), "Ñuñoa");
  assert.equal(comunaOficial("viña"), "Viña del Mar");
  assert.equal(comunaOficial("la comuna de puente alto"), "Puente Alto");
  assert.equal(comunaOficial(""), "");
});

test("textos: mayúscula solo al comienzo, tildes que faltan, sin mayúsculas raras", () => {
  assert.equal(textoLimpio("CocinA"), "Cocina");
  assert.equal(textoLimpio("REPOSTERIA Y PANADERIA"), "Repostería y panadería");
  assert.equal(textoLimpio("jardin y huerto en Chiloé"), "Jardín y huerto en Chiloé");
  assert.equal(textoLimpio("computacion basica"), "Computación básica");
  assert.equal(textoLimpio("la materia gris"), "La materia gris");
  assert.equal(textoLimpio("tejer"), "Tejer");
});
