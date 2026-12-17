// SABERES · Audio o video → curso (lo comparten /api/subir-curso y WhatsApp)
// archivo → ffmpeg (mp3 mono 16 kHz) → almacenamiento + transcripción (ElevenLabs Scribe; si falla, Gemini) → estructurarGuia
// Si no se entendió nada, NO se inventa un relato: se le pide a la persona que lo intente de nuevo.
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import ffmpeg from "ffmpeg-static";
import { transcribirAudio } from "../../supabase/functions/api/ia.js";
import { borrarMedia, guardarMedia } from "./media.js";

const correr = promisify(execFile);
export const NO_ENTENDI = "No alcancé a entender la grabación. ¿La intentamos de nuevo?";
// Cuando la que falló fue la IA (no la grabación)
export const SIN_IA_GRABACION = "Ahora no pude escuchar su grabación: estoy con problemas por un ratito. Inténtelo de nuevo en unos minutos, o cuénteme escribiendo.";

const extension = (tipo, mime = "") =>
  tipo === "video" ? (/webm/.test(mime) ? ".webm" : /quicktime/.test(mime) ? ".mov" : ".mp4")
    : /mpeg|mp3/.test(mime) ? ".mp3" : /mp4|m4a|aac/.test(mime) ? ".m4a" : /wav/.test(mime) ? ".wav"
    : /webm/.test(mime) ? ".webm" : ".ogg";

export const tipoDeMime = (mime = "") => (/^video\//.test(mime) ? "video" : /^audio\//.test(mime) ? "audio" : null);

// Lo más fuerte de la grabación, según volumedetect de ffmpeg. Una voz bajita queda muy por encima de -50 dB.
const SILENCIO_DB = -50;
export function enSilencio(salidaFfmpeg) {
  const m = /max_volume: (-?[\d.]+|-inf) dB/.exec(String(salidaFfmpeg));
  return Boolean(m) && (m[1] === "-inf" || Number(m[1]) < SILENCIO_DB);
}

// Cuánto dura, según el avance que va informando ffmpeg ("time=00:03:51.20")
export function duracion(salidaFfmpeg) {
  const m = [...String(salidaFfmpeg).matchAll(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/g)].at(-1);
  return m ? Math.round(m[1] * 3600 + m[2] * 60 + Number(m[3])) : 0;
}

/**
 * Guarda el archivo y lo transcribe.
 * soloVoz: de un video se guarda solo el audio (historias). buenSonido: mejor calidad para escuchar.
 * maxSegundos: si dura más, no se transcribe ni se guarda (muyLargo: true).
 * @returns {Promise<{ texto: string, media: { tipo: string, url: string } | null }>}
 *   texto = "" si no se entendió nada (y entonces no se guarda la media).
 */
export async function procesarArchivo({ datos, tipo, mime = "", presupuestoMs = 60000, soloVoz = false, buenSonido = soloVoz, maxSegundos = 0, maxTexto }) {
  const inicio = Date.now();
  const nombre = `c-${Date.now().toString(36)}-${randomBytes(4).toString("hex")}`;
  const carpeta = await mkdtemp(path.join(tmpdir(), "saberes-"));
  try {
    const original = path.join(carpeta, "original" + extension(tipo, mime));
    const mp3 = path.join(carpeta, "audio.mp3");
    await writeFile(original, datos);
    // Para escuchar como podcast: más calidad, y sube las voces bajitas. El volumen se mide antes de subirlo.
    // 10 minutos = 2,4 s de procesador en un Mac de 2025 (el servidor de Render es bastante más lento)
    const salida = buenSonido ? ["-ac", "1", "-af", "aresample=24000,volumedetect,dynaudnorm=f=400:m=6", "-ar", "24000", "-b:a", "64k", "-compression_level", "9"]
      : ["-af", "volumedetect", "-ac", "1", "-ar", "16000", "-b:a", "48k"];
    // Con 10 s de margen: "diez minutos" grabados en la página pueden pasarse por un poco
    const tope = maxSegundos ? ["-t", String(maxSegundos + 11)] : [];
    const { stderr } = await correr(ffmpeg, ["-y", "-i", original, "-vn", ...salida, ...tope, mp3],
      { timeout: Math.min(60000, presupuestoMs / 2) });
    // Con un audio en silencio la IA puede inventar un relato: no se le manda
    if (enSilencio(stderr)) return { texto: "", media: null, iaCaida: false };
    const segundos = duracion(stderr);
    if (maxSegundos && segundos > maxSegundos + 10) return { texto: "", media: null, iaCaida: false, muyLargo: true };
    const audio = await readFile(mp3);

    // Se sube mientras se transcribe. El audio se sirve en mp3 (los .ogg de WhatsApp no suenan en Safari).
    const subida = tipo === "video" && !soloVoz
      ? guardarMedia(datos, nombre + extension(tipo, mime), mime || "video/mp4")
      : guardarMedia(audio, nombre + ".mp3", "audio/mpeg");
    subida.catch(() => {}); // si la transcripción falla primero, no queda una promesa sin atender
    let texto = "";
    let iaCaida = false;
    try {
      texto = await transcribirAudio(audio.toString("base64"), {
        formato: "mp3", max: maxTexto, presupuestoMs: Math.max(3000, presupuestoMs - (Date.now() - inicio)),
      });
    } catch (e) {
      console.warn("[curso] no se pudo transcribir:", e.message);
      iaCaida = true;
    }
    const url = await subida.catch((e) => { console.error("[curso] no se guardó el archivo:", e.message); return null; });
    if (!texto.trim()) {
      if (url) borrarMedia(url).catch(() => {});
      return { texto: "", media: null, iaCaida };
    }
    return { texto, media: url ? { tipo: soloVoz ? "audio" : tipo, url } : null, segundos, voz: audio };
  } finally {
    rm(carpeta, { recursive: true, force: true }).catch(() => {});
  }
}
