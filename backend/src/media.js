// SABERES · Dónde quedan los audios y videos de los cursos
// Producción: Supabase Storage (bucket público MEDIA_BUCKET, por defecto "media").
// Desarrollo (sin SUPABASE_URL): carpeta local servida por el backend en /media.
// La página reproduce la media solo si la URL es https:// (o /media/ en su mismo dominio).
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

const supabase = () => (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const llave = () => process.env.SUPABASE_SERVICE_ROLE_KEY;
const bucket = () => process.env.MEDIA_BUCKET || "media";
export const CARPETA_LOCAL = path.resolve(process.env.MEDIA_DIR || "media-local");

export const hayAlmacenamiento = () => Boolean(supabase() && llave());

// nombre: "g-abc123.mp3" (solo letras, números, guiones y punto)
// guardarEn: segundos que pueden guardar copia los navegadores y la red de Supabase. Corto para la voz de las
// personas (si la borran, deja de estar disponible luego); un año para las frases de SABERES.
export async function guardarMedia(datos, nombre, tipoContenido, { guardarEn = 3600 } = {}) {
  const archivo = String(nombre).replace(/[^\w.-]/g, "");
  if (hayAlmacenamiento()) {
    const r = await fetch(`${supabase()}/storage/v1/object/${bucket()}/${archivo}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${llave()}`, apikey: llave(), "Content-Type": tipoContenido, "x-upsert": "true",
        "Cache-Control": `max-age=${guardarEn}` },
      body: datos,
      signal: AbortSignal.timeout(30000),
    });
    if (!r.ok) throw new Error(`Supabase Storage respondió ${r.status}: ${(await r.text()).slice(0, 200)}`);
    return `${supabase()}/storage/v1/object/public/${bucket()}/${archivo}`;
  }
  await mkdir(CARPETA_LOCAL, { recursive: true });
  await writeFile(path.join(CARPETA_LOCAL, archivo), datos);
  const base = (process.env.URL_BACKEND || `http://localhost:${process.env.PORT || 8787}`).replace(/\/+$/, "");
  return `${base}/media/${archivo}`;
}

// Lee un archivo guardado con guardarMedia(). null si no existe (o si Storage no responde).
export async function leerMedia(nombre) {
  const archivo = String(nombre).replace(/[^\w.-]/g, "");
  if (hayAlmacenamiento()) {
    try {
      const r = await fetch(`${supabase()}/storage/v1/object/public/${bucket()}/${archivo}`, { signal: AbortSignal.timeout(5000) });
      return r.ok ? Buffer.from(await r.arrayBuffer()) : null;
    } catch { return null; }
  }
  return readFile(path.join(CARPETA_LOCAL, archivo)).catch(() => null);
}

// Lanza un error si el almacenamiento no confirma que se borró (ver borrado.js: se reintenta)
export async function borrarMedia(url) {
  const publica = `${supabase()}/storage/v1/object/public/${bucket()}/`;
  if (hayAlmacenamiento() && String(url).startsWith(publica)) {
    const archivo = String(url).slice(publica.length);
    const r = await fetch(`${supabase()}/storage/v1/object/${bucket()}/${archivo}`, {
      method: "DELETE", headers: { Authorization: `Bearer ${llave()}`, apikey: llave() }, signal: AbortSignal.timeout(10000),
    });
    if (r.ok || r.status === 404) return;
    const motivo = (await r.text().catch(() => "")).slice(0, 200);
    if (/not.?found/i.test(motivo)) return; // ya no estaba (Supabase a veces responde 400)
    throw new Error(`Supabase Storage respondió ${r.status} al borrar`);
  }
  const m = /\/media\/([\w.-]+)$/.exec(String(url));
  if (m) await unlink(path.join(CARPETA_LOCAL, m[1])).catch(() => {});
}
