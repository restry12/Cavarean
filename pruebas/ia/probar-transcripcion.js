// Prueba la transcripción de audios (WhatsApp y «Subir un audio o video») contra la IA real (Scribe de ElevenLabs; Gemini de respaldo),
// con el mismo código del backend: ffmpeg → mp3 → transcribirAudio.
//
//   npm run probar-transcripcion                          audios de muestra generados (ElevenLabs u OpenRouter)
//   npm run probar-transcripcion -- audio.ogg video.mp4   archivos propios (audios reales de WhatsApp)
//
// Si junto al archivo hay un .txt con el mismo nombre (audio.ogg → audio.txt) con lo que se dice,
// también mide los errores. Los audios reales son datos personales: no subirlos al repo.
// Necesita `npm install` en backend/ y ELEVENLABS_API_KEY u OPENROUTER_API_KEY en backend/.env. Gasta un poco de saldo.
// Todo lo que genera queda en la carpeta temporal del sistema (la muestra al final).
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import dotenv from "dotenv";

const BACKEND = new URL("../../backend/", import.meta.url);
const CARPETA = path.join(tmpdir(), "saberes-transcripcion");
mkdirSync(CARPETA, { recursive: true });
// Antes de leer el .env: lo de prueba nunca se sube al almacenamiento de producción
process.env.SUPABASE_URL = "";
process.env.SUPABASE_SERVICE_ROLE_KEY = "";
process.env.MEDIA_DIR = path.join(CARPETA, "media");
dotenv.config({ path: new URL(".env", BACKEND).pathname, quiet: true });
if (!process.env.ELEVENLABS_API_KEY && !process.env.OPENROUTER_API_KEY) { console.error("Falta ELEVENLABS_API_KEY u OPENROUTER_API_KEY en backend/.env"); process.exit(1); }

const ffmpeg = createRequire(new URL("package.json", BACKEND))("ffmpeg-static");
const { procesarArchivo } = await import("../../backend/src/cursos.js");
const { sintetizarVoz } = await import("../../backend/src/ia/ia.js");

const LIMITE_MS = 60000;       // meta de la issue #3
const MAX_ERROR = 0.15;        // palabras mal sobre palabras dichas
const MIMES = { ".ogg": "audio/ogg", ".opus": "audio/ogg", ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".aac": "audio/aac",
  ".wav": "audio/wav", ".mp4": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm" };

// Cada respuesta de OpenRouter trae su costo: se anota al pasar
let costo = 0, creditos = 0;
const fetchReal = globalThis.fetch;
globalThis.fetch = async (url, op) => {
  const r = await fetchReal(url, op);
  if (String(url).includes("elevenlabs.io")) creditos += Number(r.headers.get("character-cost")) || 0;
  if (String(url).includes("openrouter.ai") && /json/.test(r.headers.get("content-type") || "")) {
    const j = await r.clone().json().catch(() => null);
    costo += Number(j?.usage?.cost) || 0;
  }
  return r;
};

const palabras = (s) => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").match(/[a-z0-9]+/g) || [];
// Errores por palabra (WER): cambiadas + faltantes + sobrantes, sobre las dichas
function errorPalabras(dicho, oido) {
  const a = palabras(dicho), b = palabras(oido);
  let fila = [0, ...b.map((_, j) => j + 1)];
  for (let i = 1; i <= a.length; i++) {
    const nueva = [i];
    for (let j = 1; j <= b.length; j++) {
      nueva[j] = Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    fila = nueva;
  }
  return a.length ? fila[b.length] / a.length : 0;
}

const ff = (...args) => execFileSync(ffmpeg, ["-y", "-loglevel", "error", ...args]);
const OPUS = ["-ac", "1", "-ar", "16000", "-c:a", "libopus", "-b:a", "16k"]; // como las notas de voz de WhatsApp

const RELATOS = [
  "Ya, mire, las sopaipillas yo las hago así. Se necesita zapallo cocido, harina, un poquito de sal y manteca. Primero cuece el zapallo y lo muele bien molido. Después le echa la manteca derretida y la sal, y va agregando harina hasta que la masa no se pegue en las manos. Ahí la estira con el uslero y corta los redondeles con un tarro. Les hace unos hoyitos con el tenedor, y las fríe en aceite bien caliente. Ojo que salta el aceite.",
  "Bueno, yo soy gásfiter y les voy a enseñar a arreglar una cañería que gotea. Primero hay que cerrar la llave de paso que está debajo del lavaplatos. Después, con la llave inglesa, suelta la tuerca y saca la goma vieja. La goma vieja se pone dura y por eso gotea. Entonces pone una goma nueva del mismo porte y aprieta la tuerca, pero no tan fuerte, porque se puede romper. Al final abre la llave de paso y mira si sigue goteando.",
  "Las lechugas, bueno, uno compra los almácigos en la feria, y se plantan separadas como una cuarta. Ah, pero lo primero de todo es soltar la tierra con la pala, y echarle tierra de hoja. Ya plantadas se riegan todos los días al atardecer, nunca con el sol fuerte, porque se queman las hojas. Y si aparecen babosas, uno las saca con la mano tempranito en la mañana.",
  "Para pegar un botón, enhebra la aguja con hilo del mismo color y le hace un nudo en la punta. Pone el botón donde estaba el otro y pasa la aguja por los hoyitos varias veces, de abajo para arriba y de arriba para abajo. Al final da unas vueltas de hilo por debajo del botón y remata con un nudo por el revés. Mi abuelita me enseñó, allá en el campo, cuando yo era cabra chica.",
];

async function muestras() {
  const en = (n) => path.join(CARPETA, n);
  const voces = [];
  for (const [i, r] of RELATOS.entries()) {
    const f = en(`relato-${i}-${Buffer.byteLength(r)}.mp3`); // queda guardado para no pagar la voz en cada corrida
    if (!existsSync(f)) writeFileSync(f, await sintetizarVoz(r, { presupuestoMs: 60000 }));
    voces.push(f);
  }
  ff("-i", voces[0], ...OPUS, en("limpio.ogg"));
  ff("-i", voces[1], "-f", "lavfi", "-i", "anoisesrc=color=pink:amplitude=0.12:seed=7",
    "-filter_complex", "[0:a][1:a]amix=inputs=2:duration=first:normalize=0", ...OPUS, en("ruido.ogg"));
  ff("-f", "lavfi", "-i", "testsrc=size=320x240:rate=10", "-i", voces[3], "-shortest", "-pix_fmt", "yuv420p", "-c:a", "aac", en("video.mp4"));
  // Los cuatro relatos dos veces, en otro orden: unos 3 minutos
  const orden = [0, 1, 2, 3, 2, 0, 3, 1];
  ff(...orden.flatMap((i) => ["-i", voces[i]]), "-filter_complex", `concat=n=${orden.length}:v=0:a=1`, ...OPUS, en("largo.ogg"));
  ff("-f", "lavfi", "-i", "anullsrc=r=16000:cl=mono", "-t", "8", ...OPUS, en("silencio.ogg"));
  ff("-f", "lavfi", "-i", "anoisesrc=color=pink:amplitude=0.2:seed=3", "-t", "8", ...OPUS, en("solo-ruido.ogg"));
  return [
    { nombre: "nota de voz limpia", archivo: en("limpio.ogg"), dicho: RELATOS[0] },
    { nombre: "nota de voz con ruido", archivo: en("ruido.ogg"), dicho: RELATOS[1] },
    { nombre: "video corto", archivo: en("video.mp4"), dicho: RELATOS[3] },
    { nombre: "audio largo", archivo: en("largo.ogg"), dicho: orden.map((i) => RELATOS[i]).join(" ") },
    { nombre: "silencio", archivo: en("silencio.ogg"), dicho: "" },
    { nombre: "solo ruido", archivo: en("solo-ruido.ogg"), dicho: "" },
    // Ruido bajito, como una pieza vacía: aquí es donde la IA inventa. Varias, porque no falla siempre.
    ...[1, 2, 3, 4].map((i) => {
      const archivo = en(`pieza-${i}.ogg`);
      ff("-f", "lavfi", "-i", `anoisesrc=color=brown:amplitude=0.02:seed=${i}`, "-t", String(i * 4), ...OPUS, archivo);
      return { nombre: `pieza vacía ${i}`, archivo, dicho: "" };
    }),
    { nombre: "IA caída", archivo: en("limpio.ogg"), dicho: "", sinIA: true },
  ];
}

function duracion(archivo) {
  const s = String(execFileSync(ffmpeg, ["-loglevel", "error", "-i", archivo, "-vn", "-f", "null", "-progress", "pipe:1", "-"]));
  return Number([...s.matchAll(/out_time_us=(\d+)/g)].at(-1)?.[1] || 0) / 1e6;
}

const propios = process.argv.slice(2);
const casos = propios.length
  ? propios.map((archivo) => {
    const txt = archivo.replace(/\.[^.]+$/, "") + ".txt";
    return { nombre: path.basename(archivo), archivo, dicho: existsSync(txt) ? readFileSync(txt, "utf8") : null };
  })
  : await muestras();

console.log(`Modelo: ${process.env.ELEVENLABS_API_KEY ? `${process.env.ELEVENLABS_MODELO_AUDIO || "scribe_v3"}, con respaldo en ` : ""}${process.env.OPENROUTER_MODEL_AUDIO || "google/gemini-3.8-flash"}\n`);
let fallas = 0, total = 0;
for (const { nombre, archivo, dicho, sinIA } of casos) {
  const mime = MIMES[path.extname(archivo).toLowerCase()] || "audio/ogg";
  const seg = duracion(archivo);
  const { OPENROUTER_API_KEY: llave = "", ELEVENLABS_API_KEY: eleven = "" } = process.env;
  if (sinIA) process.env.OPENROUTER_API_KEY = process.env.ELEVENLABS_API_KEY = "llave-mala";
  costo = 0;
  const inicio = Date.now();
  const r = await procesarArchivo({ datos: readFileSync(archivo), tipo: mime.startsWith("video/") ? "video" : "audio", mime, presupuestoMs: 120000 });
  const ms = Date.now() - inicio;
  process.env.OPENROUTER_API_KEY = llave;
  process.env.ELEVENLABS_API_KEY = eleven;
  total += costo;

  const problemas = [];
  if (ms > LIMITE_MS) problemas.push("tardó más de 60 s");
  if (sinIA) {
    if (!r.iaCaida) problemas.push("no avisó que la IA estaba caída");
    if (r.texto) problemas.push("inventó texto");
  } else if (r.iaCaida) problemas.push("la IA no respondió");
  else if (dicho === "") { if (r.texto) problemas.push("inventó texto donde no había voz"); }
  else if (!r.texto) problemas.push("no entendió nada");
  const error = dicho && r.texto ? errorPalabras(dicho, r.texto) : null;
  if (error > MAX_ERROR) problemas.push("demasiadas palabras mal");
  if (problemas.length) fallas++;

  console.log(`${problemas.length ? "✗" : "✓"} ${nombre}: ${seg.toFixed(0)} s de audio, ${(ms / 1000).toFixed(1)} s en total, US$${costo.toFixed(5)}`
    + (error == null ? "" : `, ${(error * 100).toFixed(1)}% de palabras mal`) + (problemas.length ? ` → ${problemas.join("; ")}` : ""));
  console.log(`    ${r.texto ? `«${r.texto.length > 600 ? r.texto.slice(0, 600) + "…" : r.texto}»` : "(sin texto)"}\n`);
}
console.log(`${casos.length - fallas}/${casos.length} bien · costo total US$${total.toFixed(5)} (sin contar la voz de las muestras)`);
if (creditos) console.log(`Créditos de ElevenLabs: ${creditos}`);
console.log(`Archivos de la prueba: ${CARPETA}`);
process.exit(fallas ? 1 : 0);
