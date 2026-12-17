// SABERES · Panel del equipo (public/admin.html)
// Solo con la llave ADMIN_CLAVE (Authorization: Admin <clave>). Sin ella configurada, el panel está apagado.
//   GET  /api/admin          → resumen, guías y lecciones en revisión, alarmas sin atender y guías publicadas
//   POST /api/admin-accion   → { accion, tipo, id }: aprobar, rechazar u ocultar una guía o lección; atender una alarma
import { createHash, timingSafeEqual } from "node:crypto";
import { filas, transaccion, una } from "../db.js";
import { borrarMedia } from "../media.js";
import { anotarFallo, falla, ipDe, revisarFallos } from "../util.js";

const LARGO_MINIMO = 20;
const MUCHOS_FALLOS = { max: 10, minutos: 15, mensaje: "Hubo muchos intentos con una llave equivocada. Espere 15 minutos." };
const resumen = (s) => createHash("sha256").update(String(s)).digest();

/** ¿La cabecera trae la llave del panel? Compara en tiempo constante. */
export function llaveAdminValida(cabecera, clave = process.env.ADMIN_CLAVE) {
  if (!clave || clave.length < LARGO_MINIMO) return false;
  const m = /^Admin\s+(\S+)$/i.exec(String(cabecera || ""));
  return !!m && timingSafeEqual(resumen(m[1]), resumen(clave));
}

export async function soloEquipo(req, _res, next) {
  try {
    const clave = process.env.ADMIN_CLAVE;
    if (!clave || clave.length < LARGO_MINIMO) {
      if (clave) console.error(`[admin] ADMIN_CLAVE es muy corta (mínimo ${LARGO_MINIMO} caracteres): el panel está apagado`);
      throw falla(503, "El panel del equipo está apagado: falta configurar ADMIN_CLAVE en el servidor.");
    }
    const intento = `admin:${ipDe(req)}`;
    await revisarFallos(intento, MUCHOS_FALLOS);
    if (!llaveAdminValida(req.get("authorization"), clave)) {
      await anotarFallo(intento);
      throw falla(401, "Esa llave no es la del equipo.");
    }
    next();
  } catch (e) { next(e); }
}

const COLUMNAS_GUIA = `id, titulo, categoria, autor, autor_id, edad, comuna, materiales, pasos, ayudas, consejos, advertencias,
  riesgo, estado, aprendieron, media, origen, telefono, dudas, revision, relato, transcripcion, creado_en, publicada_en`;

// ---------- GET /api/admin ----------
export async function panel(_req, res) {
  const [cifras, guias, lecciones, alarmas, publicadas] = await Promise.all([
    una(`select
      (select count(*)::int from public.usuarios) usuarios,
      (select count(*)::int from public.guias where estado = 'publicada') guias_publicadas,
      (select count(*)::int from public.guias where estado = 'en revisión') guias_en_revision,
      (select count(*)::int from public.lecciones where estado = 'en revisión') lecciones_en_revision,
      (select count(*)::int from public.alarmas where atendida_en is null) alarmas_pendientes,
      (select count(*)::int from public.alarmas where atendida_en is null and nivel = 'persona en riesgo') personas_en_riesgo,
      (select count(*)::int from public.guias where creado_en > now() - interval '7 days' and estado <> 'borrador') guias_semana,
      (select coalesce(sum(aprendieron), 0)::int from public.guias) aprendizajes`),
    filas(`select ${COLUMNAS_GUIA} from public.guias where estado = 'en revisión' order by creado_en limit 100`),
    filas(`select id, autor, edad, comuna, titulo, situacion, hice, aprendi, consejo, etiquetas, relato, revision, creado_en
      from public.lecciones where estado = 'en revisión' order by creado_en limit 100`),
    filas(`select id, nivel, categoria, motivo, donde, contenido, telefono, creado_en from public.alarmas
      where atendida_en is null order by nivel = 'persona en riesgo' desc, creado_en limit 200`),
    filas(`select id, titulo, categoria, autor, origen, aprendieron, publicada_en, creado_en from public.guias
      where estado = 'publicada' order by coalesce(publicada_en, creado_en) desc limit 100`),
  ]);
  res.json({ cifras, guias, lecciones, alarmas, publicadas });
}

// ---------- POST /api/admin-accion ----------
const TABLA = { guia: "guias", leccion: "lecciones" };
const ACCIONES = new Set(["aprobar", "rechazar", "ocultar", "atender"]);

export async function accion(req, res) {
  const { accion: que, tipo } = req.body || {};
  const id = String(req.body?.id ?? "").slice(0, 64);
  if (!ACCIONES.has(que) || !id) throw falla(400, "Falta qué hacer o con qué.");

  if (que === "atender") {
    const a = await una("update public.alarmas set atendida_en = now() where id = $1 and atendida_en is null returning id", [id]);
    if (!a) throw falla(404, "Esa alarma no existe o ya estaba atendida.");
    console.info(`[admin] alarma ${id} atendida`);
    return res.json({ ok: true });
  }

  const tabla = TABLA[tipo];
  if (!tabla) throw falla(400, "El tipo debe ser «guia» o «leccion».");

  if (que === "aprobar") {
    const f = await una(`update public.${tabla} set estado = 'publicada', publicada_en = now()
      where id = $1 and estado = 'en revisión' returning id`, [id]);
    if (!f) throw falla(404, "No encontré eso en revisión (quizás alguien ya lo decidió).");
    console.info(`[admin] ${tipo} ${id} aprobada`);
    return res.json({ ok: true, estado: "publicada" });
  }

  if (que === "ocultar") {
    const f = await una(`update public.${tabla} set estado = 'en revisión', publicada_en = null
      where id = $1 and estado = 'publicada' returning id`, [id]);
    if (!f) throw falla(404, "No encontré eso publicado.");
    console.info(`[admin] ${tipo} ${id} ocultada (vuelve a revisión)`);
    return res.json({ ok: true, estado: "en revisión" });
  }

  // rechazar: se borra. Una guía con la que alguien ya aprendió no se borra (tiene certificados): queda oculta.
  const borrada = await transaccion(async (c) => {
    if (tipo === "leccion") {
      const { rows: [l] } = await c.query("delete from public.lecciones where id = $1 and estado = 'en revisión' returning id", [id]);
      return l;
    }
    const { rows: [g] } = await c.query(
      `delete from public.guias where id = $1 and estado = 'en revisión' and aprendieron = 0 returning id, autor_id, media`, [id]);
    if (g?.autor_id) await c.query("update public.usuarios set ensenados = greatest(0, ensenados - 1) where id = $1", [g.autor_id]);
    return g;
  });
  if (!borrada) {
    const g = tipo === "guia" && await una("select aprendieron from public.guias where id = $1 and estado = 'en revisión'", [id]);
    if (g?.aprendieron > 0) throw falla(409, "Con esta guía ya aprendió alguien (tiene certificados): no se borra, queda oculta.");
    throw falla(404, "No encontré eso en revisión (quizás alguien ya lo decidió).");
  }
  if (borrada.media?.url) borrarMedia(borrada.media.url).catch((e) => console.warn("[media] no se borró:", e.message));
  console.info(`[admin] ${tipo} ${id} rechazada y borrada`);
  res.json({ ok: true, estado: "borrada" });
}
