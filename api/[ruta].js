// Vercel: /api/<ruta> → backend. La URL del backend va en la variable de entorno
// SABERES_API (Vercel → Settings → Environment Variables), sin tocar código.
import { reenviar } from "../lib/reenviar.js";

// Se lee el cuerpo tal cual llegó para reenviarlo idéntico (no se usa req.body,
// que Vercel solo interpreta si alguien lo pide).
async function leerCuerpo(req) {
  const partes = [];
  let total = 0;
  for await (const parte of req) {
    total += parte.length;
    if (total > 4.5 * 1024 * 1024) throw new Error("cuerpo muy grande"); // límite de Vercel
    partes.push(parte);
  }
  return Buffer.concat(partes);
}

export default async function handler(req, res) {
  const ruta = String(req.query?.ruta ?? "");
  let cuerpo;
  try {
    cuerpo = ["GET", "HEAD"].includes(req.method) ? undefined : await leerCuerpo(req);
  } catch {
    res.status(413).json({ error: "El mensaje es demasiado largo." });
    return;
  }
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || undefined;
  const r = await reenviar({
    ruta,
    metodo: req.method,
    tipo: req.headers["content-type"],
    autorizacion: req.headers.authorization,
    ip,
    cuerpo,
    consulta: (req.url || "").includes("?") ? new URL(req.url, "http://x").search.replace(/(^\?|&)ruta=[^&]*/, "$1").replace(/^\?&/, "?") : "",
  });
  if (r.ubicacion) {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Location", r.ubicacion);
    return res.status(r.status).end();
  }
  res.setHeader("Content-Type", r.tipo);
  res.setHeader("Cache-Control", "no-store");
  res.status(r.status).send(r.cuerpo);
}
