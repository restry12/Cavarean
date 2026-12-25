// SABERES · Saber cómo está: cómo se lee lo que contesta una persona mayor. Sin base, sin red y sin IA.
// Lo delicado (un peligro, un remedio, un permiso) lo decide este archivo. Ante la duda: «no dijo».
const llano = (t) => String(t ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
export const cita = (t, n = 140) => { const s = String(t ?? "").replace(/[«»]/g, "").replace(/\s+/g, " ").trim(); return s.length <= n ? s : `${s.slice(0, n).replace(/\s\S*$/, "")}…`; };

// Dichos que suenan a peligro y no lo son: se sacan antes de mirar
const DICHOS = /\b(me (voy a |estoy |quiero )?(morir|muriendo|muero)|me moria|morirme) de (la )?(risa|calor|frio|sueno|hambre|ganas|verguenza|pena ajena)\b|\bme cai (bien|mal|mejor|super|simpatic[ao])\b|\b(no|nunca|ya no) me (duele|aprieta|falta)( \S+){0,3} (pecho|corazon|aire)\b|\bno me (cai|he caido|desmaye)\b|\bno (estoy|me siento) maread[ao]\b|\bme (cai|desmaye|quebre)( \S+){0,4} (el (ano|mes|verano|invierno) pasado|hace (\S+ )?(anos?|meses)|cuando (era|tenia|chic[ao])( \S+)?)\b/g;
const PASTILLAS = "(pastillas?|remedios?|gotas|capsulas?|medicamentos?)";
const PELIGROS = [
  ["vida", /\b(quiero|quisiera|prefiero|preferiria|ganas de|mejor)( \S+)? (morirme|morir|matarme|no despertar|desaparecer|estar muert[ao])\b|\b(me quiero|me voy a|voy a) (morir|matar)(me)?\b|\bno quiero (seguir viviendo|seguir viva|seguir vivo|vivir mas|despertar|vivir(?! (en|con|sol|cerca|lejos|ahi|alla|aqui|aca)))\b|\bquitarme la vida\b|\bhacerme dano\b|\bno vale la pena vivir\b|\b(no tengo|sin|perdi las|se me quitaron las) ganas de vivir\b|\b(estaria|estarian) mejor (muert[ao]|sin mi)\b|\bacabar con (todo|mi vida)\b/],
  ["salud", new RegExp([
    "\\b(duele|aprieta|dolor|apretado|puntada|clavada|opresion)( \\S+){0,4} (pecho|corazon)\\b|\\b(pecho|corazon)( \\S+){0,2} (apretado|duele|aprieta)\\b",
    "\\bno (me )?(puedo|logro)( \\S+)? (respirar|parar|pararme|levantar|levantarme|mover|moverme|hablar)\\b|\\bme (ahogo|estoy ahogando|falta el aire|falta aire)\\b|\\bcuesta (mucho )?respirar\\b",
    "\\bme (acabo de caer|cai|he caido|pegue en la cabeza|golpee la cabeza|desmaye|estoy desmayando|quebre)\\b|\\b(estoy|me siento|ando|amaneci|me levante)( \\S+)? maread[ao]\\b|\\b(estoy|sale|botando)( \\S+){0,2} (sangrando|sangre)\\b",
    "\\b(auxilio|socorro)\\b|\\b(necesito|llame|llamen|manden|pida|pidan)( \\S+){0,2} ambulancia\\b|^(por favor )?(ayudeme|ayudenme|ayuda|necesito ayuda)( (por favor|urgente|ahora|rapido))*$",
    "\\b(esta|quedo) (tirad[ao]|botad[ao]|inconsciente)\\b|\\besta en el (suelo|piso)\\b|\\bno (despierta|reacciona)\\b|\\b(falta|faltando) la respiracion\\b|\\bno (me )?siento (el|la|un|una|los|las|medio) (brazo|pierna|mano|cara|lado|cuerpo|brazos|piernas)\\b|\\b(boca|cara) (chueca|torcida|dormida)\\b",
    `\\bme equivoque( \\S+){0,5} ${PASTILLAS}\\b|\\b(tome|tomado)(?! \\S+ \\S+ (te|cafe|agua|leche|sopa|desayuno|once)\\b)( \\S+){0,5} (dos veces|de mas|doble|demasiad[ao]s|junt[ao]s|el frasco|la caja)\\b|\\btome tod[ao]s las pastillas(?! (de (la (manana|tarde|noche)|hoy|siempre)|que me toca))\\b`,
    "\\bse me (durmio|paralizo|adormecio) (la cara|la boca|el brazo|medio cuerpo)\\b|\\b(olor|huele|sale) a? ?(gas|humo|quemado)\\b|\\bse (me )?(esta )?quema(ndo)?\\b",
  ].join("|"))],
];
// Si se le acaba de preguntar por los remedios, «me tomé todas las pastillas» es la respuesta y no una emergencia
export const peligro = (t, paso) => { const s = llano(t).replace(DICHOS, " ").replace(paso === "remedios" ? /\btome todas las pastillas\b(?! (de la caja|del frasco|junt|de una))/ : /$^/, " "); return PELIGROS.find(([, r]) => r.test(s))?.[0] || null; };

// «No le cuente», «no le cuentes a mi hijo», «que no sepa mi hija», «entre nosotros»: ese día no sale nada
export const callaHoy = (t) => /\b(no|nunca|ni) (se )?(le |les |lo |la |se lo |se la )?(vaya a |vayas a |quiero que (le |les |se |se lo |lo )?)?(cuent\w+|contar\w*|digas?|digan|decir\w*|avis\w+|coment\w+|sepa|sepan|enter\w+)\b|\bque no (lo |se )?(sepa|sepan|entere|enteren)\b|\bentre nosotr[oa]s\b|\bentre (usted|tu) y yo\b|\b(es|en) secreto\b|\bno (lo|la|los|las)? ?(quiero )?(preocup\w+|asust\w+)( (a|mas)\b|$)|\bno (le )?hable( \S+){0,3} con\b|\bguardeme(lo)?\b/.test(llano(t));
// La palabra sola, o pedirlo con claridad: «paré de llover» o «salir a caminar» no lo terminan
export const quiereParar = (t) => { const s = llano(t); return /^(quiero |quisiera )?(parar|pare|para|paren|salir|stop|salirme)( (ya|gracias|por favor|con esto|de escribir(me)?))?$/.test(s)
  || /\b(no|ya no|nunca) (quiero que )?(me )?(escriba[sn]?|molestes?|molesten?|preguntes?|pregunten?|mandes?|manden?)( \S+)? mas\b|\b(ya no|no) (quiero|me interesa) (seguir|que me escriban?|que me escribas|mas mensajes|esto)\b|\bdej[ea]n? de (escribir|molestar)me\b|^(ya )?(no me (escriba|escribas|moleste|molestes|pregunte|preguntes)|basta)( (por favor|ya|gracias))?$|\bdej[ea](n)?me (tranquil[ao]|en paz|sol[ao])\b|\bno quiero que me (escriban?|escribas|pregunten?|preguntes|molesten?|molestes)\b/.test(s); };

// El permiso: solo una respuesta corta y sin dudas. Cualquier otra cosa se vuelve a preguntar
const AFIRMA = /^(si+|sip|sipo|ya|claro|dale|bueno|ok|okey|okay|acepto|obvio)$/, RELLENO = /^(si+|sip|sipo|ya|claro|dale|bueno|ok|okey|okay|acepto|obvio|po|poh|pues|gracias|muchas|por|supuesto|favor|quiero|me|gusta|gustaria|encanta|encantaria|parece|bien|que|senorita|mijo|mija)$/;
export function permiso(t) {
  if (/\?/.test(String(t))) return null;
  const s = llano(t).replace(/\bno hay (ningun )?(problema|drama|inconveniente)\b/, " ").trim(), p = s.split(/\s+/).filter(Boolean); if (!p.length || p.length > 8) return null;
  if (p[0] === "no" && p.every((x) => /^(no|gracias|muchas|quiero|mejor|prefiero|que|por|ahora|favor|me|interesa|gusta|acepto)$/.test(x))) return false;
  return p.some((x) => AFIRMA.test(x)) && p.every((x) => RELLENO.test(x)) ? true : null;
}
export const soloSaluda = (t) => /^(hola|holi|alo|buen(os|as)? (dia|dias|tardes|noches)|buenas)( (hola|buen(os|as)? (dia|dias|tardes)|saberes|como (esta|estas)))*$/.test(llano(t));

// Se lee solo como respuesta a lo que se le preguntó. Un «no» con una duda es una duda
const LEE = {
  comida: (s) => (/\bno se\b|\bno me acuerdo\b/.test(s) ? "no dijo" : /\bno\b|\btodavia\b|\bnada\b|\bsin hambre\b|\bmas (rato|tarde)\b/.test(s) ? "no" : /\b(si|ya|claro|comi|desayune|tome|almorce|tecito|te|pan|cafe|leche|avena|fruta)\b/.test(s) ? "sí" : "no dijo"),
  remedios: (s) => (/\bno (tomo|uso|tengo)( \S+){0,2} (remedios?|pastillas?|nada)\b/.test(s) ? "no dijo" : /\bno (me )?(acuerdo|recuerdo)\b|\bno se( si)?\b(?! (preocup|me olvid|me pas))|\bno estoy segur[ao]\b|\bcreo\b|\bparece que\b|\bcapaz\b/.test(s) ? "no se acuerda" : /^(si|ya)\b(?!.*\b(no|falta|faltan|todavia)\b)|\bya (me )?(los|las|lo|la) tome\b/.test(s.replace(/\bno se (preocupe|me olvid\S*|me pas\S*)\b/g, " ").trim()) ? "sí" : /\bno\b|\btodavia\b|\bse me (olvid|pas)|\bmas (rato|tarde)\b|\bdespues\b|\bme falta/.test(s) ? "no" : /\b(si|ya|claro|tome|tomado|tomados|tomadas|todos|todas)\b/.test(s) ? "sí" : "no dijo"),
  converso: (s) => (/^(solo )?con (el|la|mi|mis) (gat|perr|tele|radio|plant|lor)\S*$/.test(s) ? "no dijo" : /\bnadie\b|\bes (la|el) primer[ao]\b|\bsolo con usted\b|^(hoy )?no\b|\bno he (hablado|conversado)\b|\btodavia no\b/.test(s) ? "no" : /\b(si|con|hable|converse|vino|llamo|paso|vecin[ao]|hij[ao]|niet[ao]|herman[ao]|amig[ao])\b/.test(s) ? "sí" : "no dijo"),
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
