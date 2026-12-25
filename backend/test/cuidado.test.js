// Saber cómo está, por WhatsApp. Las reglas corren siempre; el recorrido, contra una base LOCAL ya migrada:
//   PRUEBA_DATABASE_URL=postgres://postgres@localhost:5432/saberes_prueba node --test test/cuidado.test.js
import assert from "node:assert/strict";
import { test } from "node:test";

const BD = process.env.PRUEBA_DATABASE_URL;
process.env.DATABASE_URL = BD || process.env.DATABASE_URL || "postgres://prueba@localhost:1/prueba";
process.env.CUIDADO = "1";
process.env.WHATSAPP_NUMERO = "+56922223333";
const { callaHoy, leer, peligro, permiso, pregunta, quiereParar, resumen, soloSaluda } = await import("../src/cuidado-reglas.js");
const { claveDeCuidado, recibir, vuelta } = await import("../src/cuidado.js");
const { claveDeEntrada } = await import("../src/zavu.js");
const { pool, q } = await import("../src/db.js");

test("lee sí, no y las dudas; ante la duda no inventa", () => {
  const casos = [
    ["comida", "Sí, té con pan amasado", "sí"], ["comida", "Todavía no", "no"], ["comida", "no he tenido hambre", "no"], ["comida", "está lindo el día", "no dijo"],
    ["remedios", "Sí, los de la mañana", "sí"], ["remedios", "No me acuerdo si los tomé", "no se acuerda"], ["remedios", "creo que sí", "no se acuerda"], ["remedios", "Se me olvidó", "no"], ["remedios", "está lloviendo", "no dijo"], ["remedios", "No se preocupe, ya me los tomé", "sí"], ["remedios", "Sí, después de tomar desayuno", "sí"], ["remedios", "Sí, pero me falta uno", "no"], ["remedios", "ya, creo", "no se acuerda"], ["remedios", "no sé", "no se acuerda"],
    ["converso", "Con la vecina, en la puerta", "sí"], ["converso", "Con nadie, usted es la primera", "no"], ["converso", "está lloviendo", "no dijo"],
  ];
  for (const [p, t, r] of casos) assert.equal(leer(p, t), r, t);
});
test("un remedio tomado no es una emergencia; una dosis doble sí", () => {
  for (const t of ["Me tomé los remedios", "Sí, ya los tomé todos", "me duele un poco la rodilla", "quiero vivir en el sur", "me cae bien la vecina, me cai bien con ella", "me cai bien con la vecina", "no me duele el pecho", "me voy a morir de la risa", "no me he caído"]) assert.equal(peligro(t), null, t);
  for (const t of ["Me tomé dos veces la pastilla", "Me duele el pecho", "me caí en el baño", "hay olor a gas", "no me puedo levantar", "tengo el pecho apretado", "me ahogo", "me cuesta respirar", "me desmayé", "me tomé todas las pastillas", "me caí y no me puedo parar", "me caí, menos mal que no me duele el pecho"]) assert.equal(peligro(t), "salud", t);
  assert.equal(peligro("Me tomé todas las pastillas de la mañana"), null); assert.equal(peligro("Sí, me tomé todas las pastillas", "remedios"), null); assert.equal(peligro("me tomé todas las pastillas de la caja", "remedios"), "salud");
  for (const t of ["ya no quiero vivir más", "quiero puro morirme", "para qué seguir, me quiero morir"]) assert.equal(peligro(t), "vida", t);
});
test("parar y callar", () => {
  for (const t of ["PARAR", "pare por favor", "no me escriba más", "no me escribas más", "no quiero que me escriba más", "quiero parar", "ya no quiero seguir"]) assert.ok(quiereParar(t), t);
  for (const t of ["no", "Paró de llover", "paré de tejer", "Salir a caminar me hace bien", "sí"]) assert.ok(!quiereParar(t), t);
  for (const t of ["eso no se lo cuente a Tomás", "Con pena, no le cuentes a mi hijo", "que no sepa mi hija", "esto queda entre nosotros", "no le diga nada", "no quiero que se entere"]) assert.ok(callaHoy(t), t);
  for (const t of ["cuéntele que estoy bien", "no he hablado con nadie", "no me acuerdo"]) assert.ok(!callaHoy(t), t);
});
test("el permiso: solo un sí claro parte, y solo un no claro lo descarta", () => {
  for (const t of ["Sí", "sí, bueno", "Ya po", "claro que sí", "Sí, no hay problema", "Sí, me gustaría", "dale, gracias"]) assert.equal(permiso(t), true, t);
  for (const t of ["No", "no, gracias", "mejor no", "No quiero"].filter((x) => x !== "mejor no")) assert.equal(permiso(t), false, t);
  for (const t of ["Ya le pregunto a mi hija primero", "Bueno, ¿y qué es esto?", "ok déjeme pensarlo", "no entiendo", "mejor no", "sí pero no sé", "¿sí?", "hola"]) assert.equal(permiso(t), null, t);
  assert.ok(soloSaluda("Buenos días")); assert.ok(!soloSaluda("Buenos días, amanecí bien"));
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
  const p = par(), l = await p.familiar("cuidar", a(20, 12), { nombre: "Tomás" }); await p.mayor(decodeURIComponent(l.salio[0].t.split("?text=")[1]), a(20, 12)); assert.match((await p.mayor("Ya le pregunto a mi hija primero", a(20, 12))).salio[0].t, /SÍ o NO/); await p.mayor("No, gracias", a(20, 12));
  assert.equal((await q("select 1 from public.cuidados where mayor_tel = $1", [p.M])).rowCount, 0);
  const o = par(); await aceptado(o); const s = (await o.mayor("no me escribas más", a(20, 13))).salio; assert.deepEqual(s.map((x) => x.a), ["F", "M"]); assert.equal((await q("select 1 from public.cuidados where mayor_tel = $1", [o.M])).rowCount, 0);
});
test("no contesta: un solo recordatorio y después se avisa", { skip }, async () => {
  const p = par(); await aceptado(p); await q("update public.cuidados set creado_en = $2, mayor_escribio_en = $3, familiar_escribio_en = $3 where mayor_tel = $1", [p.M, a(20, 12), a(21, 9)]);
  const mios = (l) => l.map((x) => x.a).join(""); assert.equal(mios(await p.vuelta(a(21, 10))), "M"); assert.equal(mios(await p.vuelta(a(21, 11))), ""); assert.equal(mios(await p.vuelta(a(21, 12, 5))), "M"); const f = await p.vuelta(a(21, 14, 10)); assert.equal(mios(f), "F"); assert.match(f[0].t, /no me ha contestado hoy/); assert.equal(mios(await p.vuelta(a(21, 16))), "");
});
const listo = async (p, familiar = a(21, 9)) => { await aceptado(p); await q("update public.cuidados set creado_en = $2, mayor_escribio_en = $3, familiar_escribio_en = $4 where mayor_tel = $1", [p.M, a(20, 12), a(21, 9)  , familiar]); };
test("emergencia: con la ventana abierta sale altiro; cerrada no se dice «le avisé», no se pierde, y con plantilla sí sale", { skip }, async () => {
  const p = par(); await listo(p); const s = (await p.mayor("me caí y no puedo pararme", a(21, 15))).salio; assert.equal(s[0].a, "F"); assert.match(s[0].t, /Llámele ahora/); assert.match(s[1].t, /131[\s\S]*Ya le avisé a Tomás/);
  const o = par(); await listo(o, a(18, 9)); const c = (await o.mayor("no me puedo levantar", a(21, 15))).salio; assert.deepEqual(c.map((x) => x.a), ["M"]); assert.match(c[0].t, /131[\s\S]*No pude avisarle/); assert.match((await o.familiar("hola", a(21, 15, 5))).salio[0].t, /no me puedo levantar/); assert.equal((await o.familiar("hola", a(21, 15, 6))).salio.length, 0, "se entrega una vez");
  process.env.ZAVU_PLANTILLA_CUIDADO_AVISO = "tpl_a"; try { const x = par(); await listo(x, a(18, 9)); const m = (await x.mayor("me ahogo", a(21, 15))).salio; assert.equal(m[0].op.plantilla, "tpl_a"); assert.match(m[1].t, /Ya le avisé/); } finally { delete process.env.ZAVU_PLANTILLA_CUIDADO_AVISO; }
});
test("emergencia antes de aceptar: se le ayuda y no se le cuenta a nadie", { skip }, async () => {
  const p = par(), l = await p.familiar("CUIDAR", a(20, 12), { nombre: "Tomás" }); await p.mayor(decodeURIComponent(l.salio[0].t.split("?text=")[1]), a(20, 12)); const s = (await p.mayor("me caí y no me puedo parar", a(20, 12, 1))).salio; assert.deepEqual(s.map((x) => x.a), ["M"]); assert.match(s[0].t, /131[\s\S]*no le aviso a nadie/);
});
test("«no le cuente» después de terminar: lo que esperaba no sale, y si ya salió se le dice la verdad", { skip }, async () => {
  const p = par(); await listo(p, a(19, 9)); await p.vuelta(a(21, 10)); for (const [i, t] of ["Con pena", "sí", "sí", "con nadie"].entries()) await p.mayor(t, a(21, 10, i + 1)); assert.match((await p.mayor("no le cuentes a Tomás", a(21, 10, 9))).salio[0].t, /no se lo cuento/); assert.equal((await p.familiar("hola", a(21, 11))).salio.length, 0);
  const o = par(); await listo(o); await o.vuelta(a(21, 10)); for (const [i, t] of ["Con pena", "sí", "sí", "con nadie"].entries()) await o.mayor(t, a(21, 10, i + 1)); assert.match((await o.mayor("que no sepa Tomás", a(21, 10, 9))).salio[0].t, /ya se lo conté/); assert.doesNotMatch((await o.familiar("semana", a(21, 11))).salio[0].t, /comió/);
});
test("mensajes en pedazos no corren las respuestas", { skip }, async () => {
  const p = par(); await listo(p); await p.vuelta(a(21, 10)); assert.match((await p.mayor("Buenos días", a(21, 10, 1))).salio[0].t, /cómo está/); await p.mayor("Amanecí bien", a(21, 10, 2)); assert.match((await p.mayor("regando las plantas", new Date(+a(21, 10, 2) + 3000))).salio[0].t, /desayuno/, "se le repite la pregunta");
  assert.match((await p.mayor("Sí, comí pan", a(21, 10, 3))).salio[0].t, /remedios/); await p.mayor("todavía no", a(21, 10, 4)); const f = (await p.mayor("con nadie", a(21, 10, 5))).salio.find((x) => x.a === "F").t; assert.match(f, /Amanecí bien\. regando[\s\S]*comió: sí[\s\S]*remedios: no \(/);
});
test("PARAR con la ventana del familiar cerrada: se borra todo, y él se entera cuando escribe", { skip }, async () => {
  const p = par(); await listo(p, a(18, 9)); await p.mayor("PARAR", a(21, 12)); const f = (await q("select mayor_tel, mayor_nombre, dichos from public.cuidados where familiar_tel = $1", [p.F])).rows; assert.deepEqual(f, [{ mayor_tel: null, mayor_nombre: "", dichos: {} }]); assert.match((await p.familiar("hola", a(21, 13))).salio[0].t, /prefirió que ya no le escriba/); assert.equal((await q("select 1 from public.cuidados where familiar_tel = $1", [p.F])).rowCount, 0);
});
test("con cuenta, un audio tardío no se publica solo; con PUBLICAR sí sigue el camino de las historias", { skip }, async () => {
  const p = par(); await listo(p); const enviar = async () => true, oye = (texto, cuando) => recibir({ tel: p.M, texto, perfil: "Rosa", cuenta: { nombre: "Rosa" }, audio: true }, enviar, cuando); assert.equal(await oye("Bien, con pena por mi hermana", a(21, 17)), true); await p.mayor("publicar", a(21, 17, 1), { nombre: "Rosa" }); assert.equal(await oye("Les cuento del baile", a(21, 17, 2)), false); assert.equal(await oye("me caí", a(21, 17, 3)), true, "una emergencia va primero"); assert.equal(await oye("Les cuento del baile", a(21, 19)), true);
});
test("«no le cuente» antes del saludo vale para ese día, y solo ese día", { skip }, async () => {
  const p = par(); await listo(p); await p.mayor("hoy no le cuente nada a Tomás", a(21, 9, 30)); await p.vuelta(a(21, 10)); for (const [i, t] of ["Con pena", "sí", "sí", "con nadie"].entries()) var f = (await p.mayor(t, a(21, 10, i + 1))).salio; assert.match(f.find((x) => x.a === "F").t, /Prefirió guardarse/);
  await p.familiar("hola", a(22, 9)); await p.vuelta(a(22, 10)); for (const [i, t] of ["Bien", "sí", "sí", "con nadie"].entries()) f = (await p.mayor(t, a(22, 10, i + 1))).salio; assert.match(f.find((x) => x.a === "F").t, /«Bien»/);
});
test("dos mensajes a la vez: «no le cuente» no se pierde nunca", { skip, timeout: 60000 }, async () => {
  for (let i = 0; i < 12; i++) {
    const p = par(); await listo(p); await p.vuelta(a(21, 10)); await Promise.all([p.mayor("Con pena por mi hijo", a(21, 10, 1)), p.mayor("no le cuente a Tomás", a(21, 10, 1))]); let f;
    for (let j = 2; j < 7; j++) f ||= (await p.mayor("con nadie, sí", a(21, 10, j))).salio.find((x) => x.a === "F"); assert.match(f.t, /Prefirió guardarse/); assert.doesNotMatch(f.t, /pena/);
  }
  for (let i = 0; i < 12; i++) { // en la última pregunta
    const p = par(); await listo(p); await p.vuelta(a(21, 10)); for (const j of [1, 2, 3]) await p.mayor("sí, todo", a(21, 10, j)); const l = (await Promise.all([p.mayor("con nadie", a(21, 10, 4)), p.mayor("no le cuente a Tomás", a(21, 10, 4))])).flatMap((x) => x.salio), f = [...new Set(l.filter((x) => x.a === "F").map((x) => x.t))]; assert.equal(f.length, 1); const dichoM = l.filter((x) => x.a === "M").map((x) => x.t).join(); if (/todo/.test(f[0])) assert.match(dichoM, /ya se lo conté/, "si alcanzó a salir, se le dice"); else assert.match(f[0], /Prefirió/);
  }
});
test("después de una emergencia, «no le cuente» dice qué sí se avisó", { skip }, async () => {
  const p = par(); await listo(p); await p.mayor("me caí", a(21, 15)); assert.match((await p.mayor("no le cuente a Tomás", a(21, 15, 1))).salio[0].t, /aviso urgente de hoy sí es para Tomás/);
});
test("una novedad atrasada llega con su fecha", { skip }, async () => {
  const p = par(); await listo(p, a(18, 9)); await p.mayor("me caí", a(21, 15)); assert.match((await p.familiar("hola", a(24, 9))).salio[0].t, /^Del lunes,? 21 de diciembre[\s\S]*No se lo pude mandar antes/);
});
test("parte al día siguiente de aceptar, no de la invitación", { skip }, async () => {
  const p = par(), l = await p.familiar("CUIDAR", a(20, 12), { nombre: "Tomás" }); await p.mayor(decodeURIComponent(l.salio[0].t.split("?text=")[1]), a(21, 15)); await p.mayor("sí", a(21, 15, 1)); assert.equal((await p.vuelta(a(21, 15, 5))).length, 0); assert.equal((await p.vuelta(a(22, 10))).length, 1);
});
test("el recordatorio no se manda fuera de las 24 h, y si el saludo falla se dice", { skip }, async () => {
  const p = par(); await listo(p); await q("update public.cuidados set mayor_escribio_en = $2 where mayor_tel = $1", [p.M, a(20, 10, 5)]); await p.vuelta(a(21, 10)); assert.equal((await p.vuelta(a(21, 12, 5))).length, 0); assert.match((await p.vuelta(a(21, 14, 10)))[0].t, /no me ha contestado hoy/);
  const o = par(), l = []; await listo(o); await vuelta(async (tel, t) => { if (tel === o.M) return false; if (tel === o.F) l.push(t); return true; }, a(21, 10)); assert.match(l[0], /no recibió el mensaje/);
});
test("quien acompaña y es acompañado puede ver la SEMANA y salir de las dos cosas; dos links sirven", { skip }, async () => {
  const p = par(), otra = cel(); await listo(p); await q("insert into public.cuidados (clave, familiar_tel, mayor_tel, mayor_nombre, estado, aceptado_en) values ($1, $2, $3, 'Elsa', 'activo', now())", [Math.random().toString(36).slice(2), p.M, otra]);
  assert.match((await p.mayor("SEMANA", a(21, 9))).salio[0].t, /Elsa/); assert.match((await p.mayor("PARAR", a(21, 9))).salio.find((x) => x.a === "M").t, /Elsa, escriba PARAR otra vez/); assert.match((await p.mayor("PARAR", a(21, 9))).salio[0].t, /Elsa/);
  const o = par(), uno = await o.familiar("CUIDAR", a(20, 12), { nombre: "Tomás" }); await o.familiar("CUIDAR", a(20, 12, 1), { nombre: "Tomás" }); assert.match((await o.mayor(decodeURIComponent(uno.salio[0].t.split("?text=")[1]), a(20, 13))).salio[0].t, /Tomás quiere saber/);
});
test("un audio que llega después de terminar no se publica solo, ni si se borró la cuenta", { skip }, async () => {
  const { borrarCuidados } = await import("../src/cuidado.js"); const enviar = async () => true, p = par(); await listo(p); await p.familiar("PARAR", a(21, 9)); const oye = (cuando) => recibir({ tel: p.M, texto: "Con pena", perfil: "Rosa", cuenta: { nombre: "Rosa" }, audio: true }, enviar, cuando); assert.equal(await oye(a(21, 10)), true); await p.mayor("publicar", a(21, 10), { nombre: "Rosa" }); assert.equal(await oye(a(21, 10, 1)), false);
  const o = par(); await listo(o); const avisos = await borrarCuidados(o.F, pool, a(21, 9)); assert.equal(avisos[0].tel, o.M); assert.equal(await recibir({ tel: o.M, texto: "Con pena", cuenta: { nombre: "Rosa" }, audio: true }, enviar, a(21, 10)), true);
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
  await audio("Sí, me gustaría"); await espera(/\[zavu → \+\d+\] Rosa aceptó/); await q("update public.cuidados set paso = 'como', paso_en = now() where mayor_tel = $1", [M]); await audio("Bien, aquí regando las plantas"); await espera(/¿Ya tomó desayuno/); await manda({ messageType: "text", text: "Hola SABERES, quiero entrar (código 482193)" }); await espera(/Ese código ya no sirve/); assert.doesNotMatch(JSON.stringify((await q("select dichos from public.cuidados where mayor_tel = $1", [M])).rows), /482193/);
  await new Promise((x) => setTimeout(x, 300)); const media = path.join(carpeta, "media"); assert.deepEqual(existsSync(media) ? readdirSync(media) : [], [], "el audio no queda guardado");
  await manda({ from: cel(), messageType: "text", text: "Hola" }); await espera(/necesita una cuenta/);
});
