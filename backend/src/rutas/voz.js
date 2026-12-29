// SABERES · POST /api/voz: { texto } → audio/mpeg (ElevenLabs; OpenRouter si no hay llave de ElevenLabs)
// La página la usa por defecto. Cualquier error responde JSON y la página vuelve a la voz del navegador.
//
// Cada frase se genera UNA sola vez para todos: queda guardada (Supabase Storage o media-local)
// y la escuchan desde ahí todas las personas, aunque el servidor se reinicie.
// Orden: memoria → archivo guardado → generar (y guardar).
import { createHmac } from "node:crypto";
import { MAX_CARACTERES_VOZ, hayVoz, sintetizarVoz } from "../../../supabase/functions/api/ia.js";
import { guardarMedia, leerMedia } from "../media.js";
import { falla, ipDe, limitar, norm, primerNombre } from "../util.js";

// Las mismas frases se repiten mucho ("¿Está todo bien?"): las más usadas quedan también en memoria
const CACHE_MAX_BYTES = 50 * 1024 * 1024;
const cache = new Map(); // nombre del archivo → Buffer
let bytesEnCache = 0;

function recordar(clave, audio) {
  cache.set(clave, audio);
  bytesEnCache += audio.length;
  for (const [k, v] of cache) {
    if (bytesEnCache <= CACHE_MAX_BYTES) break;
    cache.delete(k);
    bytesEnCache -= v.length;
  }
}

// Si varias personas piden a la vez la misma frase nueva, se genera (y se paga) una sola vez
const enCurso = new Map(); // nombre del archivo → Promise<Buffer>
// Lo que nombra a la persona («Buenos días, Marta») o dice un teléfono queda solo en la memoria del servidor un rato:
// si se guardara como archivo, seguiría ahí después de que borre su cuenta.
export function esPersonal(texto, usuario) {
  const nombre = norm(primerNombre(usuario?.nombre));
  return /(?:\d[\s.-]?){7,}/.test(texto) || (!!nombre && norm(texto).split(" ").includes(nombre));
}
function generar(clave, texto, personal) {
  if (!enCurso.has(clave)) {
    enCurso.set(clave, sintetizarVoz(texto).then((bytes) => {
      const audio = Buffer.from(bytes);
      recordar(clave, audio);
      // Se guarda sin hacer esperar a la persona; si falla, se generará de nuevo la próxima vez
      if (!personal) guardarMedia(audio, clave, "audio/mpeg", { guardarEn: 31536000 }).catch((e) => console.warn("[voz] no se pudo guardar:", e.message));
      return audio;
    }).finally(() => enCurso.delete(clave)));
  }
  return enCurso.get(clave);
}

const secretoVoz = (e = process.env) => e.VOZ_SECRETO || e.SUPABASE_SERVICE_ROLE_KEY || e.SABERES_PROXY_KEY || "";
// Sin secreto, el nombre de cada archivo se podría adivinar: en producción no se guarda nada (solo queda en memoria)
export const sinSecretoEnProduccion = (e = process.env) => e.NODE_ENV === "production" && !secretoVoz(e);
let avisadoSinSecreto = false;

// El nombre cambia si cambia la voz, el modelo o la velocidad (así no se oye una voz vieja).
// Va firmado con un secreto del servidor: el bucket es público y algunas frases llevan el nombre
// de la persona ("Buenos días, Marta"); sin el secreto no se puede adivinar qué archivo es cuál.
export function nombreAudio(texto) {
  const e = process.env;
  const voz = e.ELEVENLABS_API_KEY
    ? `eleven|${e.ELEVENLABS_VOZ || ""}|${e.ELEVENLABS_MODELO || ""}|${e.ELEVENLABS_VELOCIDAD || ""}`
    : `openrouter|${e.OPENROUTER_MODEL_VOZ || ""}|${e.OPENROUTER_VOZ || ""}`;
  const secreto = secretoVoz() || "saberes-local";
  return `voz-${createHmac("sha256", secreto).update(`${voz}\n${texto}`).digest("hex").slice(0, 40)}.mp3`;
}

export async function voz(req, res) {
  const texto = String(req.body?.texto ?? "").replace(/\s+/g, " ").trim();
  if (!texto) throw falla(400, "No me llegó el texto.");
  if (texto.length > MAX_CARACTERES_VOZ) throw falla(400, "El texto es muy largo.");
  if (!hayVoz()) throw falla(404, "La voz no está disponible.");

  const clave = nombreAudio(texto);
  let audio = cache.get(clave);
  let origen = "memoria";
  if (audio) {
    cache.delete(clave); // al final: es el más reciente
    cache.set(clave, audio);
  } else if ((audio = await leerMedia(clave))?.length) {
    origen = "guardado";
    recordar(clave, audio);
  } else {
    // Solo lo nuevo cuesta: generar una frase nueva pide sesión con acceso (la página usa la voz del navegador)
    if (!enCurso.has(clave)) {
      if (!req.usuario) throw falla(401, "La voz de SABERES es para personas con cuenta.");
      await limitar(`voz:u:${req.usuario.id}`, { max: 300, minutos: 60, mensaje: "La voz descansa un ratito." });
      await limitar(`voz:${ipDe(req)}`, { max: 400, minutos: 60, mensaje: "La voz descansa un ratito." });
      // Tope de gasto para todo SABERES (VOZ_MAX_HORA): si se pasa, alarma y voz del navegador
      try {
        await limitar("voz:todas", { max: Number(process.env.VOZ_MAX_HORA) || 1500, minutos: 60, mensaje: "La voz descansa un ratito." });
      } catch (e) {
        console.error("[voz] se alcanzó el tope de frases nuevas por hora (VOZ_MAX_HORA)");
        throw e;
      }
    }
    try {
      const noGuardar = sinSecretoEnProduccion();
      if (noGuardar && !avisadoSinSecreto) {
        avisadoSinSecreto = true;
        console.error("[voz] falta VOZ_SECRETO (o SUPABASE_SERVICE_ROLE_KEY): las frases no se guardan, cada una se paga de nuevo");
      }
      audio = cache.get(clave) || await generar(clave, texto, noGuardar || esPersonal(texto, req.usuario));
    } catch (e) {
      console.warn("[voz]", e.message);
      return res.status(503).json({ error: "La voz no está disponible ahora." });
    }
    origen = "nuevo";
  }
  res.type("audio/mpeg").set({ "Content-Length": String(audio.length), "X-Voz-Origen": origen }).send(audio);
}
