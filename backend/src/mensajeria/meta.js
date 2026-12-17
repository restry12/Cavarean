// SABERES · WhatsApp directo con Meta (Cloud API), sin intermediarios.
// Webhook: GET /webhooks/meta (verificación) y POST /webhooks/meta (mensajes).
// Variables:
//   META_WA_TOKEN        token permanente de un usuario del sistema (Business Manager)
//   META_WA_PHONE_ID     id del número de SABERES (WhatsApp → Configuración de la API)
//   META_APP_SECRET      secreto de la app: firma de cada aviso (X-Hub-Signature-256)
//   META_VERIFY_TOKEN    texto que inventamos y ponemos igual en Meta al crear el webhook
//   META_GRAPH_VERSION   versión de la API (por defecto v27.0)
import { descargar, env, hmacIgual } from "./comun.js";
import { telefonoLimpio } from "../util.js";

const graph = () => `https://graph.facebook.com/${env("META_GRAPH_VERSION") || "v27.0"}`;
const auth = () => ({ Authorization: `Bearer ${env("META_WA_TOKEN")}` });
export const metaListo = () => Boolean(env("META_WA_TOKEN") && env("META_WA_PHONE_ID"));

// Verificación del webhook: Meta llama con hub.mode, hub.verify_token y hub.challenge.
// Se devuelve el challenge solo si el token coincide.
export function verificarMeta(query, token = env("META_VERIFY_TOKEN")) {
  if (!token) return null;
  if (query?.["hub.mode"] !== "subscribe" || query?.["hub.verify_token"] !== token) return null;
  const c = String(query?.["hub.challenge"] ?? "");
  return c ? c : null;
}

// "sha256=<hex>" = HMAC-SHA256(cuerpo crudo, META_APP_SECRET)
export function firmaMeta(cabecera, cuerpo, secreto) {
  const m = /^sha256=([0-9a-f]{64})$/i.exec(String(cabecera || "").trim());
  return Boolean(m) && hmacIgual(m[1], cuerpo, secreto);
}

export async function enviarMeta(to, texto) {
  if (!metaListo()) return console.log(`[meta → ${to}] ${texto}`);
  try {
    const r = await fetch(`${graph()}/${env("META_WA_PHONE_ID")}/messages`, {
      method: "POST",
      headers: { ...auth(), "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp", recipient_type: "individual", to,
        type: "text", text: { body: String(texto).slice(0, 4096), preview_url: true },
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) console.error(`[meta] no se envió (${r.status}):`, (await r.text()).slice(0, 300));
  } catch (e) { console.error("[meta] no se envió:", e.message); }
}

// Dos pasos: el id del archivo da un link que dura 5 min, y el link se baja con el mismo token
export async function bajarMeta(mediaId) {
  const r = await fetch(`${graph()}/${encodeURIComponent(mediaId)}`, { headers: auth(), signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`Meta no entregó el archivo (${r.status})`);
  const m = await r.json();
  if (!m.url) throw new Error("Meta no entregó el archivo");
  const archivo = await descargar(m.url, auth());
  return { datos: archivo.datos, mime: m.mime_type || archivo.mime };
}

// Del aviso de Meta a la lista de mensajes en el formato común (los estados de entrega se ignoran)
export function leerMeta(aviso) {
  if (aviso?.object !== "whatsapp_business_account") return [];
  const salida = [];
  for (const entrada of aviso.entry || []) {
    for (const cambio of entrada.changes || []) {
      if (cambio.field !== "messages") continue;
      const v = cambio.value || {};
      for (const s of v.statuses || []) {
        if (s.status === "failed") console.warn(`[meta] mensaje ${s.id} no se entregó:`, JSON.stringify(s.errors || []).slice(0, 300));
      }
      const nombres = Object.fromEntries((v.contacts || []).map((c) => [c.wa_id, c.profile?.name || ""]));
      for (const m of v.messages || []) {
        const tel = telefonoLimpio(m.from);
        // Con nombre de usuario de WhatsApp puede no venir el número: sin número no hay a quién responder
        if (!tel) { console.warn(`[meta] mensaje ${m.id} sin número (usuario ${m.from_user_id || "?"}): se ignora`); continue; }
        const media = m.audio || m.video;
        const tipo = m.type === "text" ? "text" : (m.type === "audio" || m.type === "video") ? m.type : "otro";
        salida.push({
          proveedor: "meta",
          id: m.id,
          tel,
          nombre: nombres[m.from] || "",
          tipo,
          texto: m.type === "text" ? (m.text?.body || "") : (m.video?.caption || ""),
          mime: media?.mime_type || "",
          bajar: () => bajarMeta(media?.id),
          responder: (t) => enviarMeta(tel, t),
        });
      }
    }
  }
  return salida;
}
