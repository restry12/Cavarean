// sintetizarVoz arma bien la petición a ElevenLabs y a OpenRouter (sin llamar a la red)
import assert from "node:assert/strict";
import { test } from "node:test";
import { sintetizarVoz } from "../../supabase/functions/api/ia.js";

test("sintetizarVoz sin ElevenLabs: OpenRouter POST /audio/speech y devuelve los bytes del MP3", async () => {
  const eleven = process.env.ELEVENLABS_API_KEY;
  delete process.env.ELEVENLABS_API_KEY;
  process.env.OPENROUTER_API_KEY = "llave-prueba";
  const original = globalThis.fetch;
  let pedido;
  globalThis.fetch = async (url, op) => { pedido = { url, op }; return new Response(new Uint8Array([0xff, 0xfb, 1, 2]), { headers: { "Content-Type": "audio/mpeg" } }); };
  try {
    const audio = await sintetizarVoz("  Hola,   Rosa.  ");
    assert.deepEqual([...audio], [0xff, 0xfb, 1, 2]);
    assert.equal(pedido.url, "https://openrouter.ai/api/v1/audio/speech");
    assert.equal(pedido.op.headers.Authorization, "Bearer llave-prueba");
    const cuerpo = JSON.parse(pedido.op.body);
    assert.equal(cuerpo.input, "Hola, Rosa.");
    assert.equal(cuerpo.response_format, "mp3");
    assert.ok(cuerpo.model && cuerpo.voice);
    globalThis.fetch = async () => new Response("caído", { status: 502 });
    await assert.rejects(sintetizarVoz("Hola"), /OpenRouter voz 502/);
  } finally {
    globalThis.fetch = original;
    delete process.env.OPENROUTER_API_KEY;
    if (eleven) process.env.ELEVENLABS_API_KEY = eleven;
  }
});

test("sintetizarVoz con ElevenLabs: usa la voz de SABERES y devuelve el MP3", async () => {
  const antes = { ...process.env };
  process.env.ELEVENLABS_API_KEY = "eleven-prueba";
  process.env.ELEVENLABS_VOZ = "VozPrueba123";
  process.env.OPENROUTER_API_KEY = "no-se-usa";
  const original = globalThis.fetch;
  let pedido;
  globalThis.fetch = async (url, op) => { pedido = { url, op }; return new Response(new Uint8Array([0xff, 0xfb, 9]), { headers: { "Content-Type": "audio/mpeg" } }); };
  try {
    const audio = await sintetizarVoz("  Hola,   Rosa.  ");
    assert.deepEqual([...audio], [0xff, 0xfb, 9]);
    assert.match(pedido.url, /^https:\/\/api\.elevenlabs\.io\/v1\/text-to-speech\/VozPrueba123\?output_format=mp3/);
    assert.equal(pedido.op.headers["xi-api-key"], "eleven-prueba");
    const cuerpo = JSON.parse(pedido.op.body);
    assert.equal(cuerpo.text, "Hola, Rosa.");
    assert.ok(cuerpo.model_id);
    globalThis.fetch = async () => new Response("sin créditos", { status: 401 });
    await assert.rejects(sintetizarVoz("Hola"), /ElevenLabs voz 401/);
    // Un 200 sin audio adentro es una falla: si no, se guardaría como si fuera voz
    globalThis.fetch = async () => Response.json({ detail: "mantenimiento" });
    await assert.rejects(sintetizarVoz("Hola"), /no devolvió audio/);
    globalThis.fetch = async () => new Response(new Uint8Array(0), { headers: { "Content-Type": "audio/mpeg" } });
    await assert.rejects(sintetizarVoz("Hola"), /vacío/);
  } finally {
    globalThis.fetch = original;
    for (const k of ["ELEVENLABS_API_KEY", "ELEVENLABS_VOZ", "OPENROUTER_API_KEY"]) {
      if (k in antes) process.env[k] = antes[k]; else delete process.env[k];
    }
  }
});

test("nombreAudio: igual para todos, distinto si cambia el texto, la voz o el secreto", async () => {
  // voz.js importa la conexión a Postgres; no se conecta hasta la primera consulta
  process.env.DATABASE_URL ||= "postgres://prueba@localhost:1/prueba";
  const { nombreAudio } = await import("../src/rutas/voz.js");
  const antes = { ...process.env };
  try {
    Object.assign(process.env, { ELEVENLABS_API_KEY: "x", ELEVENLABS_VOZ: "A", VOZ_SECRETO: "s1" });
    const n = nombreAudio("¿Cómo se llama?");
    assert.match(n, /^voz-[0-9a-f]{40}\.mp3$/);
    assert.equal(nombreAudio("¿Cómo se llama?"), n);
    assert.notEqual(nombreAudio("¿En qué comuna vive?"), n);
    process.env.ELEVENLABS_VOZ = "B";
    assert.notEqual(nombreAudio("¿Cómo se llama?"), n);
    process.env.ELEVENLABS_VOZ = "A"; process.env.VOZ_SECRETO = "s2";
    assert.notEqual(nombreAudio("¿Cómo se llama?"), n);
  } finally {
    for (const k of ["ELEVENLABS_API_KEY", "ELEVENLABS_VOZ", "VOZ_SECRETO"]) {
      if (k in antes) process.env[k] = antes[k]; else delete process.env[k];
    }
  }
});

test("voz: en producción sin secreto no se guardan frases (su nombre se podría adivinar)", async () => {
  const { sinSecretoEnProduccion } = await import("../src/rutas/voz.js");
  assert.equal(sinSecretoEnProduccion({ NODE_ENV: "production" }), true);
  assert.equal(sinSecretoEnProduccion({ NODE_ENV: "production", VOZ_SECRETO: "x" }), false);
  assert.equal(sinSecretoEnProduccion({ NODE_ENV: "production", SUPABASE_SERVICE_ROLE_KEY: "x" }), false);
  assert.equal(sinSecretoEnProduccion({ NODE_ENV: "development" }), false);
});
