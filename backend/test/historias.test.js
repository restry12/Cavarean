// Historias: lo que se puede probar sin red ni base de datos
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { textoMeGusta } from "../../supabase/functions/api/avisos.js";
import { presentarHistoria, transcribirAudio } from "../../supabase/functions/api/ia.js";
import { duracion } from "../src/cursos.js";

const original = globalThis.fetch;
process.env.OPENROUTER_API_KEY = "falsa";
afterEach(() => { globalThis.fetch = original; delete process.env.ELEVENLABS_API_KEY; });
const responder = (r) => { globalThis.fetch = async () => Response.json({ choices: [{ message: { content: JSON.stringify(r) } }] }); };

test("una historia larga se transcribe entera: lo que no se lee no se puede revisar", async () => {
  process.env.ELEVENLABS_API_KEY = "falsa";
  const largo = "Y seguimos caminando por el cerro. ".repeat(300) + "Este es el final.";
  globalThis.fetch = async () => Response.json({ text: largo, words: [] });
  assert.ok((await transcribirAudio("eA==", { max: 16000 })).endsWith("Este es el final."));
  assert.equal((await transcribirAudio("eA==")).length, 6000); // las guías siguen igual
});

test("presentarHistoria: título limpio; sin números ni contactos inventados", async () => {
  const relato = "Cuando tenía veinte años perdimos el tren con mis amigos.";
  responder({ titulo: "«Perdimos el tren.»", resumen: "Un viaje de amigos a los 20 años." });
  assert.deepEqual(await presentarHistoria(relato), { titulo: "Perdimos el tren", resumen: "Un viaje de amigos a los 20 años." });
  responder({ titulo: "Perdimos el tren", resumen: "Pasó en 1962." });
  assert.equal((await presentarHistoria(relato)).resumen, "");
  responder({ titulo: "Llame al 912345678", resumen: "" });
  await assert.rejects(presentarHistoria(relato));
});

test("presentarHistoria: probar el micrófono o un recado no es una historia", async () => {
  responder({ titulo: "Probando", resumen: "Alguien prueba.", cuenta_algo: false });
  assert.equal((await presentarHistoria("Uno, dos, tres, probando.")).vacia, true);
});

test("duracion: la última marca de ffmpeg", () => {
  assert.equal(duracion("time=00:00:10.00 x\rsize= time=00:09:58.40 bitrate"), 598);
  assert.equal(duracion("nada"), 0);
});

test("textoMeGusta: con y sin nombre", () => {
  assert.match(textoMeGusta({ autor: "Rosa Díaz", titulo: "La yegua", quien: "Tomás", total: 1 }), /^¡Hola, Rosa! 💌 A Tomás le gustó su historia «La yegua»/);
  assert.match(textoMeGusta({ autor: "Rosa", titulo: "La yegua", total: 1 }), /A alguien le gustó/);
  assert.match(textoMeGusta({ autor: "Rosa", titulo: "La yegua", total: 10 }), /A 10 personas ya les gustó/);
});
