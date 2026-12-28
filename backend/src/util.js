// SABERES · Utilidades compartidas por las rutas
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { q, transaccion, una } from "./db.js";

const scryptAsync = promisify(scrypt);

// Error que se le lee a la persona: corto, amable y en "usted"
export class ErrorAmable extends Error {
  constructor(status, mensaje) {
    super(mensaje);
    this.status = status;
  }
}
export const falla = (status, mensaje) => new ErrorAmable(status, mensaje);

export const norm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
  .replace(/[^a-z0-9ñ\s]/g, " ").replace(/\s+/g, " ").trim();
export const mayus = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
// La página «Tu hogar», para los WhatsApp. Vacío si no se sabe la dirección del sitio
export const enlaceHogar = () => (process.env.URL_PUBLICA ? `${process.env.URL_PUBLICA.replace(/\/+$/, "")}/hogar?utm_source=whatsapp` : "");
export const primerNombre = (n) => String(n || "").trim().split(/\s+/)[0] || "";
// Pasa a "usted" lo que la persona dijo de sí misma, para que SABERES se lo diga a ella:
// "tener mi propio restaurante" → "tener su propio restaurante"; "dedicarme a pintar" → "dedicarse a pintar".
// Sin IA: funciona igual aunque la IA no responda. Las citas textuales («Usted nos contó: …») no se pasan.
// «me» suelto no se toca: «que me vieran» sería «que la/lo vieran» y no sabemos cuál
const A_USTED = { mi: "su", mis: "sus", "mí": "usted", irme: "irse", conmigo: "consigo", "mío": "suyo", "mía": "suya", "míos": "suyos", "mías": "suyas" };
// Terminan como «dedicarme» pero no son un verbo + «me»
const NO_ENCLITICO = new Set(["duerme", "firme", "afirme", "confirme", "enferme", "informe", "conforme", "enorme", "uniforme"]);
export function aUsted(texto) {
  return String(texto ?? "").replace(/(^|[^\p{L}])(\p{L}+)(?=[^\p{L}]|$)/gu, (todo, antes, palabra) => {
    const p = palabra.toLowerCase();
    let nueva = A_USTED[p];
    // dedicarme → dedicarse, jubilándome → jubilándose
    if (!nueva && !NO_ENCLITICO.has(p)) nueva = p.match(/^(\p{L}{2,}(?:ar|er|ir|ír|ndo))me$/u)?.[1]?.concat("se");
    if (!nueva) return todo;
    if (palabra[0] !== palabra[0].toLowerCase()) nueva = nueva[0].toUpperCase() + nueva.slice(1);
    return antes + nueva;
  });
}

export const textoCorto = (x, max) => String(x ?? "").replace(/\s+/g, " ").trim().slice(0, max);

// "9 1234 5678", "569…", "+569…" → "+569XXXXXXXX". "ninguno" o vacío → ""
export function telefonoLimpio(t) {
  if (/^\s*(ninguno|no tengo|no)\s*$/i.test(String(t ?? ""))) return "";
  const d = String(t ?? "").replace(/[^\d+]/g, "");
  const n = d.replace(/^\+/, "");
  if (/^9\d{8}$/.test(n)) return "+56" + n;
  if (/^569\d{8}$/.test(n)) return "+" + n;
  if (n.length >= 8 && n.length <= 15) return "+" + n;
  return "";
}

// Celular chileno, para entrar con WhatsApp: "9 1234 5678", "+56 9 1234 5678", "56912345678" → "+56912345678".
// Cualquier otro → "" (el código por WhatsApp solo se manda a celulares de Chile)
export function celularChileno(t) {
  const d = String(t ?? "").replace(/\D/g, "").replace(/^00/, "");
  if (/^9\d{8}$/.test(d)) return "+56" + d;
  if (/^569\d{8}$/.test(d)) return "+" + d;
  return "";
}

// Links y teléfonos: nunca van en mensajes ni guías (es el formato de las estafas)
export const CONTACTO = /https?:\/\/|www\.|\b[\w-]+\.(?:cl|com|net|org|ly)\b|(?:\d[\s.-]?){7,}/i;
export function notaSegura(mensaje) {
  const nota = textoCorto(mensaje, 200);
  return nota && !CONTACTO.test(nota) ? nota : "";
}

// ---------- Palabra clave (scrypt) ----------
const N = 16384, R = 8, P = 1, LARGO = 32;
export async function hashClave(clave) {
  const sal = randomBytes(16);
  const h = await scryptAsync(clave, sal, LARGO, { N, r: R, p: P });
  return `scrypt$${N}$${R}$${P}$${sal.toString("base64")}$${h.toString("base64")}`;
}
// scrypt ocupa el procesador a propósito. De a dos a la vez: muchos intentos juntos no pueden dejar pegado el servidor.
const turnos = { max: 2, enUso: 0, espera: [], maxEspera: 200 };
async function conTurno(fn) {
  if (turnos.enUso < turnos.max) turnos.enUso++;
  else {
    if (turnos.espera.length >= turnos.maxEspera) throw falla(503, "Hay mucha gente entrando a la vez. Espere un momento y vuelva a probar.");
    await new Promise((seguir) => turnos.espera.push(seguir));
  }
  try { return await fn(); } finally {
    const siguiente = turnos.espera.shift();
    if (siguiente) siguiente(); else turnos.enUso--;
  }
}
export async function claveCorrecta(clave, guardado) {
  const [tipo, n, r, p, sal, h] = String(guardado || "").split("$");
  if (tipo !== "scrypt" || !h) return false;
  const esperado = Buffer.from(h, "base64");
  const calculado = await conTurno(() => scryptAsync(clave, Buffer.from(sal, "base64"), esperado.length, { N: +n, r: +r, p: +p }));
  return timingSafeEqual(calculado, esperado);
}

// ---------- Tokens de sesión: al navegador va el token; a la base, su hash ----------
export const hashToken = (t) => createHash("sha256").update(String(t)).digest("hex");
// c: cliente de una transacción, si la sesión tiene que nacer junto con otra escritura
// compartida: el aparato lo usan otras personas (un centro): la sesión se cierra tras 30 min sin uso
export async function crearSesion(usuarioId, c = { query: q }, { compartida = false } = {}) {
  const token = randomBytes(32).toString("base64url");
  await c.query("insert into public.sesiones (token_hash, usuario_id, compartida) values ($1, $2, $3)",
    [hashToken(token), usuarioId, compartida === true]);
  return token;
}

// IP real de la persona, para los límites de intentos.
// El proxy del frontend (Vercel) pone la IP de la persona al principio de X-Forwarded-For y manda
// X-Saberes-Proxy con SABERES_PROXY_KEY. Si alguien llama directo al backend, podría inventar esa
// cabecera: sin la llave se usa la última IP (la que agrega el proxy de Render, que no se puede falsear).
const llaveProxy = () => process.env.SABERES_PROXY_KEY || "";
function esDelProxy(req) {
  const llave = Buffer.from(llaveProxy());
  const recibida = Buffer.from(String(req.get("x-saberes-proxy") || ""));
  return llave.length > 0 && recibida.length === llave.length && timingSafeEqual(recibida, llave);
}
export function ipDe(req) {
  const ips = String(req.get("x-forwarded-for") || "").split(",").map((s) => s.trim()).filter(Boolean);
  // Sin llave configurada (desarrollo, pruebas) se confía en la primera
  const ip = !llaveProxy() || esDelProxy(req) ? ips[0] : ips.at(-1);
  return (ip || req.socket.remoteAddress || "").slice(0, 64);
}

// ---------- Límite de intentos ----------
// Cuenta los intentos de `clave` en la ventana; si llegó al máximo, responde 429.
// Se guarda el hash de la clave (que suele incluir la IP), no la IP.
export async function limitar(clave, { max, minutos, mensaje = "Hubo muchos intentos. Espere unos minutos y vuelva a probar." }) {
  const k = hashToken(clave);
  const r = await una(
    `with previos as (
       select count(*)::int n from public.limites where clave = $1 and creado_en > now() - make_interval(mins => $2)
     ), nuevo as (
       insert into public.limites (clave, guardar_hasta) select $1, now() + make_interval(mins => $2) from previos where n < $3 returning 1
     )
     select n from previos`, [k, minutos, max]);
  if (r.n >= max) throw falla(429, mensaje);
}

// Para contar solo los fallos: se revisa ANTES de intentar (si no, el intento que acierta
// pasaría aunque ya hubiera muchos fallos) y se anota solo si falló.
export async function revisarFallos(clave, { max, minutos, mensaje = "Hubo muchos intentos. Espere unos minutos y vuelva a probar." }) {
  const r = await una(
    "select count(*)::int n from public.limites where clave = $1 and creado_en > now() - make_interval(mins => $2)",
    [hashToken(clave), minutos]);
  if (r.n >= max) throw falla(429, mensaje);
}
// minutos: la ventana más larga con que se revisa. veces: cuántos fallos cuenta
export const anotarFallo = (clave, { minutos = 120, veces = 1 } = {}) => q(
  "insert into public.limites (clave, guardar_hasta) select $1, now() + make_interval(mins => $2) from generate_series(1, $3::int)",
  [hashToken(clave), minutos, veces]);

// Anota los intentos ANTES de probar, de a uno por clave: muchos pedidos a la vez no pueden pasar todos la revisión
// antes de que se anote el primero. topes: [{ clave, veces, ventanas: [{ max, minutos }] }].
// Devuelve una función que los quita (se llama solo si el intento acertó).
export async function reservarIntentos(topes, mensaje = "Hubo muchos intentos. Espere unos minutos y vuelva a probar.") {
  const claves = topes.map((t) => hashToken(t.clave));
  const intento = randomUUID();
  await transaccion(async (c) => {
    for (const k of [...claves].sort()) await c.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [k]);
    for (const [i, { veces, ventanas }] of topes.entries()) {
      for (const { max, minutos } of ventanas) {
        const { rows: [r] } = await c.query(
          "select count(*)::int n from public.limites where clave = $1 and creado_en > now() - make_interval(mins => $2)", [claves[i], minutos]);
        if (r.n >= max) throw falla(429, mensaje);
      }
      await c.query(
        "insert into public.limites (clave, guardar_hasta, intento) select $1, now() + make_interval(mins => $2), $4 from generate_series(1, $3::int)",
        [claves[i], Math.max(...ventanas.map((v) => v.minutos)), veces, intento]);
    }
  });
  return () => q("delete from public.limites where clave = any($1) and intento = $2", [claves, intento]);
}

// Para los registros del servidor: se reconoce el número sin dejarlo escrito
export const telefonoOculto = (t) => String(t ?? "").replace(/\d(?=\d{3})/g, "•");
// Lo que viene de afuera va en una sola línea: nadie puede inventar líneas en el registro
export const enUnaLinea = (t) => String(t ?? "").replace(/[\r\n]/g, " ");
// Un error de Postgres trae en «detail» los datos de la fila (nombre, teléfono): al registro va solo lo que sirve para arreglarlo
export function errorSinDatos(e) {
  if (!e?.severity) return e;
  return `[postgres ${e.code}] ${[e.table, e.constraint, e.column, e.routine].filter(Boolean).join(" · ")}\n${String(e.stack || "").split("\n").slice(1).join("\n")}`;
}

// Igual que limitar, pero devuelve true/false en vez de responder 429
export async function dentroDelLimite(clave, opciones) {
  try { await limitar(clave, opciones); return true; } catch (e) { if (e.status === 429) return false; throw e; }
}
