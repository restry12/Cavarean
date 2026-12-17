// enSilencio: un audio sin voz no se le manda a la IA, porque puede inventar un relato (sin red ni base)
import assert from "node:assert/strict";
import { test } from "node:test";
import { enSilencio } from "../src/cursos.js";

test("enSilencio: reconoce el silencio y deja pasar una voz bajita", () => {
  assert.equal(enSilencio("[Parsed_volumedetect_0] max_volume: -91.0 dB"), true);
  assert.equal(enSilencio("[Parsed_volumedetect_0] max_volume: -inf dB"), true);
  assert.equal(enSilencio("[Parsed_volumedetect_0] max_volume: -32.4 dB"), false);
  assert.equal(enSilencio("[Parsed_volumedetect_0] max_volume: 0.0 dB"), false);
});

test("enSilencio: si ffmpeg no informa el volumen, el audio sigue su camino", () => {
  assert.equal(enSilencio(""), false);
  assert.equal(enSilencio(undefined), false);
});
