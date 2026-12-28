// SABERES · Preguntarle al autor: contesta la persona que hizo la guía y la respuesta queda en la guía.
// Los estados y quién ve cada uno están en docs/API.md. El autor es siempre el de la guía (guias.autor_id).
import { filas, q, una } from "../db.js";
import { revisarEntrePersonas } from "../seguridad.js";
import { falla, limitar, primerNombre, textoCorto } from "../util.js";

const POR_DIA = 5; // preguntas por persona
const ANONIMO = "Una persona de SABERES";
// Solo el primer nombre, y solo si parece un nombre («www.premio.cl» también cabe en ese campo)
const deQuien = (nombre) => { const n = primerNombre(nombre); return /^[\p{L}'’-]{2,30}$/u.test(n) ? n : ANONIMO; };
const aPregunta = (p) => ({
  id: p.id, guiaId: p.guia_id, guia: p.titulo, de: deQuien(p.de), pregunta: p.pregunta, respuesta: p.respuesta, autor: p.autor,
  creadaEn: p.creado_en, respondidaEn: p.respondida_en,
});
const PREGUNTAS = `select p.*, g.titulo, g.autor, u.nombre de from public.preguntas p
  join public.guias g on g.id = p.guia_id and g.estado = 'publicada'
  left join public.usuarios u on u.id = p.de_id`;

// ¿Hay una persona que pueda contestar? El Equipo SABERES no es una, y una cuenta suspendida no puede entrar
const HAY_AUTOR = "a.id is not null and a.id <> 'u-equipo' and g.autor not ilike 'equipo saberes%' and a.estado_acceso is distinct from 'bloqueado'";
const buscarGuia = (id) => una(`select g.id, g.titulo, g.autor, g.autor_id, g.muestra, (${HAY_AUTOR}) hay_autor
  from public.guias g left join public.usuarios a on a.id = g.autor_id
  where g.id = $1 and g.estado = 'publicada'`, [String(id ?? "").slice(0, 64)]);

// ---------- POST /api/preguntas-autor { guiaId }: lo ya contestado, para todos los que pueden abrir la guía ----------
export async function deGuia(req, res) {
  const yo = req.usuario?.id || null;
  const g = await buscarGuia(req.body?.guiaId);
  if (!g || !(yo || g.muestra)) throw falla(404, "No encontré esa guía.");
  const [lista, mia] = await Promise.all([
    filas(`${PREGUNTAS} where p.guia_id = $1 and p.estado = 'respondida' order by p.respondida_en desc limit 50`, [g.id]),
    yo && una("select pregunta, estado, oculta_por, respuesta from public.preguntas where guia_id = $1 and de_id = $2 order by creado_en desc limit 1", [g.id, yo]),
  ]);
  // Abrir la guía es ver la respuesta: deja de salir en Mi inicio
  if (yo) await q("update public.preguntas set vista_en = now() where guia_id = $1 and de_id = $2 and estado = 'respondida' and vista_en is null", [g.id, yo]);
  res.json({
    puedePreguntar: g.hay_autor && g.autor_id !== yo,
    preguntas: lista.map(aPregunta),
    mia: mia && mia.estado !== "respondida"
      ? { pregunta: mia.pregunta, estado: mia.estado, ocultaPor: mia.oculta_por, conRespuesta: mia.respuesta !== "" } : null,
  });
}

// ---------- POST /api/preguntar { guiaId, texto } ----------
export async function preguntar(req, res) {
  const u = req.usuario;
  const texto = textoCorto(req.body?.texto, 300);
  if (texto.length < 4) throw falla(400, "No alcancé a leer su pregunta. ¿Me la dice de nuevo?");
  const g = await buscarGuia(req.body?.guiaId);
  if (!g) throw falla(404, "No encontré esa guía.");
  if (g.autor_id === u.id) throw falla(400, "Esta guía es suya. Las preguntas de otras personas le llegan en Mi inicio.");
  if (!g.hay_autor) throw falla(400, "En esta guía no hay una persona que pueda contestar. Puede preguntarle al ayudante de SABERES.");
  await limitar(`preguntar:${u.id}`, { max: 20, minutos: 60 });
  const yaTiene = falla(409, `Ya le hizo una pregunta a ${primerNombre(g.autor)} en esta guía. Cuando le conteste, puede hacerle otra.`);
  // Se cuentan en la misma tabla: «limites» se limpia cada 2 horas y no sirve para un tope diario
  const r = await una(
    `select count(*) filter (where creado_en > now() - interval '24 hours')::int hoy,
       bool_or(guia_id = $2 and respuesta = '' and (estado = 'esperando' or oculta_por = 'revision')) pendiente
     from public.preguntas where de_id = $1`, [u.id, g.id]);
  if (r.pendiente) throw yaTiene;
  if (r.hoy >= POR_DIA) throw falla(429, `Hoy ya hizo ${POR_DIA} preguntas. Mañana puede hacer más.`);

  const revision = await revisarEntrePersonas({ texto, usuario: u, tipo: "pregunta", sobreGuia: g.titulo });
  const p = await una(
    `insert into public.preguntas (guia_id, de_id, pregunta, estado, oculta_por, revision) values ($1,$2,$3,$4,$5,$6)
     on conflict do nothing returning id, estado, oculta_por`,
    [g.id, u.id, texto, revision ? "oculta" : "esperando", revision ? "revision" : null, revision]);
  if (!p) throw yaTiene; // dos toques seguidos
  console.info(`[preguntas] ${p.id} ${revision ? "espera revisión" : "le llegó al autor"}`);
  res.json({ ok: true, estado: p.estado, ocultaPor: p.oculta_por, ...(revision && { aviso: revision.aviso }) });
}

// ---------- GET /api/mis-preguntas: las que esperan mi respuesta y las respuestas que todavía no veo ----------
export async function mias(req, res) {
  const [porResponder, respuestasNuevas] = await Promise.all([
    filas(`${PREGUNTAS} where g.autor_id = $1 and p.estado = 'esperando' order by p.creado_en limit 50`, [req.usuario.id]),
    filas(`${PREGUNTAS} where p.de_id = $1 and p.estado = 'respondida' and p.vista_en is null order by p.respondida_en limit 20`, [req.usuario.id]),
  ]);
  res.json({ porResponder: porResponder.map(aPregunta), respuestasNuevas: respuestasNuevas.map(aPregunta) });
}

// ---------- POST /api/responder { id, texto } o { id, noContesta: true }: solo el autor de la guía ----------
export async function responder(req, res) {
  const u = req.usuario;
  const noEsta = falla(404, "No encontré esa pregunta. Quizás ya la contestó.");
  const p = await una(`${PREGUNTAS} where p.id = $1 and g.autor_id = $2 and p.estado = 'esperando'`, [String(req.body?.id ?? "").slice(0, 64), u.id]);
  if (!p) throw noEsta;
  let respuesta = "", revision = null, estado = "oculta", ocultaPor = "autor";
  if (req.body?.noContesta !== true) {
    respuesta = textoCorto(req.body?.texto, 800);
    if (respuesta.length < 2) throw falla(400, "No alcancé a oír su respuesta. ¿Me la dice de nuevo?");
    await limitar(`responder:${u.id}`, { max: 30, minutos: 60 });
    revision = await revisarEntrePersonas({ texto: respuesta, usuario: u, tipo: "respuesta", sobreGuia: p.titulo });
    [estado, ocultaPor] = revision ? ["oculta", "revision"] : ["respondida", null];
  }
  const { rowCount } = await q(
    `update public.preguntas set respuesta = $2, estado = $3, oculta_por = $4, revision = $5, respondida_en = now()
     where id = $1 and estado = 'esperando'`, [p.id, respuesta, estado, ocultaPor, revision]);
  if (!rowCount) throw noEsta; // la contestó desde otro lado, o el equipo la ocultó
  res.json({ ok: true, estado, ocultaPor, ...(revision && { aviso: revision.aviso }) });
}

// ---------- Panel del equipo ----------
/** Primero las que esperan a una persona; después las visibles más nuevas. */
export const paraElPanel = () => filas(
  `select p.id, p.pregunta, p.respuesta, p.estado, p.revision, p.creado_en, g.titulo, g.autor, u.nombre de
   from public.preguntas p join public.guias g on g.id = p.guia_id left join public.usuarios u on u.id = p.de_id
   where p.estado <> 'oculta' or p.oculta_por = 'revision'
   order by (p.estado = 'oculta') desc, case when p.estado = 'oculta' then p.creado_en end, p.creado_en desc limit 200`);
const DECIDIR = {
  // Al aprobar sigue su camino: con respuesta va a la guía; sin respuesta, al autor
  aprobar: ["estado = case when respuesta = '' then 'esperando' else 'respondida' end, oculta_por = null", "oculta_por = 'revision'"],
  rechazar: ["oculta_por = 'equipo'", "oculta_por = 'revision'"],
  ocultar: ["estado = 'oculta', oculta_por = 'revision'", "estado <> 'oculta'"],
};
export async function decidir(que, id) {
  if (!Object.hasOwn(DECIDIR, que)) throw falla(400, "Con una pregunta se puede aprobar, rechazar u ocultar.");
  const [cambio, desde] = DECIDIR[que];
  const p = await una(`update public.preguntas set ${cambio} where id = $1 and ${desde} returning estado`, [id]);
  if (!p) throw falla(404, "No encontré esa pregunta (quizás alguien ya lo decidió).");
  return p.estado;
}
