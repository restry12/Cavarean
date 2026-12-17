// cuerpoZavu: el «gracias» al autor como texto libre o con la plantilla de Meta (sin red)
import assert from "node:assert/strict";
import { test } from "node:test";

const { cuerpoZavu, esHito } = await import("../../supabase/functions/api/avisos.js");

const datos = { autor: "María José Pérez", titulo: "Pan amasado", aprendiz: "Pedro", aprendieron: 10 };

test("cuerpoZavu: sin plantilla manda texto libre", () => {
  assert.deepEqual(cuerpoZavu("+56911111111", "Hola", datos, ""), { to: "+56911111111", text: "Hola", channel: "whatsapp" });
});

test("cuerpoZavu: con plantilla manda sus variables en orden", () => {
  assert.deepEqual(cuerpoZavu("+56911111111", "Hola", datos, "tpl_gracias"), {
    to: "+56911111111",
    messageType: "template",
    content: { templateId: "tpl_gracias", templateVariables: { 1: "María", 2: "Pedro", 3: "Pan amasado", 4: "10" } },
  });
});

test("cuerpoZavu: limpia saltos de línea y rellena lo que falta", () => {
  const v = cuerpoZavu("+569", "", { titulo: "Pan\n\tamasado     de\nla abuela" }, "tpl_x").content.templateVariables;
  assert.equal(v[1], "-");
  assert.equal(v[2], "Alguien");
  assert.equal(v[3], "Pan amasado de la abuela");
  assert.equal(v[4], "1");
  for (const x of Object.values(v)) assert.doesNotMatch(x, /[\n\t]| {5}/);
});

test("esHito: 1, 10, 50, 100 y después cada 100", () => {
  assert.deepEqual([1, 2, 10, 50, 99, 100, 150, 200, 300].filter(esHito), [1, 10, 50, 100, 200, 300]);
});

const { cuerpoMeta, canales } = await import("../../supabase/functions/api/avisos.js");

test("cuerpoMeta: sin plantilla, texto libre", () => {
  assert.deepEqual(cuerpoMeta("+56911111111", "Hola", datos, ""), {
    messaging_product: "whatsapp", recipient_type: "individual", to: "+56911111111",
    type: "text", text: { body: "Hola", preview_url: false },
  });
});

test("cuerpoMeta: con plantilla, nombre, idioma y las 4 variables en orden", () => {
  assert.deepEqual(cuerpoMeta("+56911111111", "Hola", datos, "saberes_gracias", "es").template, {
    name: "saberes_gracias",
    language: { code: "es" },
    components: [{ type: "body", parameters: ["María", "Pedro", "Pan amasado", "10"].map((text) => ({ type: "text", text })) }],
  });
});

test("canales: Meta primero y Zavu de respaldo, según lo configurado", () => {
  const antes = { ...process.env };
  try {
    for (const k of ["META_WA_TOKEN", "META_WA_PHONE_ID", "ZAVUDEV_API_KEY"]) delete process.env[k];
    assert.deepEqual(canales(), ["meta", "zavu"]);
    process.env.ZAVUDEV_API_KEY = "zv_test_x";
    assert.deepEqual(canales(), ["zavu"]);
    Object.assign(process.env, { META_WA_TOKEN: "t", META_WA_PHONE_ID: "1" });
    assert.deepEqual(canales(), ["meta", "zavu"]);
  } finally { process.env = antes; }
});
