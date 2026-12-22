// SABERES · Conecta los agentes (supabase/functions/api/agentes.js) con la base:
// guarda las alarmas, recuerda a quien intentó colar algo y arma la respuesta para la persona.
import { MENSAJE_POLITICA, MENSAJE_RIESGO_PERSONA, crearGuia, detectar, limpiarEntrada } from "../../supabase/functions/api/agentes.js";
import { apartarGuiaDePrueba } from "./acceso.js";
import { q, una } from "./db.js";
import { ErrorAmable, falla, notaSegura, textoCorto } from "./util.js";

const MAX_PROHIBIDOS = 3; // en 24 h: después no puede publicar hasta el día siguiente

// 422: se entendió, pero no se puede publicar. La página lee el mensaje tal cual.
export class FueraDePolitica extends ErrorAmable {
  constructor(mensaje = MENSAJE_POLITICA) { super(422, mensaje); this.politica = true; }
}

// Aviso al equipo, sin lo que dijo la persona (eso queda solo en la base)
function avisarEquipo(a) {
  console.error(`[ALARMA ${a.nivel}] ${a.id} · ${a.categoria} · ${a.donde}`);
  const url = process.env.ALARMAS_WEBHOOK;
  if (!url) return;
  const text = `SABERES · Alarma (${a.nivel}): ${a.categoria}, en ${a.donde}. Revisar ${a.id} en la tabla «alarmas».`;
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, content: text }), signal: AbortSignal.timeout(8000) })
    .then((r) => { if (!r.ok) console.warn("[alarma] el aviso respondió", r.status); })
    .catch((e) => console.warn("[alarma] no se pudo avisar:", e.message));
}

async function guardarAlarma(d, { donde, contenido, usuarioId, telefono }) {
  const nivel = d.personaEnRiesgo ? "persona en riesgo" : d.nivel === "prohibido" ? "prohibido" : "sospecha";
  const a = await una(
    `insert into public.alarmas (nivel, categoria, motivo, donde, contenido, usuario_id, telefono)
     values ($1,$2,$3,$4,$5,$6,$7) returning id, nivel, categoria, donde`,
    [nivel, d.categoria, d.motivo.slice(0, 1500), donde, contenido.slice(0, 7000), usuarioId || null, telefono || ""]);
  avisarEquipo(a);
}

// Cuántas cosas prohibidas intentó publicar en 24 h (por cuenta o por teléfono)
async function prohibidosRecientes({ usuarioId, telefono }) {
  const r = await una(
    `select count(*)::int n from public.alarmas where nivel = 'prohibido' and creado_en > now() - interval '24 hours'
       and ((usuario_id is not null and usuario_id = $1) or (telefono <> '' and telefono = $2))`, [usuarioId || null, telefono || ""]);
  return r.n;
}
async function revisarHistorial(quien) {
  const n = await prohibidosRecientes(quien);
  if (n >= MAX_PROHIBIDOS) throw new FueraDePolitica("Por hoy no puede publicar más, porque varios de los temas que mandó van en contra de las normas de SABERES. Puede volver a intentarlo mañana.");
  return n > 0;
}

/** Relato → guía revisada por todos los agentes. Lanza FueraDePolitica si está prohibido. */
export async function guiaSegura({ usuarioId, telefonoOrigen = "", ...datos }) {
  const quien = { usuarioId, telefono: telefonoOrigen };
  const observada = await revisarHistorial(quien);
  // En la prueba gratis se aparta una de sus guías antes de gastar IA (sin guías → 403 «active su cuenta»)
  const prueba = await apartarGuiaDePrueba(usuarioId);
  let r;
  try {
    r = await crearGuia({ ...datos, observada });
  } catch (e) {
    await prueba.devolver().catch((x) => console.warn("[prueba] no se devolvió la guía:", x.message));
    throw e;
  }
  // Lo prohibido no queda como guía: no gasta una de las gratis
  await (r.prohibida ? prueba.devolver() : prueba.listo()).catch((x) => console.warn("[prueba]", x.message));
  const d = r.deteccion;
  if (d.alarma) await guardarAlarma(d, { ...quien, donde: "guia", contenido: [datos.titulo, datos.texto].filter(Boolean).join("\n\n") });
  if (r.prohibida) throw new FueraDePolitica(d.personaEnRiesgo ? MENSAJE_RIESGO_PERSONA : undefined);
  if (d.personaEnRiesgo) r.guia.revision.aviso = MENSAJE_RIESGO_PERSONA;
  return r.guia;
}

/** Detector para las lecciones de vida y las historias. → null si se puede publicar, o { motivos, aviso, detalle, categoria }. */
export const AVISO_RELATO = {
  leccion: "Una persona del equipo la va a leer y aprobar antes de compartirla. Es solo para cuidar a quienes la lean.",
  historia: "Una persona del equipo la va a escuchar y aprobar antes de compartirla. Es solo para cuidar a quienes la escuchen.",
};
export async function revisarRelato({ texto, titulo = "", usuario, telefono = "", tipo = "leccion", presupuestoMs, cortado = false }) {
  const quien = { usuarioId: usuario.id, telefono };
  const observada = await revisarHistorial(quien);
  const d = await detectar({ texto, titulo, autor: usuario.nombre, comuna: usuario.comuna, tipo, ...(presupuestoMs && { presupuestoMs }) });
  if (d.alarma) await guardarAlarma(d, { ...quien, donde: tipo, contenido: texto });
  if (d.nivel === "prohibido") throw new FueraDePolitica(d.personaEnRiesgo ? MENSAJE_RIESGO_PERSONA
    : tipo === "leccion" ? undefined : MENSAJE_POLITICA.replace("enseñar otra cosa", "contar otra historia"));
  if (d.nivel === "normal" && !observada && !cortado) return null;
  return {
    motivos: [d.nivel !== "normal" && "detector", observada && "observada", cortado && "largo"].filter(Boolean), detalle: [d.motivo], categoria: d.categoria,
    aviso: d.personaEnRiesgo ? MENSAJE_RIESGO_PERSONA
      : AVISO_RELATO[tipo] || AVISO_RELATO.historia,
  };
}

// Los "gracias" los lee una persona mayor: solo pasa lo que los detectores dan por bueno. Es un texto corto y
// sin instrucciones, así que si uno no alcanza a responder basta con el otro. Si no pasa (o no responde ninguno) llega el saludo de siempre, sin decir nada a quien lo mandó.
export const GRACIAS = "¡Gracias por enseñarme!";
export async function graciasSeguras({ mensaje, aprendiz, conCuenta }) {
  const nota = notaSegura(limpiarEntrada(mensaje)), nombre = textoCorto(limpiarEntrada(aprendiz), 80);
  const hayQueMirar = (nota && nota !== GRACIAS) || (!conCuenta && nombre);
  if (!hayQueMirar) return { mensaje: nota, aprendiz: nombre };
  const d = await detectar({ texto: nota || GRACIAS, autor: nombre, tipo: "mensaje", presupuestoMs: 8000 });
  const bueno = d.votos.length > 0 && !d.temaDelicado && !d.senales.length && !d.personaEnRiesgo;
  if (bueno) return { mensaje: nota, aprendiz: nombre };
  if (d.alarma) await guardarAlarma(d, { donde: "gracias", contenido: `${nombre}: ${nota}` }).catch((e) => console.warn("[alarma]", e.message));
  return { mensaje: nota ? GRACIAS : "", aprendiz: conCuenta ? nombre : "Alguien" };
}
