// sintetizarVoz arma bien la petición a OpenRouter (sin llamar a la red)
import assert from "node:assert/strict";
import { test } from "node:test";
import { sintetizarVoz } from "../../supabase/functions/api/ia.js";

test("sintetizarVoz: POST /audio/speech y devuelve los bytes del MP3", async () => {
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
  }
});
