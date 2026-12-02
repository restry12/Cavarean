// SABERES · Sesión: la persona se identifica SOLO por su token (Authorization: Bearer <token>)
import { una } from "./db.js";
import { falla, hashToken } from "./util.js";

const SESION_VENCIDA = "Su sesión se cerró. Por favor, entre de nuevo con su nombre y su palabra clave.";

async function usuarioDelToken(req) {
  const m = /^Bearer\s+(\S+)$/i.exec(req.get("authorization") || "");
  if (!m) return null;
  const u = await una(
    `select u.* from public.sesiones s join public.usuarios u on u.id = s.usuario_id
     where s.token_hash = $1 and s.vence_en > now()`, [hashToken(m[1])]);
  if (!u) throw falla(401, SESION_VENCIDA);
  return u;
}

// Sesión opcional: sin token → req.usuario = null. Con token que no sirve → 401.
export async function sesionOpcional(req, _res, next) {
  try { req.usuario = await usuarioDelToken(req); next(); } catch (e) { next(e); }
}

// Sesión obligatoria
export async function conSesion(req, _res, next) {
  try {
    req.usuario = await usuarioDelToken(req);
    if (!req.usuario) throw falla(401, SESION_VENCIDA);
    next();
  } catch (e) { next(e); }
}
