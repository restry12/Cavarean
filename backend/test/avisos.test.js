// Avisos por WhatsApp: texto libre o plantilla, sin red
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import {
  _olvidarPlantillas, avisarAprobada, avisarGracias, avisarMeGusta, esHito, saleDeVerdad, textoGracias,
} from "../../supabase/functions/api/avisos.js";

const original = globalThis.fetch;
let enviados, estado, rechazarPlantilla;
// Zavu falso: GET /templates/<id> responde `estado`; POST /messages guarda lo enviado
globalThis.fetch = async (url, op = {}) => {
  if (String(url).includes("/templates/")) return Response.json({ status: estado, whatsapp: { status: estado } });
  const cuerpo = JSON.parse(op.body);
  if (cuerpo.messageType === "template" && rechazarPlantilla) return Response.json({ message: "template not approved" }, { status: 400 });
  enviados.push(cuerpo);
  return Response.json({ message: { id: `msg_${enviados.length}` } });
};
process.env.ZAVUDEV_API_KEY = "zv_test_falsa";
const limpiar = () => {
  enviados = []; estado = "approved"; rechazarPlantilla = false; _olvidarPlantillas();
  delete process.env.ZAVU_PLANTILLA_GRACIAS; delete process.env.ZAVU_PLANTILLA_ME_GUSTA;
};
limpiar();
afterEach(limpiar);
process.on("exit", () => { globalThis.fetch = original; });

const datos = { telefono: "+56911111111", autor: "Rosa Pérez", titulo: "Sopaipillas", aprendiz: "Tomás", aprendieron: 1, nota: "¡Me\nquedaron ricas!" };

test("esHito: 1, 10, 50, 100 y después cada 100", () => {
  assert.deepEqual([1, 2, 10, 50, 99, 100, 150, 200, 300].filter(esHito), [1, 10, 50, 100, 200, 300]);
});

test("sin plantilla: texto libre, igual que antes", async () => {
  const r = await avisarGracias(datos);
  assert.equal(r.enviado, true);
  assert.equal(enviados[0].text, textoGracias(datos));
  assert.ok(enviados[0].text.startsWith("¡Hola, Rosa! 💌 Tomás es la primera persona"));
  assert.ok(enviados[0].text.endsWith("¡Gracias por enseñar en SABERES! 💛"));
});

test("con plantilla aprobada: nombre y detalle como variables, sin saltos de línea", async () => {
  process.env.ZAVU_PLANTILLA_GRACIAS = "tpl_gracias";
  await avisarGracias(datos);
  const [m] = enviados;
  assert.equal(m.messageType, "template");
  assert.equal(m.channel, "whatsapp");
  assert.equal(m.content.templateId, "tpl_gracias");
  assert.equal(m.content.templateVariables[1], "Rosa");
  assert.equal(m.content.templateVariables[2], '💌 Tomás es la primera persona que aprendió «Sopaipillas» gracias a usted. Le dice: "¡Me quedaron ricas!"');
});

test("plantilla pendiente o rechazada por Meta: va como texto libre", async () => {
  process.env.ZAVU_PLANTILLA_GRACIAS = "tpl_gracias";
  for (const e of ["pending", "rejected"]) {
    limpiar(); process.env.ZAVU_PLANTILLA_GRACIAS = "tpl_gracias"; estado = e;
    assert.equal((await avisarGracias(datos)).enviado, true);
    assert.equal(enviados.length, 1);
    assert.equal(enviados[0].text, textoGracias(datos));
  }
});

test("si Zavu rechaza la plantilla al enviar, se reintenta como texto libre", async () => {
  process.env.ZAVU_PLANTILLA_GRACIAS = "tpl_gracias";
  rechazarPlantilla = true;
  assert.equal((await avisarGracias(datos)).enviado, true);
  assert.equal(enviados.length, 1);
  assert.equal(enviados[0].text, textoGracias(datos));
});

test("link a su hogar: en el gracias (texto libre y plantilla) y en la guía aprobada; sin link, nada", async () => {
  const hogar = "https://saberes.prueba/hogar?utm_source=whatsapp";
  await avisarGracias({ ...datos, hogar });
  assert.ok(enviados[0].text.includes(`\nVéalo en su hogar: ${hogar} ¡Gracias`), enviados[0].text);
  process.env.ZAVU_PLANTILLA_GRACIAS = "tpl_gracias";
  await avisarGracias({ ...datos, hogar });
  assert.ok(enviados[1].content.templateVariables[2].endsWith(` Véalo en su hogar: ${hogar}`));
  assert.doesNotMatch(enviados[1].content.templateVariables[2], /\n/);
  await avisarAprobada({ ...datos, hogar });
  assert.ok(enviados[2].text.endsWith(`\nVéala en su hogar: ${hogar}`));
  await avisarAprobada(datos);
  assert.doesNotMatch(enviados[3].text, /hogar/);
});

test("me gusta con plantilla propia; sin nombre no queda la variable vacía", async () => {
  process.env.ZAVU_PLANTILLA_ME_GUSTA = "tpl_megusta";
  await avisarMeGusta({ telefono: "+56911111111", autor: "", titulo: "El tren", total: 10 });
  assert.equal(enviados[0].content.templateId, "tpl_megusta");
  assert.equal(enviados[0].content.templateVariables[1], "amiga, amigo");
  assert.equal(enviados[0].content.templateVariables[2], "🎉 A 10 personas ya les gustó su historia «El tren».");
});

test("fuera de hito no se manda nada", async () => {
  assert.equal((await avisarGracias({ ...datos, aprendieron: 7 })).enviado, false);
  assert.equal(enviados.length, 0);
});

test("fuera de producción con la llave de verdad: solo a los números de WHATSAPP_PRUEBAS", async () => {
  const antes = { NODE_ENV: process.env.NODE_ENV, ZAVUDEV_API_KEY: process.env.ZAVUDEV_API_KEY, WHATSAPP_PRUEBAS: process.env.WHATSAPP_PRUEBAS };
  try {
    Object.assign(process.env, { NODE_ENV: "development", ZAVUDEV_API_KEY: "zv_live_x", WHATSAPP_PRUEBAS: "+56 9 2222 3333, +56944445555" });
    const r = await avisarGracias({ ...datos, telefono: "+56912345678" });
    assert.equal(r.enviado, false);
    assert.equal(enviados.length, 0);
    assert.equal(saleDeVerdad("+56922223333"), true);
    assert.equal((await avisarGracias({ ...datos, telefono: "+56944445555" })).enviado, true);
    assert.equal(enviados.length, 1);
    process.env.NODE_ENV = "production"; // en producción sale a cualquiera
    assert.equal(saleDeVerdad("+56912345678"), true);
    process.env.NODE_ENV = "development"; process.env.ZAVUDEV_API_KEY = "zv_test_x"; // llave de prueba: sale (Zavu no entrega)
    assert.equal(saleDeVerdad("+56912345678"), true);
  } finally {
    for (const [k, v] of Object.entries(antes)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
});
