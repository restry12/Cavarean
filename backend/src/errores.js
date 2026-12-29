// SABERES · Errores que le pasan a la gente: se limpian y se agrupan en la tabla «errores» (panel → Errores).
// Regla dura: nunca se guarda lo que la persona dijo o escribió, ni nombres, teléfonos, códigos o llaves.
// Por eso el texto de un error solo se guarda si calza con uno conocido del navegador, de Node o de Postgres.
// Si no calza queda «sin texto», con su archivo y su línea, que alcanza para encontrarlo.
import { createHash } from "node:crypto";
import { q } from "./db.js";

export const SIN_TEXTO = "sin texto, porque podría traer datos de una persona";

// Las partes que cambian solo pueden ser nombres de variables, tablas o columnas
const ID = String.raw`[A-Za-z_$][\w$]{0,40}`;
const CADENA = String.raw`${ID}(?:\??\.${ID}){0,5}`;
const CONOCIDOS = [
  // Navegador y Node
  String.raw`${CADENA} is not (?:defined|a function|iterable|a constructor|an object(?: \(evaluating '${CADENA}'\))?)`,
  String.raw`${CADENA} is (?:null|undefined)`,
  String.raw`Can(?:no|')t (?:read|set) propert(?:y|ies) of (?:undefined|null)(?: \((?:reading|setting) '(?:${ID}|\d{1,3})'\))?`,
  String.raw`can't access property "${ID}"`,
  String.raw`Can't find variable: ${ID}`,
  String.raw`Cannot access '${ID}' before initialization`,
  String.raw`Failed to execute '${ID}' on '${ID}'`,
  "Assignment to constant variable", "Invalid array length", "Invalid time value", "Maximum call stack size exceeded",
  "Unexpected end of (?:JSON )?input", "Unexpected token", "JSON Parse error", String.raw`JSON\.parse`,
  "Failed to fetch", "Load failed", "NetworkError when attempting to fetch resource", "fetch failed",
  "(?:The|This) operation was aborted", "The user aborted a request", "signal is aborted without reason",
  String.raw`connect E[A-Z]{3,20}`, String.raw`(?:read|write) E[A-Z]{3,20}`,
  // Postgres
  String.raw`relation "${CADENA}" does not exist`,
  String.raw`column "?${CADENA}"?(?: of relation "${ID}")? does not exist`,
  String.raw`(?:duplicate key value|insert or update on table "${ID}"|new row for relation "${ID}") violates (?:unique|foreign key|check) constraint "${ID}"`,
  String.raw`null value in column "${ID}" of relation "${ID}" violates not-null constraint`,
  String.raw`invalid input syntax for type ${ID}`, "syntax error at or near", "invalid byte sequence for encoding", "deadlock detected",
  "canceling statement due to statement timeout", "Connection terminated", "timeout exceeded when trying to connect",
].map((t) => new RegExp(`^${t}(?![\\w$])`));

/** Texto de un error → solo la parte conocida; lo que venga después (ahí van los datos) se bota. */
export function limpiarMensaje(nombre, mensaje) {
  const tipo = /^(?:[A-Z][A-Za-z]{2,30})?Error$/.test(nombre) ? nombre : "Error";
  const t = String(mensaje ?? "").slice(0, 400);
  const parte = CONOCIDOS.map((re) => re.exec(t)?.[0]).find(Boolean);
  return `${tipo}: ${parte && !/\d{5}/.test(parte) ? parte : SIN_TEXTO}`;
}

const calza = (re, x) => (typeof x === "string" && re.test(x) ? x : "");
const versionLimpia = (v) => calza(/^[0-9a-f]{7,40}$/, v);

// ---------- Lo que manda la página (public/vigia.js) ----------
const SIN_PERMISO = "la persona no dio permiso", NO_HAY = "el aparato no tiene o no lo encuentra";
const MICROFONO = {
  "not-allowed": SIN_PERMISO, NotAllowedError: SIN_PERMISO, "service-not-allowed": "el navegador no deja usar el reconocimiento de voz",
  "audio-capture": NO_HAY, NotFoundError: NO_HAY, NotReadableError: "lo está usando otro programa",
  network: "el reconocimiento de voz no tuvo conexión", "language-not-supported": "el reconocimiento de voz no habla español",
  NotSupportedError: "el navegador no sabe grabar", SecurityError: "el navegador lo bloqueó",
};
const FALLA_API = { tiempo: "no contestó a tiempo", red: "no se pudo alcanzar" };

/** Cuerpo de POST /api/error → fila lista para guardar, o null si no se entiende. */
export function errorDePagina(b) {
  if (!b || typeof b !== "object") return null;
  let mensaje, donde = "";
  if (b.tipo === "codigo") {
    mensaje = limpiarMensaje(b.nombre, b.mensaje);
    const archivo = calza(/^[a-z0-9-]{1,40}\.(?:js|html)$/, b.archivo);
    if (archivo) donde = `public/${archivo}${Number.isInteger(b.linea) && b.linea > 0 && b.linea < 1e5 ? `:${b.linea}` : ""}`;
  } else if (b.tipo === "api") {
    const ruta = calza(/^[a-z]+(?:-[a-z]+){0,3}$/, String(b.ruta ?? "").slice(0, 40));
    const falla = Number.isInteger(b.estado) && b.estado >= 200 && b.estado < 600 ? `respondió ${b.estado}`
      : Object.hasOwn(FALLA_API, b.estado) ? FALLA_API[b.estado] : "";
    if (!ruta || !falla) return null;
    mensaje = `/api/${ruta} ${falla}`;
  } else if (b.tipo === "microfono") {
    mensaje = `Micrófono: ${Object.hasOwn(MICROFONO, b.codigo) ? MICROFONO[b.codigo] : "falló por otra causa"}`;
  } else return null;
  return {
    origen: "pagina", mensaje, donde, version: versionLimpia(b.version),
    pantalla: calza(/^[a-z][a-z-]{0,30}$/, b.pantalla),
    navegador: calza(/^(?:Chrome|Safari|Firefox|Edge|Samsung|Otro) en (?:Android|iPhone o iPad|computador)$/, b.navegador),
  };
}

// ---------- Lo que falla en este servidor ----------
export const versionServidor = () => versionLimpia(process.env.RENDER_GIT_COMMIT) || null;

export function errorDeServidor(e, metodo, camino) {
  // La primera línea de la pila que es nuestra (backend/; «supabase/» por los registros antiguos), sin las librerías
  const linea = String(e?.stack || "").split("\n").find((l) => !l.includes("node_modules") && /\/(?:backend|supabase)\/[\w./-]+\.js:\d+/.test(l));
  const codigo = calza(/^(?:[0-9A-Z]{5}|E[A-Z]{3,20})$/, e?.code);
  return {
    origen: "servidor",
    mensaje: limpiarMensaje(e?.name === "error" ? "Error" : e?.name, e?.message) + (codigo && ` [${codigo}]`),
    donde: linea ? /\/((?:backend|supabase)\/(?:src|functions|scripts)\/[\w./-]+\.js:\d+)/.exec(linea)?.[1]?.slice(0, 120) || "" : "",
    pantalla: calza(/^[A-Z]{3,7} \/(?:api|webhooks)\/[a-z]+(?:-[a-z]+){0,3}$/, `${metodo} ${camino}`).slice(0, 60),
    version: versionServidor() || "", navegador: "",
  };
}

// ---------- Guardar ----------
// La versión, el navegador y la pantalla no separan errores: se ve los de la última vez
const huella = (x) => "e-" + createHash("sha256")
  .update([x.origen, x.mensaje, x.donde || x.pantalla].join("|")).digest("hex").slice(0, 16);

/** Suma uno al error (o lo crea). Si estaba resuelto, se vuelve a abrir. */
export const guardarError = (x) => q(
  `insert into public.errores as e (id, origen, mensaje, donde, pantalla, version, navegador)
   values ($1, $2, $3, $4, $5, $6, $7)
   on conflict (id) do update set veces = e.veces + 1, ultima_vez = now(),
     pantalla = excluded.pantalla, version = excluded.version, navegador = excluded.navegador,
     reabierto_en = case when e.resuelto_en is not null then now() else e.reabierto_en end, resuelto_en = null`,
  [huella(x), x.origen, x.mensaje, x.donde, x.pantalla, x.version, x.navegador]);

/** Anota una falla del servidor sin esperar y sin fallar nunca (la base puede ser justo lo que falló). */
export function anotarErrorServidor(e, req) {
  try {
    guardarError(errorDeServidor(e, req.method, req.path)).catch((x) => console.warn("[errores] no se pudo anotar:", x.message));
  } catch (x) { console.warn("[errores]", x.message); }
}

// Los avisos de la página no piden sesión, así que cualquiera puede inventarlos: los que llegaron una sola vez van al final,
// para que no tapen los del servidor ni los que se repiten
export const SUELTOS_AL_FINAL = "(origen = 'pagina' and veces = 1)";
// Cada hora: se borra lo que no pasa hace 90 días, y quedan a lo más 500 (nadie llena la base inventando errores)
export const borrarErroresViejos = () => q(
  `delete from public.errores where ultima_vez < now() - interval '90 days'
     or id in (select id from public.errores order by resuelto_en is not null, ${SUELTOS_AL_FINAL}, ultima_vez desc offset 500)`);
