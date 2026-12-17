// Agente clasificador (WhatsApp), con la IA simulada
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { clasificar } from "../../supabase/functions/api/agentes.js";

const original = globalThis.fetch;
process.env.OPENROUTER_API_KEY = "falsa";
afterEach(() => { globalThis.fetch = original; });
const responder = (...rs) => { let i = 0; globalThis.fetch = async () => {
  const r = rs[Math.min(i++, rs.length - 1)];
  return r ? Response.json({ choices: [{ message: { content: JSON.stringify(r) } }] }) : new Response("", { status: 500 });
}; };

test("clasificar: usa lo escrito como título solo si sirve", async () => {
  responder({ tipo: "historia", es_titulo: true });
  assert.deepEqual(await clasificar({ texto: "Perdimos el tren", escrito: "La noche del tren" }), { tipo: "historia", titulo: "La noche del tren" });
  responder({ tipo: "guia", es_titulo: false });
  assert.deepEqual(await clasificar({ texto: "Amase la harina", escrito: "hola" }), { tipo: "guia", titulo: "" });
});

test("clasificar: si un modelo falla o responde cualquier cosa, opina el suplente", async () => {
  responder({ tipo: "receta" }, { tipo: "historia" });
  assert.equal((await clasificar({ texto: "x" })).tipo, "historia");
});

test("clasificar: sin IA es guía, que queda esperando a una persona", async () => {
  responder(null);
  assert.deepEqual(await clasificar({ texto: "x", escrito: "Pan" }), { tipo: "guia", titulo: "" });
});
