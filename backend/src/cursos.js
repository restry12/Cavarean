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
import { borrarArchivo } from "./borrado.js";
import { transcribirAudio } from "../../supabase/functions/api/ia.js";
import { guardarMedia } from "./media.js";

// Al proceso de ffmpeg no se le pasan las llaves del servidor: abre archivos que manda cualquiera
const correr = (programa, opciones, extra) => promisify(execFile)(programa, ["-nostdin", ...opciones], { env: { PATH: process.env.PATH || "" }, maxBuffer: 8 * 1024 * 1024, ...extra });
// Solo formatos de audio y video. Sin esto, un «audio» puede ser una lista (HLS, concat…) que hace que ffmpeg
// abra otros archivos del servidor o direcciones de internet.
const SOLO_GRABACIONES = ["-protocol_whitelist", "file,pipe", "-format_whitelist",
  "mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,ogg,mp3,wav,aac,aiff,flac,amr,caf,avi,mpeg,mpegts,asf"];
// Los celulares anotan dentro del archivo dónde y con qué se grabó: eso no se publica
const SIN_METADATOS = ["-map_metadata", "-1", "-map_chapters", "-1"];

/** El mismo video, sin volver a comprimirlo y sin sus datos ocultos (ubicación, fecha, aparato). */
export async function videoLimpio(original, destino, opciones = {}) {
  await correr(ffmpeg, ["-y", ...SOLO_GRABACIONES, "-i", original, "-map", "0:v:0", "-map", "0:a:0?", "-c", "copy", ...SIN_METADATOS,
    ...(/\.(mp4|mov)$/.test(destino) ? ["-movflags", "+faststart"] : []), destino], { timeout: 20000, ...opciones });
  return readFile(destino);
}
const MIME_VIDEO = { ".webm": "video/webm", ".mov": "video/quicktime", ".mp4": "video/mp4" };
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
  const nombre = `c-${randomBytes(16).toString("hex")}`; // imposible de adivinar: los borradores también están en el almacenamiento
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
    const { stderr } = await correr(ffmpeg, ["-y", ...SOLO_GRABACIONES, "-i", original, "-vn", ...salida, ...SIN_METADATOS, ...tope, mp3],
      { timeout: Math.min(60000, presupuestoMs / 2) });
    // Con un audio en silencio la IA puede inventar un relato: no se le manda
    if (enSilencio(stderr)) return { texto: "", media: null, iaCaida: false };
    const segundos = duracion(stderr);
    if (maxSegundos && segundos > maxSegundos + 10) return { texto: "", media: null, iaCaida: false, muyLargo: true };
    const audio = await readFile(mp3);

    // Se sube mientras se transcribe. El audio se sirve en mp3 (los .ogg de WhatsApp no suenan en Safari).
    const ext = extension(tipo, mime);
    const subida = tipo === "video" && !soloVoz
      ? videoLimpio(original, path.join(carpeta, "limpio" + ext)).then((limpio) => guardarMedia(limpio, nombre + ext, MIME_VIDEO[ext]))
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
      if (url) borrarArchivo(url);
      return { texto: "", media: null, iaCaida };
    }
    return { texto, media: url ? { tipo: soloVoz ? "audio" : tipo, url } : null, segundos, voz: audio };
  } finally {
    rm(carpeta, { recursive: true, force: true }).catch(() => {});
  }
}
