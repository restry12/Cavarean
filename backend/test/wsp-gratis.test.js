// Plan Gratis coordinado entre la página y WhatsApp: una sola cuenta por número y los mismos contadores.
// Levanta el backend contra una base LOCAL ya migrada, con Zavu y la IA de mentira (zavu-falso.js, ia-falsa.js):
//   PRUEBA_DATABASE_URL=postgres://postgres@localhost:5432/saberes_prueba node --test test/wsp-gratis.test.js
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

process.env.DATABASE_URL ||= "postgres://prueba@localhost:1/prueba"; // zavu.js importa la conexión (no se conecta)
const { textoSaludo } = await import("../src/zavu.js");
const { textoQuedan } = await import("../src/acceso.js");

test("textoQuedan: singular, plural y sin nada", () => {
  assert.equal(textoQuedan({ guias: 2, historias: 1 }), "le quedan 2 guías y 1 historia");
  assert.equal(textoQuedan({ guias: 1, historias: 1 }), "le quedan 1 guía y 1 historia");
  assert.equal(textoQuedan({ guias: 1, historias: 0 }), "le queda 1 guía");
  assert.equal(textoQuedan({ guias: 0, historias: 1 }), "le queda 1 historia");
  assert.equal(textoQuedan({ guias: 0, historias: 0 }), "ya usó sus 2 guías y su historia");
});

test("saludo: pide solo lo que todavía puede mandar; sin límites no habla del plan", () => {
  assert.doesNotMatch(textoSaludo("Rosa"), /plan gratis/);
  assert.match(textoSaludo("Rosa", { guias: 2, historias: 1 }), /enseñando algo que sepa hacer, o contando una historia[\s\S]*le quedan 2 guías y 1 historia/);
  assert.doesNotMatch(textoSaludo("Rosa", { guias: 1, historias: 0 }), /contando una historia/);
  assert.doesNotMatch(textoSaludo("Rosa", { guias: 0, historias: 1 }), /enseñando/);
  assert.doesNotMatch(textoSaludo("Rosa", { guias: 0, historias: 0 }), /Mándeme/);
});

const BD = process.env.PRUEBA_DATABASE_URL;
const skip = !BD && "falta PRUEBA_DATABASE_URL (una base local migrada)";
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const SECRETO = "whsec_prueba_gratis";
const GUIA = (n = "") => `Para hacer pan amasado ${n} se mezcla la harina con agua tibia y sal. Después se amasa bien la mezcla. Al final se hornea hasta que dore.`;
const HISTORIA = "Tengo un recuerdo muy lindo de mi abuela. Ella me llevaba al campo todos los veranos. Nunca voy a olvidar esas tardes.";

async function levantar(t, extra = {}) {
  const puertoIA = 20000 + Math.floor(Math.random() * 20000), puerto = 41000 + Math.floor(Math.random() * 20000);
  const ia = spawn(process.execPath, [path.join(AQUI, "ia-falsa.js"), String(puertoIA)], { stdio: "ignore" });
  const hijo = spawn(process.execPath, ["--import", pathToFileURL(path.join(AQUI, "zavu-falso.js")).href, path.join(AQUI, "../src/servidor.js")], {
    cwd: mkdtempSync(path.join(tmpdir(), "saberes-prueba-")), // sin .env con llaves de verdad
    env: {
      PATH: process.env.PATH, DATABASE_URL: BD, PORT: String(puerto), NODE_ENV: "test", URL_PUBLICA: "https://saberes.prueba", PRUEBAS_POR_IP: "100000",
      ZAVUDEV_API_KEY: "zv_test_x", ZAVU_WEBHOOK_SECRET: SECRETO, WHATSAPP_NUMERO: "+56922223333", SABERES_PROXY_KEY: "",
      OPENROUTER_API_KEY: "x", OPENROUTER_URL: `http://localhost:${puertoIA}/v1`, IA_TOPE_DIA_USD: "1000", ...extra,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  t.after(() => { hijo.kill(); ia.kill(); });
  let salida = "";
  hijo.stdout.on("data", (d) => { salida += d; });
  hijo.stderr.on("data", (d) => { salida += d; });
  for (let i = 0; i < 100 && !salida.includes("SABERES backend en"); i++) await new Promise((r) => setTimeout(r, 100));
  assert.ok(salida.includes("SABERES backend en"), salida);
  const url = `http://localhost:${puerto}`;
  let ip = 0;
  const red = `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
  const enviar = async (tel, data) => {
    const cuerpo = JSON.stringify({ type: "message.inbound", data: { channel: "whatsapp", from: tel, profileName: "Perfil Prueba", messageId: randomUUID(), ...data } });
    const ts = Math.floor(Date.now() / 1000);
    const firma = createHmac("sha256", SECRETO).update(`${ts}.${cuerpo}`).digest("hex");
    const r = await fetch(`${url}/webhooks/zavu`, { method: "POST", headers: { "Content-Type": "application/json", "X-Zavu-Signature": `t=${ts},v2=${firma}` }, body: cuerpo });
    assert.equal(r.status, 200);
  };
  // Las respuestas a `tel` desde `antes`, sin el «¡Recibido!»
  const respuestas = (tel, antes) => salida.slice(antes).split(/\n(?=\[)/).map((x) => x.trim())
    .filter((x) => x.startsWith(`[zavu → ${tel}] `)).map((x) => x.slice(`[zavu → ${tel}] `.length)).filter((x) => !x.startsWith("🎧"));
  const esperar = async (tel, antes, n = 1) => {
    for (let i = 0; i < 300; i++) {
      if (respuestas(tel, antes).length >= n) { await new Promise((r) => setTimeout(r, 80)); return respuestas(tel, antes); }
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error(`no respondió a ${tel}:\n${salida.slice(antes)}`);
  };
  const id = (dice) => `${randomUUID()}~${Buffer.from(dice).toString("base64url")}`;
  return {
    salida: () => salida,
    async api(metodo, ruta, { body, token } = {}) {
      const r = await fetch(`${url}/api/${ruta}`, {
        method: metodo, headers: { "Content-Type": "application/json", "X-Forwarded-For": `${red}.${++ip % 250}`, ...(token && { Authorization: `Bearer ${token}` }) },
        body: body && JSON.stringify(body),
      });
      return { status: r.status, datos: await r.json().catch(() => null) };
    },
    async texto(tel, text) { const a = salida.length; await enviar(tel, { messageType: "text", text }); return (await esperar(tel, a))[0]; },
    async audio(tel, dice) { const a = salida.length; await enviar(tel, { messageType: "audio", messageId: id(dice) }); return (await esperar(tel, a))[0]; },
    async audios(tel, dichos) {
      const a = salida.length;
      await Promise.all(dichos.map((d) => enviar(tel, { messageType: "audio", messageId: id(d) })));
      return esperar(tel, a, dichos.length);
    },
    async repetido(tel, dice) {
      const a = salida.length, messageId = id(dice);
      for (let i = 0; i < 3; i++) await enviar(tel, { messageType: "audio", messageId });
      await esperar(tel, a);
      await new Promise((r) => setTimeout(r, 1500));
      return respuestas(tel, a);
    },
  };
}

let numero = 0;
const base = 10000000 + Math.floor(Math.random() * 80000000);
const nuevoCelular = () => `+569${base + ++numero * 7}`;

test("plan Gratis: la página y WhatsApp comparten cuenta y límites", { skip, timeout: 180000 }, async (t) => {
  const pg = (await import("pg")).default;
  const bd = new pg.Client({ connectionString: BD });
  await bd.connect();
  t.after(() => bd.end());
  const s = await levantar(t);
  const cuentaBD = async (tel) => (await bd.query("select * from public.usuarios where telefono = $1", [tel])).rows;
  const contadores = async (tel) => { const [u] = await cuentaBD(tel); return [u.prueba_guias, u.gratis_historias]; };
  const publicados = async (tel) => (await bd.query(
    "select (select count(*)::int from public.guias where telefono = $1) g, (select count(*)::int from public.historias where telefono = $1) h", [tel])).rows[0];
  // Crea la cuenta como en la vida real: «Entrar con WhatsApp» y su nombre. Después acepta las condiciones
  // respondiendo ACEPTO por WhatsApp (sin aceptarlas, sus audios no se publican)
  const crear = async (tel, nombre, { aceptar = true } = {}) => {
    const { datos: e } = await s.api("POST", "pedir-entrada", { body: {} });
    await s.texto(tel, `Hola SABERES, quiero entrar (código ${e.clave})`);
    const r = await s.api("POST", "estado-entrada", { body: { id: e.id, nombre } });
    assert.equal(r.status, 200, JSON.stringify(r.datos));
    if (aceptar) assert.match(await s.texto(tel, "ACEPTO"), /Quedó anotado|Ya las tenía aceptadas/);
    return r.datos;
  };

  await t.test("sin cuenta: ni el saludo ni un audio crean nada, y se explica cómo entrar", async () => {
    const tel = nuevoCelular();
    for (const r of [await s.texto(tel, "Hola"), await s.audio(tel, GUIA("intruso"))]) {
      assert.match(r, /necesita una cuenta\. Es gratis: entre a https:\/\/saberes\.prueba y toque «Entrar con WhatsApp»/);
      assert.match(r, /2 guías y contar 1 historia/);
    }
    assert.equal((await cuentaBD(tel)).length, 0);
    assert.deepEqual(await publicados(tel), { g: 0, h: 0 });
    assert.doesNotMatch(s.salida(), /audio descargado: .*intruso/);
  });

  await t.test("condiciones: sin aceptarlas, sus audios no se publican; responde ACEPTO y queda anotado", async () => {
    const tel = nuevoCelular();
    await crear(tel, "Carmen Acepta", { aceptar: false });
    const hola = await s.texto(tel, "Hola");
    assert.match(hola, /^¡Hola, Carmen! 👋 Antes de publicar, lo importante/);
    assert.match(hola, /su nombre y su voz[\s\S]*\$9\.990 al mes[\s\S]*https:\/\/saberes\.prueba\/legal\.html[\s\S]*responda \*ACEPTO\*/);
    assert.match(await s.audio(tel, GUIA("sin-aceptar")), /responda \*ACEPTO\* y mándeme su audio otra vez/);
    assert.doesNotMatch(s.salida(), /audio descargado: .*sin-aceptar/);
    assert.deepEqual(await publicados(tel), { g: 0, h: 0 });
    assert.deepEqual(await contadores(tel), [0, 0]);
    assert.equal((await cuentaBD(tel))[0].condiciones_version, null);

    assert.match(await s.texto(tel, "Acepto!"), /^¡Gracias, Carmen! Quedó anotado\. Mándeme un audio[\s\S]*le quedan 2 guías y 1 historia/);
    const [u] = await cuentaBD(tel);
    assert.equal(u.condiciones_version, "2026-12");
    assert.equal(u.condiciones_por, "whatsapp");
    assert.ok(u.condiciones_en);
    assert.match(await s.audio(tel, GUIA()), /✅/);
    assert.match(await s.texto(tel, "ACEPTO"), /Ya las tenía aceptadas/);
    await new Promise((r) => setTimeout(r, 300));
    const fines = (await bd.query("select resultado from public.mensajes_whatsapp where usuario_id = $1 order by creado_en", [u.id])).rows.map((m) => m.resultado);
    assert.equal(fines.filter((x) => x === "condiciones").length, 3); // el Hola, el audio y el ACEPTO que valió

    // Aceptadas en la página: WhatsApp no las vuelve a pedir
    const tel2 = nuevoCelular(), { token } = await crear(tel2, "Pablo Pagina", { aceptar: false });
    assert.equal((await s.api("POST", "condiciones", { token, body: { version: "2026-12" } })).status, 200);
    assert.equal((await cuentaBD(tel2))[0].condiciones_por, "pagina");
    assert.match(await s.texto(tel2, "Hola"), /¡Hola, Pablo! 👋 Mándeme un audio/);
    // Una versión vieja no se acepta
    assert.equal((await s.api("POST", "condiciones", { token, body: { version: "2020-01" } })).status, 400);
    // Sin sesión, o con una que ya venció: se le pide entrar de nuevo, no «Algo falló en el servidor»
    for (const t of [undefined, "token-que-ya-vencio"]) {
      const r = await s.api("POST", "condiciones", { token: t, body: { version: "2026-12" } });
      assert.equal(r.status, 401);
      assert.match(r.datos.error, /Su sesión se cerró/);
    }
  });

  await t.test("cuenta nueva por WhatsApp: se le cuenta el plan, sin hablar de días de prueba", async () => {
    const tel = nuevoCelular();
    const u = await crear(tel, "Rosa Nueva");
    assert.match(u.bienvenida, /Con el plan gratis puede enseñar 2 guías y contar 1 historia\./);
    assert.doesNotMatch(u.bienvenida, /días/);
    assert.match(await s.texto(tel, "Hola"), /¡Hola, Rosa![\s\S]*le quedan 2 guías y 1 historia/);
  });

  await t.test("una guía en la página + una por WhatsApp = 2: la tercera no pasa por ningún lado", async () => {
    const tel = nuevoCelular(), { token } = await crear(tel, "Marta Mezcla");
    assert.equal((await s.api("POST", "ensenar", { token, body: { relato: GUIA() } })).status, 200);
    assert.match(await s.texto(tel, "Hola"), /le quedan 1 guía y 1 historia/);
    const r = await s.audio(tel, GUIA("segundo"));
    assert.match(r, /✅/);
    assert.match(r, /le queda 1 historia\./);
    assert.deepEqual((await s.api("GET", "cuenta", { token })).datos.gratis, { guias: 2, historias: 1, guiasQuedan: 0, historiasQuedan: 1 });
    const tercera = await s.audio(tel, GUIA("tercero"));
    assert.match(tercera, /Ya enseñó sus 2 guías gratis[\s\S]*le queda 1 historia/);
    const web = await s.api("POST", "ensenar", { token, body: { relato: GUIA() } });
    assert.equal(web.status, 403);
    assert.equal(web.datos.limiteGratis, true);
    assert.deepEqual(await publicados(tel), { g: 1, h: 0 });
  });

  await t.test("una sola historia: la segunda no pasa por WhatsApp ni como lección en la página", async () => {
    const tel = nuevoCelular(), { token } = await crear(tel, "Elena Cuenta");
    assert.match(await s.audio(tel, HISTORIA), /✅[\s\S]*le quedan 2 guías\./);
    assert.match(await s.audio(tel, HISTORIA), /Ya contó su historia gratis[\s\S]*le quedan 2 guías/);
    assert.equal((await s.api("POST", "lecciones", { token, body: { relato: HISTORIA } })).status, 403);
    assert.deepEqual(await publicados(tel), { g: 0, h: 1 });
  });

  await t.test("la historia contada en la página también cuenta en WhatsApp", async () => {
    const tel = nuevoCelular(), { token } = await crear(tel, "Pedro Pagina");
    assert.equal((await s.api("POST", "lecciones", { token, body: { relato: HISTORIA } })).status, 200);
    assert.match(await s.audio(tel, HISTORIA), /Ya contó su historia gratis/);
    assert.deepEqual(await publicados(tel), { g: 0, h: 0 });
  });

  await t.test("sin nada disponible: no se baja ni se transcribe el audio", async () => {
    const tel = nuevoCelular();
    await crear(tel, "Ana Completa");
    await bd.query("update public.usuarios set prueba_guias = 2, gratis_historias = 1 where telefono = $1", [tel]);
    assert.match(await s.audio(tel, GUIA("agotado")), /Ya usó sus 2 guías y su historia del plan gratis/);
    assert.doesNotMatch(s.salida(), /audio descargado: .*agotado/);
    assert.match(await s.texto(tel, "Hola"), /Ya usó sus 2 guías y su historia/);
  });

  await t.test("CAMBIAR es un cambio, no una más; y no sirve para saltarse el límite", async () => {
    const tel = nuevoCelular();
    await crear(tel, "Luz Cambia");
    await s.audio(tel, GUIA());
    assert.deepEqual(await contadores(tel), [1, 0]);
    assert.match(await s.texto(tel, "CAMBIAR"), /Gracias por contarla|Recibí su historia/);
    assert.deepEqual(await contadores(tel), [0, 1]);
    assert.deepEqual(await publicados(tel), { g: 0, h: 1 });
    assert.match(await s.texto(tel, "cambiar"), /Su guía|su guía/);
    assert.deepEqual(await contadores(tel), [1, 0]);
    // Con la historia ya usada, la guía no puede pasar a historia: queda como estaba
    await s.audio(tel, HISTORIA);
    await s.audio(tel, GUIA("otra"));
    assert.deepEqual(await contadores(tel), [2, 1]);
    assert.match(await s.texto(tel, "CAMBIAR"), /Ya contó su historia gratis[\s\S]*Su guía quedó como estaba/);
    assert.deepEqual(await contadores(tel), [2, 1]);
    assert.deepEqual(await publicados(tel), { g: 2, h: 1 });
  });

  await t.test("varios audios a la vez no se pasan del límite", async () => {
    const tel = nuevoCelular();
    await crear(tel, "Juan Rapido");
    await s.audios(tel, [1, 2, 3, 4].map((n) => GUIA(`v${n}`)));
    assert.deepEqual(await publicados(tel), { g: 2, h: 0 });
    assert.deepEqual(await contadores(tel), [2, 0]);
    const tel2 = nuevoCelular();
    await crear(tel2, "Julia Rapida");
    await s.audios(tel2, [HISTORIA, HISTORIA, HISTORIA]);
    assert.deepEqual(await publicados(tel2), { g: 0, h: 1 });
    assert.deepEqual(await contadores(tel2), [0, 1]);
  });

  await t.test("si Zavu repite el mismo mensaje, se cuenta una sola vez", async () => {
    const tel = nuevoCelular();
    await crear(tel, "Sara Repite");
    assert.equal((await s.repetido(tel, GUIA())).length, 1);
    assert.deepEqual(await contadores(tel), [1, 0]);
  });

  await t.test("lo que no se guarda (prohibido o con un error) no gasta el plan", async () => {
    const tel = nuevoCelular();
    await crear(tel, "Olga Falla");
    await s.audio(tel, "Les enseño a sacar la plata del banco de otra persona. Primero se llama por teléfono. Después se pide la clave.");
    assert.deepEqual(await contadores(tel), [0, 0]);
    await bd.query(`create or replace function public.prueba_falla() returns trigger language plpgsql as $$ begin
      if new.telefono = '${tel}' then raise exception 'falla de prueba'; end if; return new; end $$`);
    for (const x of ["guias", "historias"]) await bd.query(`create trigger prueba_falla before insert on public.${x} for each row execute function public.prueba_falla()`);
    try {
      assert.match(await s.audio(tel, GUIA()), /Tuve un problema/);
      assert.match(await s.audio(tel, HISTORIA), /Tuve un problema/);
    } finally {
      for (const x of ["guias", "historias"]) await bd.query(`drop trigger prueba_falla on public.${x}`);
      await bd.query("drop function public.prueba_falla()");
    }
    assert.deepEqual(await contadores(tel), [0, 0]);
  });

  await t.test("la cuenta creada en la página se une al entrar con WhatsApp: misma cuenta y mismos contadores", async () => {
    const tel = nuevoCelular();
    const r = await s.api("POST", "registro", { body: { respuestas: { nombre: "Berta Unida", comuna: "Ñuñoa", oficio: "Modista", sueno: "Viajar", ensenar: "coser", telefono: tel.replace("+56", ""), clave: "zarzaparrilla" } } });
    assert.equal(r.status, 200, JSON.stringify(r.datos));
    assert.equal((await s.api("POST", "ensenar", { token: r.datos.token, body: { relato: GUIA() } })).status, 200);
    // El número todavía no está probado: por WhatsApp no puede usar esa cuenta
    assert.match(await s.audio(tel, GUIA()), /necesita una cuenta[\s\S]*para conectar este número/);
    const u = await crear(tel, "Berta Unida");
    assert.equal(u.id, r.datos.id);
    assert.equal((await cuentaBD(tel)).length, 1);
    assert.match(await s.texto(tel, "Hola"), /le quedan 1 guía y 1 historia/);
  });

  await t.test("indicadores: queda en qué terminó cada mensaje, sin lo que dice ni el número; y nada de quien no quiso", async () => {
    const tel = nuevoCelular();
    const { rows: [{ antes }] } = await bd.query("select now() as antes");
    await s.texto(tel, "Hola");
    await crear(tel, "Mida Mensajes");
    await s.audio(tel, GUIA("medida"));
    await s.audio(tel, HISTORIA);
    await s.audio(tel, HISTORIA);
    await new Promise((r) => setTimeout(r, 300));
    const [u] = await cuentaBD(tel);
    const suyos = (await bd.query("select * from public.mensajes_whatsapp where usuario_id = $1 order by creado_en", [u.id])).rows;
    assert.deepEqual(suyos.map((m) => [m.tipo, m.resultado]).slice(-3), [["audio", "guia"], ["audio", "historia"], ["audio", "limite"]]);
    const sinCuenta = (await bd.query("select * from public.mensajes_whatsapp where usuario_id is null and creado_en >= $1", [antes])).rows;
    assert.ok(sinCuenta.some((m) => m.tipo === "texto" && m.resultado === "sin_cuenta"));
    const todo = JSON.stringify([...suyos, ...sinCuenta]);
    assert.ok(!todo.includes(tel.slice(-8)) && !/masa|abuela|Hola/.test(todo));
    await bd.query("update public.usuarios set medicion = false where id = $1", [u.id]);
    await s.texto(tel, "Hola");
    await new Promise((r) => setTimeout(r, 300));
    const { rows: [{ n }] } = await bd.query("select count(*)::int n from public.mensajes_whatsapp where usuario_id = $1", [u.id]);
    assert.equal(n, suyos.length);
  });

  await t.test("convenio o pago al día: sin límites ni avisos del plan. Suspendida: no puede enseñar", async () => {
    const tel = nuevoCelular();
    await crear(tel, "Nora Convenio");
    await bd.query("update public.usuarios set prueba_guias = 2, gratis_historias = 1, estado_acceso = 'activo', acceso_hasta = now() + interval '30 days' where telefono = $1", [tel]);
    assert.doesNotMatch(await s.texto(tel, "Hola"), /plan gratis/);
    for (const dice of [GUIA(), HISTORIA]) {
      const r = await s.audio(tel, dice);
      assert.match(r, /✅/);
      assert.doesNotMatch(r, /plan gratis/);
    }
    assert.deepEqual(await contadores(tel), [2, 1]);
    await bd.query("update public.usuarios set estado_acceso = 'bloqueado' where telefono = $1", [tel]);
    assert.match(await s.texto(tel, "Hola"), /suspendida/);
    assert.match(await s.audio(tel, GUIA()), /suspendida/);
  });
});
