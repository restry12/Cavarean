// SABERES · Sesión: la persona se identifica SOLO por su token (Authorization: Bearer <token>)
// y solo entra con su acceso pagado al día (ver acceso.js).
import { q, una } from "./db.js";
import { accesoActivo, sinAcceso } from "./acceso.js";
import { falla, hashToken } from "./util.js";

const SESION_VENCIDA = "Su sesión se cerró. Por favor, entre de nuevo.";
// Sesión de 30 días que se renueva al usarla (sin escribir en la base en cada pedido: a lo más una vez por hora)
const DIAS_SESION = 30;
// En un aparato compartido (un centro, una biblioteca) la sesión se cierra sola tras 30 minutos sin uso
export const MINUTOS_COMPARTIDA = 30;
// Aunque se use todos los días, una sesión no dura para siempre: 180 días (12 horas en un aparato compartido)
const DIAS_MAXIMO = 180, HORAS_MAXIMO_COMPARTIDA = 12;

export const tokenDe = (req) => /^Bearer\s+(\S+)$/i.exec(req.get("authorization") || "")?.[1] || null;

async function usuarioDelToken(req) {
  const token = tokenDe(req);
  if (!token) return null;
  const hash = hashToken(token);
  const u = await una(
    `select u.*, s.compartida as sesion_compartida,
            (s.ultimo_uso < now() - interval '1 hour') as renovar
     from public.sesiones s join public.usuarios u on u.id = s.usuario_id
     where s.token_hash = $1 and s.vence_en > now()
       and (not s.compartida or s.ultimo_uso > now() - make_interval(mins => $2))
       and s.creado_en > now() - case when s.compartida then make_interval(hours => $3) else make_interval(days => $4) end`,
    [hash, MINUTOS_COMPARTIDA, HORAS_MAXIMO_COMPARTIDA, DIAS_MAXIMO]);
  if (!u) {
    // Vencida o abandonada en un aparato compartido: se borra para que no sirva más
    await q("delete from public.sesiones where token_hash = $1", [hash]).catch(() => {});
    throw falla(401, SESION_VENCIDA);
  }
  // Compartida: cada uso cuenta (la cuenta regresiva es corta). Personal: se renueva cada hora como máximo
  if (u.sesion_compartida || u.renovar) {
    q(`update public.sesiones set ultimo_uso = now(),
         vence_en = greatest(vence_en, now() + make_interval(days => $2)) where token_hash = $1`, [hash, DIAS_SESION])
      .catch((e) => console.warn("[sesion] no se renovó:", e.message));
  }
  req.tokenHash = hash;
  delete u.renovar;
  return u;
}

// Con token pero sin acceso pagado: 403 { sinPago }. La página lleva a «Renovar».
function conAcceso(u) {
  if (u && !accesoActivo(u)) throw sinAcceso(u);
  return u;
}

// Sesión opcional: sin token → req.usuario = null. Con token que no sirve → 401; sin pago → 403.
export async function sesionOpcional(req, _res, next) {
  try { req.usuario = conAcceso(await usuarioDelToken(req)); next(); } catch (e) { next(e); }
}

// Sesión obligatoria, con acceso pagado
export async function conSesion(req, _res, next) {
  try {
    req.usuario = conAcceso(await usuarioDelToken(req));
    if (!req.usuario) throw falla(401, SESION_VENCIDA);
    next();
  } catch (e) { next(e); }
}

// Solo saber quién es, aunque su acceso haya vencido (para «Salir»)
export async function cualquierSesion(req, _res, next) {
  try { req.usuario = await usuarioDelToken(req).catch(() => null); next(); } catch (e) { next(e); }
}
