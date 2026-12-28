// SABERES · GET /api/mis-datos: todo lo que SABERES guarda de una persona, para ella
// Derechos de acceso y portabilidad (Ley 19.628; Ley 21.719, arts. 5 y 9): gratis, al momento y en un formato que
// pueden leer otros sistemas (JSON). Si se agrega una tabla con datos de personas, va también aquí
// (lo comprueba test/privacidad.test.js).
import { filas } from "../db.js";
import { limitar } from "../util.js";
import { aUsuario } from "./usuarios.js";

// Tablas con la columna usuario_id que salen completas, sin esa columna ni lo que se indica
const COMPLETAS = {
  certificados: { quitar: ["propietario_clave"] },
  respuestas_aprendizaje: {}, seguimiento_saltado: {}, bienestar: {},
  visitas: {}, guia_sesiones: {}, historia_sesiones: {}, eventos_uso: {}, mensajes_whatsapp: {}, movimientos_cuenta: {},
  pagos: { quitar: ["registrado_por"] }, cobros: {},
  tarjetas: { quitar: ["tbk_user"] },
  sesiones: { quitar: ["token_hash"] },
  alarmas: { quitar: ["motivo", "atendida_en"] },
};
// Con usuario_id, pero sin nada que entregar: un permiso temporal de Transbank
export const SIN_ENTREGAR = ["tarjeta_inscripciones"];
export const TABLAS_ENTREGADAS = Object.keys(COMPLETAS);

export async function misDatos(req, res) {
  const u = req.usuario;
  await limitar(`mis-datos:${u.id}`, { max: 10, minutos: 60, mensaje: "Ya descargó sus datos varias veces. Espere un rato, por favor." });
  const [perfil, guias, historias, lecciones, recibidas, dadas, pantallas, pasos, hechas, contestadas, ...otras] = await Promise.all([
    aUsuario(u),
    filas("select to_jsonb(g) - 'autor_id' as x from public.guias g where autor_id = $1 order by creado_en", [u.id]),
    filas("select to_jsonb(h) - 'autor_id' as x from public.historias h where autor_id = $1 order by creado_en", [u.id]),
    filas("select to_jsonb(l) - 'autor_id' as x from public.lecciones l where autor_id = $1 order by creado_en", [u.id]),
    filas("select guia, nombre, mensaje, creado_en from public.gracias where autor_id = $1 order by creado_en", [u.id]),
    filas("select guia, nombre, edad, comuna, mensaje, creado_en from public.gracias where de_usuario_id = $1 order by creado_en", [u.id]),
    filas("select to_jsonb(p) as x from public.visita_pantallas p join public.visitas v on v.id = p.visita_id where v.usuario_id = $1", [u.id]),
    filas("select to_jsonb(p) as x from public.guia_pasos p join public.guia_sesiones s on s.id = p.sesion_id where s.usuario_id = $1", [u.id]),
    // Preguntarle al autor: lo que preguntó, y lo que contestó en sus guías (sin decir quién le preguntó)
    filas("select g.titulo as guia, p.pregunta, p.respuesta, p.estado, p.creado_en from public.preguntas p join public.guias g on g.id = p.guia_id where p.de_id = $1 order by p.creado_en", [u.id]),
    filas("select g.titulo as guia, p.pregunta, p.respuesta, p.respondida_en from public.preguntas p join public.guias g on g.id = p.guia_id where g.autor_id = $1 and p.respuesta <> '' order by p.respondida_en", [u.id]),
    ...Object.entries(COMPLETAS).map(([tabla, { quitar = [] }]) => filas(
      `select to_jsonb(t) - $2::text[] as x from public.${tabla} t where usuario_id = $1`, [u.id, ["usuario_id", ...quitar]])),
  ]);
  // Saber cómo está (cuidado.js): va por teléfono, no por cuenta. A cada uno, solo lo suyo
  const tel = u.telefono_verificado ? u.telefono : "";
  const cuidado = tel ? await filas(`select case when mayor_tel = $1 then 'me acompañan' else 'acompaño' end as rol, estado, hora, creado_en,
      case when mayor_tel = $1 then familiar_nombre else mayor_nombre end as con, case when mayor_tel = $1 then dichos end as dichos,
      (select coalesce(jsonb_agg(to_jsonb(d) - 'cuidado_id' order by d.dia), '[]') from public.cuidado_dias d where d.cuidado_id = c.id) as dias
    from public.cuidados c where mayor_tel = $1 or familiar_tel = $1`, [tel]) : [];
  const solo = (rows) => rows.map((r) => r.x);
  res.set("Content-Disposition", 'attachment; filename="mis-datos-saberes.json"').json({
    descargado: new Date().toISOString(),
    explicacion: "Todo lo que SABERES guarda de su cuenta. Para qué usamos cada dato, con quién trabajamos y cuánto tiempo lo guardamos: /privacidad.html",
    perfil: {
      ...perfil, creadaEn: u.creado_en,
      permisoParaPublicar: u.consentimiento_en ? { fecha: u.consentimiento_en, version: u.consentimiento_version || "anterior a 2026-12" } : null,
      condicionesDeUso: u.condiciones_en ? { fecha: u.condiciones_en, version: u.condiciones_version, por: u.condiciones_por } : null,
      permisoPreguntasDeCompania: u.bienestar_desde || null,
    },
    saberComoEsta: cuidado,
    guias: solo(guias), historias: solo(historias), lecciones: solo(lecciones),
    graciasRecibidas: recibidas, graciasEnviadas: dadas,
    preguntasQueHizo: hechas, preguntasQueContesto: contestadas,
    pantallas: solo(pantallas), pasosDeGuias: solo(pasos),
    ...Object.fromEntries(TABLAS_ENTREGADAS.map((t, i) => [t, solo(otras[i])])),
  });
}
