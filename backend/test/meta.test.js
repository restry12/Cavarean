// Mensajería propia: WhatsApp directo con Meta (sin red ni base)
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import express from "express";

process.env.DATABASE_URL ||= "postgres://prueba@localhost:1/prueba"; // util.js importa la conexión (no se conecta)
const { firmaMeta, leerMeta, verificarMeta } = await import("../src/mensajeria/meta.js");
const { leerZavu } = await import("../src/mensajeria/zavu.js");
const { montarMensajeria } = await import("../src/mensajeria/index.js");

const SECRETO = "secreto_app";
const firma = (cuerpo, s = SECRETO) => "sha256=" + createHmac("sha256", s).update(cuerpo).digest("hex");

const aviso = (mensajes, extra = {}) => ({
  object: "whatsapp_business_account",
  entry: [{ id: "WABA", changes: [{ field: "messages", value: {
    messaging_product: "whatsapp",
    metadata: { display_phone_number: "56900000000", phone_number_id: "123" },
    contacts: [{ profile: { name: "María José" }, wa_id: "56912345678" }],
    messages: mensajes, ...extra,
  } }] }],
});

test("verificarMeta: devuelve el challenge solo con el token correcto", () => {
  const q = { "hub.mode": "subscribe", "hub.verify_token": "pan-amasado", "hub.challenge": "1158201444" };
  assert.equal(verificarMeta(q, "pan-amasado"), "1158201444");
  assert.equal(verificarMeta({ ...q, "hub.verify_token": "otro" }, "pan-amasado"), null);
  assert.equal(verificarMeta({ ...q, "hub.mode": "unsubscribe" }, "pan-amasado"), null);
  assert.equal(verificarMeta(q, ""), null);
});

test("firmaMeta: acepta sha256=<hex> del cuerpo crudo y rechaza lo demás", () => {
  const cuerpo = Buffer.from(JSON.stringify(aviso([])));
  assert.equal(firmaMeta(firma(cuerpo), cuerpo, SECRETO), true);
  assert.equal(firmaMeta(firma(cuerpo).toUpperCase().replace("SHA256=", "sha256="), cuerpo, SECRETO), true);
  assert.equal(firmaMeta(firma(cuerpo, "otro"), cuerpo, SECRETO), false);
  assert.equal(firmaMeta(firma(Buffer.from("{}")), cuerpo, SECRETO), false);
  assert.equal(firmaMeta(firma(cuerpo).replace("sha256=", ""), cuerpo, SECRETO), false);
  assert.equal(firmaMeta(undefined, cuerpo, SECRETO), false);
});

test("leerMeta: texto, audio y video con descripción, en el formato común", () => {
  const ms = leerMeta(aviso([
    { from: "56912345678", id: "wamid.1", timestamp: "1", type: "text", text: { body: "Pan amasado" } },
    { from: "56912345678", id: "wamid.2", timestamp: "2", type: "audio", audio: { id: "m1", mime_type: "audio/ogg; codecs=opus", voice: true } },
    { from: "56912345678", id: "wamid.3", timestamp: "3", type: "video", video: { id: "m2", mime_type: "video/mp4", caption: "Sopaipillas" } },
    { from: "56912345678", id: "wamid.4", timestamp: "4", type: "image", image: { id: "m3", mime_type: "image/jpeg" } },
  ]));
  assert.deepEqual(ms.map(({ proveedor, id, tel, nombre, tipo, texto, mime }) => ({ proveedor, id, tel, nombre, tipo, texto, mime })), [
    { proveedor: "meta", id: "wamid.1", tel: "+56912345678", nombre: "María José", tipo: "text", texto: "Pan amasado", mime: "" },
    { proveedor: "meta", id: "wamid.2", tel: "+56912345678", nombre: "María José", tipo: "audio", texto: "", mime: "audio/ogg; codecs=opus" },
    { proveedor: "meta", id: "wamid.3", tel: "+56912345678", nombre: "María José", tipo: "video", texto: "Sopaipillas", mime: "video/mp4" },
    { proveedor: "meta", id: "wamid.4", tel: "+56912345678", nombre: "María José", tipo: "otro", texto: "", mime: "" },
  ]);
  for (const m of ms) { assert.equal(typeof m.bajar, "function"); assert.equal(typeof m.responder, "function"); }
});

test("leerMeta: ignora estados de entrega, otros objetos y mensajes sin número", () => {
  assert.deepEqual(leerMeta(aviso([], { statuses: [{ id: "wamid.9", status: "delivered", recipient_id: "56912345678" }] })), []);
  assert.deepEqual(leerMeta({ object: "page", entry: [] }), []);
  assert.deepEqual(leerMeta(aviso([{ from_user_id: "CL.123", id: "wamid.5", type: "text", text: { body: "hola" } }])), []);
  assert.deepEqual(leerMeta(null), []);
});

test("leerZavu: el mismo formato común", () => {
  const m = leerZavu({ type: "message.inbound", data: { channel: "whatsapp", from: "+56912345678", messageId: "z1", messageType: "video", text: "Charquicán", profileName: "Pedro", content: { mimeType: "video/mp4" } } });
  assert.deepEqual({ proveedor: m.proveedor, id: m.id, tel: m.tel, nombre: m.nombre, tipo: m.tipo, texto: m.texto, mime: m.mime },
    { proveedor: "zavu", id: "z1", tel: "+56912345678", nombre: "Pedro", tipo: "video", texto: "Charquicán", mime: "video/mp4" });
  assert.equal(leerZavu({ type: "message.status", data: {} }), null);
  assert.equal(leerZavu({ type: "message.inbound", data: { channel: "sms", from: "+569" } }), null);
});

test("webhook de Meta: verificación, firma y respuesta rápida", async (t) => {
  process.env.META_VERIFY_TOKEN = "pan-amasado";
  process.env.META_APP_SECRET = SECRETO;
  const app = express();
  montarMensajeria(app);
  const srv = app.listen(0);
  t.after(() => srv.close());
  const base = `http://127.0.0.1:${srv.address().port}/webhooks/meta`;

  let r = await fetch(`${base}?hub.mode=subscribe&hub.verify_token=pan-amasado&hub.challenge=42`);
  assert.equal(r.status, 200); assert.equal(await r.text(), "42");
  r = await fetch(`${base}?hub.mode=subscribe&hub.verify_token=mal&hub.challenge=42`);
  assert.equal(r.status, 403);

  // Solo estados de entrega: no llega a la base
  const cuerpo = JSON.stringify(aviso([], { statuses: [{ id: "wamid.9", status: "read" }] }));
  r = await fetch(base, { method: "POST", headers: { "Content-Type": "application/json", "X-Hub-Signature-256": firma(cuerpo) }, body: cuerpo });
  assert.equal(r.status, 200);
  r = await fetch(base, { method: "POST", headers: { "Content-Type": "application/json", "X-Hub-Signature-256": firma(cuerpo, "otro") }, body: cuerpo });
  assert.equal(r.status, 401);
  r = await fetch(base, { method: "POST", headers: { "Content-Type": "application/json", "X-Hub-Signature-256": firma("{") }, body: "{" });
  assert.equal(r.status, 400);
});
