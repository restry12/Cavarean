// SABERES · Saber cómo está: cómo se lee lo que contesta una persona mayor. Sin base, sin red y sin IA.
// Lo delicado (un peligro, un remedio, un permiso) lo decide este archivo. Ante la duda: «no dijo».
const llano = (t) => String(t ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
export const cita = (t, n = 140) => { const s = String(t ?? "").replace(/[«»]/g, "").replace(/\s+/g, " ").trim(); return s.length <= n ? s : `${s.slice(0, n).replace(/\s\S*$/, "")}…`; };

const PELIGROS = [
  ["vida", /\b(quiero|quisiera|prefiero|preferiria|ganas de|mejor) (morirme|morir|matarme|no despertar|estar muert[ao])\b|\b(me quiero|me voy a|voy a) (morir|matar)|\bno quiero (seguir viviendo|vivir mas|vivir(?! (en|con|sol|cerca|lejos|ahi|alla|aqui|aca)))\b|\bquitarme la vida\b|\bhacerme dano\b/],
  ["salud", /\b(me )?(duele|aprieta|dolor)( \S+){0,4} (pecho|corazon)\b|\bno puedo (respirar|pararme|levantarme|moverme|mover)\b|\bme falta el aire\b|\bme (acabo de caer|cai|he caido|pegue en la cabeza)\b|\b(estoy|me siento) (muy )?maread[ao]\b|\bme equivoque( \S+){0,5} (pastillas?|remedios?)\b|\b(tome|tomado)( \S+){0,5} (dos veces|de mas|doble|demasiad[ao]s|tod[ao]s junt[ao]s|el frasco|la caja)\b|\bestoy sangrando\b|\bse me durmio (la cara|el brazo|medio cuerpo)\b|\b(olor|huele|sale) a? ?(gas|humo|quemado)\b|\bse (esta )?quema(ndo)?\b/],
];
export const peligro = (t) => PELIGROS.find(([, r]) => r.test(llano(t)))?.[0] || null;

// «No le cuente»: ese día no sale nada
export const callaHoy = (t) => /\b(no|nunca) (le |les |se lo )?(cuente|diga|avise|vaya a (contar|decir)|quiero que (le |les |se lo )?(cuente|diga|avise|sepa))\b/.test(llano(t));
// La palabra sola: «paré de llover» o «salir a caminar» no lo terminan
export const quiereParar = (t) => /^(parar|pare|paren|salir|stop)( (ya|gracias|por favor|de escribir(me)?))?$/.test(llano(t)) || /\bno (me )?(escriba|escriban|moleste|molesten|pregunte|pregunten) mas\b/.test(llano(t));

// Se lee solo como respuesta a lo que se le preguntó. Un «no» con una duda es una duda
const LEE = {
  comida: (s) => (/\bno se\b|\bno me acuerdo\b/.test(s) ? "no dijo" : /\bno\b|\btodavia\b|\bnada\b|\bsin hambre\b|\bmas (rato|tarde)\b/.test(s) ? "no" : /\b(si|ya|claro|comi|desayune|tome|almorce|tecito|te|pan|cafe|leche|avena|fruta)\b/.test(s) ? "sí" : "no dijo"),
  remedios: (s) => (/\bno (me )?(acuerdo|recuerdo)\b|\bno se\b|\bno estoy segur[ao]\b|\bcreo que\b|\bparece que\b|\bcapaz\b/.test(s) ? "no se acuerda" : /\bno\b|\btodavia\b|\bse me (olvid|pas)|\bmas (rato|tarde)\b|\bdespues\b|\bme falta/.test(s) ? "no" : /\b(si|ya|claro|tome|tomado|tomados|tomadas|todos|todas)\b/.test(s) ? "sí" : "no dijo"),
  converso: (s) => (/\bnadie\b|\bes (la|el) primer[ao]\b|\bsolo con usted\b|^(hoy )?no\b|\bno he (hablado|conversado)\b|\btodavia no\b/.test(s) ? "no" : /\b(si|con|hable|converse|vino|llamo|paso|vecin[ao]|hij[ao]|niet[ao]|herman[ao]|amig[ao])\b/.test(s) ? "sí" : "no dijo"),
};
export const leer = (paso, t) => LEE[paso]?.(llano(t)) ?? "no dijo";

export const PASOS = ["como", "comida", "remedios", "converso"];
// Con los remedios no improvisa nadie: se dice siempre igual, y nunca se le dice que tome algo
const REMEDIOS = {
  no: "Gracias por decirme. Eso véalo con su familia o con quien le atiende.",
  "no se acuerda": "No se preocupe, a cualquiera le pasa. Antes de tomar nada, véalo con su familia o con quien le atiende.",
};
export function pregunta(paso, antes) {
  if (paso === "comida") return "Gracias por contarme. ¿Ya tomó desayuno? ¿Qué comió?";
  if (paso === "remedios") return "Ya veo. ¿Y ya se tomó los remedios de hoy? Puede decirme sí, no, o no me acuerdo.";
  if (paso === "converso") return `${REMEDIOS[antes] || "Gracias."} ¿Y hoy ha hablado con alguien más?`;
  return "";
}

const NOMBRE = { comida: "comió", remedios: "se tomó los remedios", converso: "habló con alguien más" };
const COMO = { "sí": "sí", no: "no", "no se acuerda": "no se acuerda", "no dijo": "no me dijo" };
// Lo que recibe el familiar: lo que la persona dijo, nunca lo que pasó
export function resumen({ nombre, dichos, dia, contado }) {
  if (!contado) return `${nombre} me contestó hoy. Prefirió guardarse lo que conversamos.`;
  const l = PASOS.slice(1).map((p) => `• Dice que ${NOMBRE[p]}: ${COMO[dia[p]]}${dia[p] !== "no dijo" && dichos[p] ? ` («${cita(dichos[p])}»)` : ""}`);
  const haz = dia.remedios === "no se acuerda" ? "Llámele y revisen los remedios antes de que tome algo." : dia.remedios === "no" ? "Pregúntele por sus remedios cuando le llame."
    : dia.comida === "no" ? "Pregúntele qué se le antoja comer." : dia.converso === "no" ? "Un llamado suyo hoy le haría compañía." : "";
  return [`Hoy conversé con ${nombre}.${dichos.como ? ` Me dijo: «${cita(dichos.como)}»` : ""}`, ...l, haz].filter(Boolean).join("\n");
}
export function semana(nombre, dias) {
  if (!dias.length) return `Todavía no tengo días anotados de ${nombre}.`;
  const DIA = ["do", "lu", "ma", "mi", "ju", "vi", "sá"];
  return [`La semana de ${nombre}, según lo que me dijo:`, ...dias.map((d) => `${DIA[new Date(`${d.dia}T12:00:00Z`).getUTCDay()]}: ${!d.contesto ? "no contestó" : !d.contado ? "contestó, sin contar más" : `comió ${COMO[d.comida]}, remedios ${COMO[d.remedios]}, habló con alguien ${COMO[d.converso]}`}`)].join("\n");
}
