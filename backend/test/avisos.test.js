// Avisos por WhatsApp: texto libre o plantilla, sin red
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { avisarGracias, avisarMeGusta, textoGracias } from "../../supabase/functions/api/avisos.js";

const original = globalThis.fetch;
let enviado;
globalThis.fetch = async (_url, op) => { enviado = JSON.parse(op.body); return Response.json({ message: { id: "msg_1" } }); };
process.env.ZAVUDEV_API_KEY = "zv_test_falsa";
afterEach(() => { enviado = null; delete process.env.ZAVU_PLANTILLA_GRACIAS; delete process.env.ZAVU_PLANTILLA_ME_GUSTA; });
process.on("exit", () => { globalThis.fetch = original; });

const datos = { telefono: "+56911111111", autor: "Rosa Pérez", titulo: "Sopaipillas", aprendiz: "Tomás", aprendieron: 1, nota: "¡Me\nquedaron ricas!" };

test("sin plantilla: texto libre, igual que antes", async () => {
  const r = await avisarGracias(datos);
  assert.equal(r.enviado, true);
  assert.equal(enviado.text, textoGracias(datos));
  assert.ok(enviado.text.startsWith("¡Hola, Rosa! 💌 Tomás es la primera persona"));
  assert.ok(enviado.text.endsWith("¡Gracias por enseñar en SABERES! 💛"));
});

test("con plantilla: nombre y detalle como variables, sin saltos de línea", async () => {
  process.env.ZAVU_PLANTILLA_GRACIAS = "tpl_gracias";
  await avisarGracias(datos);
  assert.equal(enviado.messageType, "template");
  assert.equal(enviado.channel, "whatsapp");
  assert.equal(enviado.content.templateId, "tpl_gracias");
  assert.equal(enviado.content.templateVariables[1], "Rosa");
  assert.equal(enviado.content.templateVariables[2], '💌 Tomás es la primera persona que aprendió «Sopaipillas» gracias a usted. Le dice: "¡Me quedaron ricas!"');
});

test("me gusta con plantilla propia; sin nombre no queda la variable vacía", async () => {
  process.env.ZAVU_PLANTILLA_ME_GUSTA = "tpl_megusta";
  await avisarMeGusta({ telefono: "+56911111111", autor: "", titulo: "El tren", total: 10 });
  assert.equal(enviado.content.templateId, "tpl_megusta");
  assert.equal(enviado.content.templateVariables[1], "amiga, amigo");
  assert.equal(enviado.content.templateVariables[2], "🎉 A 10 personas ya les gustó su historia «El tren».");
});

test("fuera de hito no se manda nada", async () => {
  assert.equal((await avisarGracias({ ...datos, aprendieron: 7 })).enviado, false);
  assert.equal(enviado, null);
});
