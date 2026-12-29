// =========================================================
// SABERES · Avisos al autor (P3 – Integraciones)
// El "gracias" llega solo en hitos (la primera persona, 10, 50, 100 y luego
// cada 100) para no saturar a la persona con un mensaje por cada aprendiz.
// Se envía por WhatsApp a través de Zavu. Si falla, queda en consola.
// WhatsApp solo deja mandar texto libre si la persona escribió en las últimas 24 h.
// Con ZAVU_PLANTILLA_GRACIAS / ZAVU_PLANTILLA_ME_GUSTA (plantillas aprobadas por Meta) llega siempre. Issue #10.
// Nunca lanza errores.
// Funciona en Deno (Edge Function) y en Node (pruebas locales).
// =========================================================
const env = (k) => (globalThis.Deno ? Deno.env.get(k) : process.env[k]);

// Fuera de producción, con la llave de verdad (zv_live_…), un WhatsApp solo sale a los números de
// WHATSAPP_PRUEBAS (separados por coma). Si no, va a la consola. Así un backend local con el .env de verdad
// no les escribe a los números de las pruebas (+56912345678) ni a gente real con datos de prueba.
// Con llave de prueba (zv_test_…) o en producción, sale siempre.
const soloDigitos = (t) => String(t ?? "").replace(/\D/g, "");
export function saleDeVerdad(to) {
  if (env("NODE_ENV") === "production" || !String(env("ZAVUDEV_API_KEY") || "").startsWith("zv_live_")) return true;
  const permitidos = String(env("WHATSAPP_PRUEBAS") || "").split(",").map(soloDigitos).filter(Boolean);
  return permitidos.includes(soloDigitos(to));
}

const TIEMPO_MAXIMO = 9000; // ms por intento
export const HITOS = [1, 10, 50, 100];
const CADA_DESPUES = 100; // pasado el último hito: 200, 300, 400...

export function esHito(n) {
  if (HITOS.includes(n)) return true;
  return n > HITOS[HITOS.length - 1] && n % CADA_DESPUES === 0;
}

// Cada aviso tiene: nombre (primer nombre del autor) y detalle (la frase del medio).
// Así sirve igual como texto libre o como plantilla de WhatsApp: «¡Hola, {{1}}! {{2}} ¡Gracias por…! 💛»
const primerNombreDe = (autor) => (autor ? String(autor).trim().split(/\s+/)[0] : "");
const juntar = ({ nombre, detalle }, cierre) => `${nombre ? `¡Hola, ${nombre}!` : "¡Hola!"} ${detalle}${cierre}`;
const CIERRE_GRACIAS = " ¡Gracias por enseñar en SABERES! 💛";
const CIERRE_ME_GUSTA = " ¡Gracias por contarla en SABERES! 💛";

// nota: mensaje del aprendiz, ya filtrado (sin links ni teléfonos)
// hogar: link a «Tu hogar», solo si quien enseña tiene cuenta. Va en el detalle para que también salga con la plantilla
export function partesGracias({ autor, titulo, aprendiz, aprendieron, nota, hogar }) {
  const quien = aprendiz || "Alguien";
  const dice = nota ? ` Le dice: "${nota}"` : "";
  const detalle = aprendieron > 1
    ? `🎉 Ya son ${aprendieron} personas que aprendieron «${titulo}» gracias a usted. La última fue ${quien}.${dice}`
    : `💌 ${quien} es la primera persona que aprendió «${titulo}» gracias a usted.${dice}`;
  return { nombre: primerNombreDe(autor), detalle: hogar ? `${detalle}\nVéalo en su hogar: ${hogar}` : detalle };
}
export const textoGracias = (d) => juntar(partesGracias(d), CIERRE_GRACIAS);

// «Me gusta» de una historia. quien: solo si tiene cuenta
export function partesMeGusta({ autor, titulo, quien, total }) {
  const detalle = total > 1
    ? `🎉 A ${total} personas ya les gustó su historia «${titulo}».`
    : `💌 ${quien ? `A ${quien}` : "A alguien"} le gustó su historia «${titulo}». Es el primer me gusta.`;
  return { nombre: primerNombreDe(autor), detalle };
}
export const textoMeGusta = (d) => juntar(partesMeGusta(d), CIERRE_ME_GUSTA);

// WhatsApp no acepta saltos de línea, tabs ni más de 4 espacios seguidos en una variable de plantilla
const variable = (t) => String(t || "").replace(/\s+/g, " ").trim();

// Con plantilla (ZAVU_PLANTILLA_GRACIAS / ZAVU_PLANTILLA_ME_GUSTA) llega siempre;
// como texto libre, solo si la persona le escribió a SABERES en las últimas 24 h.
// ¿La plantilla ya está aprobada por Meta? Se pregunta a Zavu y se recuerda 10 minutos.
// Si no lo está (pendiente, rechazada o no se pudo saber), el aviso va como texto libre.
const estadoPlantillas = new Map();
async function plantillaLista(id, llave) {
  const guardado = estadoPlantillas.get(id);
  if (guardado && Date.now() - guardado.en < 10 * 60 * 1000) return guardado.lista;
  let lista = false;
  try {
    const r = await fetch(`https://api.zavu.dev/v1/templates/${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bearer ${llave}` }, signal: AbortSignal.timeout(TIEMPO_MAXIMO),
    });
    const t = r.ok ? await r.json() : {};
    lista = (t.whatsapp?.status || t.status) === "approved";
  } catch { /* no se pudo saber: texto libre */ }
  estadoPlantillas.set(id, { lista, en: Date.now() });
  return lista;
}
export const _olvidarPlantillas = () => estadoPlantillas.clear(); // pruebas

async function mandarZavu(llave, cuerpo) {
  const r = await fetch("https://api.zavu.dev/v1/messages", {
    method: "POST",
    headers: { Authorization: `Bearer ${llave}`, "Content-Type": "application/json" },
    body: JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(TIEMPO_MAXIMO),
  });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Zavu ${r.status}: ${datos.message || datos.error || "error"}`);
  return datos.message?.id;
}

// Con plantilla aprobada (ZAVU_PLANTILLA_GRACIAS / ZAVU_PLANTILLA_ME_GUSTA) llega siempre;
// como texto libre, solo si la persona le escribió a SABERES en las últimas 24 h.
async function enviarZavu(to, { texto, plantilla, partes }) {
  const llave = env("ZAVUDEV_API_KEY");
  if (!llave) throw new Error("falta ZAVUDEV_API_KEY");
  if (!to) throw new Error("no hay teléfono ni NUMERO_DEMO");
  if (!saleDeVerdad(to)) throw new Error("fuera de producción y el número no está en WHATSAPP_PRUEBAS");
  const libre = { to, text: texto, channel: "whatsapp" };
  if (!plantilla || !(await plantillaLista(plantilla, llave))) return mandarZavu(llave, libre);
  try {
    return await mandarZavu(llave, {
      to, channel: "whatsapp", messageType: "template",
      content: { templateId: plantilla, templateVariables: { 1: variable(partes.nombre) || "amiga, amigo", 2: variable(partes.detalle) } },
    });
  } catch (e) {
    console.warn(`[aviso] la plantilla falló (${e.message}); va como texto libre`);
    estadoPlantillas.delete(plantilla);
    return mandarZavu(llave, libre);
  }
}

const CANALES = { zavu: enviarZavu };

// Modo demo: con AVISAR_SIEMPRE=1 se avisa en cada
// "¡Aprendí!", aunque el jurado elija una guía precargada que no está en hito.
const avisarSiempre = () => env("AVISAR_SIEMPRE") === "1";

// aprendieron: total ya incrementado. Si no viene, se envía igual.
// Devuelve { ok, enviado, canal?, texto?, id?, motivo?, errores[] }
export async function avisarGracias({ telefono, autor, titulo, aprendiz, aprendieron, nota, hogar } = {}) {
  const n = Number(aprendieron);
  if (Number.isFinite(n) && n > 0 && !esHito(n) && !avisarSiempre()) {
    return { ok: true, enviado: false, motivo: `${n} no es un hito`, errores: [] };
  }
  const partes = partesGracias({ autor, titulo, aprendiz, aprendieron: n, nota, hogar });
  return enviar(telefono, { texto: juntar(partes, CIERRE_GRACIAS), partes, plantilla: env("ZAVU_PLANTILLA_GRACIAS") });
}

// Mismos hitos que las guías: 1, 10, 50, 100 y luego cada 100
export async function avisarMeGusta({ telefono, autor, titulo, quien, total } = {}) {
  if (!esHito(total) && !avisarSiempre()) return { ok: true, enviado: false, motivo: `${total} no es un hito`, errores: [] };
  const partes = partesMeGusta({ autor, titulo, quien, total });
  return enviar(telefono, { texto: juntar(partes, CIERRE_ME_GUSTA), partes, plantilla: env("ZAVU_PLANTILLA_ME_GUSTA") });
}

// La guía que esperaba revisión ya se publicó (auditoría dic. 2026, #19). Solo a su propio número
// (nunca al NUMERO_DEMO) y como texto libre: llega si la persona le escribió a SABERES en las últimas 24 h.
export async function avisarAprobada({ telefono, autor, titulo, enlace, hogar } = {}) {
  if (!telefono) return { ok: true, enviado: false, motivo: "sin teléfono", errores: [] };
  const nombre = primerNombreDe(autor);
  const texto = `¡Hola${nombre ? ", " + nombre : ""}! Su guía «${variable(titulo)}» ya está publicada en SABERES.${enlace ? " " + enlace : ""} Gracias por enseñar. 💛${hogar ? `\nVéala en su hogar: ${hogar}` : ""}`;
  return enviar(telefono, { texto, partes: { nombre, detalle: titulo }, plantilla: null });
}

// En producción el texto (lleva nombres) no queda en los registros del servidor
const paraRegistro = (texto) => (env("NODE_ENV") === "production" ? "" : `: ${String(texto).replace(/[\r\n]/g, " ")}`);

async function enviar(telefono, mensaje) {
  const { texto } = mensaje;
  const to = telefono || env("NUMERO_DEMO") || "";
  const errores = [];

  for (const canal of ["zavu"]) {
    try {
      const id = await CANALES[canal](to, mensaje);
      console.info(`[aviso] enviado por ${canal}${paraRegistro(texto)}`);
      return { ok: true, enviado: true, canal, texto, id, errores };
    } catch (e) {
      errores.push(`${canal}: ${e.message}`);
      console.warn(`[aviso] falló ${canal}: ${e.message}`);
    }
  }
  console.info(`[aviso] simulado${paraRegistro(texto)}`);
  return { ok: false, enviado: false, canal: "consola", texto, errores };
}
