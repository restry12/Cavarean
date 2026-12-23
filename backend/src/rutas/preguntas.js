// SABERES · ¿Cuánto aprendió? Preguntas antes y después de una guía, y unos días más tarde (sin IA)
// Las de comprensión se arman con los pasos de la guía y salen siempre iguales: así el servidor
// las corrige sin guardarlas, y nunca le manda al navegador cuál es la correcta antes de responder.
import { createHash } from "node:crypto";
import { filas, q, una } from "../db.js";
import { falla, norm } from "../util.js";
import { idTexto } from "./medicion.js";

const MOMENTOS = ["antes", "despues", "comprension", "practica", "recuerdo7", "recuerdo30"];
// Días desde el certificado en que se pregunta, y cuántos días más se espera la respuesta
const PLAZOS = { practica: 3, recuerdo7: 7, recuerdo30: 30 };
const DIAS_VIGENTE = 21;
const DE_ELEGIR = new Set(["comprension", "recuerdo7", "recuerdo30"]);
const TANDAS = [...DE_ELEGIR];
const MAX_PREGUNTAS = 2, MIN_PASOS = 4, LARGO = 110;

const huella = (...x) => createHash("sha256").update(JSON.stringify(x)).digest("hex");
const porHuella = (clave) => (a, b) => (clave(a) < clave(b) ? -1 : 1);

/** Un paso, corto para leerlo en voz alta: sin número al principio y, si es largo, su primera
 * frase, o hasta una coma, o hasta una palabra que no quede colgando («…reposar 20», «…con la»). */
export function pasoCorto(paso) {
  const t = String(paso ?? "").replace(/\s+/g, " ").trim().replace(/^(?:paso\s+)?\d{1,2}\s*[.):-]+\s+/i, "");
  const sinPunto = (x) => x.replace(/[\s.,;:]+$/, "");
  if (t.length <= LARGO) return sinPunto(t);
  const frase = t.slice(0, LARGO + 1).match(/^.{25,}?[.;:!?](?=\s)/)?.[0];
  if (frase) return sinPunto(frase);
  const corte = t.slice(0, LARGO + 1).match(/^.{40,},(?=\s)/)?.[0] || t.slice(0, LARGO + 1).match(/^.{25,}(?=\s)/)?.[0] || t.slice(0, LARGO);
  return `${sinPunto(corte.replace(/(?:\s+(?:\d+|\p{L}{1,3}))+$/u, ""))}…`;
}

// Pasos que son consejos o cosas que revisar («Fíjese si…», «Ante la duda…»), no una secuencia.
// Si son la mitad o más, el orden no importa: preguntar qué viene después no mediría si aprendió.
const CONSEJO = /^(?:si|no|nunca|jamas|siempre|evite|recuerde|fijese|revise|desconfie|ante|cuando|mire (?:si|quien|que))\b/;
export const sinOrden = (pasos) => pasos.filter((p) => CONSEJO.test(norm(p))).length * 2 >= pasos.length;

/**
 * Hasta 2 preguntas «¿Qué viene justo después de…?», con 3 opciones.
 * El id depende de todos los pasos: si la guía se edita, los ids cambian y no se corrige con otra versión.
 * Cada momento pregunta por otros pasos, si la guía alcanza: ya se le mostraron las respuestas anteriores,
 * y repetirlas mediría si se acuerda de la pregunta. Si no alcanza, cambian el orden y las otras opciones.
 * Pasos repetidos (o que al acortarlos suenan igual) no se preguntan ni salen dos veces como opción.
 * @returns {{ id: string, pregunta: string, opciones: string[], correcta: number }[]} «correcta» no sale al navegador
 */
export function armarPreguntas(guiaId, pasos, momento = "comprension") {
  const cortos = (pasos || []).map(pasoCorto).map((texto) => ({ texto, clave: norm(texto) })).filter((p) => p.clave);
  const distintos = [...new Map(cortos.map((p) => [p.clave, p])).values()];
  if (distintos.length < MIN_PASOS || sinOrden(cortos.map((p) => p.clave))) return [];
  const version = huella(guiaId, pasos);
  const veces = (clave) => cortos.filter((p) => p.clave === clave).length;
  const posibles = cortos.map((p, i) => ({ ...p, i, sigue: cortos[i + 1], h: huella(version, momento, i) }))
    .filter((p) => p.sigue && veces(p.clave) === 1)
    .sort(porHuella((p) => huella(version, p.i)));
  const desde = MAX_PREGUNTAS * TANDAS.indexOf(momento);
  return posibles.map((_, k) => posibles[(desde + k) % posibles.length]).slice(0, MAX_PREGUNTAS)
    .sort((a, b) => a.i - b.i)
    .map((p) => {
      const orden = porHuella((o) => huella(p.h, o.clave));
      const otras = distintos.filter((o) => o.clave !== p.clave && o.clave !== p.sigue.clave).sort(orden).slice(0, 2);
      const opciones = [p.sigue, ...otras].sort(porHuella((o) => huella("orden", p.h, o.clave)));
      return {
        id: `p-${p.h.slice(0, 16)}`,
        pregunta: `¿Qué viene justo después de «${p.texto}»?`,
        opciones: opciones.map((o) => o.texto),
        correcta: opciones.indexOf(p.sigue),
      };
    });
}
const sinRespuesta = (preguntas) => preguntas.map(({ id, pregunta, opciones }) => ({ id, pregunta, opciones }));

/** Corrige lo que eligió. Exige una respuesta por pregunta. */
export function corregir(preguntas, respuestas) {
  if (!Array.isArray(respuestas) || !respuestas.length || respuestas.length > MAX_PREGUNTAS
    || respuestas.some((r) => typeof r?.id !== "string" || ![0, 1, 2].includes(r.opcion))) {
    throw falla(400, "No entendí su respuesta. ¿Lo intentamos de nuevo?");
  }
  const elegidas = new Map(respuestas.map((r) => [r.id, r.opcion]));
  if (respuestas.some((r) => !preguntas.some((p) => p.id === r.id))) {
    throw falla(409, "Esta guía cambió hace poco, así que dejemos estas preguntas para otro día.");
  }
  if (elegidas.size !== respuestas.length || elegidas.size !== preguntas.length) throw falla(400, "Falta responder una pregunta.");
  const detalle = preguntas.map((p) => ({ id: p.id, correcta: p.correcta, acerto: elegidas.get(p.id) === p.correcta }));
  return { correctas: detalle.filter((d) => d.acerto).length, total: detalle.length, detalle };
}

// Solo guías publicadas
async function guiaPublicada(guiaId) {
  const id = idTexto(guiaId);
  const g = id && await una("select id, titulo, pasos from public.guias where id = $1 and estado = 'publicada'", [id]);
  if (!g) throw falla(404, "No encontré esa guía.");
  return g;
}

// ---------- POST /api/preguntas-guia: qué falta preguntarle de esta guía ----------
export async function preguntasGuia(req, res) {
  const g = await guiaPublicada(req.body?.guiaId);
  if (!req.usuario.medicion) return res.json({ activas: false });
  const hechos = new Set((await filas(
    `select momento from public.respuestas_aprendizaje where usuario_id = $1 and guia_id = $2
     union select momento from public.seguimiento_saltado where usuario_id = $1 and guia_id = $2
     union select 'antes' from public.certificados where usuario_id = $1 and guia_id = $2`, // ya la terminó: no hay un «antes»
    [req.usuario.id, g.id])).map((x) => x.momento));
  res.json({
    activas: true, antes: !hechos.has("antes"), despues: !hechos.has("despues"),
    comprension: hechos.has("comprension") ? [] : sinRespuesta(armarPreguntas(g.id, g.pasos)),
  });
}

// Desde el certificado se cuentan los plazos (en días de 24 horas, igual aquí y en seguimiento)
const DIAS = "extract(epoch from now() - min(c.emitido_en))::float / 86400";

async function revisarPlazo(usuarioId, guiaId, momento) {
  const { dias } = await una(
    `select ${DIAS} as dias from public.certificados c where c.usuario_id = $1 and c.guia_id = $2`, [usuarioId, guiaId]);
  if (dias === null) throw falla(409, "Primero termine la guía, y después le pregunto.");
  const plazo = Object.hasOwn(PLAZOS, momento) ? PLAZOS[momento] : 0;
  if (dias < plazo) throw falla(409, "Todavía es muy pronto para esta pregunta. Le pregunto en unos días.");
  // Un día de gracia: se le pudo preguntar justo antes de vencer
  if (plazo && dias > plazo + DIAS_VIGENTE + 1) throw falla(409, "Esta pregunta ya pasó. ¡Muchas gracias igual!");
}

// ---------- POST /api/responder-guia ----------
// Si la persona apagó la medición (en otro aparato, recién), se le responde igual pero no se guarda:
// «for share» espera si la está apagando en este momento.
export async function responderGuia(req, res) {
  const u = req.usuario, b = req.body || {};
  const { momento } = b;
  if (!MOMENTOS.includes(momento)) throw falla(400, "No entendí su respuesta. ¿Lo intentamos de nuevo?");
  const g = await guiaPublicada(b.guiaId);
  if (b.saltar === true) {
    await q(
      `insert into public.seguimiento_saltado (usuario_id, guia_id, momento)
       select id, $2, $3 from public.usuarios where id = $1 and medicion for share
       on conflict (usuario_id, guia_id, momento) do nothing`, [u.id, g.id, momento]);
    return res.json({ ok: true });
  }
  let valor = b.valor, resultado = {};
  if (!DE_ELEGIR.has(momento)) {
    const [min, max] = momento === "practica" ? [0, 1] : [1, 5];
    if (!Number.isInteger(valor) || valor < min || valor > max) throw falla(400, "No entendí su respuesta. ¿Lo intentamos de nuevo?");
  }
  if (momento !== "antes") await revisarPlazo(u.id, g.id, momento);
  else if (await una("select 1 from public.certificados where usuario_id = $1 and guia_id = $2 limit 1", [u.id, g.id])) {
    throw falla(409, "Esta guía ya la terminó. ¡Muchas gracias igual!");
  }
  if (DE_ELEGIR.has(momento)) {
    resultado = corregir(armarPreguntas(g.id, g.pasos, momento), b.respuestas);
    valor = Math.round((100 * resultado.correctas) / resultado.total);
  }
  // Manda la primera respuesta
  await q(
    `insert into public.respuestas_aprendizaje (usuario_id, guia_id, momento, valor)
     select id, $2, $3, $4 from public.usuarios where id = $1 and medicion for share
     on conflict (usuario_id, guia_id, momento) do nothing`, [u.id, g.id, momento, valor]);
  res.json({ ok: true, ...resultado });
}

// ---------- GET /api/seguimiento: una sola pregunta, a lo más una al día (hora de Chile) ----------
// Primero la que vence antes. Una guía muy corta no tiene preguntas de recuerdo: se pasa a la siguiente.
export async function seguimiento(req, res) {
  if (!req.usuario.medicion) return res.json({ pregunta: null });
  const pendientes = await filas(
    `with hechas as (
       select guia_id, momento, creado_en from public.respuestas_aprendizaje where usuario_id = $1
       union all select guia_id, momento, creado_en from public.seguimiento_saltado where usuario_id = $1
     ), mias as (
       select c.guia_id, ${DIAS} as dias from public.certificados c
       where c.usuario_id = $1 and c.guia_id is not null group by c.guia_id
     )
     select g.id, g.titulo, g.pasos, p.momento
     from mias m join public.guias g on g.id = m.guia_id and g.estado = 'publicada'
     cross join unnest($2::text[], $3::int[]) p(momento, plazo)
     where m.dias >= p.plazo and m.dias < p.plazo + $4::int
       and not exists (select 1 from hechas h where h.guia_id = g.id and h.momento = p.momento)
       and not exists (select 1 from hechas h where h.momento = any($2::text[])
         and h.creado_en >= date_trunc('day', now() at time zone 'America/Santiago') at time zone 'America/Santiago')
     order by p.plazo - m.dias, p.plazo, g.id`,
    [req.usuario.id, Object.keys(PLAZOS), Object.values(PLAZOS), DIAS_VIGENTE]);
  for (const p of pendientes) {
    const pregunta = { guiaId: p.id, titulo: p.titulo, momento: p.momento };
    if (!DE_ELEGIR.has(p.momento)) return res.json({ pregunta });
    const preguntas = sinRespuesta(armarPreguntas(p.id, p.pasos, p.momento));
    if (preguntas.length) return res.json({ pregunta: { ...pregunta, preguntas } });
  }
  res.json({ pregunta: null });
}
