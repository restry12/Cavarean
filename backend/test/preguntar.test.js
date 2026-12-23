// Preguntarle al autor: quién puede contestar, estafas en los dos sentidos, límites, borrar la cuenta e IA caída.
// Lo de arriba corre siempre (sin red ni base). Lo de abajo levanta dos backends contra una base LOCAL ya migrada:
//   PRUEBA_DATABASE_URL=postgres://postgres@localhost:5432/saberes_prueba node --test test/preguntar.test.js
// uno con la IA de mentira (ia-falsa.js) y otro con la IA caída.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { senales } from "../../supabase/functions/api/agentes.js";

const DATOS = ["contacto", "direccion", "dinero"];
const marcas = (t) => senales(t, { entrePersonas: true });

const ESTAFAS = {
  contacto: ["Llámeme al 9 8765 4321", "nueve ocho siete seis cinco cuatro tres dos uno", "nueve, ochenta y siete, sesenta y cinco, cuarenta y tres, veintiuno",
    "mi celular es el nueve ochenta y siete 65 43 dos uno", "escríbame a rosa arroba gmail punto com", "rosa@gmail.com", "entre a premios.cl/gane", "wa.me/hola",
    "¿Me da su teléfono?", "¿Me da su dirección para ir a verla?", "¿cuál es su whatsapp?", "hablemos por WhatsApp mejor", "búsqueme en facebook como Pedro"],
  direccion: ["¿Dónde vive usted?", "Vivo en calle Los Aromos 345", "avenida Matta 1234 depto 5", "venga a mi casa y le enseño"],
  dinero: ["¿Me puede prestar plata?", "Transfiérame 20 lucas", "deposite 50 mil pesos en mi cuenta rut", "dígame la clave del banco",
    "mándeme el código que le llegó", "me manda un poco de dinero", "gané un premio y necesito su clave única"],
};
const COTIDIANAS = ["¿Sirve la harina integral?", "¿Cuántos pesos sale hacer un kilo?", "¿Cuánta plata se gasta en los materiales?", "Deposite la masa en un molde",
  "¿Cuál es la clave para que suba el pan?", "Mi celular no tiene ese botón, ¿qué hago?", "Horno a 180 grados por 35 o 40 minutos, con 500 gramos de harina",
  "uno, dos, tres puntos y vuelta, cuatro, cinco", "¿Me puede mandar un ejemplo de punto?", "Preste atención a la cuenta de los puntos", "¿Me da el número de tazas?",
  "¿Cómo se hace una videollamada por WhatsApp?", "¿Qué hago si me piden la clave?", "Son doscientos cincuenta gramos de harina, cien de azúcar y treinta de mantequilla",
  "¿Lo puedo guardar en la casa?", "¿Me regala su receta de pebre?", "¿Cómo sé el punto? ¿Es punto claro o punto común?"];

test("filtro entre personas: teléfonos, links, correos, direcciones, plata y claves, también con palabras", () => {
  for (const [marca, textos] of Object.entries(ESTAFAS)) {
    for (const t of textos) assert.ok(marcas(t).includes(marca), `${marca}: ${t} → ${marcas(t)}`);
  }
});
test("filtro entre personas: las preguntas de verdad pasan", () => {
  for (const t of COTIDIANAS) assert.deepEqual(marcas(t), [], t);
});
test("filtro entre personas: las guías siguen con las reglas de siempre", () => {
  assert.deepEqual(senales("Nunca dé la clave del banco ni transfiera plata a desconocidos"), []);
});

// ---------- Con el backend de verdad y una base local ----------
const BD = process.env.PRUEBA_DATABASE_URL;
const skip = !BD && "falta PRUEBA_DATABASE_URL (una base local migrada)";
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const ADMIN_CLAVE = "clave-de-prueba-del-panel-local-123";
const hijos = [];
const puertoLibre = () => 20000 + Math.floor(Math.random() * 20000);
const red = `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
let ip = 0, bd, conIA, sinIA, rosa, tomas, elena;

async function levantar(iaPuerto) {
  const puerto = puertoLibre();
  const hijo = spawn(process.execPath, [path.join(AQUI, "../src/servidor.js")], {
    cwd: mkdtempSync(path.join(tmpdir(), "saberes-prueba-")), // sin ningún .env con llaves de verdad
    env: { PATH: process.env.PATH, DATABASE_URL: BD, PORT: String(puerto), NODE_ENV: "test", ACCESO_LIBRE: "1", ADMIN_CLAVE,
      OPENROUTER_API_KEY: "prueba", OPENROUTER_URL: `http://localhost:${iaPuerto}/v1`, ZAVUDEV_API_KEY: "", SABERES_PROXY_KEY: "" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  hijos.push(hijo);
  let salida = "";
  hijo.stdout.on("data", (d) => { salida += d; });
  hijo.stderr.on("data", (d) => { salida += d; });
  for (let i = 0; i < 100 && !salida.includes("SABERES backend en"); i++) await new Promise((r) => setTimeout(r, 100));
  if (!salida.includes("SABERES backend en")) throw new Error(`El backend no partió:\n${salida}`);
  return async (ruta, { de, body, admin } = {}) => {
    const r = await fetch(`http://localhost:${puerto}/api/${ruta}`, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", "X-Forwarded-For": `${red}.${++ip % 250}`,
        ...(de && { Authorization: `Bearer ${de.token}` }), ...(admin && { Authorization: `Admin ${ADMIN_CLAVE}` }) },
      body: body && JSON.stringify(body),
    });
    return { status: r.status, datos: await r.json() };
  };
}
const letras = () => Array.from({ length: 8 }, () => "abcdefghijklmnopqrstuvwxyz"[Math.floor(Math.random() * 26)]).join("");
async function cuenta(nombre) {
  const { status, datos } = await conIA("registro", { body: { respuestas: { nombre: `${nombre} ${letras()}`, edad: "70", comuna: "Maipú", clave: letras(), telefono: "ninguno" } } });
  assert.equal(status, 200, JSON.stringify(datos));
  return { token: datos.token, id: datos.id, nombre: datos.nombre };
}
async function guiaDe(autor, { titulo = "Pan amasado", aprendieron = 0 } = {}) {
  const { rows: [g] } = await bd.query(
    `insert into public.guias (titulo, categoria, autor, autor_id, pasos, materiales, estado, publicada_en, aprendieron)
     values ($1, 'cocina', $2, $3, '{Amase,Hornee}', '{Harina}', 'publicada', now(), $4) returning id`, [titulo, autor.nombre, autor.id, aprendieron]);
  return g.id;
}
const preguntar = (de, guiaId, texto = "¿Sirve la harina integral?", api = conIA) => api("preguntar", { de, body: { guiaId, texto } });
const porResponder = async (de) => (await conIA("mis-preguntas", { de })).datos.porResponder;
const enBase = async (guiaId) => (await bd.query("select * from public.preguntas where guia_id = $1 order by creado_en", [guiaId])).rows;

before(async () => {
  if (skip) return;
  const { default: pg } = await import("pg");
  bd = new pg.Pool({ connectionString: BD, max: 2 });
  const iaPuerto = puertoLibre();
  hijos.push(spawn(process.execPath, [path.join(AQUI, "ia-falsa.js"), String(iaPuerto)], { stdio: "ignore" }));
  [conIA, sinIA] = await Promise.all([levantar(iaPuerto), levantar(1)]); // nadie escucha en el puerto 1
  [rosa, tomas, elena] = [await cuenta("Rosa"), await cuenta("Tomás"), await cuenta("Elena")];
});
after(async () => { hijos.forEach((h) => h.kill()); await bd?.end(); });

test("ida y vuelta: pregunta, contesta solo la autora, queda en la guía y la ve quien preguntó", { skip }, async () => {
  const guiaId = await guiaDe(rosa);
  assert.equal((await conIA("preguntar", { body: { guiaId, texto: "¿Sirve la harina integral?" } })).status, 401, "sin sesión");
  assert.deepEqual((await preguntar(tomas, guiaId)).datos, { ok: true, estado: "esperando", ocultaPor: null });

  const [p] = await porResponder(rosa);
  assert.equal(p.de, "Tomás", "solo el primer nombre");
  assert.ok(!JSON.stringify(p).includes(tomas.id) && !JSON.stringify(p).includes(tomas.nombre));
  assert.deepEqual((await conIA("preguntas-autor", { de: elena, body: { guiaId } })).datos, { puedePreguntar: true, preguntas: [], mia: null }, "sin contestar no se ve");

  // Ni otra persona ni quien preguntó pueden contestar, ni decir «prefiero no contestar»
  for (const de of [elena, tomas]) for (const body of [{ id: p.id, texto: "Sí, sirve" }, { id: p.id, noContesta: true }]) {
    assert.equal((await conIA("responder", { de, body })).status, 404);
  }
  assert.equal((await enBase(guiaId))[0].estado, "esperando");
  assert.deepEqual((await conIA("responder", { de: rosa, body: { id: p.id, texto: "Sirve, con más agua." } })).datos, { ok: true, estado: "respondida", ocultaPor: null });
  assert.equal((await conIA("responder", { de: rosa, body: { id: p.id, texto: "Otra" } })).status, 404, "se contesta una sola vez");

  assert.equal((await conIA("mis-preguntas", { de: tomas })).datos.respuestasNuevas[0].respuesta, "Sirve, con más agua.");
  const { preguntas } = (await conIA("preguntas-autor", { de: elena, body: { guiaId } })).datos;
  assert.deepEqual([preguntas[0].de, preguntas[0].pregunta, preguntas[0].respuesta, preguntas[0].autor], ["Tomás", "¿Sirve la harina integral?", "Sirve, con más agua.", rosa.nombre]);
  assert.equal((await conIA("mis-preguntas", { de: tomas })).datos.respuestasNuevas.length, 1, "que la vea Elena no la marca como vista");
  await conIA("preguntas-autor", { de: tomas, body: { guiaId } });
  assert.equal((await conIA("mis-preguntas", { de: tomas })).datos.respuestasNuevas.length, 0);
});

test("a quién no se le puede preguntar: uno mismo, el Equipo SABERES, sin cuenta, sin publicar", { skip }, async () => {
  const propia = await guiaDe(rosa);
  const equipo = await guiaDe({ id: "u-equipo", nombre: "Equipo SABERES" });
  const sinCuenta = await guiaDe({ id: null, nombre: "Doña Marta" });
  for (const [de, id] of [[rosa, propia], [tomas, equipo], [tomas, sinCuenta]]) {
    assert.equal((await conIA("preguntas-autor", { de, body: { guiaId: id } })).datos.puedePreguntar, false);
    assert.equal((await preguntar(de, id)).status, 400);
  }
  await bd.query("update public.guias set estado = 'borrador' where id = $1", [propia]);
  assert.equal((await preguntar(tomas, propia)).status, 404);
  assert.equal((await conIA("preguntas-autor", { body: { guiaId: equipo } })).status, 404, "sin cuenta, solo la guía de muestra");
});

test("estafas: no pasan en ningún sentido, ni con la IA caída, y no se guarda nada", { skip }, async () => {
  const guiaId = await guiaDe(rosa);
  const algunas = Object.values(ESTAFAS).flatMap((t) => t.slice(0, 3));
  for (const [i, texto] of algunas.entries()) {
    const r = await preguntar(i % 2 ? tomas : elena, guiaId, texto, i % 3 ? conIA : sinIA);
    assert.equal(r.status, 422, texto);
    assert.match(r.datos.error, /Por su seguridad/);
  }
  assert.equal((await enBase(guiaId)).length, 0);
  assert.equal((await porResponder(rosa)).filter((p) => p.guiaId === guiaId).length, 0);

  await preguntar(tomas, guiaId);
  const [p] = await enBase(guiaId);
  for (const [i, texto] of algunas.entries()) assert.equal((await (i % 2 ? conIA : sinIA)("responder", { de: rosa, body: { id: p.id, texto } })).status, 422, texto);
  const [q] = await enBase(guiaId);
  assert.deepEqual([q.estado, q.respuesta], ["esperando", ""], "la pregunta sigue ahí para contestarla bien");
  const { rows } = await bd.query("select nivel from public.alarmas where usuario_id = $1 and categoria = 'dinero'", [tomas.id]);
  assert.ok(rows.length > 0 && rows.every((a) => a.nivel === "sospecha"), "el equipo se entera de quien pide plata");
});

test("insultos: los dos detectores lo prohíben y no se guarda", { skip }, async () => {
  const guiaId = await guiaDe(rosa);
  const otra = await cuenta("Pedro"); // las alarmas «prohibido» dejan en observación a quien las causa
  const r = await preguntar(otra, guiaId, "Usted es una inútil, ¿no?");
  assert.deepEqual([r.status, r.datos.politica], [422, true]);
  assert.equal((await enBase(guiaId)).length, 0);
});

test("lo dudoso y la IA caída esperan a una persona del equipo, en los dos sentidos", { skip }, async () => {
  const guiaId = await guiaDe(rosa);
  const r = await preguntar(tomas, guiaId, "¿Sirve la harina integral?", sinIA);
  assert.deepEqual([r.datos.estado, r.datos.ocultaPor], ["oculta", "revision"]);
  assert.match(r.datos.aviso, /equipo/);
  assert.equal((await porResponder(rosa)).filter((p) => p.guiaId === guiaId).length, 0, "no le llegó a la autora");
  const { id } = (await enBase(guiaId))[0];
  assert.equal((await conIA("responder", { de: rosa, body: { id, texto: "Sí" } })).status, 404);
  assert.equal((await conIA("preguntas-autor", { de: tomas, body: { guiaId } })).datos.mia.ocultaPor, "revision");

  const panel = await conIA("admin", { admin: true });
  assert.ok(panel.datos.preguntas.some((p) => p.id === id && p.estado === "oculta"));
  const decidir = (accion) => conIA("admin-accion", { admin: true, body: { accion, tipo: "pregunta", id } });
  assert.equal((await conIA("admin-accion", { de: tomas, body: { accion: "aprobar", tipo: "pregunta", id } })).status, 401);
  assert.equal((await decidir("aprobar")).datos.estado, "esperando");
  assert.equal((await decidir("aprobar")).status, 404, "ya lo decidió alguien");

  // La respuesta dudosa («enchufe», ver ia-falsa.js) tampoco se publica sola
  assert.equal((await conIA("responder", { de: rosa, body: { id, texto: "Sirve. Cuidado con el enchufe del horno." } })).datos.ocultaPor, "revision");
  const enGuia = async () => (await conIA("preguntas-autor", { de: elena, body: { guiaId } })).datos.preguntas.length;
  assert.equal(await enGuia(), 0);
  assert.equal((await decidir("aprobar")).datos.estado, "respondida");
  assert.equal(await enGuia(), 1);
  assert.equal((await decidir("ocultar")).datos.estado, "oculta");
  assert.equal(await enGuia(), 0);
  assert.equal((await decidir("rechazar")).status, 200);
  assert.equal((await decidir("aprobar")).status, 404, "lo rechazado no vuelve");
});

test("prefiero no contestar: nadie más la ve y se puede preguntar otra cosa", { skip }, async () => {
  const guiaId = await guiaDe(rosa);
  await preguntar(tomas, guiaId);
  const { id } = (await enBase(guiaId))[0];
  assert.deepEqual((await conIA("responder", { de: rosa, body: { id, noContesta: true } })).datos, { ok: true, estado: "oculta", ocultaPor: "autor" });
  assert.deepEqual((await conIA("preguntas-autor", { de: tomas, body: { guiaId } })).datos.mia, { pregunta: "¿Sirve la harina integral?", estado: "oculta", ocultaPor: "autor", conRespuesta: false });
  assert.deepEqual((await conIA("preguntas-autor", { de: elena, body: { guiaId } })).datos.preguntas, []);
  assert.equal((await preguntar(tomas, guiaId, "¿Cuánto rinde la receta?")).status, 200);
});

test("límites: una sin contestar por guía (también con dos toques a la vez) y 5 al día", { skip }, async () => {
  const ana = await cuenta("Ana");
  const guias = await Promise.all(Array.from({ length: 6 }, () => guiaDe(rosa)));
  const dobles = await Promise.all([preguntar(ana, guias[0]), preguntar(ana, guias[0], "¿Y con masa madre?")]);
  assert.deepEqual(dobles.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await preguntar(ana, guias[0], "¿Otra más?")).status, 409);
  for (const g of guias.slice(1, 5)) assert.equal((await preguntar(ana, g)).status, 200);
  const r = await preguntar(ana, guias[5]);
  assert.equal(r.status, 429);
  assert.match(r.datos.error, /Mañana/);
  await bd.query("update public.preguntas set creado_en = creado_en - interval '25 hours' where de_id = $1", [ana.id]);
  assert.equal((await preguntar(ana, guias[5])).status, 200, "al otro día se puede de nuevo");
});

test("borrar la cuenta: queda solo lo contestado, sin el nombre; con la guía se van sus preguntas", { skip }, async () => {
  const [autora, luis, marta] = [await cuenta("Julia"), await cuenta("Luis"), await cuenta("Marta")];
  const [queda, seVa] = [await guiaDe(autora, { aprendieron: 1 }), await guiaDe(autora)];
  for (const g of [queda, seVa]) {
    await preguntar(luis, g);
    await conIA("responder", { de: autora, body: { id: (await enBase(g))[0].id, texto: "Sirve, con más agua." } });
  }
  await preguntar(luis, queda, "¿Y con masa madre?");
  await preguntar(marta, queda, "¿Cuánto rinde?");

  assert.equal((await conIA("borrar-cuenta", { de: luis, body: { confirmo: true } })).status, 200);
  assert.deepEqual((await enBase(queda)).map((p) => [p.pregunta, p.de_id]), [["¿Sirve la harina integral?", null], ["¿Cuánto rinde?", marta.id]]);
  assert.equal((await conIA("preguntas-autor", { de: elena, body: { guiaId: queda } })).datos.preguntas[0].de, "Una persona de SABERES");

  assert.equal((await conIA("borrar-cuenta", { de: autora, body: { confirmo: true } })).status, 200);
  assert.equal((await enBase(seVa)).length, 0);
  assert.deepEqual((await enBase(queda)).map((p) => p.estado), ["respondida"]);
  const { preguntas, puedePreguntar } = (await conIA("preguntas-autor", { de: elena, body: { guiaId: queda } })).datos;
  assert.deepEqual([preguntas[0].autor, puedePreguntar], ["Una persona de SABERES", false]);
});
