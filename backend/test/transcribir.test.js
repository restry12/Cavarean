// transcribirAudio: solo vale lo que dos escuchas oyen igual (sin llamar a la red)
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { parecido, transcribirAudio } from "../../supabase/functions/api/ia.js";

const original = globalThis.fetch;
const llave = process.env.OPENROUTER_API_KEY;
let pedidos;
// Cada respuesta: un texto, o null si esa llamada falla
function responder(...respuestas) {
  pedidos = 0;
  globalThis.fetch = async () => {
    const t = respuestas[pedidos++];
    return t === null ? new Response("", { status: 500 }) : Response.json({ choices: [{ message: { content: t } }] });
  };
}
beforeEach(() => { process.env.OPENROUTER_API_KEY = "llave-prueba"; });
afterEach(() => {
  globalThis.fetch = original;
  if (llave === undefined) delete process.env.OPENROUTER_API_KEY; else process.env.OPENROUTER_API_KEY = llave;
});

test("transcribirAudio: si las dos escuchas coinciden, no pide una tercera", async () => {
  responder("Primero cuece el zapallo y lo muele.", "Primero, cuece el zapallo y lo muele");
  assert.equal(await transcribirAudio("x"), "Primero cuece el zapallo y lo muele.");
  assert.equal(pedidos, 2);
});

test("transcribirAudio: relatos inventados (distintos cada vez) quedan en nada", async () => {
  responder("A la venta, un auto modelo", "Hola, soy Cristian.", "Me dijeron que podía mandar un mensaje");
  assert.equal(await transcribirAudio("x"), "");
  responder("[NADA]", "[NADA]");
  assert.equal(await transcribirAudio("x"), "");
});

test("transcribirAudio: la tercera desempata si una falló o salió mal", async () => {
  responder(null, "Amase bien la masa", "Amase bien la masa");
  assert.equal(await transcribirAudio("x"), "Amase bien la masa");
  responder("[NADA]", "Amase bien la masa", "Amase bien la masa");
  assert.equal(await transcribirAudio("x"), "Amase bien la masa");
});

test("transcribirAudio: una escucha con palabras de más no pasa, aunque llegue primero", async () => {
  const bien = "Primero cuece el zapallo y lo muele bien molido";
  responder(`${bien} 00 01 00 05 00 09 00 12`, bien, bien);
  assert.equal(await transcribirAudio("x"), bien);
  assert.equal(pedidos, 3);
});

test("transcribirAudio: el razonamiento del modelo no entra en el texto", async () => {
  const colado = 'The user wants a transcription.\n0:00 "Amase bien la masa"\n<texto>Amase bien la masa</texto>';
  responder(colado, colado);
  assert.equal(await transcribirAudio("x"), "Amase bien la masa");
  responder("<texto>[NADA]</texto>", "<texto>[NADA]</texto>");
  assert.equal(await transcribirAudio("x"), "");
});

test("transcribirAudio: si la IA está caída lanza error, no devuelve texto", async () => {
  responder(null, null);
  await assert.rejects(transcribirAudio("x"));
});

test("parecido: ignora tildes, mayúsculas y puntuación", () => {
  assert.equal(parecido("Cañería, rápido.", "caneria rapido"), 1);
  assert.equal(parecido("pan amasado", "cambiar una goma"), 0);
});
