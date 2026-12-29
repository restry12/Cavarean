// firmaValida: la firma v2 de los webhooks de Zavu (sin red ni base)
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";

process.env.DATABASE_URL ||= "postgres://prueba@localhost:1/prueba"; // zavu.js importa la conexión (no se conecta)
const { esCuentaDeMeta, esSi, firmaValida, textoSaludo } = await import("../src/zavu.js");

const SECRETO = "whsec_prueba";
const AHORA = 1786113454;
const cuerpo = Buffer.from('{"type":"message.inbound","data":{"text":"Pan amasado"}}');
const v2 = (t, c = cuerpo, s = SECRETO) => createHmac("sha256", s).update(`${t}.`).update(c).digest("hex");

test("firmaValida: acepta una firma v2 correcta", () => {
  assert.equal(firmaValida(`t=${AHORA},v2=${v2(AHORA)}`, cuerpo, SECRETO, AHORA), true);
});

test("firmaValida: acepta la cabecera con v1 y v2 juntas", () => {
  assert.equal(firmaValida(`t=${AHORA},v1=abc123,v2=${v2(AHORA)}`, cuerpo, SECRETO, AHORA), true);
});

test("firmaValida: rechaza si cambia el cuerpo, el secreto o la hora firmada", () => {
  const otro = Buffer.from(cuerpo.toString().replace("Pan", "Pon"));
  assert.equal(firmaValida(`t=${AHORA},v2=${v2(AHORA)}`, otro, SECRETO, AHORA), false);
  assert.equal(firmaValida(`t=${AHORA},v2=${v2(AHORA, cuerpo, "otro")}`, cuerpo, SECRETO, AHORA), false);
  assert.equal(firmaValida(`t=${AHORA + 1},v2=${v2(AHORA)}`, cuerpo, SECRETO, AHORA), false);
});

test("firmaValida: rechaza firmas viejas (más de 5 min) o del futuro (más de 1 min)", () => {
  assert.equal(firmaValida(`t=${AHORA - 300},v2=${v2(AHORA - 300)}`, cuerpo, SECRETO, AHORA), true);
  assert.equal(firmaValida(`t=${AHORA - 301},v2=${v2(AHORA - 301)}`, cuerpo, SECRETO, AHORA), false);
  assert.equal(firmaValida(`t=${AHORA + 60},v2=${v2(AHORA + 60)}`, cuerpo, SECRETO, AHORA), true);
  assert.equal(firmaValida(`t=${AHORA + 61},v2=${v2(AHORA + 61)}`, cuerpo, SECRETO, AHORA), false);
});

test("firmaValida: rechaza cabeceras vacías, solo v1 o mal formadas", () => {
  assert.equal(firmaValida(undefined, cuerpo, SECRETO, AHORA), false);
  assert.equal(firmaValida("", cuerpo, SECRETO, AHORA), false);
  assert.equal(firmaValida(`t=${AHORA},v1=abc123`, cuerpo, SECRETO, AHORA), false);
  assert.equal(firmaValida(`v2=${v2(AHORA)}`, cuerpo, SECRETO, AHORA), false);
  assert.equal(firmaValida(`t=${AHORA},v2=nohex`, cuerpo, SECRETO, AHORA), false);
});

test("esSi: un sí corto, como lo escriben las personas", () => {
  for (const t of ["Sí", "si", "SI!", "Sí, gracias", "Si po", "Sí, son mías", "siii", "claro que sí", "Dale"]) assert.ok(esSi(t), t);
  for (const t of ["no", "", "cambiar", "Sopaipillas pasadas", "no sé si", "si mañana le mando el audio de cómo hacer el pan amasado"]) {
    assert.ok(!esSi(t), t);
  }
});

test("código sin plantilla: solo con ZAVU_CODIGO_TEXTO_LIBRE=1, como texto libre", async () => {
  const { mandarCodigo, puedeMandarCodigos, textoCodigo } = await import("../src/zavu.js");
  const antes = { ...process.env }, fetchAntes = globalThis.fetch;
  let enviado;
  globalThis.fetch = async (_u, op) => { enviado = JSON.parse(op.body); return Response.json({ message: { id: "m" } }); };
  try {
    Object.assign(process.env, { NODE_ENV: "production", ZAVUDEV_API_KEY: "zv_live_x", ZAVU_PLANTILLA_CODIGO: "", ZAVU_CODIGO_TEXTO_LIBRE: "" });
    assert.equal(puedeMandarCodigos(), false);
    assert.equal(await mandarCodigo("+56911111111", "123456"), false);
    process.env.ZAVU_CODIGO_TEXTO_LIBRE = "1";
    assert.equal(puedeMandarCodigos(), true);
    assert.equal(await mandarCodigo("+56911111111", "123456"), true);
    assert.deepEqual(enviado, { to: "+56911111111", text: textoCodigo("123456"), channel: "whatsapp" });
    assert.ok(enviado.text.includes("123456"));
    process.env.ZAVU_PLANTILLA_CODIGO = "tpl_codigo"; // con plantilla, siempre la plantilla
    await mandarCodigo("+56911111111", "654321");
    assert.equal(enviado.messageType, "template");
  } finally {
    globalThis.fetch = fetchAntes;
    for (const k of ["NODE_ENV", "ZAVUDEV_API_KEY", "ZAVU_PLANTILLA_CODIGO", "ZAVU_CODIGO_TEXTO_LIBRE"]) {
      if (k in antes) process.env[k] = antes[k]; else delete process.env[k];
    }
  }
});

test("saludo: usa el primer nombre que recibe y, sin nombre, saluda igual", () => {
  assert.match(textoSaludo("Rosa María Pérez"), /^¡Hola, Rosa! 👋/);
  assert.match(textoSaludo(""), /^¡Hola! 👋/);
  assert.match(textoSaludo(undefined), /^¡Hola! 👋/);
});

test("esAcepto: ACEPTO como lo escriben las personas; no un «no acepto» ni una frase larga", async () => {
  const { esAcepto } = await import("../src/zavu.js");
  for (const t of ["Acepto", "ACEPTO", "acepto!", "Sí, acepto", "acepto las condiciones", " Aceptó "]) assert.ok(esAcepto(t), t);
  for (const t of ["", "no acepto", "No, no acepto", "aceptar", "hola", "acepto que me manden el audio de cómo hacer pan"]) assert.ok(!esAcepto(t), t);
});

test("textoCondiciones: lo mismo que la página, con el enlace y cómo aceptar", async () => {
  const { textoCondiciones } = await import("../src/zavu.js");
  const t = textoCondiciones("Juana Prueba");
  assert.match(t, /^¡Hola, Juana! 👋/);
  for (const r of [/su nombre y su voz/, /\$9\.990 al mes/, /el mes no se devuelve/, /sin que usted lo decida/, /Nunca le pedimos su tarjeta/, /\/legal\.html/, /responda \*ACEPTO\*/]) assert.match(t, r);
  assert.doesNotMatch(t, /audio otra vez/);
  assert.match(textoCondiciones("Juana", true), /ACEPTO\* y mándeme su audio otra vez/);
});

test("esCuentaDeMeta: la cuenta oficial de WhatsApp no recibe respuesta; ZAVU_IGNORAR suma otras", () => {
  assert.equal(esCuentaDeMeta("+16465894168"), true);
  assert.equal(esCuentaDeMeta("+56912345678"), false);
  assert.equal(esCuentaDeMeta(""), false);
  process.env.ZAVU_IGNORAR = "+1 555 000 1111, ";
  try {
    assert.equal(esCuentaDeMeta("+15550001111"), true);
    assert.equal(esCuentaDeMeta("+56912345678"), false);
  } finally { delete process.env.ZAVU_IGNORAR; }
});
