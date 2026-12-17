// SABERES · Mensajería propia: monta los webhooks de cada proveedor de WhatsApp.
//   /webhooks/meta  → Meta directo (Cloud API). Es el camino principal.
//   /webhooks/zavu  → Zavu, de respaldo mientras se termina de pasar a Meta.
// Se monta ANTES de express.json(): las firmas se calculan sobre el cuerpo crudo.
// En producción, un webhook sin su secreto queda apagado (503) en vez de aceptar cualquier cosa.
import express from "express";
import { env } from "./comun.js";
import { atender } from "./conversacion.js";
import { firmaMeta, leerMeta, verificarMeta } from "./meta.js";
import { firmaValida, leerZavu } from "./zavu.js";

const crudo = express.raw({ type: "*/*", limit: "1mb" });
const enProduccion = () => env("NODE_ENV") === "production";

// Responde al tiro (Meta y Zavu exigen 2xx rápido) y atiende en segundo plano
function enSegundoPlano(mensajes) {
  for (const m of mensajes) setImmediate(() => atender(m).catch((e) => console.error(`[${m.proveedor}]`, e)));
}

function leerJson(cuerpo) {
  try { return JSON.parse(cuerpo.toString("utf8")); } catch { return undefined; }
}

export function montarMensajeria(app) {
  app.get("/webhooks/meta", (req, res) => {
    const desafio = verificarMeta(req.query);
    return desafio ? res.status(200).type("text/plain").send(desafio) : res.sendStatus(403);
  });

  app.post("/webhooks/meta", crudo, (req, res) => {
    const secreto = env("META_APP_SECRET");
    if (!secreto && enProduccion()) {
      console.error("[meta] falta META_APP_SECRET: el webhook está apagado");
      return res.status(503).json({ error: "Webhook sin configurar" });
    }
    const cuerpo = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (secreto && !firmaMeta(req.get("X-Hub-Signature-256"), cuerpo, secreto)) {
      return res.status(401).json({ error: "Firma inválida" });
    }
    const aviso = leerJson(cuerpo);
    if (aviso === undefined) return res.status(400).json({ error: "JSON inválido" });
    res.sendStatus(200);
    enSegundoPlano(leerMeta(aviso));
  });

  app.post("/webhooks/zavu", crudo, (req, res) => {
    const secreto = env("ZAVU_WEBHOOK_SECRET");
    if (!secreto && enProduccion()) {
      console.error("[zavu] falta ZAVU_WEBHOOK_SECRET: el webhook está apagado");
      return res.status(503).json({ error: "Webhook sin configurar" });
    }
    const cuerpo = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (secreto && !firmaValida(req.get("X-Zavu-Signature"), cuerpo, secreto)) {
      return res.status(401).json({ error: "Firma inválida" });
    }
    const evento = leerJson(cuerpo);
    if (evento === undefined) return res.status(400).json({ error: "JSON inválido" });
    res.status(200).json({ ok: true });
    const m = leerZavu(evento);
    if (m) enSegundoPlano([m]);
  });
}
