// =========================================================
// SABERES · Backend de producción
// Cumple el contrato de docs/API.md. El frontend (Vercel) lo llama a través de su proxy:
//   navegador → Vercel /api/<ruta> → SABERES_API + /api/<ruta> → aquí
// Zavu (WhatsApp) llama directo a /webhooks/zavu.
// =========================================================
import "dotenv/config";
import express from "express";
import { pool } from "./db.js";
import { anotarErrorServidor, borrarErroresViejos, versionServidor } from "./errores.js";
import { CARPETA_LOCAL, hayAlmacenamiento } from "./media.js";
import * as admin from "./rutas/admin.js";
import * as aprendizaje from "./rutas/aprendizaje.js";
import * as bienestar from "./rutas/bienestar.js";
import * as errores from "./rutas/errores.js";
import * as guias from "./rutas/guias.js";
import { indicadores } from "./rutas/indicadores.js";
import * as historias from "./rutas/historias.js";
import { hogar } from "./rutas/hogar.js";
import * as lecciones from "./rutas/lecciones.js";
import { medicion, medir } from "./rutas/medicion.js";
import { preguntasGuia, responderGuia, seguimiento } from "./rutas/preguntas.js";
import * as preguntas from "./rutas/preguntar.js";
import * as tarjeta from "./rutas/tarjeta.js";
import { cobrosDelMes } from "./tarjeta.js";
import { recibirArchivo, subirCurso } from "./rutas/subir.js";
import {
  activarCodigo, aceptarCondiciones, borrarCuenta, cambiarClave, cuenta, miPlan, planes, entrar, estadoEntrada, infoCodigo, pedirCodigo, pedirEntrada, perfil, registro, salir, verificarCodigo,
} from "./rutas/usuarios.js";
import { voz } from "./rutas/voz.js";
import { conSesion, cualquierSesion, sesionOpcional } from "./sesion.js";
import { ErrorAmable, enUnaLinea, errorSinDatos } from "./util.js";
import { borrarPendientes, limpiarGuias } from "./borrado.js";
import { misDatos } from "./rutas/datos.js";
import { montarZavu, vueltaCuidado } from "./zavu.js";
import { alUsarIA, siHayPresupuesto } from "../../supabase/functions/api/ia.js";
import { modoGratis } from "./acceso.js";

// Cada llamada a la IA queda anotada (panel del equipo: cuánto cuesta por día y por guía)
alUsarIA((u) => {
  pool.query(
    "insert into public.uso_ia (modelo, ms, tokens_entrada, tokens_salida, costo_usd, ok, servicio, unidades) values ($1, $2, $3, $4, $5, $6, $7, $8)",
    [String(u.modelo || "?").slice(0, 120), u.ms ?? null, u.entrada ?? null, u.salida ?? null, Number.isFinite(u.costo) ? u.costo : null, u.ok !== false,
      u.servicio || "texto", Number.isFinite(u.unidades) ? Math.round(u.unidades) : null],
  ).catch((e) => console.warn("[IA] no pude anotar el uso:", e.message));
  if (Number.isFinite(u.costo)) gastadoHoy += u.costo;
});

// Tope de gasto en IA por día (hora de Chile), en dólares: IA_TOPE_DIA_USD. Sin ella: USD 3 en el
// plan Gratis y sin tope cuando se cobra. Pasado el tope, todo sigue con los respaldos sin IA hasta mañana.
const tope = () => Number(process.env.IA_TOPE_DIA_USD) || (modoGratis() ? 3 : 0);
let gastadoHoy = 0, avisado = false;
const revisarGasto = () => pool.query(
  `select coalesce(sum(costo_usd), 0)::float as n from public.uso_ia
   where creado_en >= date_trunc('day', now() at time zone 'America/Santiago') at time zone 'America/Santiago'`)
  .then(({ rows }) => {
    gastadoHoy = rows[0].n;
    if (tope() && gastadoHoy >= tope() && !avisado) console.error(`[IA] se alcanzó el tope del día (USD ${tope()}): sigue sin IA hasta mañana`);
    avisado = tope() > 0 && gastadoHoy >= tope();
  })
  .catch((e) => console.warn("[IA] no pude revisar el gasto del día:", e.message));
revisarGasto();
setInterval(revisarGasto, 60 * 1000).unref();
siHayPresupuesto(() => !tope() || gastadoHoy < tope());

const PORT = Number(process.env.PORT) || 8787;
const app = express();
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.set({ "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer",
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    // Aquí no hay páginas: si alguien logra que una respuesta se abra como tal, no puede cargar ni ejecutar nada
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'" });
  next();
});

// Antes de express.json(): la firma de Zavu se calcula sobre el cuerpo crudo
montarZavu(app);

// «version»: el commit que corre (lo pone Render). La compara con main scripts/vigia-produccion.mjs
app.get("/salud", async (_req, res) => {
  const version = versionServidor();
  try {
    await pool.query("select 1");
    res.json({ ok: true, version });
  } catch {
    res.status(503).json({ ok: false, version });
  }
});

// Sin almacenamiento (desarrollo), los audios y videos se sirven desde aquí
if (!hayAlmacenamiento()) app.use("/media", express.static(CARPETA_LOCAL, { maxAge: "1d", fallthrough: false }));

app.use("/api/error", express.json({ limit: "2kb" }));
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
// Código de una municipalidad, centro o club: ver de quién es y activar la cuenta con él
api.post("/ver-codigo", r(infoCodigo));
api.post("/activar-codigo", cualquierSesion, r(activarCodigo));
// Cuenta: salir (aunque el pago haya vencido), datos frescos, perfil, palabra clave y borrar la cuenta
api.post("/salir", cualquierSesion, r(salir));
// Condiciones de uso: «Leí y acepto» (también con el acceso vencido o pendiente)
api.post("/condiciones", cualquierSesion, r(aceptarCondiciones));
api.get("/cuenta", conSesion, r(cuenta));
// Copia de todos sus datos (acceso y portabilidad)
api.get("/mis-datos", conSesion, r(misDatos));
api.get("/mi-plan", conSesion, r(miPlan));
api.get("/planes", r(planes));
// Pago con tarjeta (Webpay Oneclick): inscribir la tarjeta, la vuelta desde Transbank, el resultado y dejar el cobro
api.post("/tarjeta-inscribir", cualquierSesion, r(tarjeta.empezar));
api.all("/tarjeta-vuelta", express.urlencoded({ extended: false, limit: "10kb" }), r(tarjeta.vuelta));
api.post("/tarjeta-listo", cualquierSesion, r(tarjeta.listo));
api.post("/tarjeta-quitar", conSesion, r(tarjeta.quitar));
api.post("/perfil", conSesion, r(perfil));
api.post("/cambiar-clave", conSesion, r(cambiarClave));
api.post("/borrar-cuenta", conSesion, r(borrarCuenta));
// Acceso solo con pago: sin sesión se ve el catálogo (títulos) y la guía de muestra completa; lo demás pide cuenta
api.get("/guias", sesionOpcional, r(guias.listar));
api.post("/buscar", conSesion, r(guias.buscar));
api.post("/ayuda", sesionOpcional, r(guias.ayuda));
api.post("/ensenar", conSesion, r(guias.ensenar));
api.post("/publicar", conSesion, r(guias.publicar));
api.post("/descartar", conSesion, r(guias.descartar));
api.post("/completar", conSesion, r(aprendizaje.completar));
api.post("/agradecer", conSesion, r(aprendizaje.agradecer));
api.post("/certificados", conSesion, r(aprendizaje.certificados));
api.post("/aprendi", conSesion, r(aprendizaje.aprendi));
api.get("/gracias", conSesion, r(aprendizaje.gracias));
api.get("/hogar", conSesion, r(hogar));
api.get("/lecciones", conSesion, r(lecciones.listar));
api.post("/lecciones", conSesion, r(lecciones.crear));
api.post("/publicar-leccion", conSesion, r(lecciones.publicar));
api.post("/subir-curso", conSesion, r(recibirArchivo), r(subirCurso));
api.get("/historias", conSesion, r(historias.listar));
api.post("/subir-historia", conSesion, r(recibirArchivo), r(historias.subir));
api.post("/publicar-historia", conSesion, r(historias.publicar));
api.post("/borrar-historia", conSesion, r(historias.borrar));
api.post("/me-gusta", conSesion, r(historias.meGusta));
api.post("/preguntas-autor", sesionOpcional, r(preguntas.deGuia));
api.post("/preguntar", conSesion, r(preguntas.preguntar));
api.get("/mis-preguntas", conSesion, r(preguntas.mias));
api.post("/responder", conSesion, r(preguntas.responder));
// Frases ya guardadas: para todos. Generar una frase nueva (cuesta): solo con sesión
api.post("/voz", sesionOpcional, r(voz));
// Uso y aprendizaje. /medir reconoce a la persona por su cuenta: medir no renueva la sesión ni responde 401/403
api.post("/medir", r(medir));
api.post("/medicion", conSesion, r(medicion));
api.post("/preguntas-guia", conSesion, r(preguntasGuia));
api.post("/responder-guia", conSesion, r(responderGuia));
api.get("/seguimiento", conSesion, r(seguimiento));
// Soledad: con un permiso aparte. Al equipo solo le llegan cifras de grupos de 10 o más
api.get("/bienestar", conSesion, r(bienestar.estado));
api.post("/bienestar", conSesion, r(bienestar.responder));
api.post("/bienestar-permiso", conSesion, r(bienestar.permiso));
// La página avisa que algo falló (sin sesión, sin datos de la persona)
api.post("/error", r(errores.recibir));
// Panel del equipo (public/admin.html): solo con ADMIN_CLAVE
api.get("/admin", admin.soloEquipo, r(admin.panel));
api.post("/admin-accion", admin.soloEquipo, r(admin.accion));
api.post("/admin-cuentas", admin.soloEquipo, r(admin.cuentas));
api.post("/admin-pago", admin.soloEquipo, r(admin.registrarPago));
api.post("/admin-cuenta", admin.soloEquipo, r(admin.estadoCuenta));
api.get("/admin-bienestar", admin.quienMira, r(bienestar.resumenEquipo));
api.post("/admin-indicadores", admin.quienMira, r(indicadores));
app.use("/api", api);

app.use((_req, res) => res.status(404).json({ error: "Ruta no encontrada." }));

// Errores: 4xx con un texto amable (el frontend lo lee en voz alta); el resto, 500 sin detalles
app.use((e, req, res, _next) => {
  if (e instanceof ErrorAmable) return res.status(e.status).json({ error: e.message, ...(e.campo && { campo: e.campo }), ...(e.politica && { politica: true }), ...e.datos });
  if (e.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: "Ese archivo es muy grande. Mándelo por WhatsApp, o grabe uno más corto." });
  if (e.type === "entity.parse.failed") return res.status(400).json({ error: "No entendí lo que me mandó." });
  if (e.status >= 400 && e.status < 500) return res.status(e.status).json({ error: "No pude hacer eso. ¿Lo intentamos de nuevo?" });
  console.error("[%s %s]", req.method, enUnaLinea(req.path), errorSinDatos(e));
  anotarErrorServidor(e, req);
  res.status(500).json({ error: "Algo falló en el servidor." });
});

// Limpieza cada hora: borradores de más de 24 h, sesiones vencidas, intentos y errores viejos, mediciones y respuestas de más de 13 meses
const limpiar = () => Promise.all([
  pool.query("select public.limpiar_saberes()"), pool.query("select public.limpiar_medicion()"), pool.query("select public.limpiar_bienestar()"),
  historias.limpiarBorradores(), limpiarGuias(), borrarErroresViejos(),
])
  .then(() => borrarPendientes())
  .catch((e) => console.warn("[limpieza]", e.message));
setInterval(limpiar, 60 * 60 * 1000).unref();
limpiar();

// Cobro mensual con tarjeta: cada 30 minutos, a quien le vence el acceso en menos de un día
const cobrarMes = () => cobrosDelMes().catch((e) => console.warn("[tarjeta] cobros del mes:", e.message));
setInterval(cobrarMes, 30 * 60 * 1000).unref();
setTimeout(cobrarMes, 60 * 1000).unref();

// Saber cómo está, por WhatsApp (apagado salvo CUIDADO=1): cada 5 minutos, a quien le toca
setInterval(vueltaCuidado, 5 * 60 * 1000).unref();

const servidor = app.listen(PORT, (error) => {
  if (error) {
    console.error(`No pude iniciar el backend: ${error.message}`);
    process.exit(1);
  }
  const faltan = ["OPENROUTER_API_KEY", "ZAVUDEV_API_KEY", "ZAVU_WEBHOOK_SECRET", "URL_PUBLICA", "SABERES_PROXY_KEY"].filter((k) => !process.env[k]);
  if (!admin.llavesDelEquipo().length) faltan.push("ADMIN_CLAVES");
  console.log(`SABERES backend en http://localhost:${PORT}`
    + (faltan.length ? ` · sin ${faltan.join(", ")} (funciona con respaldos)` : "")
    + (hayAlmacenamiento() ? "" : " · media en carpeta local (solo desarrollo)"));
});
// Nadie necesita más de 2 minutos para mandar un pedido: corta las conexiones que se quedan abiertas a propósito
servidor.requestTimeout = 120 * 1000;

// Render avisa con SIGTERM antes de reemplazar el servidor: se termina lo que está en curso y se cierra
let cerrando = false;
for (const senal of ["SIGTERM", "SIGINT"]) process.on(senal, () => {
  if (cerrando) return;
  cerrando = true;
  setTimeout(() => process.exit(0), 25 * 1000).unref();
  servidor.close(() => pool.end().catch(() => {}).finally(() => process.exit(0)));
  servidor.closeIdleConnections();
});
process.on("unhandledRejection", (e) => console.error("[servidor] error sin atender:", errorSinDatos(e)));
