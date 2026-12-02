// SABERES · Audio o video → curso publicado
// Lo comparten WhatsApp (zavu-entrada.js) y la subida desde la web
// (/api/subir-curso): guardar archivo → ffmpeg → transcribir (OpenRouter) → estructurarGuia → guardarGuia.
// Referencia para el backend: en producción los archivos deberían ir a un almacenamiento
// (S3, R2, Supabase Storage…), no a public/media del servidor.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import ffmpeg from "ffmpeg-static";

const correr = promisify(execFile);
export const CARPETA_MEDIA = "public/media";
const MAX_BYTES = 60 * 1024 * 1024;

// Texto usado cuando no hay OPENROUTER_API_KEY o se pide ?mock=1: así la demo funciona sin llaves.
// ⚠️ En producción NO usar este texto de relleno: si no se pudo transcribir, avisar a la persona.
const TRANSCRIPCION_DEMO = "Lo primero es lavarse bien las manos. Después ponga la harina en un bol grande y hágale un hoyito al medio. "
  + "Luego eche la manteca derretida tibia y el agua con sal, de a poco. Entonces amase hasta que la masa no se pegue en las manos. "
  + "Después deje reposar la masa tapada con un paño. Al final forme los panes y hornéelos hasta que estén doraditos.";

// Descarga una URL de archivo (http/https) con límite de tamaño y tiempo
export async function descargar(url, headers = {}) {
  if (!/^https?:\/\//i.test(url)) throw new Error("URL de archivo inválida");
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`No pude descargar el archivo (${r.status})`);
  const datos = Buffer.from(await r.arrayBuffer());
  if (datos.length > MAX_BYTES) throw new Error("El archivo es muy grande");
  return datos;
}

const extension = (tipo, mime = "") =>
  tipo === "video" ? (/webm/.test(mime) ? ".webm" : /quicktime/.test(mime) ? ".mov" : ".mp4")
    : /mpeg|mp3/.test(mime) ? ".mp3" : /mp4|m4a|aac/.test(mime) ? ".m4a" : /wav/.test(mime) ? ".wav"
    : /webm/.test(mime) ? ".webm" : ".ogg";

// Saca el audio en mono a 16 kHz (liviano para mandarlo a la IA)
async function aMp3(entrada, salida) {
  await correr(ffmpeg, ["-y", "-loglevel", "error", "-i", entrada, "-vn", "-ac", "1", "-ar", "16000", salida], { timeout: 120000 });
}

// Transcribe con OpenRouter: un modelo que acepta audio (input_audio) devuelve el texto tal cual.
// OPENROUTER_MODEL_AUDIO permite elegir otro modelo con soporte de audio.
export async function transcribir(rutaMp3, { mock = false } = {}) {
  const llave = process.env.OPENROUTER_API_KEY;
  if (mock || !llave) {
    console.warn("[transcribir] sin OPENROUTER_API_KEY (o ?mock=1): uso una transcripción de demo");
    return TRANSCRIPCION_DEMO;
  }
  const audio = (await readFile(rutaMp3)).toString("base64");
  const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${llave}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.OPENROUTER_MODEL_AUDIO || "google/gemini-2.5-flash",
      temperature: 0,
      messages: [{
        role: "user",
        content: [
          { type: "text", text: "Transcribe este audio en español de Chile, palabra por palabra. Responde solo con el texto dicho, sin comentarios." },
          { type: "input_audio", input_audio: { data: audio, format: "mp3" } },
        ],
      }],
    }),
    signal: AbortSignal.timeout(120000),
  });
  if (!r.ok) throw new Error(`OpenRouter respondió ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const texto = String((await r.json()).choices?.[0]?.message?.content || "").trim();
  if (!texto) throw new Error("La IA no devolvió texto");
  return texto;
}

/**
 * @param {{ id: string, datos: Buffer, tipo: "audio"|"video", mime?: string,
 *   titulo?: string, autor?: string, telefono?: string, comuna?: string, autorId?: string,
 *   origen: string, mock?: boolean }} curso
 * @param {{ estructurarGuia: Function, guardarGuia: Function }} fns
 */
export async function crearCurso(curso, { estructurarGuia, guardarGuia }) {
  const { id, datos, tipo, mime = "", titulo, autor, telefono, comuna, autorId, origen, mock } = curso;
  const nombre = String(id).replace(/[^\w-]/g, "").slice(0, 80) || String(Date.now());
  // Para la demo en vivo nada corta el flujo: si falla el archivo, ffmpeg o la transcripción,
  // el curso se publica igual (sin reproductor o con la transcripción de demo).
  // ⚠️ Eso sirve para una demo; con personas reales hay que avisarle que no se entendió.
  let media = null, texto = "";
  if (datos?.length) {
    try {
      await mkdir(CARPETA_MEDIA, { recursive: true });
      const original = `${CARPETA_MEDIA}/${nombre}${extension(tipo, mime)}`;
      await writeFile(original, datos);
      if (tipo === "video") media = { tipo, url: "/" + original.replace(/^public\//, "") };
      const mp3 = `${CARPETA_MEDIA}/${nombre}${original.endsWith(".mp3") ? "-16k" : ""}.mp3`;
      await aMp3(original, mp3);
      // El audio se sirve en mp3 (los de WhatsApp son .ogg, que Safari no reproduce)
      if (tipo !== "video") media = { tipo, url: "/" + mp3.replace(/^public\//, "") };
      texto = await transcribir(mp3, { mock });
    } catch (e) {
      console.error("[curso] el archivo falló, sigo igual:", e.message);
    }
  }
  // Solo si no se entendió nada se usa el relato de ejemplo; si dijo algo, aunque sea poco, se usa lo que dijo
  if (!texto.trim()) {
    console.warn("[curso] sin transcripción: uso la de demo");
    texto = TRANSCRIPCION_DEMO;
  }
  const g = await estructurarGuia({ texto, titulo, autor, telefono, comuna });
  if (media) g.media = media;
  g.transcripcion = texto;
  g.origen = origen;
  if (autorId) g.autor_id = autorId;
  return guardarGuia(g);
}
