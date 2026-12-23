// SABERES · Completar una guía, certificados y "gracias" (WhatsApp por Zavu)
import { randomBytes, randomUUID } from "node:crypto";
import { avisarGracias } from "../../../supabase/functions/api/avisos.js";
import { filas, q, transaccion, una } from "../db.js";
import { GRACIAS, graciasSeguras } from "../seguridad.js";
import { enlaceHogar, falla, ipDe, limitar, textoCorto } from "../util.js";

const COLUMNAS_CERTIFICADO = "id, codigo, guia_id, usuario_id, aprendiz, curso_titulo, autor, emitido_en";
const aCertificado = (c) => ({
  id: c.id, codigo: c.codigo, guiaId: c.guia_id, usuarioId: c.usuario_id,
  aprendiz: c.aprendiz, cursoTitulo: c.curso_titulo, autor: c.autor, emitidoEn: c.emitido_en,
});

// "usuario:<id>" exige que el token sea de esa persona; "navegador:<uuid>" es público
export function propietarioDe(valor, usuario) {
  const p = String(valor ?? "").replace(/[^a-zA-Z0-9:_-]/g, "").slice(0, 100);
  if (!p) throw falla(400, "No pude identificar dónde guardar su certificado.");
  if (p.startsWith("usuario:") && p !== `usuario:${usuario?.id}`) {
    throw falla(403, "No pude abrir esos certificados. Por favor, entre con su cuenta.");
  }
  return p;
}

// La guía publicada, con el teléfono de quien la escribió
const guiaConAutor = (id) => una(
  `select g.id, g.titulo, g.autor, g.autor_id, g.aprendieron, coalesce(nullif(u.telefono, ''), g.telefono) as telefono
   from public.guias g left join public.usuarios u on u.id = g.autor_id
   where g.id = $1 and g.estado = 'publicada'`, [String(id ?? "").slice(0, 80)]);

// Guarda el "gracias" para la pantalla de quien enseña (si la guía tiene cuenta)
async function guardarGracia(g, { nombre, mensaje, usuario }) {
  if (!g.autor_id) return;
  await q(
    `insert into public.gracias (autor_id, guia_id, guia, nombre, edad, comuna, mensaje, de_usuario_id) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [g.autor_id, g.id, g.titulo, nombre, usuario?.edad ?? null, usuario?.comuna || "", mensaje || GRACIAS, usuario?.id ?? null]);
}

// WhatsApp al autor sin esperar: responder no depende de Zavu
function avisarSinEsperar(g, total, aprendiz, mensaje) {
  avisarGracias({
    telefono: g.telefono, autor: g.autor, titulo: g.titulo,
    aprendiz: textoCorto(aprendiz, 40) || "Alguien", aprendieron: total, nota: mensaje, // ya pasó por graciasSeguras
    hogar: g.autor_id ? enlaceHogar() : "", // sin cuenta no hay hogar que ver
  }).catch((e) => console.warn("[aviso] falló:", e.message));
}

// ---------- POST /api/completar (sesión opcional) ----------
export async function completar(req, res) {
  const u = req.usuario;
  const b = req.body || {};
  const propietario = propietarioDe(b.propietarioClave, u);
  // Sin cuenta se puede terminar una guía, pero no sin límite: cada certificado nuevo puede pasar por la IA
  // (revisar el «gracias») y avisarle al autor por WhatsApp. Amplio, porque en un centro todos comparten IP.
  await limitar(`completar:${ipDe(req)}`, { max: 120, minutos: 60, mensaje: "Hubo muchos certificados seguidos desde aquí. Espere un rato, por favor." });
  // Con sesión, el nombre del certificado sale de la cuenta, no de lo que manda el navegador
  const aprendiz = u ? u.nombre : textoCorto(b.aprendiz, 80) || "Participante";
  const g = await guiaConAutor(b.guiaId);
  if (!g) throw falla(404, "No encontré esa guía.");

  const r = await transaccion(async (c) => {
    const codigo = `SAB-${randomBytes(4).toString("hex").toUpperCase()}`;
    const { rows: [nuevo] } = await c.query(
      `insert into public.certificados (codigo, guia_id, usuario_id, propietario_clave, aprendiz, curso_titulo, autor)
       values ($1,$2,$3,$4,$5,$6,$7) on conflict (guia_id, propietario_clave) do nothing
       returning ${COLUMNAS_CERTIFICADO}`, [codigo, g.id, u?.id ?? null, propietario, aprendiz, g.titulo, g.autor]);
    if (!nuevo) {
      // Ya existía: no se suma. Si ahora hay sesión, adopta el nombre de la cuenta.
      const { rows: [existente] } = await c.query(
        u ? `update public.certificados set aprendiz = $3, usuario_id = $4 where guia_id = $1 and propietario_clave = $2
             returning ${COLUMNAS_CERTIFICADO}`
          : `select ${COLUMNAS_CERTIFICADO} from public.certificados where guia_id = $1 and propietario_clave = $2`,
        u ? [g.id, propietario, aprendiz, u.id] : [g.id, propietario]);
      return { certificado: existente, total: g.aprendieron, sumado: false, yaEmitido: true };
    }
    // Terminar la guía propia da su certificado, pero nadie aprende de sí mismo
    if (u && u.id === g.autor_id) return { certificado: nuevo, total: g.aprendieron, sumado: false, yaEmitido: false };
    // Máximo 1 vez por IP y guía cada 10 min (con bloqueo: dos toques a la vez no cuentan doble)
    const { rows: [a] } = await c.query("select total, sumado from public.contar_aprendizaje($1, $2)",
      [g.id, ipDe(req) || propietario]);
    return { certificado: nuevo, total: a?.total ?? g.aprendieron, sumado: !!a?.sumado, yaEmitido: false };
  });

  if (b.agradecer && !r.yaEmitido) {
    const s = await graciasSeguras({ mensaje: b.mensaje, aprendiz, conCuenta: !!u });
    if (textoCorto(b.mensaje, 200)) {
      await guardarGracia(g, { nombre: s.aprendiz, mensaje: s.mensaje, usuario: u })
        .catch((e) => console.warn("[gracias] no se guardó:", e.message));
    }
    if (r.sumado) avisarSinEsperar(g, r.total, s.aprendiz, s.mensaje);
  }
  res.json({ ok: true, aprendieron: r.total, certificado: aCertificado(r.certificado), yaEmitido: r.yaEmitido });
}

// ---------- POST /api/agradecer ----------
export async function agradecer(req, res) {
  const b = req.body || {};
  const g = await guiaConAutor(b.guiaId);
  if (!g) throw falla(404, "No encontré esa guía.");
  const ip = ipDe(req);
  const mensaje = "Ya recibimos sus gracias. ¡Muchas gracias!";
  await limitar(`agradecer:${ip}`, { max: 10, minutos: 60, mensaje });
  await limitar(`agradecer:${ip}:${g.id}`, { max: 1, minutos: 10, mensaje });
  const aprendiz = req.usuario?.nombre || textoCorto(b.aprendiz, 80) || "Alguien";
  const s = await graciasSeguras({ mensaje: b.mensaje, aprendiz, conCuenta: !!req.usuario });
  if (textoCorto(b.mensaje, 200)) await guardarGracia(g, { nombre: s.aprendiz, mensaje: s.mensaje, usuario: req.usuario });
  avisarSinEsperar(g, Number(g.aprendieron) || 0, s.aprendiz, s.mensaje);
  res.json({ ok: true });
}

// ---------- POST /api/certificados (sesión opcional) ----------
export async function certificados(req, res) {
  const propietario = propietarioDe(req.body?.propietarioClave, req.usuario);
  const rows = await filas(
    `select ${COLUMNAS_CERTIFICADO} from public.certificados where propietario_clave = $1 order by emitido_en desc`,
    [propietario]);
  res.json(rows.map(aCertificado));
}

// ---------- GET /api/gracias (sesión obligatoria) ----------
export async function gracias(req, res) {
  const rows = await filas(
    // La edad y la comuna de quien agradece, solo si esa persona lo permite
    `select g.nombre, case when u.mostrar_datos then g.edad end as edad, case when u.mostrar_datos then g.comuna else '' end as comuna,
            g.guia, g.mensaje, g.creado_en
     from public.gracias g left join public.usuarios u on u.id = g.de_usuario_id
     where g.autor_id = $1 order by g.creado_en desc limit 100`, [req.usuario.id]);
  res.json(rows.map((x) => ({
    nombre: x.nombre, edad: x.edad, comuna: x.comuna, guia: x.guia, mensaje: x.mensaje, cuando: x.creado_en,
  })));
}

// ---------- POST /api/aprendi (compatibilidad: completar + agradecer en una llamada) ----------
export function aprendi(req, res) {
  // Con sesión, la clave es la de la cuenta: repetir la llamada no emite otro certificado
  const clave = req.body?.propietarioClave || (req.usuario ? `usuario:${req.usuario.id}` : `legado:${randomUUID()}`);
  req.body = { ...req.body, propietarioClave: clave, agradecer: true };
  return completar(req, res);
}
