// SABERES · Lecciones de vida: un momento difícil y qué aprendió, en 4 partes
import { ETIQUETAS_LECCION, ordenarLeccion } from "../../../supabase/functions/api/ia.js";
import { filas, una } from "../db.js";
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
});

// ---------- POST /api/lecciones (sesión obligatoria, IA) → borrador ----------
export async function crear(req, res) {
  const u = req.usuario;
  const relato = String(req.body?.relato ?? "").trim().slice(0, 6000);
  if (relato.split(/\s+/).filter(Boolean).length < 4) throw falla(400, "La historia es muy corta.");
  await limitar(`lecciones:${u.id}`, { max: 10, minutos: 60,
    mensaje: "Ya ordenó muchas historias en esta hora. Descanse un ratito y vuelva a intentarlo." });

  let l;
  try {
    l = await ordenarLeccion(relato, u.nombre);
  } catch (e) {
    console.warn("[lección] sin IA:", e.message);
    l = armarLeccion(relato);
  }
  const etiquetas = ETIQUETAS_LECCION.includes(l.etiquetas?.[0]) ? l.etiquetas : ["Cambié de rumbo"];
  const fila = await una(
    `insert into public.lecciones (autor_id, autor, edad, comuna, titulo, situacion, hice, aprendi, consejo, etiquetas, relato)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning *`,
    [u.id, u.nombre, u.edad, u.comuna, l.titulo, l.situacion, l.hice, l.aprendi, l.consejo, etiquetas, relato]);
  res.json(aLeccion(fila));
}

// ---------- POST /api/publicar-leccion (sesión obligatoria) ----------
export async function publicar(req, res) {
  const l = await una(
    `update public.lecciones set estado = 'publicada', publicada_en = now()
     where id = $1 and autor_id = $2 and estado = 'borrador' returning id`, [String(req.body?.id ?? ""), req.usuario.id]);
  if (!l) throw falla(404, "No encontré esa lección.");
  res.json({ ok: true });
}

// ---------- GET /api/lecciones ----------
export async function listar(_req, res) {
  const rows = await filas(
    `select *, publicada_en > now() - interval '7 days' as nueva from public.lecciones
     where estado = 'publicada' order by publicada_en desc limit 200`);
  res.json(rows.map((l) => {
    // Escucharla completa: ~150 palabras por minuto en voz alta
    const palabras = [l.titulo, l.situacion, l.hice, l.aprendi, l.consejo].join(" ").split(/\s+/).length;
    return {
      id: l.id, autor: l.autor, edad: l.edad, comuna: l.comuna, titulo: l.titulo,
      etiqueta: l.etiquetas?.[0] || "Cambié de rumbo", resumen: l.situacion, consejo: l.consejo,
      hice: l.hice, aprendi: l.aprendi,
      minutos: `${Math.max(1, Math.round(palabras / 150))} min`, nueva: !!l.nueva,
    };
  }));
}
