// =========================================================
// SABERES · Backend de producción
// Cumple el contrato de docs/API.md. El frontend (Vercel) lo llama a través de su proxy:
//   navegador → Vercel /api/<ruta> → SABERES_API + /api/<ruta> → aquí
// Zavu (WhatsApp) llama directo a /webhooks/zavu.
// =========================================================
import "dotenv/config";
import express from "express";
import { pool } from "./db.js";
import { CARPETA_LOCAL, hayAlmacenamiento } from "./media.js";
import * as admin from "./rutas/admin.js";
import * as aprendizaje from "./rutas/aprendizaje.js";
import * as guias from "./rutas/guias.js";
import * as historias from "./rutas/historias.js";
import * as lecciones from "./rutas/lecciones.js";
import { recibirArchivo, subirCurso } from "./rutas/subir.js";
import { entrar, estadoEntrada, pedirCodigo, pedirEntrada, registro, verificarCodigo } from "./rutas/usuarios.js";
import { voz } from "./rutas/voz.js";
import { conSesion, sesionOpcional } from "./sesion.js";
import { ErrorAmable } from "./util.js";
import { montarZavu } from "./zavu.js";

const PORT = Number(process.env.PORT) || 8787;
const app = express();
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.set({ "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
  next();
});

// Antes de express.json(): la firma de Zavu se calcula sobre el cuerpo crudo
montarZavu(app);

app.get("/salud", async (_req, res) => {
  try {
    await pool.query("select 1");
    res.json({ ok: true });
  } catch {
    res.status(503).json({ ok: false });
  }
});

// Sin almacenamiento (desarrollo), los audios y videos se sirven desde aquí
if (!hayAlmacenamiento()) app.use("/media", express.static(CARPETA_LOCAL, { maxAge: "1d", fallthrough: false }));

app.use("/api", express.json({ limit: "100kb" }));

// Cada ruta es async: los errores van al manejador de abajo
const r = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const api = express.Router();
api.post("/registro", r(registro));
api.post("/entrar", r(entrar));
api.post("/pedir-codigo", r(pedirCodigo));
api.post("/verificar-codigo", r(verificarCodigo));
api.post("/pedir-entrada", r(pedirEntrada));
api.post("/estado-entrada", r(estadoEntrada));
api.get("/guias", sesionOpcional, r(guias.listar));
api.post("/buscar", r(guias.buscar));
api.post("/ayuda", sesionOpcional, r(guias.ayuda));
api.post("/ensenar", conSesion, r(guias.ensenar));
api.post("/publicar", conSesion, r(guias.publicar));
api.post("/descartar", conSesion, r(guias.descartar));
api.post("/completar", sesionOpcional, r(aprendizaje.completar));
api.post("/agradecer", sesionOpcional, r(aprendizaje.agradecer));
api.post("/certificados", sesionOpcional, r(aprendizaje.certificados));
api.post("/aprendi", sesionOpcional, r(aprendizaje.aprendi));
api.get("/gracias", conSesion, r(aprendizaje.gracias));
api.get("/lecciones", r(lecciones.listar));
api.post("/lecciones", conSesion, r(lecciones.crear));
api.post("/publicar-leccion", conSesion, r(lecciones.publicar));
api.post("/subir-curso", conSesion, r(recibirArchivo), r(subirCurso));
api.get("/historias", sesionOpcional, r(historias.listar));
api.post("/subir-historia", conSesion, r(recibirArchivo), r(historias.subir));
api.post("/publicar-historia", conSesion, r(historias.publicar));
api.post("/borrar-historia", conSesion, r(historias.borrar));
api.post("/me-gusta", sesionOpcional, r(historias.meGusta));
api.post("/voz", r(voz));
// Panel del equipo (public/admin.html): solo con ADMIN_CLAVE
api.get("/admin", admin.soloEquipo, r(admin.panel));
api.post("/admin-accion", admin.soloEquipo, r(admin.accion));
app.use("/api", api);

app.use((_req, res) => res.status(404).json({ error: "Ruta no encontrada." }));

// Errores: 4xx con un texto amable (el frontend lo lee en voz alta); el resto, 500 sin detalles
app.use((e, req, res, _next) => {
  if (e instanceof ErrorAmable) return res.status(e.status).json({ error: e.message, ...(e.campo && { campo: e.campo }), ...(e.politica && { politica: true }), ...e.datos });
  if (e.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: "Ese archivo es muy grande. Mándelo por WhatsApp, o grabe uno más corto." });
  if (e.type === "entity.parse.failed") return res.status(400).json({ error: "No entendí lo que me mandó." });
  if (e.status >= 400 && e.status < 500) return res.status(e.status).json({ error: "No pude hacer eso. ¿Lo intentamos de nuevo?" });
  console.error(`[${req.method} ${req.path}]`, e);
  res.status(500).json({ error: "Algo falló en el servidor." });
});

// Limpieza cada hora: borradores de más de 24 h, sesiones vencidas, intentos viejos
const limpiar = () => Promise.all([pool.query("select public.limpiar_saberes()"), historias.limpiarBorradores()])
  .catch((e) => console.warn("[limpieza]", e.message));
setInterval(limpiar, 60 * 60 * 1000).unref();
limpiar();

app.listen(PORT, (error) => {
  if (error) {
    console.error(`No pude iniciar el backend: ${error.message}`);
    process.exit(1);
  }
  const faltan = ["OPENROUTER_API_KEY", "ZAVUDEV_API_KEY", "ZAVU_WEBHOOK_SECRET", "URL_PUBLICA", "SABERES_PROXY_KEY", "ADMIN_CLAVE"].filter((k) => !process.env[k]);
  console.log(`SABERES backend en http://localhost:${PORT}`
    + (faltan.length ? ` · sin ${faltan.join(", ")} (funciona con respaldos)` : "")
    + (hayAlmacenamiento() ? "" : " · media en carpeta local (solo desarrollo)"));
});
