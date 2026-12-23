// transcribirAudio: solo vale lo que dos escuchas oyen igual (sin llamar a la red)
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { PALABRAS_CHILENAS, alUsarIA, parecido, sintetizarVoz, transcribirAudio } from "../../supabase/functions/api/ia.js";

const original = globalThis.fetch;
const llave = process.env.OPENROUTER_API_KEY, eleven = process.env.ELEVENLABS_API_KEY;
let pedidos;
// Cada respuesta: un texto, o null si esa llamada falla
function responder(...respuestas) {
  pedidos = 0;
  globalThis.fetch = async () => {
    const t = respuestas[pedidos++];
    return t === null ? new Response("", { status: 500 }) : Response.json({ choices: [{ message: { content: t } }] });
  };
}
beforeEach(() => { process.env.OPENROUTER_API_KEY = "llave-prueba"; delete process.env.ELEVENLABS_API_KEY; });
afterEach(() => {
  globalThis.fetch = original;
  if (llave === undefined) delete process.env.OPENROUTER_API_KEY; else process.env.OPENROUTER_API_KEY = llave;
  if (eleven === undefined) delete process.env.ELEVENLABS_API_KEY; else process.env.ELEVENLABS_API_KEY = eleven;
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

// ---------- Scribe (ElevenLabs) primero, Gemini de respaldo ----------
const palabra = (text, p) => ({ text, type: "word", logprob: Math.log(p) });
function conScribe(scribe, gemini = "Amase bien la masa") {
  process.env.ELEVENLABS_API_KEY = "eleven-prueba";
  const vistos = [];
  globalThis.fetch = async (url, op) => {
    const esScribe = String(url).includes("elevenlabs");
    vistos.push({ quien: esScribe ? "scribe" : "gemini", op });
    if (esScribe) return scribe();
    return gemini === null ? new Response("", { status: 500 }) : Response.json({ choices: [{ message: { content: gemini } }] });
  };
  return vistos;
}

test("Scribe: una sola escucha, en español y con las palabras chilenas", async () => {
  const vistos = conScribe(() => Response.json({ text: " Junte los  digüeñes. ", words: [palabra("Junte", 0.99), palabra("digüeñes", 0.95)] }));
  assert.equal(await transcribirAudio(btoa("audio")), "Junte los digüeñes.");
  assert.deepEqual(vistos.map((v) => v.quien), ["scribe"]);
  const f = vistos[0].op.body;
  assert.equal(vistos[0].op.headers["xi-api-key"], "eleven-prueba");
  assert.equal(f.get("model_id"), "scribe_v3");
  assert.equal(f.get("language_code"), "es");
  assert.equal(await f.get("file").text(), "audio");
  assert.ok(f.getAll("keyterms").includes("gásfiter"));
});

test("Scribe: si no hay voz devuelve nada, sin preguntarle a Gemini", async () => {
  const vistos = conScribe(() => Response.json({ text: "", words: [] }));
  assert.equal(await transcribirAudio("eA=="), "");
  assert.equal(vistos.length, 1);
});

test("Scribe: un «Sí.» suelto en una pieza vacía no es un relato", async () => {
  const vistos = conScribe(() => Response.json({ text: "Sí.", words: [palabra("Sí.", 0.57)] }));
  assert.equal(await transcribirAudio("eA=="), "");
  assert.equal(vistos.length, 1);
});

test("Scribe caído, sin créditos o con una respuesta rara: transcribe Gemini", async () => {
  for (const mala of [() => new Response("sin créditos", { status: 401 }), () => new Response("", { status: 500 }), () => Response.json({ hola: 1 }), () => { throw new Error("sin red"); }]) {
    const vistos = conScribe(mala);
    assert.equal(await transcribirAudio("eA=="), "Amase bien la masa");
    assert.deepEqual(vistos.map((v) => v.quien), ["scribe", "gemini", "gemini"]);
  }
});

test("queda anotado cuánto se usan la transcripción y la voz, sin lo que se dijo y sin costo inventado", async () => {
  const usos = [];
  alUsarIA((u) => usos.push(u));
  try {
    conScribe(() => Response.json({ text: "Junte los digüeñes.", words: [{ ...palabra("Junte", 0.99), end: 1.2 }, { ...palabra("digüeñes", 0.95), end: 4.6 }] }));
    await transcribirAudio("eA==");
    conScribe(() => new Response("sin créditos", { status: 401 }));
    await assert.rejects(sintetizarVoz("Hola"));
    globalThis.fetch = async () => new Response(new Uint8Array([0xff, 0xfb, 9]), { headers: { "Content-Type": "audio/mpeg" } });
    await sintetizarVoz("Hola, Rosa.");
    assert.deepEqual(usos.map((u) => [u.servicio, u.unidades, u.ok]), [["transcripcion", 4.6, true], ["voz", undefined, false], ["voz", 11, true]]);
    assert.ok(usos.every((u) => u.costo === undefined && u.ms >= 0));
    assert.doesNotMatch(JSON.stringify(usos), /Junte|Rosa/);
  } finally { alUsarIA(null); }
});

test("Scribe inseguro: decide Gemini", async () => {
  conScribe(() => Response.json({ text: "algo raro se oye", words: [palabra("algo", 0.7), palabra("raro", 0.6), palabra("se", 0.7), palabra("oye", 0.6)] }));
  assert.equal(await transcribirAudio("eA=="), "Amase bien la masa");
});

test("Scribe y Gemini caídos: lanza error, para avisar que la falla es nuestra y no de la grabación", async () => {
  conScribe(() => new Response("", { status: 500 }), null);
  await assert.rejects(transcribirAudio("eA=="));
});

test("palabras chilenas: dentro de los límites de ElevenLabs", () => {
  assert.ok(PALABRAS_CHILENAS.length <= 100); // con más se cobra un mínimo por audio
  assert.equal(new Set(PALABRAS_CHILENAS).size, PALABRAS_CHILENAS.length);
  for (const p of PALABRAS_CHILENAS) assert.ok(p && p.length <= 50 && p.split(" ").length <= 5 && !/[<>{}[\]\\\n]/.test(p), p);
});
