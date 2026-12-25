// SABERES · Panel del equipo (public/admin.html)
// Solo con una llave del equipo (Authorization: Admin <clave>): ADMIN_CLAVES o ADMIN_CLAVE. Sin ellas, el panel está apagado.
// Todo lo que se hace aquí queda en la tabla «auditoria».
//   GET  /api/admin          → resumen, guías y lecciones en revisión, alarmas sin atender, guías publicadas, preguntas al autor y errores abiertos
//   POST /api/admin-accion   → { accion, tipo, id }: aprobar, rechazar u ocultar una guía, lección o pregunta al autor; atender una alarma;
//                              «resolver»: un error (si vuelve a pasar, se abre solo);
//                              «muestra»: la guía que se ve completa sin cuenta
//   POST /api/admin-cuentas  → buscar cuentas (pendientes de pago, por vencer, todas)
//   POST /api/admin-pago     → registrar un pago (activa la cuenta y suma meses)
//   POST /api/admin-cuenta   → suspender o reactivar una cuenta
import { createHash, timingSafeEqual } from "node:crypto";
import { filas, transaccion, una } from "../db.js";
import { SUELTOS_AL_FINAL } from "../errores.js";
import { borrarArchivo } from "../borrado.js";
import { anotar } from "../auditoria.js";
import { anotarFallo, enlaceHogar, falla, ipDe, revisarFallos } from "../util.js";
import { decidir, paraElPanel } from "./preguntar.js";
import { avisarAprobada } from "../../../supabase/functions/api/avisos.js";

const LARGO_MINIMO = 20;
const MUCHOS_FALLOS = { max: 10, minutos: 15, mensaje: "Hubo muchos intentos con una llave equivocada. Espere 15 minutos." };
const resumen = (s) => createHash("sha256").update(String(s)).digest();

// Cada persona del equipo con su propia llave: ADMIN_CLAVES=renata:llave,marcos:llave. Así se sabe quién hizo qué, y
// cuando alguien deja el equipo se quita solo la suya. ADMIN_CLAVE (una para todos) sigue sirviendo, como «equipo».
const deLista = (texto) => String(texto || "").split(",").map((x) => x.trim()).filter(Boolean).map((x) => {
  const i = x.indexOf(":");
  return i > 0 ? { quien: x.slice(0, i).trim().slice(0, 40), clave: x.slice(i + 1).trim() } : { quien: "", clave: "" };
});
export function llavesDelEquipo(entorno = process.env) {
  const llaves = deLista(entorno.ADMIN_CLAVES);
  if (entorno.ADMIN_CLAVE) llaves.push({ quien: "equipo", clave: entorno.ADMIN_CLAVE });
  return llaves.filter((l) => l.quien && l.clave.length >= LARGO_MINIMO);
}

// Solo miran los indicadores: ni la bandeja, ni las cuentas, ni aprueban nada. INDICADORES_CLAVES=nombre:llave,nombre:llave
export const llavesDeIndicadores = (entorno = process.env) => deLista(entorno.INDICADORES_CLAVES).filter((l) => l.quien && l.clave.length >= LARGO_MINIMO);

/** De quién es la llave que trae la cabecera (null si no es de nadie). Compara todas, en tiempo constante. */
export function quienEsDelEquipo(cabecera, llaves = llavesDelEquipo()) {
  const m = /^Admin\s+(\S+)$/i.exec(String(cabecera || ""));
  if (!m) return null;
  const recibida = resumen(m[1]);
  let quien = null;
  for (const l of llaves) if (timingSafeEqual(recibida, resumen(l.clave))) quien ??= l.quien;
  return quien;
}
export const llaveAdminValida = (cabecera, clave = process.env.ADMIN_CLAVE) =>
  !!quienEsDelEquipo(cabecera, llavesDelEquipo({ ADMIN_CLAVE: clave }));

const puerta = (tambienMiran) => async (req, _res, next) => {
  try {
    const llaves = llavesDelEquipo(), miran = llavesDeIndicadores();
    if (!llaves.length && !(tambienMiran && miran.length)) {
      if (process.env.ADMIN_CLAVE || process.env.ADMIN_CLAVES) console.error(`[admin] ninguna llave sirve (mínimo ${LARGO_MINIMO} caracteres): el panel está apagado`);
      throw falla(503, "El panel del equipo está apagado: falta configurar ADMIN_CLAVE en el servidor.");
    }
    const intento = `admin:${ipDe(req)}`;
    await revisarFallos(intento, MUCHOS_FALLOS);
    req.quien = quienEsDelEquipo(req.get("authorization"), llaves);
    const mira = !req.quien && quienEsDelEquipo(req.get("authorization"), miran);
    // La llave es buena, pero no para esto: la página muestra solo los indicadores
    if (mira && !tambienMiran) throw Object.assign(falla(403, "Con su llave puede ver los indicadores, no la bandeja."), { datos: { soloIndicadores: true } });
    if (mira) req.quien = `${mira} (solo mira)`;
    if (!req.quien) {
      await anotarFallo(intento);
      throw falla(401, "Esa llave no es la del equipo.");
    }
    next();
  } catch (e) { next(e); }
};
export const soloEquipo = puerta(false), quienMira = puerta(true);

// Mirar datos de personas también queda anotado, a lo más una vez por hora por persona del equipo
const mirando = new Map();
export async function anotarQueMiro(quien, que) {
  const k = `${quien}:${que}`;
  if (Date.now() - (mirando.get(k) || 0) < 60 * 60 * 1000) return;
  await anotar(quien, que);
  mirando.set(k, Date.now());
}

const COLUMNAS_GUIA = `id, titulo, categoria, autor, autor_id, edad, comuna, materiales, pasos, ayudas, consejos, advertencias,
  riesgo, estado, aprendieron, media, origen, telefono, dudas, revision, relato, transcripcion, creado_en, publicada_en`;

// ---------- GET /api/admin ----------
export async function panel(req, res) {
  await anotarQueMiro(req.quien, "ver el panel");
  const [cifras, guias, lecciones, alarmas, publicadas, preguntas, errores] = await Promise.all([
    una(`select
      (select count(*)::int from public.usuarios) usuarios,
      (select count(*)::int from public.guias where estado = 'publicada') guias_publicadas,
      (select count(*)::int from public.guias where estado = 'en revisión') guias_en_revision,
      (select count(*)::int from public.lecciones where estado = 'en revisión') lecciones_en_revision,
      (select count(*)::int from public.alarmas where atendida_en is null) alarmas_pendientes,
      (select count(*)::int from public.alarmas where atendida_en is null and nivel = 'persona en riesgo') personas_en_riesgo,
      (select count(*)::int from public.guias where creado_en > now() - interval '7 days' and estado <> 'borrador') guias_semana,
      (select coalesce(sum(aprendieron), 0)::int from public.guias) aprendizajes,
      (select count(*)::int from public.usuarios where estado_acceso = 'pendiente') cuentas_pendientes,
      (select count(*)::int from public.usuarios where estado_acceso = 'activo' and acceso_hasta > now()) cuentas_activas,
      (select count(*)::int from public.usuarios where estado_acceso = 'activo' and acceso_hasta between now() and now() + interval '7 days') vencen_en_7_dias,
      (select min(creado_en) from public.guias where estado = 'en revisión') revision_mas_antigua,
      (select coalesce(sum(costo_usd), 0)::float from public.uso_ia where creado_en > date_trunc('day', now() at time zone 'America/Santiago') at time zone 'America/Santiago') ia_hoy_usd,
      (select coalesce(sum(costo_usd), 0)::float from public.uso_ia where creado_en > now() - interval '7 days') ia_7d_usd,
      (select count(*)::int from public.uso_ia where creado_en > now() - interval '7 days' and not ok and servicio = 'texto') ia_7d_fallas,
      (select count(*)::int from public.guias where creado_en > now() - interval '7 days') guias_creadas_7d`),
    filas(`select ${COLUMNAS_GUIA} from public.guias where estado = 'en revisión' order by creado_en limit 100`),
    filas(`select id, autor, edad, comuna, titulo, situacion, hice, aprendi, consejo, etiquetas, relato, revision, creado_en
      from public.lecciones where estado = 'en revisión' order by creado_en limit 100`),
    filas(`select id, nivel, categoria, motivo, donde, contenido, telefono, creado_en from public.alarmas
      where atendida_en is null order by nivel = 'persona en riesgo' desc, creado_en limit 200`),
    filas(`select id, titulo, categoria, autor, origen, aprendieron, publicada_en, creado_en, muestra from public.guias
      where estado = 'publicada' order by coalesce(publicada_en, creado_en) desc limit 100`),
    paraElPanel(),
    filas(`select id, origen, mensaje, donde, pantalla, version, navegador, veces, primera_vez, ultima_vez, reabierto_en
      from public.errores where resuelto_en is null order by ${SUELTOS_AL_FINAL}, ultima_vez desc limit 200`),
  ]);
  res.json({ cifras, guias, lecciones, alarmas, publicadas, preguntas, errores });
}

// ---------- POST /api/admin-accion ----------
const TABLA = { guia: "guias", leccion: "lecciones" };
const ACCIONES = new Set(["aprobar", "rechazar", "ocultar", "atender", "resolver", "muestra"]);

export async function accion(req, res) {
  const { accion: que, tipo } = req.body || {};
  const id = String(req.body?.id ?? "").replace(/[\r\n]/g, "").slice(0, 64);   // va al registro: una sola línea
  if (!ACCIONES.has(que) || !id) throw falla(400, "Falta qué hacer o con qué.");

  if (que === "atender") {
    const a = await una("update public.alarmas set atendida_en = now() where id = $1 and atendida_en is null returning id", [id]);
    if (!a) throw falla(404, "Esa alarma no existe o ya estaba atendida.");
    await anotar(req.quien, "atender alarma", id);
    return res.json({ ok: true });
  }

  if (tipo === "pregunta") {
    const estado = await decidir(que, id);
    await anotar(req.quien, que, id, tipo);
    console.info(`[admin] pregunta ${id}: ${que}`);
    return res.json({ ok: true, estado });
  }

  if (que === "resolver") {
    const x = await una("update public.errores set resuelto_en = now() where id = $1 and resuelto_en is null returning id", [id]);
    if (!x) throw falla(404, "Ese error no existe o ya estaba resuelto.");
    await anotar(req.quien, "resolver error", id);
    console.info(`[admin] error ${id} resuelto`);
    return res.json({ ok: true });
  }

  const tabla = TABLA[tipo];
  if (!tabla) throw falla(400, "El tipo debe ser «guia», «leccion» o «pregunta».");

  // La guía de muestra: la única que se ve completa sin cuenta (solo una a la vez)
  if (que === "muestra") {
    if (tipo !== "guia") throw falla(400, "Solo una guía puede ser la muestra.");
    const g = await transaccion(async (c) => {
      const { rows: [x] } = await c.query("select id from public.guias where id = $1 and estado = 'publicada'", [id]);
      if (!x) return null;
      await c.query("update public.guias set muestra = false where muestra");
      await c.query("update public.guias set muestra = true where id = $1", [id]);
      await anotar(req.quien, "poner de muestra", id, "guia", c);
      return x;
    });
    if (!g) throw falla(404, "Esa guía no está publicada.");
    return res.json({ ok: true });
  }

  if (que === "aprobar") {
    const f = await una(`update public.${tabla} set estado = 'publicada', publicada_en = now()
      where id = $1 and estado = 'en revisión' returning id`, [id]);
    if (!f) throw falla(404, "No encontré eso en revisión (quizás alguien ya lo decidió).");
    await anotar(req.quien, "aprobar", id, tipo);
    // Se le avisa a quien la escribió (sin esperar: si WhatsApp falla, la aprobación ya quedó)
    if (tipo === "guia") {
      una(`select g.titulo, g.autor, u.telefono from public.guias g join public.usuarios u on u.id = g.autor_id
           where g.id = $1 and u.telefono_verificado`, [id])
        .then((x) => x && avisarAprobada({ telefono: x.telefono, autor: x.autor, titulo: x.titulo,
          enlace: process.env.URL_PUBLICA ? `${process.env.URL_PUBLICA.replace(/\/+$/, "")}/?guia=${encodeURIComponent(id)}` : "", hogar: enlaceHogar() }))
        .then((r) => r?.enviado === false || console.info(`[admin] aviso de guía aprobada: ${r?.ok ? "enviado" : "falló"}`))
        .catch((e) => console.warn("[admin] no se pudo avisar la aprobación:", e.message));
    }
    return res.json({ ok: true, estado: "publicada" });
  }

  if (que === "ocultar") {
    // Una guía oculta deja de ser la muestra (si no, la página no tendría ninguna completa sin cuenta... ni sabría por qué)
    const f = await una(`update public.${tabla} set estado = 'en revisión', publicada_en = null${tabla === "guias" ? ", muestra = false" : ""}
      where id = $1 and estado = 'publicada' returning id`, [id]);
    if (!f) throw falla(404, "No encontré eso publicado.");
    await anotar(req.quien, "ocultar", id, tipo);
    return res.json({ ok: true, estado: "en revisión" });
  }

  // rechazar: se borra. Una guía con la que alguien ya aprendió no se borra (tiene certificados): queda oculta.
  const borrada = await transaccion(async (c) => {
    if (tipo === "leccion") {
      const { rows: [l] } = await c.query("delete from public.lecciones where id = $1 and estado = 'en revisión' returning id", [id]);
      if (l) await anotar(req.quien, "rechazar", id, tipo, c);
      return l;
    }
    const { rows: [g] } = await c.query(
      `delete from public.guias where id = $1 and estado = 'en revisión' and aprendieron = 0 returning id, autor_id, media`, [id]);
    if (g?.autor_id) await c.query("update public.usuarios set ensenados = greatest(0, ensenados - 1) where id = $1", [g.autor_id]);
    if (g) await anotar(req.quien, "rechazar", id, tipo, c);
    return g;
  });
  if (!borrada) {
    const g = tipo === "guia" && await una("select aprendieron from public.guias where id = $1 and estado = 'en revisión'", [id]);
    if (g?.aprendieron > 0) throw falla(409, "Con esta guía ya aprendió alguien (tiene certificados): no se borra, queda oculta.");
    throw falla(404, "No encontré eso en revisión (quizás alguien ya lo decidió).");
  }
  borrarArchivo(borrada.media?.url);
  res.json({ ok: true, estado: "borrada" });
}

// =========================================================
// Pagos y cuentas (primera etapa: el equipo registra el pago a mano)
// =========================================================
const aCuenta = (u) => ({
  id: u.id, nombre: u.nombre, comuna: u.comuna, telefono: u.telefono, creadoEn: u.creado_en,
  estado: u.estado_acceso, accesoHasta: u.acceso_hasta, ultimoPago: u.ultimo_pago || null,
  pruebaHasta: u.prueba_hasta || null, pruebaGuias: u.prueba_guias || 0, codigo: u.codigo_acceso || null,
});

// ---------- POST /api/admin-cuentas { buscar: <nombre o teléfono>, filtro: pendientes|vencen|todas } ----------
// (POST: el proxy del frontend no reenvía la parte «?…» de la URL)
export async function cuentas(req, res) {
  await anotarQueMiro(req.quien, "ver cuentas");
  const buscar = String(req.body?.buscar ?? "").trim().slice(0, 80);
  const filtro = String(req.body?.filtro ?? "todas");
  const condiciones = [];
  const valores = [];
  if (buscar) {
    valores.push(`%${buscar.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")}%`, `%${buscar.replace(/\D/g, "") || "-"}%`);
    condiciones.push(`(u.nombre_busqueda like $1 or regexp_replace(u.telefono, '\\D', '', 'g') like $2)`);
  }
  if (filtro === "pendientes") condiciones.push("u.estado_acceso = 'pendiente'");
  if (filtro === "vencen") condiciones.push("u.estado_acceso = 'activo' and u.acceso_hasta < now() + interval '7 days'");
  const rows = await filas(
    `select u.*, (select row_to_json(p) from (select monto, medio, creado_en, periodo_hasta from public.pagos
        where usuario_id = u.id order by creado_en desc limit 1) p) as ultimo_pago
     from public.usuarios u ${condiciones.length ? "where " + condiciones.join(" and ") : ""}
     order by u.creado_en desc limit 100`, valores);
  res.json(rows.map(aCuenta));
}

// ---------- POST /api/admin-pago { usuarioId, monto, medio, referencia, meses } ----------
// Suma los meses desde hoy o desde que vence (si todavía no vence): pagar antes no hace perder días
const MEDIOS = new Set(["transferencia", "efectivo", "centro", "otro"]);
export async function registrarPago(req, res) {
  const b = req.body || {};
  const usuarioId = String(b.usuarioId ?? "").slice(0, 64);
  const meses = Number.parseInt(b.meses, 10);
  const monto = Number.parseInt(b.monto, 10);
  if (!usuarioId) throw falla(400, "Falta la cuenta.");
  if (!(meses >= 1 && meses <= 24)) throw falla(400, "Los meses deben ser entre 1 y 24.");
  if (!(monto >= 0 && monto <= 10_000_000)) throw falla(400, "El monto no es válido.");
  const medio = MEDIOS.has(b.medio) ? b.medio : "otro";
  const referencia = String(b.referencia ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
  const r = await transaccion(async (c) => {
    const { rows: [u] } = await c.query("select * from public.usuarios where id = $1 for update", [usuarioId]);
    if (!u) return null;
    const { rows: [p] } = await c.query(
      `insert into public.pagos (usuario_id, monto, medio, referencia, registrado_por, periodo_desde, periodo_hasta)
       values ($1, $2, $3, $4, $7, greatest(now(), coalesce($5::timestamptz, now())),
               greatest(now(), coalesce($5::timestamptz, now())) + make_interval(months => $6))
       returning *`, [u.id, monto, medio, referencia, u.acceso_hasta, meses, req.quien]);
    const { rows: [nuevo] } = await c.query(
      `update public.usuarios set estado_acceso = 'activo', acceso_hasta = $2 where id = $1 returning *`, [u.id, p.periodo_hasta]);
    await anotar(req.quien, "registrar pago", u.id, `${monto} · ${medio} · ${meses} meses`, c);
    return { u: nuevo, p };
  });
  if (!r) throw falla(404, "No encontré esa cuenta.");
  res.json({ ok: true, cuenta: aCuenta(r.u) });
}

// ---------- POST /api/admin-cuenta { usuarioId, estado: "bloqueado" | "activo" } ----------
// Suspender cierra todas sus sesiones al tiro. Reactivar no regala días: vale lo que ya pagó.
export async function estadoCuenta(req, res) {
  const usuarioId = String(req.body?.usuarioId ?? "").slice(0, 64);
  const estado = req.body?.estado;
  if (!["bloqueado", "activo"].includes(estado)) throw falla(400, "El estado debe ser «bloqueado» o «activo».");
  const u = await transaccion(async (c) => {
    const { rows: [x] } = await c.query(
      `update public.usuarios set estado_acceso = case when $2 = 'activo' and acceso_hasta is null then 'pendiente' else $2 end
       where id = $1 returning *`, [usuarioId, estado]);
    if (x) await anotar(req.quien, estado === "bloqueado" ? "suspender cuenta" : "reactivar cuenta", usuarioId, "", c);
    if (x && estado === "bloqueado") await c.query("delete from public.sesiones where usuario_id = $1", [usuarioId]);
    return x;
  });
  if (!u) throw falla(404, "No encontré esa cuenta.");
  res.json({ ok: true, cuenta: aCuenta(u) });
}
