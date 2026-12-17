// =========================================================
// SABERES · Avisos al autor (P3 – Integraciones)
// El "gracias" llega solo en hitos (la primera persona, 10, 50, 100 y luego
// cada 100) para no saturar a la persona con un mensaje por cada aprendiz.
// Se envía por WhatsApp a través de Zavu. Si falla, queda en consola.
// WhatsApp solo deja mandar texto libre si la persona escribió en las últimas 24 h.
// Con ZAVU_PLANTILLA_GRACIAS (id «tpl_…» de una plantilla aprobada por Meta) se usa la
// plantilla, que llega siempre (Meta la cobra aparte). Sin ella, texto libre. Issue #10.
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
// Las variables no pueden traer saltos de línea ni tabulaciones (Zavu responde 400).
const variable = (v, max = 60) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max) || "-";

export function cuerpoZavu(to, texto, datos = {}, plantilla = env("ZAVU_PLANTILLA_GRACIAS")) {
  if (!plantilla) return { to, text: texto, channel: "whatsapp" };
  const n = Number(datos.aprendieron);
  return {
    to,
    messageType: "template",
    content: {
      templateId: plantilla,
      templateVariables: {
        1: variable(String(datos.autor || "").split(" ")[0], 40),
        2: variable(datos.aprendiz || "Alguien", 40),
        3: variable(datos.titulo, 80),
        4: String(Number.isFinite(n) && n > 0 ? n : 1),
      },
    },
  };
}


// «Me gusta» de una historia. quien: solo si tiene cuenta
export function textoMeGusta({ autor, titulo, quien, total }) {
  const hola = autor ? `¡Hola, ${String(autor).split(" ")[0]}!` : "¡Hola!";
  const cierre = " ¡Gracias por contarla en SABERES! 💛";
  if (total > 1) return `${hola} 🎉 A ${total} personas ya les gustó su historia «${titulo}».${cierre}`;
  return `${hola} 💌 ${quien ? `A ${quien}` : "A alguien"} le gustó su historia «${titulo}». Es el primer me gusta.${cierre}`;
}

async function enviarZavu(to, texto, aviso) {
  const llave = env("ZAVUDEV_API_KEY");
  if (!llave) throw new Error("falta ZAVUDEV_API_KEY");
  if (!to) throw new Error("no hay teléfono ni NUMERO_DEMO");
  const r = await fetch("https://api.zavu.dev/v1/messages", {
    method: "POST",
    headers: { Authorization: `Bearer ${llave}`, "Content-Type": "application/json" },
    // La plantilla de Meta es la del «gracias»: los demás avisos van como texto libre
    body: JSON.stringify(aviso ? cuerpoZavu(to, texto, aviso) : cuerpoZavu(to, texto, {}, "")),
    signal: AbortSignal.timeout(TIEMPO_MAXIMO),
  });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Zavu ${r.status}: ${datos.message || datos.error || "error"}`);
  return datos.message?.id;
}


const CANALES = { zavu: enviarZavu };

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
  return enviar(telefono, textoGracias({ autor, titulo, aprendiz, aprendieron: n, nota }), { autor, titulo, aprendiz, aprendieron: n });
}

// Mismos hitos que las guías: 1, 10, 50, 100 y luego cada 100
export async function avisarMeGusta({ telefono, autor, titulo, quien, total } = {}) {
  if (!esHito(total) && !avisarSiempre()) return { ok: true, enviado: false, motivo: `${total} no es un hito`, errores: [] };
  return enviar(telefono, textoMeGusta({ autor, titulo, quien, total }));
}

async function enviar(telefono, texto, datosPlantilla) {
  const to = telefono || env("NUMERO_DEMO") || "";
  const errores = [];

  for (const canal of ["zavu"]) {
    try {
      const id = await CANALES[canal](to, texto, datosPlantilla);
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
