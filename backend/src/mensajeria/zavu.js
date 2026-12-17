// SABERES · WhatsApp a través de Zavu (respaldo mientras se pasa a Meta directo).
// Webhook: POST /webhooks/zavu, evento message.inbound, firma v2.
// Variables: ZAVUDEV_API_KEY (zv_test_ = sandbox, zv_live_ = real) y ZAVU_WEBHOOK_SECRET.
import { descargar, env, espera, hmacIgual } from "./comun.js";
import { telefonoLimpio } from "../util.js";

const ZAVU = "https://api.zavu.dev/v1";
const auth = () => ({ Authorization: `Bearer ${env("ZAVUDEV_API_KEY")}` });

// "t=<unix>,v2=<hex>"; v2 = HMAC-SHA256(`${t}.${cuerpoCrudo}`, ZAVU_WEBHOOK_SECRET).
// Como pide Zavu: se rechaza si tiene más de 5 min o viene más de 1 min «del futuro».
// Solo v2: el webhook de Zavu tiene que estar en v2 (el valor por defecto de los nuevos).
export function firmaValida(cabecera, cuerpo, secreto, ahora = Date.now() / 1000) {
  const partes = Object.fromEntries(String(cabecera || "").split(",").map((p) => p.trim().split("=")));
  const t = Number(partes.t);
  const edad = ahora - t;
  if (!t || !partes.v2 || edad > 300 || edad < -60) return false;
  return hmacIgual(partes.v2, [`${t}.`, cuerpo], secreto);
}

export async function enviarZavu(to, text) {
  if (!env("ZAVUDEV_API_KEY")) return console.log(`[zavu → ${to}] ${text}`);
  try {
    const r = await fetch(`${ZAVU}/messages`, {
      method: "POST", headers: { ...auth(), "Content-Type": "application/json" },
      body: JSON.stringify({ to, text, channel: "whatsapp" }),
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) console.error(`[zavu] no se envió (${r.status}):`, (await r.text()).slice(0, 200));
  } catch (e) { console.error("[zavu] no se envió:", e.message); }
}

// La llave solo se manda a Zavu
const bajarUrl = (url) => descargar(url, /(^|\.)zavu\.dev$/.test(new URL(url).hostname) ? auth() : {});

// La URL del archivo: content.mediaUrl del mensaje (tarda unos segundos en aparecer);
// si no, la de /attachments (temporal: se descarga al tiro).
async function bajarZavu(messageId) {
  const id = encodeURIComponent(messageId);
  for (let i = 0; i < 6; i++) {
    const r = await fetch(`${ZAVU}/messages/${id}`, { headers: auth(), signal: AbortSignal.timeout(10000) });
    if (r.ok) {
      const m = await r.json();
      const url = (m.message || m.data || m).content?.mediaUrl;
      if (url) return bajarUrl(url);
    }
    await espera(2000);
  }
  const r = await fetch(`${ZAVU}/messages/${id}/attachments`, { headers: auth(), signal: AbortSignal.timeout(10000) });
  const url = r.ok ? (await r.json()).items?.[0]?.downloadUrl : null;
  if (!url) throw new Error("Zavu no entregó el archivo");
  return bajarUrl(url);
}

// Del evento de Zavu al formato común (o null si no es un mensaje entrante de WhatsApp)
export function leerZavu(evento) {
  if (evento?.type !== "message.inbound" || evento.data?.channel !== "whatsapp") return null;
  const d = evento.data;
  const tel = telefonoLimpio(d.from) || String(d.from || "");
  if (!tel) return null;
  const tipo = ["text", "audio", "video"].includes(d.messageType) ? d.messageType : "otro";
  return {
    proveedor: "zavu",
    id: d.messageId,
    tel,
    nombre: d.profileName || "",
    tipo,
    texto: d.text || "",
    mime: d.content?.mimeType || "",
    bajar: () => bajarZavu(d.messageId),
    responder: (t) => enviarZavu(tel, t),
  };
}
