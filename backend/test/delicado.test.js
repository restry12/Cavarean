// En temas delicados la guía no lleva explicaciones agregadas por la IA, aunque la IA diga "bajo" (sin red)
import assert from "node:assert/strict";
import { test } from "node:test";
import { estructurarGuia } from "../../supabase/functions/api/guias.js";

test("estructurarGuia: las ayudas de la IA quedan solo en temas sin riesgo", async () => {
  const original = globalThis.fetch, llave = process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY = "llave-prueba";
  const guia = { titulo: "Guía", categoria: "hogar", materiales: [], riesgo: "bajo", pasos: [{ texto: "Haga esto", ayuda: "Algo agregado" }] };
  globalThis.fetch = async () => Response.json({ choices: [{ message: { content: JSON.stringify(guia) } }] });
  try {
    const gas = await estructurarGuia({ texto: "para cambiar el balón de gas", autor: "Rosa" });
    assert.equal(gas.estado, "en revisión");
    assert.deepEqual(gas.ayudas, ["Haga esto"]);
    const boton = await estructurarGuia({ texto: "para pegar un botón", autor: "Rosa" });
    assert.equal(boton.estado, "publicada");
    assert.deepEqual(boton.ayudas, ["Algo agregado"]);
  } finally {
    globalThis.fetch = original;
    if (llave === undefined) delete process.env.OPENROUTER_API_KEY; else process.env.OPENROUTER_API_KEY = llave;
  }
});
