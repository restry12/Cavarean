// SABERES · Cursos por WhatsApp (webhook de Zavu → POST /webhooks/zavu)
// 1) La persona manda el nombre del curso (texto) → queda pendiente para su teléfono.
// 2) Manda un audio o video → se descarga, transcribe, ordena y publica (o queda en revisión).
// 3) Se le responde con el link.
// Diferencias con backend-referencia/whatsapp: firma obligatoria en producción, sin revisión
// periódica, pendientes y mensajes vistos en la base, y nunca se publica un texto de relleno.
import { createHmac, timingSafeEqual } from "node:crypto";
import express from "express";
import { NO_ENTENDI, SIN_IA_GRABACION, procesarArchivo } from "./cursos.js";
import { q, transaccion, una } from "./db.js";
import { guardarGuia } from "./guias.js";
import { borrarMedia } from "./media.js";
import { FueraDePolitica, guiaSegura } from "./seguridad.js";
import { primerNombre, textoCorto } from "./util.js";

const ZAVU = "https://api.zavu.dev/v1";
const MAX_BYTES = 60 * 1024 * 1024;
const env = (k) => process.env[k];
const zavuAuth = () => ({ Authorization: `Bearer ${env("ZAVUDEV_API_KEY")}` });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// "t=<unix>,v2=<hex>"; v2 = HMAC-SHA256(`${t}.${cuerpoCrudo}`, ZAVU_WEBHOOK_SECRET).
// Como pide Zavu: se rechaza si tiene más de 5 min o viene más de 1 min «del futuro».
// Solo v2: el webhook de Zavu tiene que estar en v2 (el valor por defecto de los nuevos).
export function firmaValida(cabecera, cuerpo, secreto, ahora = Date.now() / 1000) {
  const partes = Object.fromEntries(String(cabecera || "").split(",").map((p) => p.trim().split("=")));
  const t = Number(partes.t);
  const edad = ahora - t;
  if (!t || !partes.v2 || edad > 300 || edad < -60) return false;
  const esperado = createHmac("sha256", secreto).update(`${t}.`).update(cuerpo).digest();
  const recibido = Buffer.from(partes.v2, "hex");
  return recibido.length === esperado.length && timingSafeEqual(recibido, esperado);
}

async function responder(to, text) {
  if (!env("ZAVUDEV_API_KEY")) return console.log(`[zavu → ${to}] ${text}`);
  try {
    const r = await fetch(`${ZAVU}/messages`, {
      method: "POST", headers: { ...zavuAuth(), "Content-Type": "application/json" },
      body: JSON.stringify({ to, text, channel: "whatsapp" }),
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) console.error(`[zavu] no se envió (${r.status}):`, (await r.text()).slice(0, 200));
  } catch (e) { console.error("[zavu] no se envió:", e.message); }
}

async function descargar(url) {
  const u = new URL(url);
  if (u.protocol !== "https:") throw new Error("URL de archivo inválida");
  // La llave solo se manda a Zavu
  const headers = /(^|\.)zavu\.dev$/.test(u.hostname) ? zavuAuth() : {};
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`No pude descargar el archivo (${r.status})`);
  if (Number(r.headers.get("content-length")) > MAX_BYTES) throw new Error("El archivo es muy grande");
  const datos = Buffer.from(await r.arrayBuffer());
  if (datos.length > MAX_BYTES) throw new Error("El archivo es muy grande");
  return { datos, mime: r.headers.get("content-type") || "" };
}

// La URL del archivo: content.mediaUrl del mensaje (tarda unos segundos en aparecer);
// si no, la de /attachments (temporal: se descarga al tiro).
async function bajarArchivo(messageId) {
  const id = encodeURIComponent(messageId);
  for (let i = 0; i < 6; i++) {
    const r = await fetch(`${ZAVU}/messages/${id}`, { headers: zavuAuth(), signal: AbortSignal.timeout(10000) });
    if (r.ok) {
      const m = await r.json();
      const url = (m.message || m.data || m).content?.mediaUrl;
      if (url) return descargar(url);
    }
    await espera(2000);
  }
  const r = await fetch(`${ZAVU}/messages/${id}/attachments`, { headers: zavuAuth(), signal: AbortSignal.timeout(10000) });
  const url = r.ok ? (await r.json()).items?.[0]?.downloadUrl : null;
  if (!url) throw new Error("Zavu no entregó el archivo");
  return descargar(url);
}

const urlCurso = (id) => `${(env("URL_PUBLICA") || "http://localhost:3000").replace(/\/+$/, "")}/?guia=${encodeURIComponent(id)}`;

// Atender cada messageId una sola vez (aunque Zavu reintente)
async function primeraVez(messageId) {
  if (!messageId) return true;
  const r = await q("insert into public.zavu_vistos (message_id) values ($1) on conflict do nothing", [String(messageId).slice(0, 200)]);
  return r.rowCount === 1;
}

async function procesar(evento) {
  const d = evento.data || {};
  const tel = String(d.from || "");
  if (!tel || !(await primeraVez(d.messageId))) return;
  const decir = (t) => responder(tel, t);
  const nombre = primerNombre(d.profileName);

  try {
    if (d.messageType === "text") {
      const titulo = textoCorto(d.text, 80);
      if (!titulo) return;
      await q(
        `insert into public.zavu_pendientes (telefono, titulo, autor) values ($1, $2, $3)
         on conflict (telefono) do update set titulo = excluded.titulo, autor = excluded.autor, actualizado_en = now()`,
        [tel, titulo, textoCorto(d.profileName, 80)]);
      return decir(`¡Qué bueno${nombre ? ", " + nombre : ""}! 🙌 Ahora mándeme un audio o video contando cómo se hace "${titulo}". Hable tranquilo, como si se lo explicara a un nieto.`);
    }

    if (d.messageType === "audio" || d.messageType === "video") {
      const tipo = d.messageType;
      await decir(`📹 ¡${tipo === "video" ? "Video" : "Audio"} recibido! Lo estoy ordenando… ⏳`);
      const p = await una("select titulo, autor from public.zavu_pendientes where telefono = $1", [tel]);
      // El texto que viene con el mismo video (la descripción) también sirve de nombre del curso
      const titulo = textoCorto(d.text, 80) || p?.titulo || "";
      // Si el teléfono es de una cuenta de SABERES, el curso queda a su nombre
      const cuenta = await una("select id, nombre, edad, comuna from public.usuarios where telefono = $1 order by creado_en limit 1", [tel]);

      const { datos, mime } = await bajarArchivo(d.messageId);
      const { texto, media, iaCaida } = await procesarArchivo({ datos, tipo, mime: d.content?.mimeType || mime, presupuestoMs: 120000 });
      if (!texto && iaCaida) return decir(`${SIN_IA_GRABACION.replace("o cuénteme escribiendo", "mándemelo otra vez")} 🙏`);
      if (!texto) return decir(`${NO_ENTENDI} 🙏 Mándeme el ${tipo} otra vez, hablando cerquita del celular.`);

      const g = await guiaSegura({
        texto, titulo, usuarioId: cuenta?.id, telefonoOrigen: tel, conVideo: tipo === "video", autor: cuenta?.nombre || p?.autor || d.profileName || "", telefono: tel, comuna: cuenta?.comuna || "",
        presupuestoMs: 90000, // por WhatsApp nadie espera frente a la pantalla
      }).catch((e) => {
        if (e instanceof FueraDePolitica && media?.url) borrarMedia(media.url).catch((x) => console.warn("[media] no se borró:", x.message));
        throw e;
      });
      // Por WhatsApp no hay botón "Publicar": se publica al tiro, o queda en revisión si la tiene que aprobar una persona
      const estado = g.estado;
      const guia = await transaccion(async (c) => {
        const nueva = await guardarGuia({
          ...g, autor_id: cuenta?.id, edad: cuenta?.edad, origen: "whatsapp", media, transcripcion: texto, telefono: tel,
        }, { estado, cliente: c });
        if (cuenta) await c.query("update public.usuarios set ensenados = ensenados + 1 where id = $1", [cuenta.id]);
        await c.query("delete from public.zavu_pendientes where telefono = $1", [tel]);
        return nueva;
      });
      const n = guia.pasos?.length || 0;
      if (estado === "en revisión") {
        // Sin link: nadie la ve hasta que el equipo la apruebe
        return decir(g.dudas.length
          ? `Recibí su curso "${guia.titulo}", pero tengo una duda 🤔 ${g.dudas[0]} Si quiere, mándeme el ${tipo} otra vez explicándolo. Mientras tanto, una persona del equipo lo va a revisar. 💛`
          : `✅ Recibí su curso "${guia.titulo}", con ${n} ${n === 1 ? "paso" : "pasos"}. ${g.revision.aviso} 💛`);
      }
      return decir(`✅ ¡Listo! Se creó el curso "${guia.titulo}" con ${n} ${n === 1 ? "paso" : "pasos"} en SABERES. Véalo aquí: ${urlCurso(guia.id)} 💛`);
    }

    return decir("¡Hola! 👋 Para crear su curso en SABERES: 1️⃣ mándeme el nombre del curso (por ejemplo: Pan amasado) y 2️⃣ después un audio o video contando cómo se hace. Yo me encargo del resto. 💛");
  } catch (e) {
    if (e instanceof FueraDePolitica) return decir(e.message);
    console.error("[zavu] error armando el curso:", e);
    return decir("Tuve un problema armando su curso. ¿Lo intentamos de nuevo? 🙏");
  }
}

// Se monta ANTES de express.json(): la firma se calcula sobre el cuerpo crudo
export function montarZavu(app) {
  app.post("/webhooks/zavu", express.raw({ type: "*/*", limit: "1mb" }), (req, res) => {
    const secreto = env("ZAVU_WEBHOOK_SECRET");
    if (!secreto && env("NODE_ENV") === "production") {
      console.error("[zavu] falta ZAVU_WEBHOOK_SECRET: el webhook está apagado");
      return res.status(503).json({ error: "Webhook sin configurar" });
    }
    const cuerpo = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (secreto && !firmaValida(req.get("X-Zavu-Signature"), cuerpo, secreto)) {
      return res.status(401).json({ error: "Firma inválida" });
    }
    let evento;
    try { evento = JSON.parse(cuerpo.toString("utf8")); } catch { return res.status(400).json({ error: "JSON inválido" }); }
    // Zavu exige 2xx en menos de 30 s: se responde al tiro y se procesa en segundo plano
    res.status(200).json({ ok: true });
    if (evento.type !== "message.inbound" || evento.data?.channel !== "whatsapp") return;
    setImmediate(() => procesar(evento).catch((e) => console.error("[zavu]", e)));
  });
}
