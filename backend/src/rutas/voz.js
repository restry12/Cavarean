// SABERES · POST /api/voz (opcional): { texto } → audio/mpeg
// Solo se usa con ?voz=ia. Cualquier error responde JSON y la página vuelve a la voz del navegador.
import { createHash } from "node:crypto";
import { MAX_CARACTERES_VOZ, hayVoz, sintetizarVoz } from "../../../supabase/functions/api/ia.js";
import { falla, ipDe, limitar } from "../util.js";

// Las mismas frases se repiten mucho ("¿Está todo bien?"): se guardan en memoria para no pagar dos veces
const CACHE_MAX_BYTES = 50 * 1024 * 1024;
const cache = new Map(); // hash del texto → Buffer
let bytesEnCache = 0;

function guardar(clave, audio) {
  cache.set(clave, audio);
  bytesEnCache += audio.length;
  for (const [k, v] of cache) {
    if (bytesEnCache <= CACHE_MAX_BYTES) break;
    cache.delete(k);
    bytesEnCache -= v.length;
  }
}

export async function voz(req, res) {
  const texto = String(req.body?.texto ?? "").replace(/\s+/g, " ").trim();
  if (!texto) throw falla(400, "No me llegó el texto.");
  if (texto.length > MAX_CARACTERES_VOZ) throw falla(400, "El texto es muy largo.");
  if (!hayVoz()) throw falla(404, "La voz no está disponible.");

  const clave = createHash("sha256").update(texto).digest("hex");
  let audio = cache.get(clave);
  if (audio) {
    cache.delete(clave); // al final: es el más reciente
    cache.set(clave, audio);
  } else {
    // La página parte cada texto en frases: el límite es generoso, pero la voz cuesta
    await limitar(`voz:${ipDe(req)}`, { max: 400, minutos: 60, mensaje: "La voz descansa un ratito." });
    try {
      audio = Buffer.from(await sintetizarVoz(texto));
    } catch (e) {
      console.warn("[voz]", e.message);
      return res.status(503).json({ error: "La voz no está disponible ahora." });
    }
    guardar(clave, audio);
  }
  res.type("audio/mpeg").set("Content-Length", String(audio.length)).send(audio);
}
