// SABERES · Tu hogar: lo que la persona ha enseñado, aprendido y contado. Cada cosa es un objeto de su casa.
import { filas } from "../db.js";
import { GRACIAS } from "../seguridad.js";
import { textoCorto } from "../util.js";

const MAX_COSAS = 200; // las más nuevas
const MAX_CITA = 140;
const MAX_VECINOS = 8;

// Sus propias palabras, tal como las dijo: solo se cortan, entre palabra y palabra
const cita = (t) => {
  const s = textoCorto(t, 1000);
  return s.length <= MAX_CITA ? s : s.slice(0, MAX_CITA).replace(/\s+\S*$/, "") + "…";
};

// El barrio: quiénes aprendieron esta guía. Solo quienes le dieron las gracias (así supo su nombre), y su comuna solo si lo permiten.
// ensena: cuántas personas han aprendido de las guías que esa persona publicó después de aprender aquí
const VECINOS = `
  select json_agg(json_build_object('nombre', v.nombre, 'comuna', v.comuna_visible, 'nota', nullif(v.mensaje, $2), 'ensena', v.ensena) order by v.creado_en desc) as casas
    from (select p.*, case when u.mostrar_datos then p.comuna else '' end as comuna_visible,
                 coalesce((select sum(s.aprendieron)::int from public.guias s
                            where s.autor_id = p.de_usuario_id and s.estado = 'publicada' and s.creado_en > p.desde), 0) as ensena
            from (select distinct on (coalesce(r.de_usuario_id, r.id)) r.nombre, r.comuna, r.mensaje, r.creado_en, r.de_usuario_id,
                         min(r.creado_en) over (partition by coalesce(r.de_usuario_id, r.id)) as desde
                    from public.gracias r where r.autor_id = $1 and r.guia_id = g.id and r.de_usuario_id is distinct from $1
                   order by coalesce(r.de_usuario_id, r.id), r.creado_en desc) p
            left join public.usuarios u on u.id = p.de_usuario_id
           order by p.creado_en desc limit ${MAX_VECINOS}) v`;

// $1 siempre es la persona de la sesión. Solo lo publicado: ni borradores ni lo que espera revisión.
// Un certificado sigue aunque la guía se haya borrado u ocultado, pero ya sin guía que abrir.
const COSAS = `
  select * from (
    select 'guia:' || g.id as id, 'enseñó' as modo, g.titulo, g.categoria, coalesce(g.publicada_en, g.creado_en) as cuando, null as con,
           -- «aprendieron» sube una vez por conexión cada 10 minutos: en un taller con un solo WiFi se queda corto
           greatest(g.aprendieron, (select count(*)::int from public.certificados c where c.guia_id = g.id and c.usuario_id <> $1)) as gente, nullif(x.mensaje, $2) as nota, g.id as guia_id, null as historia_id,
           x.nombre as aviso_nombre, x.creado_en as aviso_cuando, b.casas
      from public.guias g
      left join lateral (select nombre, mensaje, creado_en from public.gracias
                         where autor_id = $1 and guia_id = g.id order by creado_en desc limit 1) x on true
      left join lateral (${VECINOS}) b on true
     where g.autor_id = $1 and g.estado = 'publicada'
    union all
    select 'certificado:' || c.id, 'aprendió', c.curso_titulo, g.categoria, c.emitido_en,
           coalesce(g.autor, c.autor), null, null, case when g.estado = 'publicada' then g.id end, null, null, null, null
      from public.certificados c left join public.guias g on g.id = c.guia_id
     where c.usuario_id = $1
    union all
    select 'historia:' || h.id, 'contó', h.titulo, 'historias', coalesce(h.publicada_en, h.creado_en),
           null, h.me_gusta, h.texto, null, h.id, null, null, null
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
      casas: c.casas || [],
    })),
  });
}
