// SABERES · Ortografía de lo que escribe o dice la persona (nombre, comuna, oficio, sueño, lo que enseña)
// Lo que se guarda se ve en su perfil y junto a sus guías: tiene que verse bien.
//   - Comunas: siempre el nombre oficial («maipu» → Maipú, «viña» → Viña del Mar).
//   - Nombres: cada palabra con mayúscula y con sus tildes («maria jose gonzalez» → María José González).
//   - Textos (oficio, sueño, lo que enseña): mayúscula solo al comienzo, tildes que faltan,
//     y sin mayúsculas raras («CocinA» → Cocina, «REPOSTERIA» → Repostería).
// Sin IA: reglas seguras y una lista de palabras comunes. Si una palabra no se conoce, queda como está.
import { readFileSync } from "node:fs";
import vm from "node:vm";

// ---------- Comunas (la misma lista de la página: public/comunas.js) ----------
const sinTildes = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
// Solo la tilde (´): la ñ y la ü se quedan
const sinAgudo = (t) => String(t ?? "").normalize("NFD").replace(/\u0301/g, "").normalize("NFC");
const clave = (t) => sinTildes(t).toLowerCase().replace(/['’\-.,]/g, " ").replace(/\s+/g, " ").trim();
const { COMUNAS, REGION_DE, REGIONES } = (() => {
  try {
    const ventana = {};
    vm.runInNewContext(readFileSync(new URL("../../public/comunas.js", import.meta.url), "utf8"), { window: ventana });
    const { lista, otrosNombres, porRegion } = ventana.COMUNAS_CHILE;
    return {
      COMUNAS: new Map([...lista.map((c) => [clave(c), c]), ...Object.entries(otrosNombres).map(([o, c]) => [clave(o), c])]),
      REGION_DE: new Map(Object.entries(porRegion).flatMap(([region, comunas]) => [...comunas].map((c) => [c, region]))),
      REGIONES: Object.keys(porRegion),
    };
  } catch (e) {
    console.warn("[ortografía] no se cargó la lista de comunas:", e.message);
    return { COMUNAS: new Map(), REGION_DE: new Map(), REGIONES: [] };
  }
})();
// Las 16 regiones, de norte a sur
export { REGIONES };

// ---------- Tildes ----------
// Palabras que se escriben seguido sin tilde (nombres, apellidos, oficios, saberes)
const CON_TILDE = Object.fromEntries([
  // Nombres
  "maría", "josé", "jesús", "ramón", "andrés", "inés", "martín", "héctor", "raúl", "rubén", "lucía", "sofía", "ángel", "ángela",
  "víctor", "césar", "iván", "tomás", "nicolás", "sebastián", "julián", "adrián", "joaquín", "agustín", "simón", "germán",
  "belén", "mónica", "verónica", "angélica", "bárbara", "matías", "elías", "rocío", "concepción", "asunción", "encarnación",
  "efraín", "benjamín", "fabián", "cristián", "damián", "álvaro", "óscar", "ángeles", "iñaki", "maximiliano",
  "valentín", "patricio", "hernán", "édgar", "eugenia", "sebastián", "bastián", "aníbal", "abdón", "teresa", "noé",
  "salomón", "rosalía", "eloísa", "débora", "máximo",
  // Apellidos
  "gonzález", "rodríguez", "pérez", "sánchez", "ramírez", "martínez", "hernández", "lópez", "gómez", "díaz", "núñez",
  "jiménez", "fernández", "álvarez", "gutiérrez", "vásquez", "vázquez", "domínguez", "benítez", "suárez", "méndez", "ríos",
  "garcía", "león", "valdés", "ibáñez", "sáez", "báez", "chávez", "gálvez", "márquez", "jara", "cárdenas", "cortés",
  "fuentealba", "muñoz", "aránguiz", "améstica", "andrés", "beltrán", "bustamante", "cáceres", "céspedes",
  "darío", "galván", "garcés", "godoy", "guzmán", "lagos", "maldonado", "marín", "medina", "millán", "moisés", "molina",
  "ortúzar", "pizarro", "ramón", "rivas", "román", "rubén", "sagredo", "salazar",
  "solís", "tomás", "valdivia", "vergara", "zúñiga", "ñancupil",
  // Oficios y saberes
  "jardín", "jardinería", "carpintería", "panadería", "repostería", "pastelería", "peluquería", "gasfitería", "costurería",
  "música", "músico", "música", "computación", "tecnología", "mecánica", "mecánico", "eléctrico", "eléctrica", "electrónica",
  "técnico", "técnica", "artesanía", "cerámica", "fotografía", "poesía", "química", "física", "matemática", "matemáticas",
  "inglés", "informática", "médico", "médica", "enfermería", "albañil", "albañilería", "jabón", "limón", "café", "algodón",
  "crochet", "macramé", "telar", "orfebrería", "talabartería", "zapatería", "herrería", "hojalatería", "tapicería",
  "lavandería", "joyería", "relojería", "mueblería", "librería", "ferretería", "verdulería", "carnicería", "pescadería",
  "cocinería", "sastrería", "bordado", "tejido", "huerto", "huerta", "invernadero", "cosecha", "conservas", "mermeladas",
  "plátano", "pájaros", "árboles", "árbol", "papá", "mamá", "teléfono", "celular", "computador", "aquí", "allá", "así",
  "también", "además", "después", "fácil", "difícil", "útil", "rápido", "lápiz", "cántaro", "páginas", "página", "álbum",
  "corazón", "canción", "religión", "oración", "nutrición", "alimentación", "construcción", "reparación", "educación",
  "administración", "contabilidad", "decoración", "jardinero", "jardinera", "pequeño", "pequeña", "año", "años", "niños",
  "niñas", "nietos", "mapuche", "chilote", "chiloé", "pucón", "valparaíso", "biobío", "atacama", "ñuble",
  "repostero", "ajedrez", "guitarra", "acordeón", "violín", "piano", "cueca", "baile", "teatro", "dibujo", "pintura",
  "acuarela", "óleo", "escultura", "lectura", "escritura", "cuentos", "historia", "historias", "geografía", "biología",
  "astronomía", "botánica", "medicina", "hierbas", "remedios", "sanación", "masajes", "yoga", "gimnasia", "fútbol",
  "tenis", "básquetbol", "natación", "pesca", "camión", "avión", "máquina", "máquinas", "vehículo", "vehículos",
  "energía", "economía", "filosofía", "teología", "psicología", "pedagogía", "agronomía", "veterinaria", "ganadería",
  "lechería", "quesería", "apicultura", "miel", "cecina", "empanadas", "sopaipillas", "humitas", "pastel", "charquicán",
  "cazuela", "pebre", "kuchen", "strudel", "chacarero", "té", "jamón", "salmón", "camarón", "atún", "maní", "maíz",
  "básica", "básico", "práctica", "práctico", "artística", "artístico", "típica", "típico", "clásica", "clásico",
  "histórica", "mágica", "lógica", "gráfica", "plástica", "rústica", "orgánica", "orgánico", "económica", "doméstica",
  "doméstico", "católica", "católico", "número", "números",
].map((p) => [sinAgudo(p), p]));
// «más», «él», «tú», «sí», «sé», «té», «mí»: dependen de la frase; no se tocan solas
delete CON_TILDE.te;
// -ería con tilde (panadería), salvo estas que no la llevan
const ERIA_SIN_TILDE = new Set(["materia", "miseria", "feria", "arteria", "bacteria", "seria", "periferia", "histeria", "iberia", "siberia", "criteria", "eria", "valeria"]);

// Una palabra en minúsculas sin tildes → con su tilde, si es seguro
function tildeDe(p, reglas = true) {
  const base = sinAgudo(p);
  if (base !== p) return p; // ya trae tildes: se respeta
  if (CON_TILDE[base]) return CON_TILDE[base];
  if (!reglas) return p; // en nombres, solo la lista (Valeria no es «Valería»)
  if (base.length > 4 && /cion$/.test(base)) return base.replace(/cion$/, "ción");
  if (base.length > 4 && /sion$/.test(base)) return base.replace(/sion$/, "sión");
  if (/logia$/.test(base)) return base.replace(/logia$/, "logía");
  if (/grafia$/.test(base)) return base.replace(/grafia$/, "grafía");
  if (/[^aeiou]eria$/.test(base) && !ERIA_SIN_TILDE.has(base)) return base.replace(/eria$/, "ería");
  return p;
}

// Cada palabra: tilde si falta, respetando si iba con mayúscula inicial
const cadaPalabra = (texto, f) => String(texto ?? "").replace(/\p{L}+/gu, f);
const mayuscula = (p) => p.charAt(0).toUpperCase() + p.slice(1);
// Mayúsculas raras dentro de una palabra («CocinA», «COCINA», «cOCINA») → minúsculas
const rara = (p) => p.length > 1 && /\p{Lu}/u.test(p.slice(1));

/** Nombre de persona: «maria jose gonzalez» → «María José González» */
export function nombrePropio(texto) {
  const t = String(texto ?? "").replace(/\s+/g, " ").trim().toLowerCase();
  return cadaPalabra(t, (p) => (/^(de|del|la|las|los|y|e|da|di|van|von)$/.test(p) ? p : mayuscula(tildeDe(p, false))))
    .replace(/^\p{L}/u, (c) => c.toUpperCase());
}

/** Comuna: la oficial si está en la lista; si no, como nombre propio */
export function comunaOficial(texto) {
  const t = String(texto ?? "").trim();
  if (!t) return "";
  const k = clave(t).replace(/^(la comuna de|comuna de|comuna)\s+/, "");
  return COMUNAS.get(k) || nombrePropio(t);
}

/** Región de una comuna («maipu» → Metropolitana). null si no se conoce */
export const regionDe = (comuna) => REGION_DE.get(comunaOficial(comuna)) ?? null;

/** Texto corto (oficio, sueño, lo que enseña): «CocinA y REPOSTERIA» → «Cocina y repostería» */
export function textoLimpio(texto) {
  const t = String(texto ?? "").replace(/\s+/g, " ").trim();
  if (!t) return "";
  // Si TODO viene en mayúsculas o con mayúsculas raras, se baja todo; si no, solo las palabras raras
  const todoRaro = t === t.toUpperCase() && /\p{L}{2}/u.test(t);
  const arreglado = cadaPalabra(t, (p) => {
    const conCaso = todoRaro || rara(p) ? p.toLowerCase() : p;
    const tilde = tildeDe(conCaso.toLowerCase());
    // Respeta la mayúscula inicial de un nombre propio que la persona escribió bien («Chiloé»)
    return /^\p{Lu}/u.test(conCaso) ? mayuscula(tilde) : tilde;
  });
  return mayuscula(arreglado);
}
