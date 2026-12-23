// SABERES · Lecciones de vida: un momento difícil y qué aprendió, en 4 partes
import { ETIQUETAS_LECCION, ordenarLeccion } from "../../../supabase/functions/api/ia.js";
import { filas, una } from "../db.js";
import { apartarHistoriaGratis } from "../acceso.js";
import { datosVisibles, exigirPermiso } from "../permiso.js";
import { revisarRelato } from "../seguridad.js";
import { falla, limitar, mayus, norm } from "../util.js";

// Respaldo sin IA (el mismo armarLeccion de public/mock.js)
export function armarLeccion(relato) {
  const partes = String(relato).replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s+/).filter(Boolean);
  const n = partes.length;
  const tomar = (a, b) => partes.slice(a, b).join(" ");
  const m = Math.max(1, n - 1); // la última frase es el consejo
  const corte = Math.max(1, Math.ceil(m / 3));
  const ultima = partes[n - 1] || "";
  const titulo = (ultima.split(/[,.]/)[0] || "Mi lección").trim();
  return {
    titulo: mayus(titulo.length > 48 ? titulo.slice(0, 48) + "…" : titulo),
    situacion: tomar(0, corte) || relato,
    hice: tomar(corte, Math.min(corte * 2, m)) || "Seguí adelante, de a poco.",
    aprendi: tomar(corte * 2, m) || "Que todo se puede, aunque cueste.",
    consejo: ultima || "No te rindas.",
    etiquetas: /estudi|colegio|liceo|trabaj/.test(norm(relato)) ? ["Estudio y trabajo"] : ["Cambié de rumbo"],
  };
}

const aLeccion = (l) => ({
  id: l.id, titulo: l.titulo, situacion: l.situacion, hice: l.hice, aprendi: l.aprendi, consejo: l.consejo,
  etiquetas: l.etiquetas, autor: l.autor, edad: l.edad, comuna: l.comuna,
  ...(l.revision?.aviso && { aviso: l.revision.aviso }), // la aprueba una persona antes de compartirla
});

// ---------- POST /api/lecciones (sesión obligatoria, IA) → borrador ----------
export async function crear(req, res) {
  const u = req.usuario;
  const relato = String(req.body?.relato ?? "").trim().slice(0, 6000);
  if (relato.split(/\s+/).filter(Boolean).length < 4) throw falla(400, "La historia es muy corta.");
  await limitar(`lecciones:${u.id}`, { max: 10, minutos: 60,
    mensaje: "Ya ordenó muchas historias en esta hora. Descanse un ratito y vuelva a intentarlo." });
  // Plan Gratis: una historia o lección de vida en total
  const gratis = await apartarHistoriaGratis(u);
  try {
    res.json(await crearLeccion(u, relato));
  } catch (e) {
    await gratis.devolver().catch(() => {});
    throw e;
  }
}

async function crearLeccion(u, relato) {
  // El detector y quien ordena la historia, a la vez
  const ordenando = ordenarLeccion(relato.replace(/[<>]/g, " "), u.nombre).catch((e) => {
    console.warn("[lección] sin IA:", e.message);
    return armarLeccion(relato);
  });
  const revision = await revisarRelato({ texto: relato, usuario: u });
  const l = await ordenando;
  const etiquetas = ETIQUETAS_LECCION.includes(l.etiquetas?.[0]) ? l.etiquetas : ["Cambié de rumbo"];
  const fila = await una(
    `insert into public.lecciones (autor_id, autor, edad, comuna, titulo, situacion, hice, aprendi, consejo, etiquetas, relato, revision)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning *`,
    [u.id, u.nombre, u.edad, u.comuna, l.titulo, l.situacion, l.hice, l.aprendi, l.consejo, etiquetas, relato, revision ? JSON.stringify(revision) : null]);
  return aLeccion(fila);
}

// ---------- POST /api/publicar-leccion (sesión obligatoria) ----------
export async function publicar(req, res) {
  const mia = await una("select 1 from public.lecciones where id = $1 and autor_id = $2 and estado = 'borrador'", [String(req.body?.id ?? ""), req.usuario.id]);
  if (!mia) throw falla(404, "No encontré esa lección.");
  await exigirPermiso(req.usuario, req.body?.consentimiento, "su lección de vida");
  const l = await una(
    `update public.lecciones set estado = case when revision is null then 'publicada' else 'en revisión' end,
       publicada_en = case when revision is null then now() end
     where id = $1 and autor_id = $2 and estado = 'borrador' returning estado`, [String(req.body?.id ?? ""), req.usuario.id]);
  if (!l) throw falla(404, "No encontré esa lección.");
  res.json({ ok: true, estado: l.estado });
}

// ---------- GET /api/lecciones ----------
export async function listar(req, res) {
  const rows = await filas(
    `select *, (select u.mostrar_datos from public.usuarios u where u.id = lecciones.autor_id) as mostrar_datos, publicada_en > now() - interval '7 days' as nueva from public.lecciones
     where estado = 'publicada' order by publicada_en desc limit 200`);
  res.json(rows.map((l) => {
    // Escucharla completa: ~150 palabras por minuto en voz alta
    const palabras = [l.titulo, l.situacion, l.hice, l.aprendi, l.consejo].join(" ").split(/\s+/).length;
    return {
      id: l.id, autor: l.autor, autorId: l.autor_id, ...datosVisibles(l, req.usuario), titulo: l.titulo,
      etiqueta: l.etiquetas?.[0] || "Cambié de rumbo", resumen: l.situacion, consejo: l.consejo,
      hice: l.hice, aprendi: l.aprendi,
      minutos: `${Math.max(1, Math.round(palabras / 150))} min`, nueva: !!l.nueva,
    };
  }));
}
