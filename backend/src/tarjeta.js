// SABERES · Pago con tarjeta: Webpay Oneclick (Transbank), API REST v1.2
//   1. inscribir: Transbank entrega un token y la URL de su página; la persona escribe ahí su tarjeta.
//   2. terminarInscripcion: al volver, el token se cambia por un tbk_user (la tarjeta queda inscrita).
//   3. cobrar: con el tbk_user se cobra el mes, sin pedirle nada a la persona (también cada mes, solo).
// SABERES nunca ve ni guarda los números de la tarjeta: solo el tipo y los 4 últimos.
//
// Variables: TBK_COMERCIO (código del comercio Mall), TBK_COMERCIO_TIENDA (código de la tienda),
// TBK_CLAVE (llave secreta), TBK_AMBIENTE=produccion. Sin ellas, fuera de producción se usa el
// ambiente de integración de Transbank (tarjetas de prueba); en producción el pago queda apagado.
import { randomBytes } from "node:crypto";
import { filas, q, transaccion, una } from "./db.js";
import { MONTO_MENSUAL, accesoPagado, pagoActivo } from "./acceso.js";

// Ambiente de integración: credenciales públicas de Transbank (transbankdevelopers.cl)
const INTEGRACION = {
  url: "https://webpay3gint.transbank.cl",
  comercio: "597055555541",
  tienda: "597055555542",
  clave: "579B532A7440BB0C9079DED94D31EA1615BACEB56610332264630D42D0A36B1C",
};
const PRODUCCION = "https://webpay3g.transbank.cl";
const RUTA = "/rswebpaytransaction/api/oneclick/v1.2";
// Cobros que el banco rechaza seguidos antes de dejar de intentar (uno por día)
export const MAX_FALLOS = 3;

const env = (k) => process.env[k] || "";
export function configuracion() {
  if (env("TBK_COMERCIO") && env("TBK_COMERCIO_TIENDA") && env("TBK_CLAVE")) {
    return {
      url: env("TBK_URL") || (env("TBK_AMBIENTE") === "produccion" ? PRODUCCION : INTEGRACION.url),
      comercio: env("TBK_COMERCIO"), tienda: env("TBK_COMERCIO_TIENDA"), clave: env("TBK_CLAVE"),
      pruebas: env("TBK_AMBIENTE") !== "produccion",
    };
  }
  // En producción sin credenciales: apagado (con las de prueba cualquiera tendría acceso con una tarjeta de mentira)
  if (env("NODE_ENV") === "production") return null;
  return { ...INTEGRACION, url: env("TBK_URL") || INTEGRACION.url, pruebas: true };
}
// Apagado mientras dure el plan Gratis (PAGO_TARJETA≠1)
export const tarjetaDisponible = () => pagoActivo() && !!configuracion();

class ErrorTransbank extends Error {}

async function tbk(metodo, ruta, cuerpo) {
  const c = configuracion();
  if (!c) throw new ErrorTransbank("pago con tarjeta apagado");
  const r = await fetch(c.url + RUTA + ruta, {
    method: metodo,
    headers: { "Tbk-Api-Key-Id": c.comercio, "Tbk-Api-Key-Secret": c.clave, "Content-Type": "application/json" },
    // Terminar la inscripción exige un cuerpo vacío ({}), no ausente
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(30000),
  });
  const texto = await r.text();
  const datos = texto ? JSON.parse(texto) : {};
  if (!r.ok) throw Object.assign(new ErrorTransbank(`Transbank ${r.status}: ${datos.error_message || texto.slice(0, 200)}`), { status: r.status });
  return datos;
}

// La persona va a la página de Transbank. username: el id de la cuenta (máx. 40).
// El correo es obligatorio para Transbank; muchas personas mayores no tienen: va el del equipo.
export async function inscribir(u, urlVuelta) {
  const correo = env("TBK_CORREO") || "pagos@saberesdetodos.cl";
  const d = await tbk("POST", "/inscriptions", { username: u.id.slice(0, 40), email: correo.slice(0, 100), response_url: urlVuelta.slice(0, 255) });
  await q("insert into public.tarjeta_inscripciones (token, usuario_id) values ($1, $2)", [d.token, u.id]);
  return { token: d.token, url: d.url_webpay };
}

// Volvió de Transbank. Hay 60 segundos para confirmarla. Devuelve { u, tarjeta } o { error }.
export async function terminarInscripcion(token) {
  const ins = await una("delete from public.tarjeta_inscripciones where token = $1 and creado_en > now() - interval '30 minutes' returning usuario_id", [String(token || "").slice(0, 64)]);
  if (!ins) return { error: "desconocida" };
  const u = await una("select * from public.usuarios where id = $1", [ins.usuario_id]);
  if (!u) return { error: "desconocida" };
  let d;
  try {
    d = await tbk("PUT", `/inscriptions/${encodeURIComponent(token)}`, {});
  } catch (e) {
    console.warn("[tarjeta] no se pudo terminar la inscripción:", e.message);
    return { u, error: "rechazada" };
  }
  if (d.response_code !== 0 || !d.tbk_user) return { u, error: "rechazada" };
  const ultimos4 = String(d.card_number || "").replace(/\D/g, "").slice(-4);
  // Si ya tenía otra tarjeta, la anterior se borra en Transbank (no quedan dos inscritas)
  const antes = await una("select tbk_user from public.tarjetas where usuario_id = $1", [u.id]);
  const tarjeta = await una(
    `insert into public.tarjetas (usuario_id, tbk_user, tipo, ultimos4) values ($1, $2, $3, $4)
     on conflict (usuario_id) do update set tbk_user = $2, tipo = $3, ultimos4 = $4, fallos = 0, proximo_intento = null, creado_en = now()
     returning *`, [u.id, d.tbk_user, String(d.card_type || "").slice(0, 30), ultimos4]);
  if (antes && antes.tbk_user !== d.tbk_user) await borrarEnTransbank(u.id, antes.tbk_user);
  console.info(`[tarjeta] ${u.id} inscribió su tarjeta ${tarjeta.tipo} ${ultimos4}`);
  return { u, tarjeta };
}

function borrarEnTransbank(usuarioId, tbkUser) {
  return tbk("DELETE", "/inscriptions", { tbk_user: tbkUser, username: usuarioId.slice(0, 40) })
    .catch((e) => console.warn(`[tarjeta] no se pudo borrar la inscripción de ${usuarioId} en Transbank:`, e.message));
}

/** La persona deja el cobro automático (o borra su cuenta): la tarjeta se borra aquí y en Transbank */
export async function quitarTarjeta(usuarioId) {
  const t = await una("delete from public.tarjetas where usuario_id = $1 returning tbk_user", [usuarioId]);
  if (t) await borrarEnTransbank(usuarioId, t.tbk_user);
  return !!t;
}

export const tarjetaDe = (usuarioId) => una("select * from public.tarjetas where usuario_id = $1", [usuarioId]);

// buy_order: solo letras, números y algunos signos; máx. 26
const nuevaOrden = (usuarioId) => `S${usuarioId.replace(/[^a-zA-Z0-9]/g, "").slice(-12)}-${Date.now().toString(36)}${randomBytes(2).toString("hex")}`.slice(0, 26);

// El mes queda pagado: desde hoy, o desde que vence si todavía no vence (pagar antes no hace perder días)
async function anotarPago(orden, usuarioId, monto, referencia) {
  return transaccion(async (c) => {
    const { rows: [cobro] } = await c.query("update public.cobros set estado = 'pagado' where orden = $1 and estado <> 'pagado' returning orden", [orden]);
    if (!cobro) return null; // ya anotado (otro servidor o una revisión anterior)
    const { rows: [u] } = await c.query("select * from public.usuarios where id = $1 for update", [usuarioId]);
    if (!u) return null;
    const { rows: [p] } = await c.query(
      `insert into public.pagos (usuario_id, monto, medio, referencia, periodo_desde, periodo_hasta, registrado_por)
       values ($1, $2, 'tarjeta', $3, greatest(now(), coalesce($4::timestamptz, now())),
               greatest(now(), coalesce($4::timestamptz, now())) + interval '1 month', 'tarjeta')
       returning *`, [u.id, monto, referencia.slice(0, 120), u.estado_acceso === "activo" ? u.acceso_hasta : null]);
    const { rows: [nuevo] } = await c.query(
      `update public.usuarios set estado_acceso = case when estado_acceso = 'bloqueado' then 'bloqueado' else 'activo' end,
         acceso_hasta = $2 where id = $1 returning *`, [u.id, p.periodo_hasta]);
    await c.query("update public.tarjetas set fallos = 0, proximo_intento = null where usuario_id = $1", [u.id]);
    return nuevo;
  });
}

/**
 * Cobra un mes en la tarjeta inscrita. Devuelve { ok: true, u } o { ok: false, motivo }.
 * El cobro se anota ANTES de pedirlo: si algo se corta a mitad, revisarPendientes() le pregunta a Transbank.
 */
export async function cobrar(u, t) {
  const c = configuracion();
  if (!c) return { ok: false, motivo: "apagado" };
  const orden = nuevaOrden(u.id);
  await q("insert into public.cobros (orden, usuario_id, monto) values ($1, $2, $3)", [orden, u.id, MONTO_MENSUAL]);
  let d;
  try {
    d = await tbk("POST", "/transactions", {
      username: u.id.slice(0, 40), tbk_user: t.tbk_user, buy_order: orden,
      details: [{ commerce_code: c.tienda, buy_order: orden, amount: MONTO_MENSUAL, installments_number: 1 }],
    });
  } catch (e) {
    // Sin respuesta clara: queda «enviando» y la revisión de pendientes lo resuelve con Transbank
    console.warn(`[tarjeta] cobro ${orden} sin respuesta:`, e.message);
    if (e.status >= 400 && e.status < 500) await q("update public.cobros set estado = 'fallido' where orden = $1", [orden]);
    return { ok: false, motivo: "sin-respuesta" };
  }
  const det = d.details?.[0] || {};
  if (det.response_code === 0 && det.status === "AUTHORIZED") {
    await q("update public.cobros set codigo_respuesta = 0, autorizacion = $2 where orden = $1", [orden, String(det.authorization_code || "")]);
    const nuevo = await anotarPago(orden, u.id, MONTO_MENSUAL, `${t.tipo} ${t.ultimos4} · ${det.authorization_code || ""} · ${orden}`.trim());
    console.info(`[tarjeta] cobro ${orden} aprobado: ${u.id}`);
    return { ok: true, u: nuevo || u };
  }
  await q("update public.cobros set estado = 'rechazado', codigo_respuesta = $2 where orden = $1", [orden, det.response_code ?? null]);
  console.info(`[tarjeta] cobro ${orden} rechazado (${det.response_code}): ${u.id}`);
  return { ok: false, motivo: "rechazado", codigo: det.response_code };
}

// Cobros que quedaron «enviando» (el servidor se cortó o Transbank no respondió): se pregunta cómo terminaron
async function revisarPendientes() {
  for (const cobro of await filas("select * from public.cobros where estado = 'enviando' and creado_en < now() - interval '5 minutes' limit 20")) {
    try {
      const d = await tbk("GET", `/transactions/${encodeURIComponent(cobro.orden)}`);
      const det = d.details?.[0] || {};
      if (det.status === "AUTHORIZED" && det.response_code === 0 && cobro.usuario_id) {
        await anotarPago(cobro.orden, cobro.usuario_id, cobro.monto, `Tarjeta · ${det.authorization_code || ""} · ${cobro.orden}`);
        console.info(`[tarjeta] cobro ${cobro.orden} pendiente: estaba aprobado, quedó anotado`);
      } else {
        await q("update public.cobros set estado = 'rechazado', codigo_respuesta = $2 where orden = $1", [cobro.orden, det.response_code ?? null]);
      }
    } catch (e) {
      // 404: Transbank nunca lo recibió. Pasada una hora sin respuesta, se da por fallido.
      if (e.status === 404 || new Date(cobro.creado_en) < new Date(Date.now() - 3600_000)) {
        await q("update public.cobros set estado = 'fallido' where orden = $1 and estado = 'enviando'", [cobro.orden]);
      }
    }
  }
}

/**
 * El cobro de cada mes: a quien tiene tarjeta y le vence el acceso en menos de un día.
 * Si el banco lo rechaza, se reintenta al día siguiente, hasta MAX_FALLOS veces; después la cuenta
 * se pausa sola al vencer y Mi plan le pide cambiar la tarjeta.
 */
export async function cobrosDelMes() {
  if (!tarjetaDisponible()) return;
  await revisarPendientes();
  await q("delete from public.tarjeta_inscripciones where creado_en < now() - interval '1 day'");
  const vencen = await filas(
    `select u.id from public.tarjetas t join public.usuarios u on u.id = t.usuario_id
     where t.fallos < $1 and (t.proximo_intento is null or t.proximo_intento <= now())
       and u.estado_acceso = 'activo' and u.acceso_hasta < now() + interval '1 day'
       and u.acceso_hasta > now() - interval '7 days'
     limit 50`, [MAX_FALLOS]);
  for (const { id } of vencen) {
    // Candado: solo un servidor cobra a esta persona (y no más de una vez cada 15 minutos)
    const t = await una(
      `update public.tarjetas set proximo_intento = now() + interval '15 minutes'
       where usuario_id = $1 and fallos < $2 and (proximo_intento is null or proximo_intento <= now()) returning *`, [id, MAX_FALLOS]);
    if (!t) continue;
    const u = await una("select * from public.usuarios where id = $1", [id]);
    if (!u || u.estado_acceso !== "activo") continue;
    const r = await cobrar(u, t);
    if (!r.ok && r.motivo === "rechazado") {
      await q("update public.tarjetas set fallos = fallos + 1, proximo_intento = now() + interval '1 day' where usuario_id = $1", [id]);
    }
  }
}

/** Lo que Mi plan muestra de la tarjeta */
export function datosDeTarjeta(t, u) {
  if (!t) return null;
  const pagado = accesoPagado(u);
  return {
    tipo: t.tipo, ultimos4: t.ultimos4,
    proximoCobro: pagado && t.fallos < MAX_FALLOS ? u.acceso_hasta : null,
    fallos: t.fallos, sinCobrar: t.fallos >= MAX_FALLOS,
  };
}
