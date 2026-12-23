// SABERES · Historias: una persona mayor cuenta algo con su voz y otras la escuchan, como un podcast.
// Espacio libre: la IA no reordena ni corrige. Solo transcribe, revisa que se pueda publicar y propone un título.
import { avisarMeGusta } from "../../../supabase/functions/api/avisos.js";
import { presentarHistoria } from "../../../supabase/functions/api/ia.js";
import { NO_ENTENDI, procesarArchivo, tipoDeMime } from "../cursos.js";
import { filas, pool, q, transaccion, una } from "../db.js";
import { borrarArchivo as borrarAudio } from "../borrado.js";
import { datosVisibles, exigirPermiso } from "../permiso.js";
import { apartarHistoriaGratis } from "../acceso.js";
import { AVISO_RELATO, revisarRelato } from "../seguridad.js";
import { falla, ipDe, limitar, mayus, textoCorto } from "../util.js";
import { propietarioDe } from "./aprendizaje.js";

const SIN_IA = "Ahora no pude escuchar su historia: estoy con problemas por un ratito. Inténtelo de nuevo en unos minutos.";
export const MAX_MINUTOS = 10;
// Diez minutos hablando rápido son unas 1.800 palabras. El detector lee TODO lo que se va a escuchar.
export const MAX_TEXTO = 16000;
// El proxy espera 55 s: ffmpeg + transcribir + detector tienen que caber antes
const PRESUPUESTO_MS = 50000;

const aHistoria = (h, usuario) => ({
  id: h.id, titulo: h.titulo, resumen: h.resumen, texto: h.texto, audio: h.media_url, segundos: h.segundos,
  autor: h.autor, autorId: h.autor_id, ...datosVisibles(h, usuario),
  estado: h.estado, meGusta: h.me_gusta, leGusta: !!h.le_gusta, nueva: !!h.nueva,
  ...(h.autor_id === usuario?.id && h.revision?.aviso && { aviso: h.revision.aviso }),
});

// Sin IA: las primeras palabras de la persona
export function presentarSinIA(texto) {
  const primera = texto.split(/(?<=[.!?])\s+/)[0].replace(/[.!?,;:\s]+$/, "");
  const palabras = primera.split(" ");
  return { titulo: mayus(palabras.slice(0, 8).join(" ").slice(0, 70)) + (palabras.length > 8 ? "…" : ""), resumen: "" };
}

const SIN_HISTORIA = "Escuché su audio, pero no alcancé a encontrar una historia. Cuénteme un recuerdo, una anécdota o un cuento, con calma y a su manera.";
/** Transcripción → { titulo, resumen, texto, revision }. Lanza FueraDePolitica si está prohibida, y un aviso si no cuenta nada. (Web y WhatsApp) */
export async function historiaSegura({ texto, titulo = "", usuario, telefono = "", presupuestoMs = 14000 }) {
  const presentando = presentarHistoria(texto, { presupuestoMs }).catch((e) => {
    console.warn("[historia] título sin IA:", e.message);
    return { ...presentarSinIA(texto), sinIA: true };
  });
  let revision = await revisarRelato({ texto, titulo, usuario, telefono, tipo: "historia", presupuestoMs, cortado: texto.length >= MAX_TEXTO });
  let p = await presentando;
  // Probar el micrófono, un recado o algo grabado sin querer no se publica. Si el detector vio algo, primero lo mira una persona
  if (p.vacia && !revision) throw falla(400, SIN_HISTORIA);
  if (p.vacia) p = presentarSinIA(texto);
  // Nadie comprobó que cuente algo: lo escucha una persona
  if (p.sinIA && !revision) revision = { motivos: ["sin_ia"], detalle: ["La IA no pudo presentar la historia."], categoria: "ninguna", aviso: AVISO_RELATO.historia };
  return { titulo: textoCorto(titulo, 80) || p.titulo, resumen: p.resumen, texto, revision };
}

export async function guardarHistoria(h, { estado = "borrador", cliente = pool } = {}) {
  const { rows: [fila] } = await cliente.query(
    `insert into public.historias (autor_id, autor, edad, comuna, titulo, resumen, texto, media_url, segundos, revision, origen, telefono, estado, publicada_en)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13, case when $13 = 'publicada' then now() end) returning *`,
    [h.autor_id || null, h.autor, h.edad ?? null, h.comuna || "", h.titulo, h.resumen, h.texto, h.media_url, h.segundos || 0,
      h.revision ? JSON.stringify(h.revision) : null, h.origen || "web", h.telefono || "", estado]);
  return fila;
}

// ---------- POST /api/subir-historia (multipart, sesión obligatoria, IA) → borrador ----------
export async function subir(req, res) {
  const inicio = Date.now(), queda = () => PRESUPUESTO_MS - (Date.now() - inicio);
  const u = req.usuario, f = req.file;
  if (!f?.buffer?.length) throw falla(400, "No me llegó ninguna grabación. ¿Lo intentamos de nuevo?");
  const tipo = tipoDeMime(f.mimetype);
  if (!tipo) throw falla(400, "Ese archivo no es un audio. Pruebe con una grabación.");
  await limitar(`historias:${u.id}`, { max: 10, minutos: 60,
    mensaje: "Ya mandó muchas historias en esta hora. Descanse un ratito y vuelva a intentarlo." });
  // Plan Gratis: una historia (o lección de vida) en total. Se aparta antes de gastar IA y se devuelve si falla.
  const gratis = await apartarHistoriaGratis(u);
  let texto, media, segundos;
  try {
    // De un video se publica solo la voz
    const r = await procesarArchivo({
      datos: f.buffer, tipo, mime: f.mimetype, presupuestoMs: 36000, soloVoz: true, maxSegundos: MAX_MINUTOS * 60, maxTexto: MAX_TEXTO,
    });
    ({ texto, media, segundos } = r);
    if (r.muyLargo) throw falla(400, `Su historia dura más de ${MAX_MINUTOS} minutos. ¿Qué le parece contarla en dos partes?`);
    if (!texto) throw falla(r.iaCaida ? 503 : 400, r.iaCaida ? SIN_IA : NO_ENTENDI);
    if (!media?.url) throw new Error("no se guardó el audio de la historia");
  } catch (e) {
    await gratis.devolver().catch(() => {});
    throw e;
  }

  try {
    const presupuestoMs = Math.max(5000, Math.min(14000, queda()));
    const segura = await historiaSegura({ texto, usuario: u, presupuestoMs });
    const h = await guardarHistoria({ ...segura, autor_id: u.id, autor: u.nombre, edad: u.edad, comuna: u.comuna, media_url: media.url, segundos });
    res.json(aHistoria(h, u));
  } catch (e) {
    borrarAudio(media.url); // lo prohibido, o lo que no se alcanzó a guardar, no queda en internet
    await gratis.devolver().catch(() => {});
    throw e;
  }
}

// ---------- POST /api/publicar-historia { id, titulo?, consentimiento? } (sesión obligatoria) ----------
export async function publicar(req, res) {
  const u = req.usuario, id = String(req.body?.id ?? "");
  const h = await una("select * from public.historias where id = $1 and autor_id = $2 and estado = 'borrador'", [id, u.id]);
  if (!h) throw falla(404, "No encontré esa historia.");
  await exigirPermiso(u, req.body?.consentimiento, "su historia");
  const titulo = textoCorto(req.body?.titulo, 80) || h.titulo;
  // Un título escrito a mano también lo revisa el detector
  const revision = h.revision || (titulo !== h.titulo
    ? await revisarRelato({ texto: titulo, usuario: u, tipo: "titulo", presupuestoMs: 10000 }) : null);
  const r = await una(
    `update public.historias set titulo = $3, revision = $4, estado = $5, publicada_en = case when $5 = 'publicada' then now() end
     where id = $1 and autor_id = $2 and estado = 'borrador' returning estado`,
    [id, u.id, titulo, revision ? JSON.stringify(revision) : null, revision ? "en revisión" : "publicada"]);
  if (!r) throw falla(404, "No encontré esa historia.");
  res.json({ ok: true, estado: r.estado });
}

// ---------- POST /api/borrar-historia { id } (sesión obligatoria): es su voz, la puede sacar cuando quiera ----------
export async function borrar(req, res) {
  const h = await una("delete from public.historias where id = $1 and autor_id = $2 returning media_url",
    [String(req.body?.id ?? ""), req.usuario.id]);
  if (!h) throw falla(404, "No encontré esa historia.");
  await borrarAudio(h.media_url);
  res.json({ ok: true });
}

// ---------- GET /api/historias (sesión opcional): las publicadas y, de las propias, las que esperan revisión ----------
export async function listar(req, res) {
  const u = req.usuario;
  const rows = await filas(
    `select h.*, (select x.mostrar_datos from public.usuarios x where x.id = h.autor_id) as mostrar_datos, h.publicada_en > now() - interval '7 days' as nueva,
       exists (select 1 from public.historias_me_gusta m where m.historia_id = h.id and m.propietario_clave = $2) as le_gusta
     from public.historias h
     where h.estado = 'publicada' or (h.estado = 'en revisión' and h.autor_id = $1)
     order by coalesce(h.publicada_en, h.creado_en) desc limit 200`, [u?.id ?? null, u ? `usuario:${u.id}` : ""]);
  res.json(rows.map((h) => aHistoria(h, u)));
}

// ---------- POST /api/me-gusta { historiaId, propietarioClave, gusta } (sesión opcional) ----------
export async function meGusta(req, res) {
  const u = req.usuario, b = req.body || {}, gusta = b.gusta !== false;
  const propietario = propietarioDe(b.propietarioClave, u), id = String(b.historiaId ?? "").slice(0, 80);
  const h = await una(
    `select h.id, h.titulo, h.autor, h.autor_id, coalesce(nullif(u.telefono, ''), h.telefono) as telefono from public.historias h left join public.usuarios u on u.id = h.autor_id
     where h.id = $1 and h.estado = 'publicada'`, [id]);
  if (!h) throw falla(404, "No encontré esa historia.");
  if (u?.id === h.autor_id) throw falla(400, "Esta historia es suya. Los me gusta se los dan las demás personas.");
  const mensaje = "Ya recibimos varios me gusta desde aquí. Inténtelo de nuevo en un rato.";
  await limitar(`me-gusta:${propietario}`, { max: 60, minutos: 10, mensaje });
  // Sin cuenta es fácil hacerse pasar por muchas personas. Se deja un margen porque en un centro todos comparten el WiFi.
  if (!u && gusta) await limitar(`me-gusta:${ipDe(req)}:${h.id}`, { max: 5, minutos: 60, mensaje });

  const r = await transaccion(async (c) => {
    await c.query("select 1 from public.historias where id = $1 for update", [id]); // dos toques a la vez no cuentan doble
    await c.query(gusta
      ? "insert into public.historias_me_gusta (historia_id, propietario_clave) values ($1, $2) on conflict do nothing"
      : "delete from public.historias_me_gusta where historia_id = $1 and propietario_clave = $2", [id, propietario]);
    const { rows: [x] } = await c.query(
      `with antes as (select avisado from public.historias where id = $1),
            n as (select count(*)::int n from public.historias_me_gusta where historia_id = $1)
       update public.historias h set me_gusta = n.n, avisado = greatest(h.avisado, n.n) from n, antes
       where h.id = $1 returning h.me_gusta as total, n.n > antes.avisado as record`, [id]);
    return x;
  });
  if (gusta && r?.record) {
    // Solo el nombre de quien tiene cuenta: el de un navegador lo podría inventar cualquiera
    avisarMeGusta({ telefono: h.telefono, autor: h.autor, titulo: h.titulo, quien: u?.nombre, total: r.total })
      .catch((e) => console.warn("[aviso] falló:", e.message));
  }
  res.json({ ok: true, meGusta: r?.total ?? 0, leGusta: gusta });
}

// Cada hora: lo que se grabó y no se publicó en 24 h se borra, también el audio
export async function limpiarBorradores() {
  const { rows } = await q("delete from public.historias where estado = 'borrador' and creado_en < now() - interval '24 hours' returning media_url");
  await Promise.all(rows.map((h) => borrarAudio(h.media_url)));
}
