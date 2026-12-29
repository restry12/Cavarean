// Servidor para desarrollo local: sirve la página y reenvía /api/* al backend.
// En producción (Vercel) lo mismo lo hacen vercel.json + api/[ruta].js.
// La URL del backend va en SABERES_API (.env). El contrato está en docs/API.md.
import "dotenv/config";
import express from "express";
import { readFileSync } from "node:fs";
import { reenviar, urlBackend } from "./lib/reenviar.js";

const PORT = Number(process.env.PORT) || 3000;

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1); // detrás de un proxy, la IP real llega en X-Forwarded-For

// Mismas cabeceras que vercel.json (se leen de ahí: una sola fuente, incluida la CSP)
const CABECERAS = JSON.parse(readFileSync(new URL("./vercel.json", import.meta.url), "utf8"))
  .headers.find((h) => h.source === "/(.*)").headers
  .filter((h) => h.key !== "Strict-Transport-Security"); // en local no hay https
// Sin Supabase, los audios los sirve el backend local: sin esto las historias no suenan
const csp = CABECERAS.find((h) => h.key === "Content-Security-Policy");
if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(urlBackend())) csp.value = csp.value.replace("media-src 'self'", `media-src 'self' ${urlBackend()}`);
app.use((req, res, next) => {
  for (const { key, value } of CABECERAS) res.set(key, value);
  next();
});
app.use(express.static("public"));
// Estándar de estilos (diseno/estandar/): solo en local, Vercel publica únicamente public/
app.use("/estandar", express.static("diseno/estandar"));

app.get("/salud", (_req, res) => res.json({ ok: true, backend: Boolean(urlBackend()) }));

// 60 MB: /api/subir-curso manda audio o video
app.use("/api", express.raw({ type: "*/*", limit: "60mb" }));
app.all("/api/:ruta", async (req, res) => {
  const r = await reenviar({
    ruta: req.params.ruta,
    metodo: req.method,
    tipo: req.get("Content-Type"),
    autorizacion: req.get("Authorization"),
    ip: req.ip,
    cuerpo: Buffer.isBuffer(req.body) ? req.body : undefined,
    consulta: req.originalUrl.includes("?") ? req.originalUrl.slice(req.originalUrl.indexOf("?")) : "",
  });
  if (r.ubicacion) return res.set("Cache-Control", "no-store").redirect(r.status, r.ubicacion);
  res.status(r.status).type(r.tipo).set("Cache-Control", "no-store").send(r.cuerpo);
});
app.all("/api/*resto", (_req, res) => res.status(404).json({ error: "Ruta no encontrada." }));
// Una dirección que no existe: la misma página amable que muestra Vercel (public/404.html).
// Se lee una vez al arrancar: así una lluvia de direcciones raras no toca el disco
const PAGINA_404 = readFileSync("public/404.html");
app.use((_req, res) => res.status(404).type("html").send(PAGINA_404));

app.listen(PORT, (error) => {
  // Express 5 entrega aquí el error (p. ej. puerto ocupado): sin esto el proceso se cerraba en silencio
  if (error) {
    console.error(error.code === "EADDRINUSE"
      ? `El puerto ${PORT} está ocupado por otro programa. Pruebe con: PORT=3001 npm start`
      : `No pude iniciar el servidor: ${error.message}`);
    process.exit(1);
  }
  console.log(`SABERES en http://localhost:${PORT} · backend: ${urlBackend() || "SIN CONECTAR (defina SABERES_API en .env; para probar sin backend abra /?mock=1)"}`);
});
