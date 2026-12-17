// =========================================================
// SABERES · Avisos al autor (P3 – Integraciones)
// El "gracias" llega solo en hitos (la primera persona, 10, 50, 100 y luego
// cada 100) para no saturar a la persona con un mensaje por cada aprendiz.
// Se envía por WhatsApp: directo con Meta (Cloud API) y, de respaldo, por Zavu.
// Si los dos fallan, queda en consola.
// WhatsApp solo deja mandar texto libre si la persona escribió en las últimas 24 h.
// Con una plantilla aprobada por Meta (META_PLANTILLA_GRACIAS = su nombre, o en Zavu
// ZAVU_PLANTILLA_GRACIAS = su id «tpl_…») llega siempre (Meta la cobra). Sin ella, texto libre. Issue #10.
// Nunca lanza errores.
// Funciona en Deno (Edge Function) y en Node (pruebas locales).
// =========================================================
const env = (k) => (globalThis.Deno ? Deno.env.get(k) : process.env[k]);

const TIEMPO_MAXIMO = 9000; // ms por intento
export const HITOS = [1, 10, 50, 100];
const CADA_DESPUES = 100; // pasado el último hito: 200, 300, 400...

export function esHito(n) {
  if (HITOS.includes(n)) return true;
  return n > HITOS[HITOS.length - 1] && n % CADA_DESPUES === 0;
}

// nota: mensaje del aprendiz, ya filtrado por index.ts (sin links ni teléfonos)
export function textoGracias({ autor, titulo, aprendiz, aprendieron, nota }) {
  const hola = autor ? `¡Hola, ${String(autor).split(" ")[0]}!` : "¡Hola!";
  const quien = aprendiz || "Alguien";
  const dice = nota ? ` Le dice: "${nota}"` : "";
  const cierre = " ¡Gracias por enseñar en SABERES! 💛";
  if (aprendieron > 1) {
    return `${hola} 🎉 Ya son ${aprendieron} personas que aprendieron «${titulo}» gracias a usted. La última fue ${quien}.${dice}${cierre}`;
  }
  return `${hola} 💌 ${quien} es la primera persona que aprendió «${titulo}» gracias a usted.${dice}${cierre}`;
}

// Plantilla sugerida (categoría utilidad, español):
//   «Hola {{1}}, {{2}} aprendió «{{3}}» gracias a usted. Ya son {{4}} personas. ¡Gracias por enseñar en SABERES!»
// Las variables no pueden traer saltos de línea ni tabulaciones (Meta y Zavu las rechazan).
const variable = (v, max = 60) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max) || "-";

// Las 4 variables de la plantilla, en orden
export function variablesGracias(datos = {}) {
  const n = Number(datos.aprendieron);
  return [
    variable(String(datos.autor || "").split(" ")[0], 40),
    variable(datos.aprendiz || "Alguien", 40),
    variable(datos.titulo, 80),
    String(Number.isFinite(n) && n > 0 ? n : 1),
  ];
}

export function cuerpoZavu(to, texto, datos = {}, plantilla = env("ZAVU_PLANTILLA_GRACIAS")) {
  if (!plantilla) return { to, text: texto, channel: "whatsapp" };
  const v = variablesGracias(datos);
  return {
    to,
    messageType: "template",
    content: { templateId: plantilla, templateVariables: { 1: v[0], 2: v[1], 3: v[2], 4: v[3] } },
  };
}

export function cuerpoMeta(to, texto, datos = {}, plantilla = env("META_PLANTILLA_GRACIAS"), idioma = env("META_PLANTILLA_IDIOMA") || "es") {
  const base = { messaging_product: "whatsapp", recipient_type: "individual", to };
  if (!plantilla) return { ...base, type: "text", text: { body: String(texto).slice(0, 4096), preview_url: false } };
  return {
    ...base,
    type: "template",
    template: {
      name: plantilla,
      language: { code: idioma },
      components: [{ type: "body", parameters: variablesGracias(datos).map((text) => ({ type: "text", text })) }],
    },
  };
}

async function enviarMeta(to, texto, aviso) {
  const token = env("META_WA_TOKEN");
  const numero = env("META_WA_PHONE_ID");
  if (!token || !numero) throw new Error("falta META_WA_TOKEN o META_WA_PHONE_ID");
  if (!to) throw new Error("no hay teléfono ni NUMERO_DEMO");
  const version = env("META_GRAPH_VERSION") || "v27.0";
  const r = await fetch(`https://graph.facebook.com/${version}/${numero}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(cuerpoMeta(to, texto, aviso)),
    signal: AbortSignal.timeout(TIEMPO_MAXIMO),
  });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Meta ${r.status}: ${datos.error?.message || "error"}`);
  return datos.messages?.[0]?.id;
}

async function enviarZavu(to, texto, aviso) {
  const llave = env("ZAVUDEV_API_KEY");
  if (!llave) throw new Error("falta ZAVUDEV_API_KEY");
  if (!to) throw new Error("no hay teléfono ni NUMERO_DEMO");
  const r = await fetch("https://api.zavu.dev/v1/messages", {
    method: "POST",
    headers: { Authorization: `Bearer ${llave}`, "Content-Type": "application/json" },
    body: JSON.stringify(cuerpoZavu(to, texto, aviso)),
    signal: AbortSignal.timeout(TIEMPO_MAXIMO),
  });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Zavu ${r.status}: ${datos.message || datos.error || "error"}`);
  return datos.message?.id;
}


const CANALES = { meta: enviarMeta, zavu: enviarZavu };

// Primero Meta directo; Zavu de respaldo. Sin ninguno configurado se intentan los dos (y queda en consola).
export function canales() {
  const listos = [];
  if (env("META_WA_TOKEN") && env("META_WA_PHONE_ID")) listos.push("meta");
  if (env("ZAVUDEV_API_KEY")) listos.push("zavu");
  return listos.length ? listos : ["meta", "zavu"];
}

// Modo demo: con AVISAR_SIEMPRE=1 se avisa en cada
// "¡Aprendí!", aunque el jurado elija una guía precargada que no está en hito.
const avisarSiempre = () => env("AVISAR_SIEMPRE") === "1";

// aprendieron: total ya incrementado. Si no viene, se envía igual.
// Devuelve { ok, enviado, canal?, texto?, id?, motivo?, errores[] }
export async function avisarGracias({ telefono, autor, titulo, aprendiz, aprendieron, nota } = {}) {
  const n = Number(aprendieron);
  if (Number.isFinite(n) && n > 0 && !esHito(n) && !avisarSiempre()) {
    return { ok: true, enviado: false, motivo: `${n} no es un hito`, errores: [] };
  }
  const texto = textoGracias({ autor, titulo, aprendiz, aprendieron: n, nota });
  const to = telefono || env("NUMERO_DEMO") || "";
  const errores = [];

  for (const canal of canales()) {
    try {
      const id = await CANALES[canal](to, texto, { autor, titulo, aprendiz, aprendieron: n });
      console.info(`[aviso] enviado por ${canal}: ${texto}`);
      return { ok: true, enviado: true, canal, texto, id, errores };
    } catch (e) {
      errores.push(`${canal}: ${e.message}`);
      console.warn(`[aviso] falló ${canal}: ${e.message}`);
    }
  }
  console.info(`[aviso] simulado: ${texto}`);
  return { ok: false, enviado: false, canal: "consola", texto, errores };
}
