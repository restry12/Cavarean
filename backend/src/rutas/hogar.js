// SABERES · Tu hogar: lo que la persona ha enseñado, aprendido y contado. Cada cosa es un objeto de su casa.
import { filas } from "../db.js";
import { GRACIAS } from "../seguridad.js";
import { textoCorto } from "../util.js";

const MAX_COSAS = 200; // las más nuevas
const MAX_CITA = 140;

// Sus propias palabras, tal como las dijo: solo se cortan, entre palabra y palabra
const cita = (t) => {
  const s = textoCorto(t, 1000);
  return s.length <= MAX_CITA ? s : s.slice(0, MAX_CITA).replace(/\s+\S*$/, "") + "…";
};

// $1 siempre es la persona de la sesión. Solo lo publicado: ni borradores ni lo que espera revisión.
// Un certificado sigue aunque la guía se haya borrado u ocultado, pero ya sin guía que abrir.
const COSAS = `
  select * from (
    select 'guia:' || g.id as id, 'enseñó' as modo, g.titulo, g.categoria, coalesce(g.publicada_en, g.creado_en) as cuando,
           null as con, g.aprendieron as gente, nullif(x.mensaje, $2) as nota, g.id as guia_id, null as historia_id,
           x.nombre as aviso_nombre, x.creado_en as aviso_cuando
      from public.guias g
      left join lateral (select nombre, mensaje, creado_en from public.gracias
                         where autor_id = $1 and guia_id = g.id order by creado_en desc limit 1) x on true
     where g.autor_id = $1 and g.estado = 'publicada'
    union all
    select 'certificado:' || c.id, 'aprendió', c.curso_titulo, g.categoria, c.emitido_en,
           coalesce(g.autor, c.autor), null, null, case when g.estado = 'publicada' then g.id end, null, null, null
      from public.certificados c left join public.guias g on g.id = c.guia_id
     where c.usuario_id = $1
    union all
    select 'historia:' || h.id, 'contó', h.titulo, 'historias', coalesce(h.publicada_en, h.creado_en),
           null, h.me_gusta, h.texto, null, h.id, null, null
      from public.historias h
     where h.autor_id = $1 and h.estado = 'publicada'
  ) cosas order by cuando desc, id desc limit ${MAX_COSAS}`;

// ---------- GET /api/hogar (sesión obligatoria) ----------
export async function hogar(req, res) {
  const u = req.usuario;
  // El saludo de siempre (GRACIAS) lo pone SABERES cuando el mensaje no pasó el filtro: no es una cita
  const rows = await filas(COSAS, [u.id, GRACIAS]);
  res.json({
    nombre: u.nombre,
    cosas: rows.reverse().map((c) => ({
      id: c.id, modo: c.modo, titulo: c.titulo, categoria: c.categoria, cuando: c.cuando, con: c.con, gente: c.gente,
      nota: c.modo === "contó" ? cita(c.nota) || null : c.nota || null,
      guiaId: c.guia_id, historiaId: c.historia_id,
      aviso: c.aviso_cuando ? { nombre: c.aviso_nombre || "Alguien", cuando: c.aviso_cuando } : null,
    })),
  });
}
