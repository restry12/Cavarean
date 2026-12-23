// SABERES · Guías: listar, buscar, explicar (IA), enseñar (IA), publicar y descartar
import { explicarPaso, responderPregunta } from "../../../supabase/functions/api/ia.js";
import { filas, transaccion, una } from "../db.js";
import { COLUMNAS_GUIA, aGuia, guardarGuia, guiasPublicadas } from "../guias.js";
import { GRATIS, enGratis } from "../acceso.js";
import { borrarMedia } from "../media.js";
import { guiaSegura } from "../seguridad.js";
import { dentroDelLimite, falla, ipDe, limitar, norm, textoCorto } from "../util.js";

// ---------- GET /api/guias ----------
// Publicadas, y con sesión también las de esa persona que son borrador o esperan revisión.
// Las "en revisión" de otros no salen nunca: nadie debe verlas hasta que el equipo las apruebe.
// Acceso solo con pago: sin sesión se ve el catálogo (título, categoría, quién la enseña) y la guía de
// muestra completa. Los pasos, materiales y grabaciones de las demás son para quien tiene cuenta.
// Privacidad: la edad y la comuna de quien enseña se muestran solo si lo permitió (mostrar_datos).
const SOLO_CATALOGO = ["id", "titulo", "categoria", "autor", "aprendieron", "estado", "origen", "claves", "resumen_voz", "muestra", "nueva", "icono"];
export function guiaParaVer(fila, { conCuenta, propia = false }) {
  const { mostrar_datos: mostrar, ...g } = aGuia(fila);
  if (!propia && mostrar === false) { g.edad = null; g.comuna = ""; }
  if (conCuenta || propia || g.muestra) return g;
  const catalogo = Object.fromEntries(SOLO_CATALOGO.filter((k) => k in g).map((k) => [k, g[k]]));
  return { ...catalogo, bloqueada: true, pasos: [], numPasos: (fila.pasos || []).length };
}

export async function listar(req, res) {
  const rows = await filas(
    `select ${COLUMNAS_GUIA}, muestra, (select u.mostrar_datos from public.usuarios u where u.id = guias.autor_id) as mostrar_datos
     from public.guias
     where estado = 'publicada' or autor_id = $1
     order by creado_en desc limit 500`, [req.usuario?.id ?? null]);
  res.json(rows.map((g) => guiaParaVer(g, { conCuenta: !!req.usuario, propia: !!req.usuario && g.autor_id === req.usuario.id })));
}

// ---------- POST /api/buscar (sin IA) ----------
const VACIAS = new Set(["quiero", "aprender", "como", "hacer", "para", "una", "uno", "unos", "unas", "las", "los", "del",
  "que", "por", "favor", "gustaria", "saber", "ensename", "ensenar", "necesito", "algo", "sobre", "mas", "menos", "mis", "con"]);
export const palabrasDe = (texto) => norm(texto).split(" ").filter((w) => w.length > 2 && !VACIAS.has(w));
export const puntaje = (palabras, g) => {
  const t = norm([g.titulo, g.categoria, ...(g.claves || [])].join(" "));
  return palabras.reduce((s, w) => s + (t.includes(w) || t.includes(w.slice(0, -1)) ? 1 : 0), 0);
};

export async function buscar(req, res) {
  const palabras = palabrasDe(textoCorto(req.body?.pregunta, 300));
  let mejor = null, max = 0;
  for (const g of await guiasPublicadas()) {
    const p = puntaje(palabras, g);
    if (p > max) { mejor = g; max = p; }
  }
  res.json(mejor || { error: "Todavía no tengo una guía sobre eso.", noHay: true }); // noHay: no es una falla (medición)
}

// ---------- POST /api/ayuda (IA, con respaldo sin IA) ----------
export async function ayuda(req, res) {
  const paso = textoCorto(req.body?.paso, 600);
  const duda = textoCorto(req.body?.duda, 500) || "No entendí";
  // La guía guardada en la base, nunca la que manda el navegador. Borradores, solo los propios.
  const fila = await una(`select ${COLUMNAS_GUIA}, muestra from public.guias where id = $1`, [String(req.body?.guia?.id ?? "")]);
  const puedeVer = fila && (fila.estado === "publicada" || fila.autor_id === req.usuario?.id) && (req.usuario || fila.muestra);
  if (fila && !puedeVer && !req.usuario) throw falla(401, "Para preguntar sobre esta guía, primero entre a su cuenta.");
  const guia = puedeVer ? aGuia(fila) : null;
  // La IA cuesta: pasado el límite se responde igual, pero sin IA
  // Por persona (con sesión) y por IP con un tope amplio: en un centro todos comparten el WiFi
  const conIA = guia
    && (!req.usuario || await dentroDelLimite(`ayuda:u:${req.usuario.id}`, { max: 40, minutos: 60 }))
    // Plan Gratis: 10 preguntas con IA al día; después responde la ayuda escrita de la guía
    && (!enGratis(req.usuario) || await dentroDelLimite(`ayuda:dia:${req.usuario.id}`, { max: GRATIS.preguntasDia, minutos: 24 * 60 }))
    && await dentroDelLimite(`ayuda:${ipDe(req)}`, { max: req.usuario ? 300 : 30, minutos: 60 });

  if (!paso) return res.json(await pregunta(guia, duda, conIA));

  const i = guia ? guia.pasos.indexOf(paso) : -1;
  const ayudaBase = i >= 0 ? guia.ayudas?.[i] : null;
  try {
    if (!conIA) throw new Error(guia ? "límite de IA" : "guía no está en la base");
    return res.json({ texto: await explicarPaso({ guia, paso, duda, ayudaBase }) });
  } catch (e) {
    console.warn("[ayuda] sin IA:", e.message);
    const texto = ayudaBase ? `Se lo explico de otra forma. ${ayudaBase}`
      : paso.startsWith("Materiales") ? "No se preocupe si le falta algo. Puede reemplazarlo por algo parecido que tenga en casa."
      // Honesto: sin IA no hay otra explicación; repetir el paso disfrazado de explicación confunde
      : "Ahora no puedo explicárselo de otra forma. Si quiere, toque «Más lento» y se lo leo con calma, o pregúntele a alguien de confianza.";
    return res.json({ texto });
  }
}

async function pregunta(guia, duda, conIA) {
  // Hasta 2 guías de la enciclopedia que tengan que ver con la duda
  const palabras = palabrasDe(duda);
  const relacionadas = (await guiasPublicadas())
    .filter((g) => g.id !== guia?.id)
    .map((g) => ({ g, p: puntaje(palabras, g) })).filter((x) => x.p > 0)
    .sort((a, b) => b.p - a.p).slice(0, 2).map((x) => x.g);
  const enlace = (id) => {
    const g = relacionadas.find((x) => x.id === id);
    return g ? { id: g.id, titulo: g.titulo, autor: g.autor } : null;
  };
  try {
    if (!conIA) throw new Error(guia ? "límite de IA" : "guía no está en la base");
    const r = await responderPregunta({ guia, pregunta: duda, relacionadas });
    return { texto: r.texto, guiaRelacionada: enlace(r.fuente) };
  } catch (e) {
    console.warn("[pregunta] sin IA:", e.message);
    const g = relacionadas[0];
    return g
      ? { texto: `Eso lo explica la guía «${g.titulo}», de ${g.autor}. Puede abrirla aquí abajo.`, guiaRelacionada: enlace(g.id) }
      : { texto: "Todavía no tengo esa respuesta en SABERES. Pruebe con calma siguiendo los pasos, o pídale ayuda a alguien de confianza." };
  }
}

// ---------- POST /api/ensenar (IA, sesión obligatoria) → borrador ----------
export async function ensenar(req, res) {
  const u = req.usuario;
  const relato = String(req.body?.relato ?? "").trim().slice(0, 6000);
  if (relato.split(/\s+/).filter(Boolean).length < 4) throw falla(400, "El relato es muy corto.");
  await limitar(`ensenar:${u.id}`, { max: 10, minutos: 60,
    mensaje: "Ya ordenó muchas guías en esta hora. Descanse un ratito y vuelva a intentarlo." });

  const g = await guiaSegura({ texto: relato, autor: u.nombre, comuna: u.comuna, usuarioId: u.id });
  res.json(await guardarGuia({ ...g, autor_id: u.id, edad: u.edad, telefono: "", origen: "web" }));
}

// ---------- POST /api/publicar (sesión obligatoria) ----------
// La primera vez se pide el consentimiento (Ley 19.628): la guía se muestra con su nombre y su voz;
// edad y comuna solo si lo permite. body.consentimiento = { mostrarDatos: true|false }
export async function publicar(req, res) {
  const u = req.usuario;
  const consentimiento = req.body?.consentimiento;
  if (consentimiento && typeof consentimiento === "object") {
    await una("update public.usuarios set consentimiento_en = now(), mostrar_datos = $2 where id = $1",
      [u.id, consentimiento.mostrarDatos === true]);
  } else if (!u.consentimiento_en) {
    const mia = await una("select 1 from public.guias where id = $1 and autor_id = $2 and estado = 'borrador'", [String(req.body?.id ?? ""), u.id]);
    if (!mia) throw falla(404, "No encontré esa guía.");
    return res.status(409).json({ error: "Antes de publicar necesito su permiso para mostrar su guía.", pedirConsentimiento: true });
  }
  const r = await transaccion(async (c) => {
    const { rows: [g] } = await c.query(
      `update public.guias set estado = case when riesgo = 'alto' or revision is not null then 'en revisión' else 'publicada' end,
         publicada_en = case when riesgo = 'alto' or revision is not null then null else now() end
       where id = $1 and autor_id = $2 and estado = 'borrador' returning estado`, [String(req.body?.id ?? ""), u.id]);
    if (!g) return null;
    await c.query("update public.usuarios set ensenados = ensenados + 1 where id = $1", [u.id]);
    return g;
  });
  if (!r) throw falla(404, "No encontré esa guía.");
  res.json({ ok: true, estado: r.estado });
}

// ---------- POST /api/descartar (sesión obligatoria) ----------
export async function descartar(req, res) {
  const u = req.usuario;
  const g = await transaccion(async (c) => {
    const { rows: [g] } = await c.query(
      `delete from public.guias where id = $1 and autor_id = $2 and aprendieron = 0 returning estado, media`,
      [String(req.body?.id ?? ""), u.id]);
    if (g && g.estado !== "borrador") {
      await c.query("update public.usuarios set ensenados = greatest(0, ensenados - 1) where id = $1", [u.id]);
    }
    return g;
  });
  if (!g) {
    // Si es suya pero ya alguien aprendió con ella, se explica por qué no se borra
    const ajena = await una("select aprendieron from public.guias where id = $1 and autor_id = $2", [String(req.body?.id ?? ""), u.id]);
    if (ajena && ajena.aprendieron > 0) throw falla(409, "Esa guía ya ayudó a alguien a aprender, por eso no se puede borrar.");
    throw falla(404, "No encontré esa guía.");
  }
  if (g.media?.url) borrarMedia(g.media.url).catch((e) => console.warn("[media] no se borró:", e.message));
  res.json({ ok: true });
}
