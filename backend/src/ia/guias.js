// =========================================================
// SABERES · Relato → guía (compartido)
// Lo usan /api/ensenar (Edge Function, Deno) y la entrada por
// WhatsApp y por archivo (server.js, Node). Mismo prompt y misma
// IA (ordenarGuia en ia.js); si la IA falla, se ordena sin IA.
// Guardar la guía depende de dónde corre: cada lado tiene su guardarGuia.
// =========================================================
import { ordenarGuia } from "./ia.js";

export const norm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
  .replace(/[^a-z0-9ñ\s]/g, " ").replace(/\s+/g, " ").trim();
const mayus = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

// Temas delicados: se revisan siempre, aunque la IA diga "bajo"
export const DELICADO = /\b(gas|electric\w*|enchufe\w*|cable\w*|corriente|remedio\w*|medicament\w*|pastilla\w*|dosis|fiebre|escalera\w*|cloro|veneno\w*|insulina|soldar|taladro)\b/;

// Si la IA no responde, la guía NO se publica tal cual: queda guardada con las palabras de la persona
// y pasa a revisión ("riesgo alto" = la revisa alguien del equipo antes de mostrarla).
const MULETILLAS = /(^|[\s,.])(eh+|em+|este|ya bueno|bueno mire|o sea|ya)(?=[\s,.]|$)/gi;
export const RESUMEN_SIN_IA = (autor) => `Gracias, ${autor}. Guardé su guía con sus mismas palabras. Ahora no pude ordenarla, así que una persona del equipo la va a ordenar y revisar antes de publicarla.`;

export function guiaSinIA(relato, autor) {
  relato = relato.replace(MULETILLAS, "$1").replace(/\s+([,.])/g, "$1").replace(/([,.])(\s*,)+/g, "$1")
    .replace(/^[\s,.]+/, "").replace(/\s+/g, " ").trim();
  const frases = relato.split(/(?<=[.!?;])\s+|,?\s+(?:después|despues|luego|entonces)\s+/i)
    .map((f) => f.trim()).filter((f) => f.split(" ").length >= 3);
  const pasos = (frases.length ? frases : [relato]).slice(0, 10).map((f) => mayus(f.replace(/[.;]*$/, ".")));
  return {
    titulo: `Lo que sabe ${autor}`, categoria: "hogar", materiales: [], pasos, ayudas: pasos,
    consejos: [], advertencias: [], claves: [],
    riesgo: "alto", sinIA: true, resumen_voz: RESUMEN_SIN_IA(autor),
  };
}

// En un tema delicado (gas, remedios…) no se muestra ninguna explicación agregada por la IA: solo lo que dijo la persona
const CUIDADO = "Es un tema delicado: hágalo con cuidado y, ante cualquier duda, pida ayuda a alguien con experiencia.";
// Un cuidado concreto según el tema (categorías del detector), escrito por el equipo y no por la IA
const CUIDADOS = {
  gas_electricidad: "Con fuego, gas o electricidad, hágalo con calma y lejos de los niños. Si siente olor a gas, ventile y no encienda nada.",
  salud_remedios: "Esto no reemplaza al médico. Si no mejora o tiene dudas, consulte en su CESFAM.",
  herramientas_altura: "Trabaje con calma, con protección, y con alguien cerca que le pueda ayudar.",
  quimicos_hogar: "Use guantes, ventile, no mezcle productos y guárdelos lejos de los niños.",
  alimento_riesgoso: "Si no reconoce bien el producto, o le ve mal olor o color, no lo coma.",
  dinero: "Nunca le dé sus claves a nadie, ni por teléfono ni por mensaje. El banco no se las va a pedir.",
  // Van a revisión por otra razón (un teléfono, propaganda…): hacerlo no tiene peligro
  privacidad: "", propaganda: "", manipulacion: "", enganoso: "",
  legal_tramites: "Antes de firmar o pagar, confírmelo en la oficina que corresponde o con alguien de confianza.",
};
export const marcarDelicada = (g, categoria = "") => ({
  ...g, riesgo: "alto", ayudas: [...g.pasos],
  advertencias: g.advertencias.some((a) => a !== CUIDADO) ? g.advertencias : [CUIDADOS[categoria] ?? CUIDADO].filter(Boolean),
});

// Devuelve la guía lista para guardar (sin id: lo pone la base).
// Si viene titulo (por ejemplo, el que mandó por WhatsApp), se respeta.
// porPalabras: false cuando el agente detector ya decide si el tema es delicado.
// presupuestoMs (opcional): tiempo máximo para la IA; si se pasa, se ordena sin IA.
export async function estructurarGuia({ texto, titulo = "", autor = "", telefono = "", comuna = "", presupuestoMs, observaciones, porPalabras = true }) {
  const relato = String(texto ?? "").trim().slice(0, 6000);
  const nombre = String(autor ?? "").trim() || "Una persona de SABERES";
  let g;
  try {
    g = await ordenarGuia(relato, nombre, { presupuestoMs, observaciones });
  } catch (e) {
    console.warn("[guía] sin IA:", e.message);
    g = guiaSinIA(relato, nombre);
  }
  const propio = String(titulo ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (propio) g.titulo = mayus(propio);
  if (porPalabras && DELICADO.test(norm(relato + " " + g.titulo))) g.riesgo = "alto";
  if (g.riesgo === "alto" && !g.sinIA) g = marcarDelicada(g);
  // Las guías que quedaron en revisión solo porque falló la IA no llevan la advertencia de tema delicado
  if (g.sinIA && DELICADO.test(norm(relato))) g.advertencias.push(CUIDADO);
  return {
    ...g, relato,
    autor: nombre, comuna: String(comuna ?? ""), telefono: String(telefono ?? ""),
    estado: g.riesgo === "alto" ? "en revisión" : "publicada",
    aprendieron: 0,
  };
}
