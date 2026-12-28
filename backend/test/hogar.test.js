// GET /api/hogar y el link a «Tu hogar» en los WhatsApp, con el backend de verdad y la IA de mentira.
// Necesita una base LOCAL ya migrada (escribe en ella):
//   PRUEBA_DATABASE_URL=postgres://postgres@localhost:5432/saberes_prueba node --test test/hogar.test.js
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const BD = process.env.PRUEBA_DATABASE_URL;
const skip = !BD && "falta PRUEBA_DATABASE_URL (una base local migrada)";
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const puerto = 20000 + Math.floor(Math.random() * 20000);
const procesos = [], personas = [], guias = [];
let bd, salida = "";

async function partir(archivo, args, env, listo) {
  const hijo = spawn(process.execPath, [path.resolve(AQUI, archivo), ...args], {
    cwd: mkdtempSync(path.join(tmpdir(), "saberes-prueba-")), // sin .env con llaves de verdad
    env: { PATH: process.env.PATH, ...env }, stdio: ["ignore", "pipe", "pipe"],
  });
  procesos.push(hijo);
  let suya = "";
  for (const s of [hijo.stdout, hijo.stderr]) s.on("data", (d) => { suya += d; salida += d; });
  for (let i = 0; i < 100 && !suya.includes(listo); i++) await new Promise((r) => setTimeout(r, 100));
  if (!suya.includes(listo)) throw new Error(`No partió ${archivo}:\n${suya}`);
}

before(async () => {
  if (!BD) return;
  bd = new (await import("pg")).default.Client({ connectionString: BD });
  await bd.connect();
  await partir("ia-falsa.js", [String(puerto + 1)], {}, "IA falsa en");
  await partir("../src/servidor.js", [], {
    DATABASE_URL: BD, PORT: String(puerto), NODE_ENV: "test", ACCESO_LIBRE: "1", URL_PUBLICA: "https://saberes.prueba/",
    OPENROUTER_API_KEY: "prueba", OPENROUTER_URL: `http://localhost:${puerto + 1}/v1`, ZAVUDEV_API_KEY: "", // los WhatsApp salen en la consola
  }, "SABERES backend en");
});
// Se lleva lo suyo: otras pruebas miran el catálogo de la misma base
after(async () => {
  procesos.forEach((p) => p.kill());
  if (!bd) return;
  await bd.query("delete from public.certificados where usuario_id = any($1)", [personas]);
  await bd.query("delete from public.guias where autor_id = any($1) or id = any($2)", [personas, guias]);
  await bd.query("delete from public.usuarios where id = any($1)", [personas]);
  await bd.end();
});

const red = `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
let ip = 0;
async function api(metodo, ruta, { token, body } = {}) {
  const r = await fetch(`http://localhost:${puerto}/api/${ruta}`, {
    method: metodo, body: body && JSON.stringify(body),
    headers: { "Content-Type": "application/json", "X-Forwarded-For": `${red}.${++ip}`, ...(token && { Authorization: `Bearer ${token}` }) },
  });
  return { status: r.status, datos: await r.json() };
}
const hogar = async (p) => {
  const { status, datos } = await api("GET", "hogar", { token: p.token });
  assert.equal(status, 200);
  return datos.cosas;
};

const letras = () => randomUUID().replace(/[^a-f]/g, "") + "x";
const celular = () => `+569${10000000 + Math.floor(Math.random() * 89999999)}`;
async function persona(nombre, telefono = "ninguno") {
  const { status, datos } = await api("POST", "registro", { body: { respuestas: {
    nombre: `${nombre} ${letras()}`, comuna: "Maipú", oficio: "Costurera", sueno: "Cantar", ensenar: "pan", telefono, clave: `Clavel${letras()}`,
  } } });
  assert.equal(status, 200, JSON.stringify(datos));
  personas.push(datos.id);
  return datos;
}
const insertar = async (tabla, fila) => {
  const k = Object.keys(fila);
  const { rows } = await bd.query(`insert into public.${tabla} (${k}) values (${k.map((_, i) => `$${i + 1}`)}) returning id`, Object.values(fila));
  if (tabla === "guias") guias.push(rows[0].id);
  return rows[0].id;
};
const guia = (p, titulo, extra = {}) => insertar("guias", {
  titulo, categoria: "cocina", autor: p.nombre, autor_id: p.id, pasos: ["Uno."], estado: "publicada", publicada_en: "2026-01-10T12:00:00Z", ...extra,
});
const historia = (p, titulo, extra = {}) => insertar("historias", {
  titulo, autor: p.nombre, autor_id: p.id, texto: "Cuando era chica subíamos al tren.", media_url: "/media/x.mp3", estado: "publicada", publicada_en: "2026-03-10T12:00:00Z", ...extra,
});
const aprender = async (p, guiaId, extra = {}) => {
  const { status, datos } = await api("POST", "completar", { token: p.token, body: { guiaId, propietarioClave: `usuario:${p.id}`, ...extra } });
  assert.equal(status, 200, JSON.stringify(datos));
  return datos.certificado.id;
};
const esperar = async (texto) => {
  for (let i = 0; i < 50 && !salida.includes(texto); i++) await new Promise((r) => setTimeout(r, 100));
  assert.ok(salida.includes(texto), `no salió «${texto}» en:\n${salida.slice(-2000)}`);
};

test("sin sesión, o con un token que no sirve → 401", { skip }, async () => {
  assert.equal((await api("GET", "hogar")).status, 401);
  assert.equal((await api("GET", "hogar", { token: "inventado" })).status, 401);
});

test("cuenta nueva: su nombre y la casa vacía", { skip }, async () => {
  const p = await persona("Nueva");
  assert.deepEqual((await api("GET", "hogar", { token: p.token })).datos, { nombre: p.nombre, cosas: [] });
});

test("lo que enseñó, aprendió y contó, de lo más antiguo a lo más nuevo", { skip }, async () => {
  const rosa = await persona("Rosa"), elena = await persona("Elena");
  const pan = await guia(rosa, "Pan amasado"), mermelada = await guia(elena, "Mermelada", { categoria: "hogar" });
  const tren = await historia(rosa, "El tren", { me_gusta: 3 });
  const certificado = await aprender(rosa, mermelada);
  await aprender(elena, pan, { agradecer: true, mensaje: "Me quedó igual al de mi abuela." });

  const cosas = await hogar(rosa);
  assert.ok(Date.parse(cosas[2].cuando) > Date.parse(cosas[1].cuando));
  assert.ok(Date.parse(cosas[0].aviso.cuando));
  cosas[0].aviso.cuando = cosas[2].cuando = "hoy";
  assert.deepEqual(cosas, [
    { id: `guia:${pan}`, modo: "enseñó", titulo: "Pan amasado", categoria: "cocina", cuando: "2026-01-10T12:00:00.000Z", con: null, gente: 1,
      nota: "Me quedó igual al de mi abuela.", guiaId: pan, historiaId: null, aviso: { nombre: elena.nombre, cuando: "hoy" },
      casas: [{ nombre: elena.nombre, comuna: "", nota: "Me quedó igual al de mi abuela.", ensena: 0 }] },
    { id: `historia:${tren}`, modo: "contó", titulo: "El tren", categoria: "historias", cuando: "2026-03-10T12:00:00.000Z", con: null, gente: 3,
      nota: "Cuando era chica subíamos al tren.", guiaId: null, historiaId: tren, aviso: null, casas: [] },
    { id: `certificado:${certificado}`, modo: "aprendió", titulo: "Mermelada", categoria: "hogar", cuando: "hoy", con: elena.nombre, gente: null,
      nota: null, guiaId: mermelada, historiaId: null, aviso: null, casas: [] },
  ]);
});

test("nada ajeno, ni borradores, ni lo que espera revisión", { skip }, async () => {
  const rosa = await persona("Rosa"), otra = await persona("Otra");
  await guia(otra, "Guía ajena");
  await historia(otra, "Historia ajena");
  await aprender(otra, await guia(otra, "Otra guía ajena"));
  for (const estado of ["borrador", "en revisión"]) {
    await guia(rosa, `Guía ${estado}`, { estado });
    await historia(rosa, `Historia ${estado}`, { estado });
  }
  assert.deepEqual(await hogar(rosa), []);
  assert.equal((await hogar(otra)).length, 4);
});

test("el aviso es del último gracias de esa guía; el saludo que pone SABERES no se muestra como cita", { skip }, async () => {
  const rosa = await persona("Rosa");
  const pan = await guia(rosa, "Pan"), sopa = await guia(rosa, "Sopa", { publicada_en: "2026-01-11T12:00:00Z" });
  const gracias = (guia_id, nombre, mensaje, dia) => insertar("gracias", { autor_id: rosa.id, guia_id, guia: "x", nombre, mensaje, creado_en: `2026-02-${dia}T12:00:00Z` });
  await gracias(pan, "Tomás", "¡Qué rico!", 12);
  await gracias(pan, "Ana", "Primera vez que me resulta.", 10);
  await gracias(sopa, "Luis", "¡Gracias por enseñarme!", 11);
  const [p, s] = await hogar(rosa);
  assert.deepEqual([p.nota, p.aviso], ["¡Qué rico!", { nombre: "Tomás", cuando: "2026-02-12T12:00:00.000Z" }]);
  assert.deepEqual([s.nota, s.aviso], [null, { nombre: "Luis", cuando: "2026-02-11T12:00:00.000Z" }]);
});

test("el barrio: solo quienes dieron las gracias, sin repetir, con su comuna si lo permiten y lo que ahora enseñan", { skip }, async () => {
  const rosa = await persona("Rosa"), tomas = await persona("Tomás"), callada = await persona("Callada");
  const pan = await guia(rosa, "Pan"), otra = await guia(rosa, "Otra", { publicada_en: "2026-01-11T12:00:00Z" });
  const gracias = (p, guia_id, mensaje, cuando) => insertar("gracias", { autor_id: rosa.id, guia_id, guia: "x", nombre: p.nombre, comuna: "Maipú", mensaje, creado_en: cuando, de_usuario_id: p.id });
  await gracias(tomas, pan, "La primera.", "2026-02-01T12:00:00Z");
  await gracias(tomas, pan, "Otra vez, gracias.", "2026-04-01T12:00:00Z");
  await aprender(callada, pan); // aprendió sin dar las gracias: Rosa no sabe quién es
  await guia(tomas, "De antes", { creado_en: "2026-01-15T12:00:00Z", publicada_en: "2026-05-15T12:00:00Z", aprendieron: 50 }); // la volvieron a aprobar después: sigue siendo de antes
  await guia(tomas, "Mi pan", { publicada_en: "2026-03-01T12:00:00Z", aprendieron: 2 });
  await guia(tomas, "Sin publicar", { estado: "en revisión", publicada_en: "2026-03-02T12:00:00Z", aprendieron: 9 });
  await bd.query("update public.usuarios set mostrar_datos = false where id = $1", [tomas.id]);
  const ver = async () => (await hogar(rosa)).find((c) => c.guiaId === pan).casas;
  const suya = { nombre: tomas.nombre, comuna: "", nota: "Otra vez, gracias.", ensena: 2 };
  assert.deepEqual(await ver(), [suya]);
  await bd.query("update public.usuarios set mostrar_datos = true where id = $1", [tomas.id]);
  assert.deepEqual(await ver(), [{ ...suya, comuna: "Maipú" }]);
  await aprender(rosa, otra, { agradecer: true, mensaje: "Me agradezco." });
  const propia = (await hogar(rosa)).find((c) => c.guiaId === otra);
  assert.deepEqual([propia.casas, propia.gente], [[], 0], "su propia guía no prende una casa para ella misma");
  for (let i = 0; i < 12; i++) await insertar("gracias", { autor_id: rosa.id, guia_id: otra, guia: "x", nombre: "Ana", mensaje: "¡Gracias!" });
  assert.equal((await hogar(rosa)).find((c) => c.guiaId === otra).casas.length, 8);
});

test("un taller con un solo WiFi: se cuenta a cada persona con cuenta, no solo a la primera", { skip }, async () => {
  const rosa = await persona("Rosa"), pan = await guia(rosa, "Pan"), wifi = `10.251.${Math.floor(Math.random() * 250)}.9`;
  for (const n of ["Ana", "Luis", "Eva"]) {
    const p = await persona(n);
    const r = await fetch(`http://localhost:${puerto}/api/completar`, { method: "POST", body: JSON.stringify({ guiaId: pan, propietarioClave: `usuario:${p.id}` }),
      headers: { "Content-Type": "application/json", "X-Forwarded-For": wifi, Authorization: `Bearer ${p.token}` } });
    assert.equal(r.status, 200);
  }
  assert.equal((await hogar(rosa))[0].gente, 3);
});

test("guía borrada u ocultada: quien aprendió conserva lo suyo, sin guía que abrir", { skip }, async () => {
  const rosa = await persona("Rosa"), elena = await persona("Elena");
  const borrada = await guia(elena, "Se borra"), oculta = await guia(elena, "Se oculta");
  await aprender(rosa, borrada);
  await aprender(rosa, oculta);
  await bd.query("delete from public.guias where id = $1", [borrada]);
  await bd.query("update public.guias set estado = 'en revisión' where id = $1", [oculta]);
  const ver = ({ titulo, categoria, con, guiaId }) => ({ titulo, categoria, con, guiaId });
  assert.deepEqual((await hogar(rosa)).map(ver), [
    { titulo: "Se borra", categoria: null, con: elena.nombre, guiaId: null },
    { titulo: "Se oculta", categoria: "cocina", con: elena.nombre, guiaId: null },
  ]);
  assert.deepEqual(await hogar(elena), []);
});

test("una historia larga se cita corta y con sus palabras; con muchas cosas llegan las 200 más nuevas", { skip }, async () => {
  const rosa = await persona("Rosa");
  const texto = "Mi papá trabajaba en la mina y volvía tarde. ".repeat(20);
  await historia(rosa, "La mina", { texto });
  const [{ nota }] = await hogar(rosa);
  assert.ok(nota.length <= 141 && nota.endsWith("…"));
  assert.ok(texto.startsWith(nota.slice(0, -1) + " "), "no corta una palabra por la mitad");
  await bd.query(`insert into public.guias (titulo, autor, autor_id, pasos, estado, publicada_en)
    select 'Guía ' || n, 'Rosa', $1, '{Uno}', 'publicada', '2025-01-01'::timestamptz + n * interval '1 hour' from generate_series(1, 210) n`, [rosa.id]);
  const cosas = await hogar(rosa);
  assert.equal(cosas.length, 200);
  assert.equal(cosas[0].titulo, "Guía 12");
  assert.equal(cosas.at(-1).titulo, "La mina");
});

test("WhatsApp del gracias: link a su hogar solo si quien enseñó tiene cuenta", { skip }, async () => {
  const rosa = await persona("Rosa", celular()), elena = await persona("Elena");
  const una = `Pan ${letras()}`, suelta = `Sopa ${letras()}`;
  await aprender(elena, await guia(rosa, una), { agradecer: true });
  await aprender(elena, await guia({ id: null, nombre: "Pedro" }, suelta, { telefono: celular() }), { agradecer: true });
  await esperar(`«${una}»`);
  await esperar(`«${suelta}»`);
  const aviso = (titulo) => salida.split("[aviso] simulado: ").find((x) => x.includes(`«${titulo}»`));
  assert.match(aviso(una), /\sVéalo en su hogar: https:\/\/saberes\.prueba\/hogar\?utm_source=whatsapp /);
  assert.doesNotMatch(aviso(suelta), /hogar/);
});

test("WhatsApp de guía o historia publicada: link a su hogar", { skip }, async () => {
  const tel = celular(), rosa = await persona("Rosa", tel);
  await bd.query("update public.usuarios set telefono_verificado = true where id = $1", [rosa.id]);
  await historia(rosa, "Se cambia", { origen: "whatsapp", telefono: tel, texto: "Primero se pone la harina en el mesón. Después se amasa harto rato." });
  const cambiar = () => fetch(`http://localhost:${puerto}/webhooks/zavu`, { method: "POST", body: JSON.stringify({
    type: "message.inbound", data: { channel: "whatsapp", from: tel, messageType: "text", text: "CAMBIAR", messageId: randomUUID() },
  }) });
  const respuestas = () => salida.split(`[zavu → ${tel}] `).slice(1);
  for (const [n, dice] of [[1, /^✅ ¡Listo! Su guía/], [2, /^✅ ¡Gracias por contarla! Su historia/]]) {
    await cambiar();
    for (let i = 0; i < 100 && respuestas().length < n; i++) await new Promise((r) => setTimeout(r, 100));
    assert.match(respuestas()[n - 1] || "", dice);
    assert.match(respuestas()[n - 1], /\sVéala en su hogar: https:\/\/saberes\.prueba\/hogar\?utm_source=whatsapp\s/);
  }
});
