// SABERES · Mensajería propia: lo que comparten los proveedores de WhatsApp.
// Cada proveedor (meta.js, zavu.js) traduce sus mensajes a este formato común:
//   { proveedor, id, tel, nombre, tipo: "text"|"audio"|"video"|"otro", texto, mime,
//     bajar: () => Promise<{ datos: Buffer, mime }>, responder: (texto) => Promise }
// La conversación (conversacion.js) solo conoce este formato, nunca al proveedor.
import { createHmac, timingSafeEqual } from "node:crypto";

export const MAX_BYTES = 60 * 1024 * 1024;
export const env = (k) => process.env[k];
export const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// Compara un HMAC-SHA256 en hex sin filtrar tiempos
export function hmacIgual(recibidoHex, mensaje, secreto) {
  if (!/^[0-9a-f]+$/i.test(String(recibidoHex || ""))) return false;
  const h = createHmac("sha256", secreto);
  for (const parte of [].concat(mensaje)) h.update(parte);
  const esperado = h.digest();
  const recibido = Buffer.from(recibidoHex, "hex");
  return recibido.length === esperado.length && timingSafeEqual(recibido, esperado);
}

// Descarga un archivo (audio o video) con tope de tamaño
export async function descargar(url, headers = {}) {
  const u = new URL(url);
  if (u.protocol !== "https:") throw new Error("URL de archivo inválida");
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`No pude descargar el archivo (${r.status})`);
  if (Number(r.headers.get("content-length")) > MAX_BYTES) throw new Error("El archivo es muy grande");
  const datos = Buffer.from(await r.arrayBuffer());
  if (datos.length > MAX_BYTES) throw new Error("El archivo es muy grande");
  return { datos, mime: r.headers.get("content-type") || "" };
}
