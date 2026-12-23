// Uso y aprendizaje de punta a punta (docs/API.md), contra un backend corriendo con ACCESO_LIBRE=1 y su misma base:
//   BASE=http://localhost:8787 PRUEBA_DATABASE_URL=<la base local del backend> node --test test/medicion.test.js
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import pg from "pg";

const BASE = (process.env.BASE || "http://localhost:8787").replace(/\/+$/, "");
const BD = process.env.PRUEBA_DATABASE_URL;
const opciones = { skip: !BD && "falta PRUEBA_DATABASE_URL (la base local del backend)" };
const prueba = (nombre, fn) => test(nombre, opciones, fn);
const pool = BD && new pg.Pool({ connectionString: BD });
const sql = async (t, v) => (await pool.query(t, v)).rows;
after(() => pool?.end());

let ip = 0;
const RED = `10.${Math.floor(Math.random() * 250)}`;
async function api(metodo, ruta, { body, token } = {}) {
  const headers = { "X-Forwarded-For": `${RED}.${Math.floor(++ip / 250)}.${ip % 250}` };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  const r = await fetch(`${BASE}/api/${ruta}`, { method: metodo, headers, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
  return { status: r.status, datos: await r.json() };
}
const letras = (n) => String(n).replace(/\d/g, (d) => "abcdefghij"[d]);
const sufijo = letras(String(Date.now()).slice(-6));
const G = `g-med-${sufijo}`, CORTA = `g-corta-${sufijo}`, BORRADOR = `g-borr-${sufijo}`, H = `h-med-${sufijo}`;
const PASOS = ["Junte los materiales.", "Mezcle la harina.", "Amase la masa.", "Hornee el pan.", "Sirva con mantequilla."];

let n = 0;
async function persona(extra = {}) {
  const { status, datos } = await api("POST", "registro", { body: {
    respuestas: { nombre: `Eva ${letras(++n)} ${sufijo}`, clave: `aromo${letras(n)}${sufijo}`, telefono: "ninguno" }, ...extra } });
  assert.equal(status, 200, JSON.stringify(datos));
  return datos;
}
const OK = { status: 200, datos: { ok: true } };
const medir = async (body, token) => assert.deepEqual(await api("POST", "medir", { body, token }), OK);
const visita = async (id) => (await sql("select * from public.visitas where id = $1", [id]))[0];
// La visita empezó hace rato: el tope de tiempo deja de estorbar
const envejecer = (id, minutos = 60) => sql("update public.visitas set inicio = now() - make_interval(mins => $2) where id = $1", [id, minutos]);
const certificar = (u, guia, dias) => sql(
  `insert into public.certificados (guia_id, usuario_id, propietario_clave, aprendiz, curso_titulo, autor, emitido_en)
   values ($1, $2, 'usuario:' || $2, 'Eva', 'Pan', 'Rosa', now() - make_interval(hours => $3))
   on conflict (guia_id, propietario_clave) do update set emitido_en = excluded.emitido_en`, [guia, u.id, Math.round(dias * 24)]);
const paquete = (extra = {}) => ({
  visita: { id: randomUUID(), aparato: "celular", letra: 1, voz: true, vozLenta: false, activoMs: 30000 },
  pantallas: { inicio: 10000, guia: 20000 },
  guias: [{ id: randomUUID(), guiaId: G, activoMs: 20000, pasosTotal: 5, pasoMax: 2, ayudas: 1, terminada: false, pasos: { 1: { activoMs: 12000, ayudas: 0 }, 2: { activoMs: 8000, ayudas: 1 } } }],
  historias: [{ id: randomUUID(), historiaId: H, escuchadoMs: 9000, hastaPct: 40 }],
  eventos: [{ id: randomUUID(), tipo: "ensenar_empezado" }],
  ...extra,
});
// Todo lo guardado de una visita
const foto = async (id) => ({
  visita: await visita(id),
  pantallas: await sql("select * from public.visita_pantallas where visita_id = $1 order by pantalla", [id]),
  guias: await sql("select * from public.guia_sesiones where visita_id = $1 order by id", [id]),
  pasos: await sql("select p.* from public.guia_pasos p join public.guia_sesiones s on s.id = p.sesion_id where s.visita_id = $1 order by p.sesion_id, p.paso", [id]),
  historias: await sql("select * from public.historia_sesiones where visita_id = $1 order by id", [id]),
  eventos: await sql("select * from public.eventos_uso where visita_id = $1 order by id", [id]),
});

before(async () => {
  if (!BD) return;
  for (const [id, pasos, estado] of [[G, PASOS, "publicada"], [CORTA, PASOS.slice(0, 3), "publicada"], [BORRADOR, PASOS, "borrador"]]) {
    await sql("insert into public.guias (id, titulo, autor, pasos, estado) values ($1, $2, 'Rosa', $3, $4)", [id, `Guía ${id}`, pasos, estado]);
  }
  await sql("insert into public.historias (id, autor, titulo, texto, media_url, estado) values ($1, 'Rosa', 'Mi pueblo', 'x', '/media/x.mp3', 'publicada')", [H]);
});

// ---------- /api/medir ----------
prueba("medir: guarda la visita completa; repetir y llegar atrasado no cambian nada", async () => {
  const u = await persona();
  const p = paquete(), id = p.visita.id;
  await medir(p, u.token);
  const f = await foto(id);
  assert.deepEqual([f.visita.usuario_id, f.visita.activo_ms, f.visita.aparato, f.visita.letra, f.visita.voz, f.visita.voz_lenta], [u.id, 30000, "celular", 1, true, false]);
  assert.deepEqual(f.pantallas.map((x) => [x.pantalla, x.activo_ms]), [["guia", 20000], ["inicio", 10000]]);
  assert.deepEqual(f.guias.map((x) => [x.usuario_id, x.guia_id, x.activo_ms, x.pasos_total, x.paso_max, x.ayudas, x.terminada_en]), [[u.id, G, 20000, 5, 2, 1, null]]);
  assert.deepEqual(f.pasos.map((x) => [x.paso, x.activo_ms, x.ayudas]), [[1, 12000, 0], [2, 8000, 1]]);
  assert.deepEqual(f.historias.map((x) => [x.usuario_id, x.historia_id, x.escuchado_ms, x.hasta_pct]), [[u.id, H, 9000, 40]]);
  assert.deepEqual(f.eventos.map((x) => [x.usuario_id, x.tipo]), [[u.id, "ensenar_empezado"]]);

  await medir(p, u.token);
  assert.deepEqual(await foto(id), f, "repetido");

  // Avanza y termina
  const g = p.guias[0];
  const nuevo = { ...p, visita: { ...p.visita, activoMs: 50000, letra: 2, voz: false }, pantallas: { inicio: 10000, guia: 40000 },
    guias: [{ ...g, activoMs: 40000, pasoMax: 5, ayudas: 2, terminada: true, pasos: { ...g.pasos, 5: { activoMs: 5000, ayudas: 1 } } }],
    historias: [{ ...p.historias[0], escuchadoMs: 15000, hastaPct: 90 }] };
  await medir(nuevo, u.token);
  const f2 = await foto(id);
  assert.deepEqual([f2.visita.activo_ms, f2.visita.letra, f2.visita.voz, f2.guias[0].activo_ms, f2.guias[0].paso_max, f2.historias[0].hasta_pct], [50000, 2, false, 40000, 5, 90]);
  assert.ok(f2.guias[0].terminada_en);
  assert.equal(f2.pasos.length, 3);

  // El primero llega de nuevo, tarde
  await medir(p, u.token);
  assert.deepEqual(await foto(id), f2, "atrasado");
});

prueba("medir: nunca más que el tiempo real (+60 s) ni más de 12 horas", async () => {
  const p = paquete(), id = p.visita.id;
  p.visita.activoMs = 9e9;
  p.pantallas = { inicio: 9e9 };
  p.guias[0].activoMs = 9e9;
  p.guias[0].pasos[1].activoMs = 9e9;
  p.historias[0].escuchadoMs = 9e9;
  const tiempos = async () => {
    const f = await foto(id);
    return [f.visita.activo_ms, f.pantallas[0].activo_ms, f.guias[0].activo_ms, f.pasos[0].activo_ms, f.historias[0].escuchado_ms];
  };
  await medir(p);
  assert.deepEqual(await tiempos(), Array(5).fill(60000));
  await envejecer(id, 10);
  await medir(p);
  for (const t of await tiempos()) assert.ok(t >= 660000 && t < 680000, String(t));
  await envejecer(id, 60 * 24);
  await medir(p);
  assert.deepEqual(await tiempos(), Array(5).fill(12 * 3600 * 1000));
});

prueba("medir: una guía o historia que no existe se ignora y el resto se guarda", async () => {
  const p = paquete();
  p.guias.unshift({ id: randomUUID(), guiaId: "g-no-existe", activoMs: 5, pasos: { 1: { activoMs: 5 } } }, { id: randomUUID(), guiaId: "x\u0000" }, null);
  p.historias.unshift({ id: randomUUID(), historiaId: "h-no-existe", escuchadoMs: 5 });
  p.guias.push({ ...p.guias.at(-1), activoMs: 1 }); // id repetido
  p.eventos.push(p.eventos[0], { id: randomUUID(), tipo: "inventado" });
  await medir(p);
  const f = await foto(p.visita.id);
  assert.deepEqual([f.guias.length, f.pasos.length, f.historias.length, f.eventos.length, f.pantallas.length], [1, 2, 1, 1, 2]);
  assert.equal(f.visita.usuario_id, null);
});

prueba("medir: por dónde llegó manda el primero, y lo que no sirve se ignora", async () => {
  const p = paquete();
  Object.assign(p.visita, { origen: "whatsapp", campana: "feria-maipu" });
  await medir(p);
  await medir({ visita: { ...p.visita, activoMs: 31000, origen: "redes", campana: "otra" } });
  const v = await visita(p.visita.id);
  assert.deepEqual([v.origen, v.campana], ["whatsapp", "feria-maipu"]);
  const malo = paquete();
  Object.assign(malo.visita, { origen: "https://sitio.cl/juan", campana: "Con Espacios <b>" });
  await medir(malo);
  const m = await visita(malo.visita.id);
  assert.deepEqual([m.origen, m.campana], [null, null]);
});

prueba("medir: los momentos nuevos se guardan", async () => {
  const tipos = ["busqueda_con_resultado", "limite_gratis", "microfono_fallo", "sin_conexion", "certificado_descargado"];
  const p = paquete({ eventos: tipos.map((tipo) => ({ id: randomUUID(), tipo })) });
  await medir(p);
  assert.deepEqual((await sql("select tipo from public.eventos_uso where visita_id = $1 order by 1", [p.visita.id])).map((x) => x.tipo), [...tipos].sort());
});

prueba("medicion: apagarla borra también lo anotado de WhatsApp", async () => {
  const u = await persona();
  await sql("insert into public.mensajes_whatsapp (usuario_id, tipo, resultado) values ($1, 'audio', 'guia')", [u.id]);
  assert.equal((await api("POST", "medicion", { token: u.token, body: { activa: false } })).status, 200);
  assert.equal((await sql("select 1 from public.mensajes_whatsapp where usuario_id = $1", [u.id])).length, 0);
});

prueba("medir: cuerpo inválido → 400", async () => {
  for (const body of ["{", "[]", "{}", "null", { visita: { id: "1" } }, { visita: "x" }]) {
    assert.equal((await api("POST", "medir", { body })).status, 400, JSON.stringify(body));
  }
});

prueba("medir: entrar adopta la visita anónima con todo lo suyo", async () => {
  const u = await persona(), p = paquete();
  await medir(p);
  let f = await foto(p.visita.id);
  assert.deepEqual([f.visita, ...f.guias, ...f.historias, ...f.eventos].map((x) => x.usuario_id), [null, null, null, null]);
  // Después de entrar puede mandar solo lo que cambió: lo anterior también pasa a su nombre
  await medir({ visita: p.visita }, u.token);
  f = await foto(p.visita.id);
  assert.deepEqual([f.visita, ...f.guias, ...f.historias, ...f.eventos].map((x) => x.usuario_id), Array(4).fill(u.id));
});

prueba("medir: nadie escribe en la visita de otra persona, ni en filas de otra visita", async () => {
  const [a, b] = [await persona(), await persona()];
  const p = paquete();
  await medir(p, a.token);
  await envejecer(p.visita.id);
  const f = await foto(p.visita.id);
  const mas = paquete({ visita: { ...p.visita, activoMs: 900000 } });
  await medir(mas, b.token);
  await medir(mas);
  await medir(mas, "token-inventado");
  assert.deepEqual(await foto(p.visita.id), f);
  // Con una visita propia, pero los ids de las filas de la otra persona
  const roba = { ...p, visita: { ...p.visita, id: randomUUID() },
    guias: [{ ...p.guias[0], activoMs: 55000, pasoMax: 5, terminada: true, pasos: { 1: { activoMs: 55000 }, 4: { activoMs: 5 } } }],
    historias: [{ ...p.historias[0], hastaPct: 100 }] };
  await medir(roba, b.token);
  assert.deepEqual(await foto(p.visita.id), f);
  const suya = await foto(roba.visita.id);
  assert.deepEqual([suya.visita.usuario_id, suya.guias.length, suya.pasos.length, suya.historias.length, suya.eventos.length], [b.id, 0, 0, 0, 0]);
});

prueba("medir: con un token que no sirve no se guarda nada", async () => {
  const p = paquete();
  await medir(p, "inventado");
  assert.equal(await visita(p.visita.id), undefined);
});

prueba("medir: si borró su cuenta, otra pestaña abierta no vuelve a guardar lo suyo", async () => {
  const u = await persona(), p = paquete();
  await medir(p, u.token);
  assert.equal((await api("POST", "borrar-cuenta", { token: u.token, body: { confirmo: true } })).status, 200);
  await medir(p, u.token);
  assert.equal(await visita(p.visita.id), undefined);
});

prueba("medir: inventar visitas desde una misma conexión tiene tope, y sin sesión los pasos también", async () => {
  const uno = `172.16.${Math.floor(Math.random() * 250)}.7`;
  const nueva = (id = randomUUID()) => fetch(`${BASE}/api/medir`, { method: "POST", headers: { "Content-Type": "application/json", "X-Forwarded-For": uno }, body: JSON.stringify({ visita: { id } }) }).then((r) => r.status);
  const r = await Promise.all(Array.from({ length: 305 }, () => nueva()));
  assert.equal(r.filter((s) => s === 429).length, 5);
  const id = randomUUID();
  assert.deepEqual([await nueva(id), await nueva(id)], [429, 429], "insistir con la rechazada tampoco sirve");
  assert.equal(await visita(id), undefined);
  const muchas = paquete({ guias: Array.from({ length: 10 }, () => ({ id: randomUUID(), guiaId: G, pasosTotal: 60, pasoMax: 60, pasos: Object.fromEntries(Array.from({ length: 60 }, (_, i) => [i + 1, { activoMs: 1 }])) })) });
  await medir(muchas);
  assert.equal((await foto(muchas.visita.id)).pasos.length, 200);
});

prueba("medir: no renueva la sesión; en un aparato compartido, vencida no guarda nada y no se borra", async () => {
  const u = await persona({ compartido: true });
  const hash = createHash("sha256").update(u.token).digest("hex");
  const sesion = async () => (await sql("select ultimo_uso, vence_en from public.sesiones where token_hash = $1", [hash]))[0];
  for (const [minutos, dueno] of [[29, u.id], [31, null]]) {
    await sql("update public.sesiones set ultimo_uso = now() - make_interval(mins => $2) where token_hash = $1", [hash, minutos]);
    const antes = await sesion(), p = paquete();
    await medir(p, u.token);
    await new Promise((r) => setTimeout(r, 100)); // la renovación normal se hace sin esperar
    assert.deepEqual(await sesion(), antes);
    assert.equal((await visita(p.visita.id))?.usuario_id ?? null, dueno, `${minutos} minutos`);
  }
  assert.equal((await api("GET", "cuenta", { token: u.token })).status, 401);
});

prueba("medir: quien tiene su acceso cerrado se mide igual (nunca 403)", async () => {
  const u = await persona(), p = paquete();
  await sql("update public.usuarios set estado_acceso = 'bloqueado' where id = $1", [u.id]);
  assert.equal((await api("GET", "cuenta", { token: u.token })).status, 403);
  await medir(p, u.token);
  assert.equal((await visita(p.visita.id)).usuario_id, u.id);
});

prueba("medir: envíos de la misma visita a la vez", async () => {
  const u = await persona(), p = paquete();
  await Promise.all(Array.from({ length: 12 }, (_, i) => medir({ ...p, visita: { ...p.visita, activoMs: 1000 * (i + 1) } }, i % 2 ? u.token : undefined)));
  const f = await foto(p.visita.id);
  assert.equal(f.visita.activo_ms, 12000);
  assert.deepEqual([f.visita, ...f.guias, ...f.historias, ...f.eventos].map((x) => x.usuario_id), Array(4).fill(u.id));
});

prueba("medir: demasiados envíos de una visita → 429", async () => {
  const body = { visita: { id: randomUUID(), activoMs: 1 } };
  const r = await Promise.all(Array.from({ length: 125 }, () => api("POST", "medir", { body })));
  assert.equal(r.filter((x) => x.status === 429).length, 5);
  assert.equal(r.filter((x) => x.status === 200).length, 120);
});

// ---------- No participar ----------
prueba("medicion: apagarla borra lo suyo (y solo lo suyo), y no se mide ni se pregunta", async () => {
  const [u, otra] = [await persona(), await persona()];
  assert.equal((await api("GET", "cuenta", { token: u.token })).datos.medicion, true);
  const p = paquete(), q = paquete();
  await medir(p, u.token);
  await medir(q, otra.token);
  await certificar(u, G, 4);
  await api("POST", "responder-guia", { token: u.token, body: { guiaId: G, momento: "despues", valor: 2 } });
  await api("POST", "responder-guia", { token: u.token, body: { guiaId: G, momento: "comprension", saltar: true } });
  assert.equal((await sql(`select 1 from public.respuestas_aprendizaje where usuario_id = $1 union all select 1 from public.seguimiento_saltado where usuario_id = $1`, [u.id])).length, 2);

  assert.equal((await api("POST", "medicion", { body: { activa: false } })).status, 401);
  for (const activa of [undefined, "false", 0, null]) assert.equal((await api("POST", "medicion", { token: u.token, body: { activa } })).status, 400);
  assert.deepEqual(await api("POST", "medicion", { token: u.token, body: { activa: false } }), { status: 200, datos: { ok: true, medicion: false } });
  assert.equal((await api("GET", "cuenta", { token: u.token })).datos.medicion, false);
  const f = await foto(p.visita.id);
  assert.deepEqual([f.visita, f.pantallas, f.guias, f.pasos, f.historias, f.eventos], [undefined, [], [], [], [], []]);
  const suyas = () => sql(`select 1 from public.respuestas_aprendizaje where usuario_id = $1 union all select 1 from public.seguimiento_saltado where usuario_id = $1
    union all select 1 from public.visitas where usuario_id = $1`, [u.id]);
  assert.equal((await suyas()).length, 0);
  assert.equal((await foto(q.visita.id)).guias.length, 1);

  await medir(p, u.token);
  assert.equal(await visita(p.visita.id), undefined);
  assert.deepEqual((await api("POST", "preguntas-guia", { token: u.token, body: { guiaId: G } })).datos, { activas: false });
  assert.deepEqual((await api("GET", "seguimiento", { token: u.token })).datos, { pregunta: null });
  assert.deepEqual(await api("POST", "responder-guia", { token: u.token, body: { guiaId: G, momento: "despues", valor: 3 } }), OK);
  assert.deepEqual(await api("POST", "responder-guia", { token: u.token, body: { guiaId: G, momento: "practica", saltar: true } }), OK);
  assert.equal((await suyas()).length, 0);

  assert.deepEqual((await api("POST", "medicion", { token: u.token, body: { activa: true } })).datos, { ok: true, medicion: true });
  await medir(p, u.token);
  assert.equal((await visita(p.visita.id)).usuario_id, u.id);
});

// ---------- Preguntas ----------
const responder = (u, body) => api("POST", "responder-guia", { token: u.token, body: { guiaId: G, ...body } });
const preguntas = async (u, guiaId = G) => (await api("POST", "preguntas-guia", { token: u.token, body: { guiaId } })).datos;
const seguimiento = async (u) => (await api("GET", "seguimiento", { token: u.token })).datos.pregunta;
// Como responde alguien que sabe la guía: busca el paso que sigue
const buenas = (lista) => lista.map((p) => {
  const i = PASOS.findIndex((t) => p.pregunta.includes(`«${t.slice(0, -1)}»`));
  return { id: p.id, opcion: p.opciones.indexOf(PASOS[i + 1].slice(0, -1)) };
});

prueba("preguntas-guia: solo con sesión y de guías publicadas; nunca dice cuál es la correcta", async () => {
  const u = await persona();
  for (const [ruta, metodo] of [["preguntas-guia", "POST"], ["responder-guia", "POST"], ["seguimiento", "GET"]]) {
    assert.equal((await api(metodo, ruta, { body: metodo === "POST" ? { guiaId: G } : undefined })).status, 401);
  }
  for (const guiaId of [undefined, "g-no", BORRADOR, "a\u0000", { a: 1 }]) assert.equal((await api("POST", "preguntas-guia", { token: u.token, body: { guiaId } })).status, 404);
  assert.equal((await responder(u, { guiaId: BORRADOR, momento: "antes", valor: 1 })).status, 404);
  const p = await preguntas(u);
  assert.deepEqual(Object.keys(p), ["activas", "antes", "despues", "comprension"]);
  assert.deepEqual([p.activas, p.antes, p.despues, p.comprension.length], [true, true, true, 2]);
  for (const x of p.comprension) {
    assert.deepEqual(Object.keys(x), ["id", "pregunta", "opciones"]);
    assert.equal(x.opciones.length, 3);
  }
  assert.deepEqual(await preguntas(u), p);
  assert.deepEqual((await preguntas(u, CORTA)).comprension, []);
});

prueba("responder-guia: antes, después y comprensión; manda la primera respuesta", async () => {
  const u = await persona();
  for (const mal of [{}, { momento: "constructor", valor: 1 }, { momento: "antes" }, { momento: "antes", valor: 0 }, { momento: "antes", valor: 6 }, { momento: "antes", valor: 2.5 }, { momento: "antes", valor: "3" }]) {
    assert.equal((await responder(u, mal)).status, 400, JSON.stringify(mal));
  }
  assert.deepEqual(await responder(u, { momento: "antes", valor: 2 }), OK);
  assert.deepEqual(await responder(u, { momento: "antes", valor: 5 }), OK);
  const { comprension } = await preguntas(u);
  const bien = buenas(comprension);
  assert.equal((await responder(u, { momento: "despues", valor: 4 })).status, 409, "sin certificado");
  const sin = await responder(u, { momento: "comprension", respuestas: bien });
  assert.equal(sin.status, 409);
  assert.ok(!("detalle" in sin.datos), "sin certificado no se dice cuál era");
  assert.equal((await api("POST", "completar", { token: u.token, body: { guiaId: G, propietarioClave: `usuario:${u.id}` } })).status, 200);
  assert.deepEqual(await responder(u, { momento: "despues", valor: 4 }), OK);
  assert.equal((await responder(u, { momento: "comprension", respuestas: [bien[0]] })).status, 400);
  const una = [bien[0], { ...bien[1], opcion: (bien[1].opcion + 1) % 3 }];
  assert.deepEqual((await responder(u, { momento: "comprension", respuestas: una })).datos, { ok: true, correctas: 1, total: 2,
    detalle: bien.map((b, i) => ({ id: b.id, correcta: b.opcion, acerto: i === 0 })) });
  await responder(u, { momento: "comprension", respuestas: bien });
  const r = await sql("select momento, valor from public.respuestas_aprendizaje where usuario_id = $1 order by momento", [u.id]);
  assert.deepEqual(r, [{ momento: "antes", valor: 2 }, { momento: "comprension", valor: 50 }, { momento: "despues", valor: 4 }]);
  assert.deepEqual(await preguntas(u), { activas: true, antes: false, despues: false, comprension: [] });
});

prueba("quien ya terminó la guía no tiene un «antes»", async () => {
  const u = await persona();
  await certificar(u, G, 0);
  assert.equal((await preguntas(u)).antes, false);
  assert.equal((await responder(u, { momento: "antes", valor: 5 })).status, 409);
  assert.equal((await sql("select 1 from public.respuestas_aprendizaje where usuario_id = $1", [u.id])).length, 0);
});

prueba("responder-guia: «Ahora no» no se vuelve a preguntar", async () => {
  const u = await persona();
  for (const momento of ["antes", "comprension"]) assert.deepEqual(await responder(u, { momento, saltar: true }), OK);
  assert.deepEqual(await responder(u, { momento: "antes", saltar: true }), OK);
  assert.deepEqual(await preguntas(u), { activas: true, antes: false, despues: true, comprension: [] });
});

prueba("si editan la guía entre preguntar y responder: 409 y no se guarda", async () => {
  const u = await persona();
  await certificar(u, G, 0);
  const respuestas = buenas((await preguntas(u)).comprension);
  await sql("update public.guias set pasos = $2 where id = $1", [G, [PASOS[0], PASOS[2], PASOS[1], PASOS[3], PASOS[4]]]);
  const r = await responder(u, { momento: "comprension", respuestas });
  await sql("update public.guias set pasos = $2 where id = $1", [G, PASOS]);
  assert.equal(r.status, 409);
  assert.equal((await sql("select 1 from public.respuestas_aprendizaje where usuario_id = $1", [u.id])).length, 0);
});

// ---------- Seguimiento ----------
const ayer = (u) => sql(`with a as (update public.respuestas_aprendizaje set creado_en = creado_en - interval '1 day' where usuario_id = $1)
  update public.seguimiento_saltado set creado_en = creado_en - interval '1 day' where usuario_id = $1`, [u.id]);

prueba("seguimiento: práctica a los 3 días, recuerdo a los 7 y 30; una al día; vence a los 21", async () => {
  const u = await persona();
  assert.equal(await seguimiento(u), null);
  await certificar(u, G, 2.9);
  assert.equal(await seguimiento(u), null);
  assert.equal((await responder(u, { momento: "practica", valor: 1 })).status, 409);
  await certificar(u, G, 3.1);
  assert.deepEqual(await seguimiento(u), { guiaId: G, titulo: `Guía ${G}`, momento: "practica" });
  assert.equal((await responder(u, { momento: "recuerdo7", respuestas: [] })).status, 409);

  await certificar(u, G, 7.1);
  assert.equal((await seguimiento(u)).momento, "practica", "primero la que vence antes");
  assert.equal((await responder(u, { momento: "practica", valor: 2 })).status, 400);
  assert.deepEqual(await responder(u, { momento: "practica", valor: 1 }), OK);
  assert.equal(await seguimiento(u), null, "una al día");
  await ayer(u);
  const r7 = await seguimiento(u);
  assert.equal(r7.momento, "recuerdo7");
  assert.equal(r7.preguntas.length, 2);
  const deAntes = (await preguntas(u)).comprension;
  assert.ok(!r7.preguntas.some((x) => deAntes.some((y) => y.pregunta === x.pregunta)), "pregunta por otros pasos");
  assert.equal((await responder(u, { momento: "recuerdo7", respuestas: buenas(deAntes) })).status, 409, "las de otro momento no valen");
  assert.deepEqual(await responder(u, { momento: "recuerdo7", saltar: true }), OK);
  assert.equal(await seguimiento(u), null, "saltarla también cuenta");
  await ayer(u);
  assert.equal(await seguimiento(u), null, "no se insiste");

  await certificar(u, G, 30.1);
  const r30 = await seguimiento(u);
  assert.equal(r30.momento, "recuerdo30");
  const r = await responder(u, { momento: "recuerdo30", respuestas: buenas(r30.preguntas) });
  assert.deepEqual([r.status, r.datos.correctas, r.datos.total], [200, 2, 2]);

  // Vencidas
  const v = await persona();
  await certificar(v, G, 29);
  assert.equal(await seguimiento(v), null, "entre el recuerdo de 7 (vencido) y el de 30");
  assert.equal((await responder(v, { momento: "practica", valor: 1 })).status, 409);
  await certificar(v, G, 51.1);
  assert.equal(await seguimiento(v), null);
});

prueba("seguimiento: una guía corta no tiene recuerdo y se pasa a la siguiente; ocultas no", async () => {
  const u = await persona();
  await certificar(u, CORTA, 26);
  assert.equal(await seguimiento(u), null);
  await certificar(u, G, 25);
  assert.deepEqual([(await seguimiento(u)).guiaId, (await seguimiento(u)).momento], [G, "recuerdo7"]);
  await sql("update public.guias set estado = 'en revisión' where id = $1", [G]);
  const p = await seguimiento(u);
  await sql("update public.guias set estado = 'publicada' where id = $1", [G]);
  assert.equal(p, null);
});

// ---------- Borrar ----------
prueba("borrar la cuenta borra todo lo medido y respondido", async () => {
  const u = await persona(), p = paquete();
  await medir(p, u.token);
  await responder(u, { momento: "antes", valor: 1 });
  await responder(u, { momento: "despues", saltar: true });
  assert.equal((await api("POST", "borrar-cuenta", { token: u.token, body: { confirmo: true, guias: "borrar" } })).status, 200);
  const f = await foto(p.visita.id);
  assert.deepEqual([f.visita, f.pantallas, f.guias, f.pasos, f.historias, f.eventos], [undefined, [], [], [], [], []]);
  for (const t of ["respuestas_aprendizaje", "seguimiento_saltado"]) assert.equal((await sql(`select 1 from public.${t} where usuario_id = $1`, [u.id])).length, 0);
});

prueba("limpiar_medicion: borra lo de más de 13 meses", async () => {
  const [viejo, nuevo] = [paquete(), paquete()];
  await medir(viejo);
  await medir(nuevo);
  await sql("update public.visitas set inicio = now() - interval '13 months 1 day' where id = $1", [viejo.visita.id]);
  await sql("update public.visitas set inicio = now() - interval '12 months 29 days' where id = $1", [nuevo.visita.id]);
  await sql("select public.limpiar_medicion()");
  assert.equal(await visita(viejo.visita.id), undefined);
  assert.equal((await foto(viejo.visita.id)).guias.length, 0);
  assert.equal((await foto(nuevo.visita.id)).guias.length, 1);
});

prueba("la base: RLS en cada tabla y la limpieza solo para el servidor", async () => {
  const tablas = ["visitas", "visita_pantallas", "guia_sesiones", "guia_pasos", "historia_sesiones", "eventos_uso", "respuestas_aprendizaje", "seguimiento_saltado", "mensajes_whatsapp", "movimientos_cuenta"];
  const r = await sql("select relname from pg_class where relnamespace = 'public'::regnamespace and relrowsecurity and relname = any($1)", [tablas]);
  assert.equal(r.length, tablas.length);
  for (const rol of ["anon", "authenticated"]) {
    assert.equal((await sql("select has_function_privilege($1, 'public.limpiar_medicion()', 'execute') as si", [rol]))[0].si, false);
  }
});
