// Entrar mandando un mensaje por WhatsApp: /pedir-entrada, el webhook de Zavu y /estado-entrada.
// Lo de arriba corre siempre (sin red ni base). Lo de abajo levanta el backend contra una base LOCAL ya migrada:
//   PRUEBA_DATABASE_URL=postgres://postgres@localhost:5432/saberes_prueba node --test test/entrada.test.js
// El backend se levanta sin llave de Zavu: lo que «responde» por WhatsApp sale en su consola y de ahí lo lee la prueba.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

process.env.DATABASE_URL ||= "postgres://prueba@localhost:1/prueba"; // zavu.js importa la conexión (no se conecta)
const { claveDeEntrada, esNo } = await import("../src/zavu.js");

test("claveDeEntrada: el mensaje listo, editado, o solo los números; nada más", () => {
  for (const t of ["Hola SABERES, quiero entrar (código 482193)", "quiero entrar 482193", "Código: 482193", "482193", "hola saberes quiero entrar codigo 482193 gracias"]) {
    assert.equal(claveDeEntrada(t), "482193", t);
  }
  for (const t of ["", "Pan amasado 482193", "quiero entrar", "quiero entrar 4821930", "mi número es 912345678", "entrar 48219"]) {
    assert.equal(claveDeEntrada(t), null, t);
  }
});

test("esNo: un no corto", () => {
  for (const t of ["NO", "no", "No fui yo", "no, no fui"]) assert.ok(esNo(t), t);
  for (const t of ["", "nop", "sí", "no sé cómo hacer el pan amasado"]) assert.ok(!esNo(t), t);
});

// ---------- Con el backend de verdad y una base local ----------
const BD = process.env.PRUEBA_DATABASE_URL;
const skip = !BD && "falta PRUEBA_DATABASE_URL (una base local migrada)";
const SERVIDOR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src/servidor.js");
const SECRETO = "whsec_prueba_entrada";
const NUMERO = "+56 9 2222 3333";

async function levantar(extra = {}) {
  const puerto = 20000 + Math.floor(Math.random() * 20000);
  const hijo = spawn(process.execPath, [SERVIDOR], {
    cwd: mkdtempSync(path.join(tmpdir(), "saberes-prueba-")), // sin .env con llaves de verdad
    env: {
      PATH: process.env.PATH, DATABASE_URL: BD, PORT: String(puerto), NODE_ENV: "test", URL_PUBLICA: "https://saberes.prueba", PRUEBAS_POR_IP: "100000", PAGO_TARJETA: "1", // el flujo con cobro (prueba gratis y pago)
      ZAVUDEV_API_KEY: "", ZAVU_WEBHOOK_SECRET: SECRETO, WHATSAPP_NUMERO: NUMERO, SABERES_PROXY_KEY: "", OPENROUTER_API_KEY: "", ...extra,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let salida = "";
  hijo.stdout.on("data", (d) => { salida += d; });
  hijo.stderr.on("data", (d) => { salida += d; });
  for (let i = 0; i < 100 && !salida.includes("SABERES backend en"); i++) await new Promise((r) => setTimeout(r, 100));
  if (!salida.includes("SABERES backend en")) { hijo.kill(); throw new Error(`El backend no partió:\n${salida}`); }
  const url = `http://localhost:${puerto}`;
  const red = `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
  let ip = 0;
  return {
    url,
    async api(ruta, body) {
      const r = await fetch(`${url}/api/${ruta}`, {
        method: "POST", headers: { "Content-Type": "application/json", "X-Forwarded-For": `${red}.${++ip % 250}` }, body: JSON.stringify(body),
      });
      return { status: r.status, datos: await r.json() };
    },
    // Manda un WhatsApp de `tel` al webhook (firmado como Zavu) y espera la respuesta que sale en la consola
    async whatsapp(tel, text) {
      const antes = salida.length;
      const cuerpo = JSON.stringify({ type: "message.inbound", data: { channel: "whatsapp", from: tel, messageType: "text", text, messageId: randomUUID(), profileName: "Perfil Prueba" } });
      const t = Math.floor(Date.now() / 1000);
      const firma = createHmac("sha256", SECRETO).update(`${t}.${cuerpo}`).digest("hex");
      const r = await fetch(`${url}/webhooks/zavu`, { method: "POST", headers: { "Content-Type": "application/json", "X-Zavu-Signature": `t=${t},v2=${firma}` }, body: cuerpo });
      assert.equal(r.status, 200);
      const marca = `[zavu → ${tel}] `;
      for (let i = 0; i < 50; i++) {
        const k = salida.indexOf(marca, antes);
        if (k >= 0) return salida.slice(k + marca.length).split("\n[")[0];
        await new Promise((res) => setTimeout(res, 100));
      }
      throw new Error(`no respondió a ${tel}:\n${salida.slice(antes)}`);
    },
    salida: () => salida,
    cerrar: () => hijo.kill(),
  };
}

let numero = 0;
const base = 10000000 + Math.floor(Math.random() * 80000000);
const nuevoCelular = () => `+569${base + ++numero * 7}`;
const mensaje = (clave) => `Hola SABERES, quiero entrar (código ${clave})`;

test("con el backend: entrar mandando un mensaje", { skip }, async (t) => {
  const pg = (await import("pg")).default;
  const bd = new pg.Client({ connectionString: BD });
  await bd.connect();
  const s = await levantar();
  t.after(async () => { s.cerrar(); await bd.end(); });

  await t.test("pedir-entrada: id secreto, clave de 6 números, el número de SABERES y cuándo vence", async () => {
    const r = await s.api("pedir-entrada", {});
    assert.equal(r.status, 200);
    assert.deepEqual(Object.keys(r.datos).sort(), ["clave", "id", "numero", "vence"]);
    assert.match(r.datos.id, /^[\w-]{22}$/);
    assert.match(r.datos.clave, /^\d{6}$/);
    assert.equal(r.datos.numero, "+56922223333");
    const minutos = (new Date(r.datos.vence) - Date.now()) / 60000;
    assert.ok(minutos > 9 && minutos <= 10, `vence en ${minutos} min`);
    // En la base no queda el id, solo su hash
    const fila = (await bd.query("select * from public.entradas_whatsapp where clave = $1", [r.datos.clave])).rows[0];
    assert.notEqual(fila.id_hash, r.datos.id);
    assert.equal((await s.api("estado-entrada", { id: r.datos.id })).datos.estado, "pendiente");
  });

  await t.test("cuenta que ya existe: el mensaje desde su número la deja entrar, una sola vez", async () => {
    const tel = nuevoCelular();
    const u = (await bd.query(
      `insert into public.usuarios (nombre, nombre_busqueda, telefono, telefono_verificado, estado_acceso, acceso_hasta)
       values ('Rosa Prueba', 'rosa prueba', $1, true, 'activo', now() + interval '30 days') returning id`, [tel])).rows[0];
    const { datos: e } = await s.api("pedir-entrada", {});
    const respuesta = await s.whatsapp(tel, mensaje(e.clave));
    assert.match(respuesta, /^✅ ¡Listo, Rosa! Ya entró a SABERES\. Vuelva aquí: https:\/\/saberes\.prueba/);
    assert.match(respuesta, /Si no fue usted, responda NO\./);
    const r = await s.api("estado-entrada", { id: e.id });
    assert.equal(r.status, 200);
    assert.equal(r.datos.id, u.id);
    assert.equal(r.datos.telefono, tel);
    assert.ok(r.datos.token?.length >= 40);
    assert.equal(r.datos.nueva, undefined);
    const otraVez = await s.api("estado-entrada", { id: e.id });
    assert.equal(otraVez.status, 400);
    assert.equal(otraVez.datos.vencida, true);
  });

  await t.test("número sin cuenta: pide el nombre y crea la cuenta verificada, con su prueba gratis", async () => {
    const tel = nuevoCelular();
    const { datos: e } = await s.api("pedir-entrada", {});
    const respuesta = await s.whatsapp(tel, `quiero entrar ${e.clave}`);
    assert.match(respuesta, /terminar de crear su cuenta/);
    assert.doesNotMatch(respuesta, /Ya entró/, "no se le promete entrar antes del pago");
    assert.deepEqual((await s.api("estado-entrada", { id: e.id })).datos, { necesitaNombre: true });
    const malo = await s.api("estado-entrada", { id: e.id, nombre: "123" });
    assert.equal(malo.datos.campo, "nombre");
    const r = await s.api("estado-entrada", { id: e.id, nombre: "juana del valle", comuna: "maipú", ensenar: "tejer a palillo" });
    // Cuenta nueva: entra con su prueba gratis (3 días o 2 guías) y se le cuenta al tiro
    assert.equal(r.status, 200);
    assert.ok(r.datos.token?.length >= 40);
    assert.equal(r.datos.estadoAcceso, "prueba");
    assert.equal(r.datos.prueba.guiasQuedan, 2);
    assert.match(r.datos.bienvenida, /3 días o 2 guías gratis/);
    const fila = (await bd.query("select nombre, comuna, saberes, telefono_verificado, estado_acceso, prueba_hasta from public.usuarios where telefono = $1", [tel])).rows[0];
    assert.equal(fila.nombre, "Juana del Valle");
    assert.equal(fila.comuna, "Maipú");
    assert.deepEqual(fila.saberes, ["Tejer a palillo"]);
    assert.equal(fila.telefono_verificado, true);
    assert.equal(fila.estado_acceso, "pendiente");
    const dias = (new Date(fila.prueba_hasta) - Date.now()) / 86400000;
    assert.ok(dias > 2.9 && dias <= 3, `prueba de ${dias} días`);
    // La entrada ya se usó: no sirve dos veces
    assert.equal((await s.api("estado-entrada", { id: e.id })).datos.vencida, true);
    // Terminada la prueba, un nuevo mensaje explica cómo seguir
    await bd.query("update public.usuarios set prueba_hasta = now() - interval '1 minute' where telefono = $1", [tel]);
    const { datos: e2 } = await s.api("pedir-entrada", {});
    assert.match(await s.whatsapp(tel, mensaje(e2.clave)), /Terminaron sus 3 días gratis/);
    const fin = await s.api("estado-entrada", { id: e2.id });
    assert.equal(fin.status, 403);
    assert.equal(fin.datos.estado, "prueba");
    assert.equal(fin.datos.motivoPrueba, "dias");
  });

  await t.test("audio desde un número sin cuenta activa: no se procesa y se explica", async () => {
    const audio = async (tel) => {
      const antes = s.salida().length;
      const cuerpo = JSON.stringify({ type: "message.inbound", data: { channel: "whatsapp", from: tel, messageType: "audio", messageId: randomUUID(),
        content: { mediaUrl: "https://ejemplo.invalido/a.ogg", mimeType: "audio/ogg" } } });
      const ts = Math.floor(Date.now() / 1000);
      const firma = createHmac("sha256", SECRETO).update(`${ts}.${cuerpo}`).digest("hex");
      await fetch(`${s.url}/webhooks/zavu`, { method: "POST", headers: { "Content-Type": "application/json", "X-Zavu-Signature": `t=${ts},v2=${firma}` }, body: cuerpo });
      const marca = `[zavu → ${tel}] `;
      for (let i = 0; i < 50; i++) {
        const k = s.salida().indexOf(marca, antes);
        if (k >= 0) return s.salida().slice(k + marca.length).split("\n[")[0];
        await new Promise((res) => setTimeout(res, 100));
      }
      throw new Error("no respondió");
    };
    assert.match(await audio(nuevoCelular()), /necesita una cuenta activa/);
    const tel = nuevoCelular();
    await bd.query("insert into public.usuarios (nombre, nombre_busqueda, telefono, telefono_verificado) values ('Pía Prueba', 'pia prueba', $1, true)", [tel]);
    assert.match(await audio(tel), /todavía no está activa/);
    assert.doesNotMatch(s.salida(), /ejemplo\.invalido/, "ni siquiera se intenta bajar el audio");
  });

  await t.test("clave equivocada, vencida o ya usada: no deja entrar a nadie", async () => {
    const tel = nuevoCelular(), otro = nuevoCelular();
    const { datos: e } = await s.api("pedir-entrada", {});
    const mala = e.clave === "999999" ? "999998" : "999999";
    assert.match(await s.whatsapp(otro, mensaje(mala)), /ya no sirve/);
    assert.equal((await s.api("estado-entrada", { id: e.id })).datos.estado, "pendiente");

    // Ya usada por otro número: el segundo mensaje no la cambia de dueño
    await s.whatsapp(tel, mensaje(e.clave));
    assert.match(await s.whatsapp(otro, mensaje(e.clave)), /ya no sirve/);
    assert.deepEqual((await s.api("estado-entrada", { id: e.id })).datos, { necesitaNombre: true });
    const fila = (await bd.query("select telefono from public.entradas_whatsapp where clave = $1", [e.clave])).rows[0];
    assert.equal(fila.telefono, tel);

    // Vencida: ni el mensaje ni la página la reviven
    const { datos: vieja } = await s.api("pedir-entrada", {});
    await bd.query("update public.entradas_whatsapp set vence_en = now() - interval '1 second' where clave = $1", [vieja.clave]);
    assert.match(await s.whatsapp(tel, mensaje(vieja.clave)), /ya no sirve/);
    assert.equal((await s.api("estado-entrada", { id: vieja.id })).datos.vencida, true);

    // Un id inventado
    assert.equal((await s.api("estado-entrada", { id: "x".repeat(22) })).datos.vencida, true);
  });

  await t.test("NO por WhatsApp cierra la sesión que se abrió con ese mensaje", async () => {
    const tel = nuevoCelular();
    await bd.query(`insert into public.usuarios (nombre, nombre_busqueda, telefono, telefono_verificado, estado_acceso, acceso_hasta)
      values ('Elena Prueba', 'elena prueba', $1, true, 'activo', now() + interval '30 days')`, [tel]);
    const { datos: e } = await s.api("pedir-entrada", {});
    await s.whatsapp(tel, mensaje(e.clave));
    const { datos: u } = await s.api("estado-entrada", { id: e.id });
    const gracias = () => fetch(`${s.url}/api/gracias`, { headers: { Authorization: `Bearer ${u.token}` } }).then((r) => r.status);
    assert.equal(await gracias(), 200);
    assert.match(await s.whatsapp(tel, "NO"), /cerré esa entrada/);
    assert.equal(await gracias(), 401);
    // Un NO de otro número, o sin entrada reciente, sigue el camino de siempre
    assert.doesNotMatch(await s.whatsapp(nuevoCelular(), "no"), /cerré/);
  });

  await t.test("confirmada pero aún sin entrar: el NO también la anula", async () => {
    const tel = nuevoCelular();
    const { datos: e } = await s.api("pedir-entrada", {});
    await s.whatsapp(tel, mensaje(e.clave));
    assert.match(await s.whatsapp(tel, "No fui yo"), /cerré esa entrada/);
    assert.equal((await s.api("estado-entrada", { id: e.id, nombre: "Intruso" })).datos.vencida, true);
  });
});

test("con el backend sin número de WhatsApp, o en producción sin Zavu: 503 con sinWhatsapp", { skip }, async (t) => {
  const sinNumero = await levantar({ WHATSAPP_NUMERO: "" });
  const produccion = await levantar({ NODE_ENV: "production", ZAVU_WEBHOOK_SECRET: "" });
  t.after(() => { sinNumero.cerrar(); produccion.cerrar(); });
  for (const s of [sinNumero, produccion]) {
    const r = await s.api("pedir-entrada", {});
    assert.equal(r.status, 503);
    assert.equal(r.datos.sinWhatsapp, true);
  }
  // Si tampoco se pueden mandar códigos, la página va directo a la palabra clave
  assert.equal((await sinNumero.api("pedir-entrada", {})).datos.codigos, true);
  assert.equal((await produccion.api("pedir-entrada", {})).datos.codigos, false);
});
