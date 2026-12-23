// SABERES · Rutas del pago con tarjeta (ver tarjeta.js)
//   POST /api/tarjeta-inscribir { pase? }  → { url, token }: la página manda a la persona a Transbank
//   GET|POST /api/tarjeta-vuelta?TBK_TOKEN  → Transbank devuelve aquí a la persona; se termina la
//                                             inscripción, se cobra el primer mes y se la lleva a /?pago=…
//   POST /api/tarjeta-listo { pase? }       → cómo quedó su cuenta (y su sesión, si entró con el pase)
//   POST /api/tarjeta-quitar                 → deja el cobro automático
import { accesoActivo, accesoPagado, crearPase, leerPase, sinAcceso } from "../acceso.js";
import { q, una } from "../db.js";
import { cobrar, inscribir, quitarTarjeta, tarjetaDisponible, terminarInscripcion } from "../tarjeta.js";
import { falla, limitar } from "../util.js";
import { aUsuario, entregarSesion } from "./usuarios.js";
import { anotarMovimiento } from "../movimientos.js";

const urlPublica = () => (process.env.URL_PUBLICA || "http://localhost:3000").replace(/\/+$/, "");
const POR_CUENTA = { max: 10, minutos: 60, mensaje: "Ya lo intentó varias veces. Espere un rato y vuelva a probar." };

// Con su sesión (Mi plan, prueba gratis) o con el pase que recibe una cuenta sin pago al entrar
async function cuentaDe(req) {
  const id = req.usuario?.id || leerPase(req.body?.pase);
  if (!id) throw Object.assign(falla(400, "Pasó mucho rato. Entre de nuevo y vuelva a tocar «Pagar con tarjeta»."), { datos: { paseVencido: true } });
  const u = await una("select * from public.usuarios where id = $1", [id]);
  if (!u) throw falla(404, "No encontré su cuenta. Entre de nuevo, por favor.");
  return u;
}

export async function empezar(req, res) {
  const u = await cuentaDe(req);
  if (u.estado_acceso === "bloqueado") throw sinAcceso(u);
  if (!tarjetaDisponible()) throw falla(503, "El pago con tarjeta llega muy pronto. Mientras tanto, SABERES es gratis.");
  await limitar(`tarjeta:${u.id}`, POR_CUENTA);
  try {
    const ida = await inscribir(u, `${urlPublica()}/api/tarjeta-vuelta`);
    anotarMovimiento(u.id, "pago_empezado");
    res.json(ida);
  } catch (e) {
    console.error("[tarjeta] Transbank no respondió al inscribir:", e.message);
    throw falla(503, "La página de pago no respondió. Pruebe de nuevo en un rato.");
  }
}

// Transbank vuelve aquí (GET con la versión 1.2; también se acepta POST). Siempre termina en la página.
export async function vuelta(req, res) {
  const p = { ...req.query, ...(req.body && typeof req.body === "object" ? req.body : {}) };
  const token = String(p.TBK_TOKEN || "");
  const ir = (estado) => res.redirect(303, `/?pago=${estado}`);
  // Anuló en la página de Transbank, o se le acabó el tiempo
  if (!token || p.TBK_ORDEN_COMPRA || p.TBK_ID_SESION) {
    const { rows: [era] } = token ? await q("delete from public.tarjeta_inscripciones where token = $1 returning usuario_id", [token.slice(0, 64)]) : { rows: [] };
    if (era) anotarMovimiento(era.usuario_id, "pago_anulado");
    return ir("cancelado");
  }
  const r = await terminarInscripcion(token);
  if (r.error === "desconocida") return ir("error");
  if (r.error) { anotarMovimiento(r.u.id, "pago_rechazado"); return ir("rechazado"); }
  // Ya tenía el mes pagado (cambió de tarjeta, o se pasa desde un convenio): se cobra al vencer
  if (accesoPagado(r.u)) { anotarMovimiento(r.u.id, "tarjeta_inscrita"); return ir("tarjeta"); }
  const c = await cobrar(r.u, r.tarjeta);
  if (c.ok) { anotarMovimiento(r.u.id, "tarjeta_inscrita"); return ir("ok"); }
  // El primer cobro no pasó: la tarjeta no queda inscrita (que pruebe con otra)
  await quitarTarjeta(r.u.id);
  if (c.motivo === "rechazado") anotarMovimiento(r.u.id, "pago_rechazado");
  return ir(c.motivo === "rechazado" ? "rechazado" : "error");
}

export async function listo(req, res) {
  const u = await cuentaDe(req);
  if (accesoActivo(u)) {
    // Entró con el pase (no tenía sesión): ahora que pagó, recibe su sesión
    if (!req.usuario) return entregarSesion(req, res, u);
    return res.json(await aUsuario(u));
  }
  // Sin activar: lo mismo que la pantalla «Active su cuenta» necesita, con un pase nuevo
  res.json({ activo: false, ...sinAcceso(u).datos, pase: crearPase(u.id) });
}

export async function quitar(req, res) {
  if (await quitarTarjeta(req.usuario.id)) anotarMovimiento(req.usuario.id, "tarjeta_quitada");
  console.info(`[tarjeta] ${req.usuario.id} dejó el cobro automático`);
  res.json({ ok: true });
}
