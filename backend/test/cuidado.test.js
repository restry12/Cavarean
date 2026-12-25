// Saber cómo está, por WhatsApp. Las reglas corren siempre; el recorrido, contra una base LOCAL ya migrada:
//   PRUEBA_DATABASE_URL=postgres://postgres@localhost:5432/saberes_prueba node --test test/cuidado.test.js
import assert from "node:assert/strict";
import { test } from "node:test";

const BD = process.env.PRUEBA_DATABASE_URL;
process.env.DATABASE_URL = BD || process.env.DATABASE_URL || "postgres://prueba@localhost:1/prueba";
process.env.CUIDADO = "1";
process.env.WHATSAPP_NUMERO = "+56922223333";
const { callaHoy, leer, peligro, pregunta, quiereParar, resumen } = await import("../src/cuidado-reglas.js");
const { claveDeCuidado, recibir, vuelta } = await import("../src/cuidado.js");
const { claveDeEntrada } = await import("../src/zavu.js");
const { pool, q } = await import("../src/db.js");

test("lee sí, no y las dudas; ante la duda no inventa", () => {
  const casos = [
    ["comida", "Sí, té con pan amasado", "sí"], ["comida", "Todavía no", "no"], ["comida", "no he tenido hambre", "no"], ["comida", "está lindo el día", "no dijo"],
    ["remedios", "Sí, los de la mañana", "sí"], ["remedios", "No me acuerdo si los tomé", "no se acuerda"], ["remedios", "creo que sí", "no se acuerda"], ["remedios", "Se me olvidó", "no"], ["remedios", "está lloviendo", "no dijo"],
    ["converso", "Con la vecina, en la puerta", "sí"], ["converso", "Con nadie, usted es la primera", "no"], ["converso", "está lloviendo", "no dijo"],
  ];
  for (const [p, t, r] of casos) assert.equal(leer(p, t), r, t);
});
test("un remedio tomado no es una emergencia; una dosis doble sí", () => {
  for (const t of ["Me tomé los remedios", "Sí, ya los tomé todos", "me duele un poco la rodilla", "quiero vivir en el sur"]) assert.equal(peligro(t), null, t);
  for (const t of ["Me tomé dos veces la pastilla", "Me duele el pecho", "me caí en el baño", "hay olor a gas"]) assert.equal(peligro(t), "salud", t);
  assert.equal(peligro("ya no quiero vivir más"), "vida");
});
test("parar y callar", () => {
  for (const t of ["PARAR", "pare por favor", "no me escriba más"]) assert.ok(quiereParar(t), t);
  for (const t of ["no", "Paró de llover", "paré de tejer", "Salir a caminar me hace bien", "sí"]) assert.ok(!quiereParar(t), t);
  assert.ok(callaHoy("eso no se lo cuente a Tomás")); assert.ok(!callaHoy("cuéntele que estoy bien"));
});
test("con los remedios nunca dice que tome algo", () => {
  for (const r of ["sí", "no", "no se acuerda", "no dijo", ""]) assert.doesNotMatch(pregunta("converso", r), /\b(tómese|tómelos|tome (su|los|la))\b/i);
  assert.match(resumen({ nombre: "Rosa", dichos: {}, dia: { comida: "sí", remedios: "no se acuerda", converso: "sí" }, contado: true }), /antes de que tome algo/);
});
test("la clave de compañía y la de entrar no se confunden", () => {
  assert.equal(claveDeCuidado("Hola SABERES, quiero compañía bcdfgh"), "bcdfgh");
  assert.equal(claveDeEntrada("Hola SABERES, quiero compañía bcdfgh"), null);
  assert.equal(claveDeCuidado("Hola SABERES, quiero entrar (código 482193)"), null);
});

const skip = !BD && "falta PRUEBA_DATABASE_URL (una base local migrada)";
let n = 0; const semilla = 10000000 + Math.floor(Math.random() * 80000000), cel = () => `+569${semilla + ++n * 7}`;
const H = 3600e3, a = (dia, hora, min = 0) => new Date(Date.UTC(2026, 11, dia, hora + 3, min)); // Chile en diciembre: UTC-3
function par() {
  const F = cel(), M = cel(), salio = [], enviar = async (tel, t, op) => { if (tel === F || tel === M) salio.push({ a: tel === F ? "F" : "M", t, op }); };
  const de = (tel) => async (texto, cuando, cuenta = null) => { salio.length = 0; const r = await recibir({ tel, texto, perfil: tel === M ? "Rosa Prueba" : "Tomás", cuenta }, enviar, cuando); return { r, salio: [...salio] }; };
  return { F, M, familiar: de(F), mayor: de(M), async vuelta(cuando) { salio.length = 0; await vuelta(enviar, cuando); return [...salio]; }, salio };
}
async function aceptado(p, dia = 20) {
  const { salio } = await p.familiar("CUIDAR", a(dia, 12), { nombre: "Tomás Prueba" }), texto = decodeURIComponent(salio[0].t.split("?text=")[1]);
  await p.mayor(texto, a(dia, 12, 5)); return p.mayor("Sí, bueno", a(dia, 12, 6));
}
test.after(() => pool.end());

test("recorrido: invita, acepta, contesta cuatro preguntas y el familiar se entera", { skip }, async () => {
  const p = par(), s = await aceptado(p); assert.deepEqual(s.salio.map((x) => x.a), ["F", "M"]);
  assert.equal((await p.vuelta(a(20, 15))).filter((x) => x.a === "M").length, 0, "el mismo día no parte");
  await q("update public.cuidados set creado_en = $2 where mayor_tel = $1", [p.M, a(20, 12)]); await p.mayor("hola", a(20, 20));
  assert.equal((await p.vuelta(a(21, 9, 55))).length, 0, "antes de la hora no escribe");
  await Promise.all([p.vuelta(a(21, 10)), p.vuelta(a(21, 10))]); assert.equal((await p.vuelta(a(21, 10, 5))).length, 0, "no repite el saludo");
  await p.familiar("gracias", a(21, 10, 6));
  assert.match((await p.mayor("Bien, regando", a(21, 10, 7))).salio[0].t, /desayuno/); assert.match((await p.mayor("Té con pan", a(21, 10, 8))).salio[0].t, /remedios/);
  assert.match((await p.mayor("No me acuerdo", a(21, 10, 9))).salio[0].t, /Antes de tomar nada[\s\S]*hablado con alguien/);
  const f = (await p.mayor("Con la vecina", a(21, 10, 10))).salio; assert.deepEqual(f.map((x) => x.a), ["M", "F"]); assert.match(f[1].t, /Bien, regando[\s\S]*comió: sí[\s\S]*remedios: no se acuerda[\s\S]*alguien más: sí/);
  const c = (await q("select dichos, paso from public.cuidados where mayor_tel = $1", [p.M])).rows[0]; assert.deepEqual(c, { dichos: {}, paso: null }, "lo que dijo no queda guardado");
  assert.match((await p.familiar("semana", a(21, 11))).salio[0].t, /comió sí, remedios no se acuerda/);
});
test("«no le cuente»: el familiar solo sabe que contestó", { skip }, async () => {
  const p = par(); await aceptado(p); await q("update public.cuidados set creado_en = $2, mayor_escribio_en = $3, familiar_escribio_en = $3 where mayor_tel = $1", [p.M, a(20, 12), a(21, 9)]); await p.vuelta(a(21, 10));
  await p.mayor("Con pena, pero no le cuente a Tomás", a(21, 10, 1)); await p.mayor("no", a(21, 10, 2)); await p.mayor("sí", a(21, 10, 3)); const f = (await p.mayor("con nadie", a(21, 10, 4))).salio.find((x) => x.a === "F");
  assert.match(f.t, /Prefirió guardarse/); assert.doesNotMatch(f.t, /pena|comió|remedios|nadie/); assert.doesNotMatch((await p.familiar("semana", a(21, 11))).salio[0].t, /comió/);
});
test("dice que no, o PARAR: se borra y no se le escribe más", { skip }, async () => {
  const p = par(), l = await p.familiar("cuidar", a(20, 12), { nombre: "Tomás" }); await p.mayor(decodeURIComponent(l.salio[0].t.split("?text=")[1]), a(20, 12)); assert.match((await p.mayor("mmm puede ser", a(20, 12))).salio[0].t, /SÍ o NO/); await p.mayor("No, gracias", a(20, 12));
  assert.equal((await q("select 1 from public.cuidados where mayor_tel = $1", [p.M])).rowCount, 0);
  const o = par(); await aceptado(o); const s = (await o.mayor("PARAR", a(20, 13))).salio; assert.deepEqual(s.map((x) => x.a), ["F", "M"]); assert.equal((await q("select 1 from public.cuidados where mayor_tel = $1", [o.M])).rowCount, 0);
});
test("no contesta: un solo recordatorio y después se avisa", { skip }, async () => {
  const p = par(); await aceptado(p); await q("update public.cuidados set creado_en = $2, mayor_escribio_en = $3, familiar_escribio_en = $3 where mayor_tel = $1", [p.M, a(20, 12), a(21, 9)]);
  const mios = (l) => l.map((x) => x.a).join(""); assert.equal(mios(await p.vuelta(a(21, 10))), "M"); assert.equal(mios(await p.vuelta(a(21, 11))), ""); assert.equal(mios(await p.vuelta(a(21, 12, 5))), "M"); const f = await p.vuelta(a(21, 14, 10)); assert.equal(mios(f), "F"); assert.match(f[0].t, /no ha contestado/); assert.equal(mios(await p.vuelta(a(21, 16))), "");
});
test("una emergencia sale altiro, aunque la ventana del familiar esté cerrada, y no se pierde", { skip }, async () => {
  const p = par(); await aceptado(p); await q("update public.cuidados set familiar_escribio_en = $2 where mayor_tel = $1", [p.M, a(18, 9)]); const s = (await p.mayor("me caí y no puedo pararme", a(21, 15))).salio; assert.equal(s[0].a, "F"); assert.match(s[0].t, /Llámele ahora/); assert.match(s[1].t, /131/);
  assert.match((await p.familiar("hola", a(21, 15, 5))).salio[0].t, /no puedo pararme/);
});
test("ventana de 24 h cerrada: sin plantilla se avisa al familiar; con plantilla se le escribe", { skip }, async () => {
  const p = par(); await aceptado(p); const viejo = () => q("update public.cuidados set creado_en = $2, mayor_escribio_en = $2, familiar_escribio_en = $3 where mayor_tel = $1", [p.M, a(20, 9), a(22, 9)]); await viejo(); const s = await p.vuelta(a(21, 10)); assert.equal(s[0].a, "F"); assert.match(s[0].t, /no pude escribirle/);
  process.env.ZAVU_PLANTILLA_CUIDADO = "tpl_x"; try { const m = (await p.vuelta(a(22, 10))).find((x) => x.a === "M"); assert.deepEqual(m.op, { plantilla: "tpl_x", variables: { 1: "Rosa" } }); } finally { delete process.env.ZAVU_PLANTILLA_CUIDADO; }
});
test("nadie se engancha solo ni con un link usado; apagado no hace nada", { skip }, async () => {
  const p = par(), l = await p.familiar("CUIDAR", a(20, 12), { nombre: "Tomás" }), t = decodeURIComponent(l.salio[0].t.split("?text=")[1]); assert.match((await p.familiar(t, a(20, 12))).salio[0].t, /ya no sirve/); await p.mayor(t, a(20, 12)); const o = par(); assert.match((await o.mayor(t, a(20, 12))).salio[0].t, /ya no sirve/);
  assert.equal((await o.familiar("CUIDAR", a(20, 12))).r, false, "sin cuenta activa no invita"); process.env.CUIDADO = ""; try { assert.equal((await p.mayor("sí", a(20, 12))).r, false); } finally { process.env.CUIDADO = "1"; }
});

test("por el webhook de verdad: con audio, sin guardar el audio, y sin romper lo demás", { skip, timeout: 60000 }, async (t) => {
  const { spawn } = await import("node:child_process"), { createHmac, randomUUID } = await import("node:crypto"), { mkdtempSync, readdirSync, existsSync } = await import("node:fs"), { tmpdir } = await import("node:os"), path = (await import("node:path")).default, { fileURLToPath, pathToFileURL } = await import("node:url");
  const AQUI = path.dirname(fileURLToPath(import.meta.url)), carpeta = mkdtempSync(path.join(tmpdir(), "saberes-cuidado-")), puerto = 41000 + Math.floor(Math.random() * 20000), M = cel(), F = cel(); let salida = "";
  const hijo = spawn(process.execPath, ["--import", pathToFileURL(path.join(AQUI, "zavu-falso.js")).href, path.join(AQUI, "../src/servidor.js")], { cwd: carpeta, stdio: ["ignore", "pipe", "pipe"], env: { PATH: process.env.PATH, DATABASE_URL: BD, PORT: String(puerto), NODE_ENV: "test", URL_PUBLICA: "https://saberes.prueba", ZAVUDEV_API_KEY: "zv_test_x", ZAVU_WEBHOOK_SECRET: "s", WHATSAPP_NUMERO: "+56922223333", OPENROUTER_API_KEY: "x", OPENROUTER_URL: "http://localhost:1/v1", IA_TOPE_DIA_USD: "1000", CUIDADO: "1" } });
  t.after(() => hijo.kill()); for (const s of [hijo.stdout, hijo.stderr]) s.on("data", (d) => { salida += d; }); const espera = async (r) => { for (let i = 0; i < 200; i++) { if (r.test(salida)) return true; await new Promise((x) => setTimeout(x, 50)); } assert.fail(`no llegó ${r}:\n${salida}`); }; await espera(/SABERES backend en/);
  const manda = async (data) => { const c = JSON.stringify({ type: "message.inbound", data: { channel: "whatsapp", from: M, profileName: "Rosa Prueba", messageId: randomUUID(), ...data } }), ts = Math.floor(Date.now() / 1000); assert.equal((await fetch(`http://localhost:${puerto}/webhooks/zavu`, { method: "POST", headers: { "X-Zavu-Signature": `t=${ts},v2=${createHmac("sha256", "s").update(`${ts}.${c}`).digest("hex")}` }, body: c })).status, 200); };
  const clave = Array.from({ length: 6 }, () => "bcdfghjkm"[Math.floor(Math.random() * 9)]).join(""); await q("insert into public.cuidados (clave, familiar_tel, familiar_nombre) values ($1, $2, 'Tomás')", [clave, F]);
  await manda({ messageType: "text", text: `Hola SABERES, quiero compañía ${clave}` }); await espera(/Tomás quiere saber cómo está usted/); const audio = (d) => manda({ messageType: "audio", messageId: `${randomUUID()}~${Buffer.from(d).toString("base64url")}` });
  await audio("Sí, me gustaría"); await espera(/\[zavu → \+\d+\] Rosa aceptó/); await q("update public.cuidados set paso = 'como', paso_en = now() where mayor_tel = $1", [M]); await audio("Bien, aquí regando las plantas"); await espera(/¿Ya tomó desayuno/);
  await new Promise((x) => setTimeout(x, 300)); const media = path.join(carpeta, "media"); assert.deepEqual(existsSync(media) ? readdirSync(media) : [], [], "el audio no queda guardado");
  await manda({ from: cel(), messageType: "text", text: "Hola" }); await espera(/necesita una cuenta/);
});
