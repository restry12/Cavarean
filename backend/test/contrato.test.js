// Prueba de punta a punta del contrato (docs/API.md) contra un backend corriendo.
// Uso: BASE=http://localhost:8787 npm run probar   (con la base recién migrada y con semilla)
// Necesita OPENROUTER_API_KEY en el backend: sin los agentes de IA nada se publica solo (todo queda en revisión),
// y varias pruebas de aquí publican una guía.
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { test } from "node:test";

const BASE = (process.env.BASE || "http://localhost:8787").replace(/\/+$/, "");
let ip = 0;
const RED = `10.${Math.floor(Math.random() * 250)}`; // IPs nuevas en cada corrida
// Cada llamada con una IP distinta (salvo que se pida una), para no chocar con los límites
async function api(metodo, ruta, { body, token, ipFija } = {}) {
  const headers = { "X-Forwarded-For": ipFija || `${RED}.${Math.floor(++ip / 250)}.${ip % 250}` };
  if (body) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  const r = await fetch(`${BASE}/api/${ruta}`, { method: metodo, headers, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, datos: await r.json() };
}

// Solo letras (el registro no acepta números en el nombre ni en la palabra clave): "123456" → "bcdefg".
// El backend pone en mayúscula cada palabra del nombre ("bcdefg" → "Bcdefg")
const letras = (n) => String(n).replace(/\d/g, (d) => "abcdefghij"[d]);
const sufijo = letras(String(Date.now()).slice(-6));
const Sufijo = sufijo[0].toUpperCase() + sufijo.slice(1);
const respuestas = (extra = {}) => ({
  nombre: `ROSA pérez de la ${sufijo}`, comuna: "maipú", oficio: "Costurera", sueno: "Ser profesora",
  ensenar: "pan amasado", telefono: "9 1234 5678", clave: `Clavel${sufijo}`, ...extra,
});

let rosa, otra, ana;

test("registro: perfil, token, bienvenida, sin clave", async () => {
  const { status, datos } = await api("POST", "registro", { body: { respuestas: respuestas() } });
  assert.equal(status, 200);
  assert.equal(datos.nombre, `Rosa Pérez de la ${Sufijo}`);
  assert.equal(datos.comuna, "Maipú");
  assert.equal(datos.telefono, "+56912345678");
  assert.equal(datos.ensenados, 0);
  assert.equal(datos.leccion, false);
  assert.ok(datos.token?.length >= 40);
  assert.match(datos.bienvenida, /^Así quedó su perfil: Rosa Pérez de la .*, de Maipú\. Se dedicó a costurera y soñaba con ser profesora\. Puede enseñar pan amasado\. ¿Está todo bien\?$/);
  assert.ok(!("palabra_clave" in datos) && !("clave_hash" in datos));
  rosa = datos;
  otra = (await api("POST", "registro", { body: { respuestas: respuestas({ nombre: `Luis ${sufijo}`, clave: `copihue${sufijo}`, telefono: "ninguno" }) } })).datos;
  assert.equal(otra.telefono, "");
  ana = (await api("POST", "registro", { body: { respuestas: respuestas({ nombre: `Ana ${sufijo}`, clave: `boldo${sufijo}`, telefono: "ninguno" }) } })).datos;
  assert.ok(ana.token);
});

test("registro: errores", async () => {
  assert.deepEqual((await api("POST", "registro", { body: { respuestas: { clave: "x" } } })).datos, { error: "Me faltó su nombre. Dígalo con letras, por favor.", campo: "nombre" });
  // Un nombre sin letras tampoco sirve
  assert.equal((await api("POST", "registro", { body: { respuestas: { nombre: "123", clave: "rosa" } } })).datos.campo, "nombre");
  // Mismo nombre y misma palabra: no se podría saber quién entra
  const dup = await api("POST", "registro", { body: { respuestas: respuestas() } });
  assert.equal(dup.status, 400);
  assert.equal(dup.datos.campo, "clave");
  assert.match(dup.datos.error, /Diga otra palabra/);
  // Límite por IP amplio (un centro comparte el WiFi) y solo cuentan las cuentas creadas
  const ipx = `${RED}.250.1`;
  let ultimo;
  for (let i = 0; i < 5; i++) ultimo = await api("POST", "registro", { ipFija: ipx, body: { respuestas: respuestas() } });
  assert.equal(ultimo.datos.campo, "clave", "las palabras repetidas no cuentan para la IP");
  for (let i = 0; i < 61; i++) ultimo = await api("POST", "registro", { ipFija: ipx, body: { respuestas: respuestas({ nombre: `P${letras(i)}x${sufijo}` }) } });
  assert.equal(ultimo.status, 429);
  // Desde esa conexión tampoco se puede averiguar la palabra de otra persona: cada palabra cuenta como intento
  const otra = (nombre, clave, mas) => api("POST", "registro", { ...mas, body: { respuestas: respuestas({ nombre, clave }) } });
  assert.equal((await otra(`Nieves${sufijo} Soto`, `petirrojo${sufijo}`)).status, 200);
  for (let i = 0; i < 20; i++) await otra(`Nieves${sufijo} Rivas`, `mala${letras(i)}${sufijo}`, { ipFija: ipx });
  assert.equal((await otra(`Nieves${sufijo} Rivas`, `petirrojo${sufijo}`, { ipFija: ipx })).status, 429, "no dice si acertó");
  // Una cuenta creada también descarta una palabra: hay tope por conexión y primer nombre, y no afecta a otros nombres
  const ipy = `${RED}.250.7`;
  for (let i = 0; i < 20; i++) assert.equal((await otra(`Olga${sufijo} Vera Lagos`, `propia${letras(i)}${sufijo}`, { ipFija: ipy })).status, 200);
  assert.equal((await otra(`Olga${sufijo} Vera Lagos`, `propiaz${sufijo}`, { ipFija: ipy })).status, 429);
  assert.equal((await otra(`Irma${sufijo} Vera Lagos`, `propiaz${sufijo}`, { ipFija: ipy })).status, 200);
});

test("cambiar-clave: probar palabras de otra persona cuenta como intento con ese nombre", async () => {
  const cuentas = [];
  for (const x of ["Vera", "Lagos", "Pinto"]) cuentas.push((await api("POST", "registro", { body: { respuestas: respuestas({ nombre: `Ines${sufijo} ${x}`, clave: `aromo${x}${sufijo}` }) } })).datos.token);
  for (let i = 0; i < 20; i++) assert.equal((await api("POST", "cambiar-clave", { token: cuentas[i < 10 ? 0 : 1], body: { clave: `nueva${letras(i)}${sufijo}` } })).status, 200);
  assert.equal((await api("POST", "cambiar-clave", { token: cuentas[2], body: { clave: `aromoVera${sufijo}` } })).status, 429);
});

test("entrar: tolerante (primer nombre, tildes, frase) y con límite", async () => {
  const ok = await api("POST", "entrar", { body: { nombre: `rósa`, clave: `es CLAVEL${sufijo}` } });
  // Puede haber otras "Rosa" de corridas anteriores; si entra, tiene que ser una cuenta con esa clave
  assert.equal(ok.status, 200);
  assert.ok(ok.datos.token && !ok.datos.bienvenida);
  const completo = await api("POST", "entrar", { body: { nombre: `Rosa Perez de la ${sufijo}`, clave: `clavel${sufijo}` } });
  assert.equal(completo.datos.id, rosa.id);
  const mal = await api("POST", "entrar", { body: { nombre: `Rosa Perez de la ${sufijo}`, clave: "rosal" } });
  assert.deepEqual(mal, { status: 404, datos: { error: "No encontré una cuenta con ese nombre y esa palabra clave." } });
  // Por IP: amplio (un taller entero entra desde el mismo WiFi)
  const ipx = `${RED}.250.2`;
  let ultimo;
  for (let i = 0; i < 30; i++) ultimo = await api("POST", "entrar", { ipFija: ipx, body: { nombre: `n${i}x${sufijo}`, clave: "nada" } });
  assert.equal(ultimo.status, 404, "30 personas desde la misma IP pueden intentar");
  for (let i = 0; i < 71; i++) ultimo = await api("POST", "entrar", { ipFija: ipx, body: { nombre: `m${i}x${sufijo}`, clave: "nada" } });
  assert.equal(ultimo.status, 429);
  // Por nombre: estricto, aunque cambie de IP (adivinar la palabra de otra persona)
  for (let i = 0; i < 21; i++) ultimo = await api("POST", "entrar", { body: { nombre: `Adivina${sufijo} Pérez`, clave: `intento${i}` } });
  assert.equal(ultimo.status, 429);
});

test("token inválido → 401; rutas con sesión obligatoria sin token → 401", async () => {
  assert.equal((await api("GET", "guias", { token: "inventado" })).status, 401);
  assert.equal((await api("GET", "gracias")).status, 401);
  assert.equal((await api("POST", "ensenar", { body: { relato: "a b c d e" } })).status, 401);
});

let guia;
test("ensenar → borrador, solo visible para su autora", async () => {
  assert.deepEqual((await api("POST", "ensenar", { token: rosa.token, body: { relato: "corto" } })).datos, { error: "El relato es muy corto." });
  const { status, datos } = await api("POST", "ensenar", { token: rosa.token, body: {
    relato: "Ya, mijo, mire: primero se pone la harina en el mesón. Después se le echa la manteca derretida. Luego se amasa harto rato.",
    usuarioId: otra.id, // se ignora: manda el token
  } });
  assert.equal(status, 200);
  assert.equal(datos.estado, "borrador");
  assert.equal(datos.autorId, rosa.id);
  assert.equal(datos.ayudas.length, datos.pasos.length);
  assert.ok(datos.resumen_voz);
  for (const k of ["telefono", "relato", "transcripcion", "autor_id"]) assert.ok(!(k in datos), k);
  guia = datos;
  const deRosa = (await api("GET", "guias", { token: rosa.token })).datos;
  assert.ok(deRosa.some((g) => g.id === guia.id));
  const deOtra = (await api("GET", "guias", { token: otra.token })).datos;
  assert.ok(!deOtra.some((g) => g.id === guia.id));
  const publico = (await api("GET", "guias")).datos;
  assert.ok(!publico.some((g) => g.id === guia.id));
  assert.ok(publico.every((g) => g.estado === "publicada"));
});

test("publicar la primera vez pide el permiso", async () => {
  const r = await api("POST", "publicar", { token: rosa.token, body: { id: guia.id } });
  assert.equal(r.status, 409);
  assert.equal(r.datos.pedirConsentimiento, true);
});

test("tema delicado → en revisión al publicar", async () => {
  const { datos } = await api("POST", "ensenar", { token: rosa.token, body: {
    relato: "Para cambiar el enchufe primero corte la electricidad en el tablero. Después saque los tornillos con cuidado.",
  } });
  assert.equal(datos.riesgo, "alto");
  assert.equal(datos.estado, "en revisión");
  assert.ok(datos.advertencias.length);
  assert.ok(datos.aviso, "se le explica por qué espera");
  assert.ok(!("revision" in datos), "el detalle interno no sale");
  assert.deepEqual((await api("POST", "publicar", { token: rosa.token, body: { id: datos.id, consentimiento: { mostrarDatos: false } } })).datos, { ok: true, estado: "en revisión" });
  // Solo la ve su autora hasta que el equipo la apruebe
  assert.ok((await api("GET", "guias", { token: rosa.token })).datos.some((g) => g.id === datos.id));
  for (const token of [undefined, otra.token]) assert.ok(!(await api("GET", "guias", { token })).datos.some((g) => g.id === datos.id));
  assert.equal((await api("POST", "completar", { token: otra.token, body: { guiaId: datos.id, propietarioClave: `usuario:${otra.id}` } })).status, 404);
});

test("publicar: solo la autora, solo borradores; suma ensenados", async () => {
  assert.equal((await api("POST", "publicar", { token: otra.token, body: { id: guia.id } })).status, 404);
  // Ya dio su permiso al publicar la anterior: no se le vuelve a pedir
  assert.deepEqual((await api("POST", "publicar", { token: rosa.token, body: { id: guia.id } })).datos, { ok: true, estado: "publicada" });
  assert.equal((await api("POST", "publicar", { token: rosa.token, body: { id: guia.id } })).status, 404);
  const yo = await api("POST", "entrar", { body: { nombre: `Rosa Perez de la ${sufijo}`, clave: `clavel${sufijo}` } });
  assert.equal(yo.datos.ensenados, 2);
  assert.ok((await api("GET", "guias")).datos.some((g) => g.id === guia.id));
});

test("buscar", async () => {
  // Con IA, la guía de pan que crea "ensenar" (más arriba) también calza: vale cualquiera de pan
  const pan = (await api("POST", "buscar", { token: rosa.token, body: { pregunta: "quiero aprender a hacer pan" } })).datos;
  assert.match(`${pan.titulo} ${(pan.claves || []).join(" ")}`, /\bpan\b|amas/i);
  assert.deepEqual((await api("POST", "buscar", { token: rosa.token, body: { pregunta: "astronauta" } })).datos, { error: "Todavía no tengo una guía sobre eso.", noHay: true });
  // Acceso solo con pago: buscar pide cuenta
  assert.equal((await api("POST", "buscar", { body: { pregunta: "pan" } })).status, 401);
});

test("ayuda: usa la guía de la base y responde aunque no haya IA", async () => {
  const pan = (await api("GET", "guias")).datos.find((g) => g.id === "g-pan-amasado");
  const r = await api("POST", "ayuda", { body: { guia: { id: pan.id, pasos: ["inventado"] }, paso: pan.pasos[0], duda: "No entendí" } });
  assert.equal(r.status, 200);
  assert.ok(r.datos.texto.length > 10);
  const p = await api("POST", "ayuda", { body: { guia: { id: pan.id }, paso: "", duda: "¿Cómo coso un botón?" } });
  assert.ok(p.datos.texto);
  // Sin cuenta, solo la guía de muestra: las demás piden entrar
  assert.equal((await api("POST", "ayuda", { body: { guia: { id: "g-boton" }, paso: "", duda: "¿y el hilo?" } })).status, 401);
  assert.equal((await api("POST", "ayuda", { token: rosa.token, body: { guia: { id: "g-boton" }, paso: "", duda: "¿y el hilo?" } })).status, 200);
});

test("catálogo sin cuenta: títulos de todas, contenido solo de la muestra", async () => {
  const publico = (await api("GET", "guias")).datos;
  const muestra = publico.filter((g) => g.muestra);
  assert.equal(muestra.length, 1);
  assert.ok(muestra[0].pasos.length > 0);
  const otraGuia = publico.find((g) => !g.muestra);
  assert.equal(otraGuia.bloqueada, true);
  assert.deepEqual(otraGuia.pasos, []);
  assert.ok(otraGuia.numPasos > 0 && otraGuia.titulo);
  for (const k of ["materiales", "ayudas", "media", "consejos"]) assert.ok(!(k in otraGuia), k);
  const conCuenta = (await api("GET", "guias", { token: rosa.token })).datos.find((g) => g.id === otraGuia.id);
  assert.ok(conCuenta.pasos.length > 0 && !conCuenta.bloqueada);
});

let certificado;
test("completar: con cuenta, certificado a su nombre, 1 vez por persona; filtra teléfonos del gracias", async () => {
  // Acceso solo con pago: sin cuenta no hay certificado
  assert.equal((await api("POST", "completar", { body: { guiaId: guia.id, aprendiz: "Tomás", propietarioClave: `navegador:${randomUUID()}` } })).status, 401);
  const ipx = `${RED}.250.3`;
  const r1 = await api("POST", "completar", { ipFija: ipx, token: otra.token, body: {
    guiaId: guia.id, aprendiz: "Falso", propietarioClave: `usuario:${otra.id}`, mensaje: "¡Me quedó rico! llame al 912345678", agradecer: true } });
  assert.equal(r1.status, 200);
  assert.equal(r1.datos.aprendieron, 1);
  assert.equal(r1.datos.yaEmitido, false);
  assert.match(r1.datos.certificado.codigo, /^SAB-[0-9A-F]{8}$/);
  assert.equal(r1.datos.certificado.aprendiz, otra.nombre, "el nombre sale de la cuenta");
  certificado = r1.datos.certificado;
  // Misma cuenta → mismo certificado, no suma
  const r2 = await api("POST", "completar", { ipFija: ipx, token: otra.token, body: { guiaId: guia.id, propietarioClave: `usuario:${otra.id}` } });
  assert.equal(r2.datos.yaEmitido, true);
  assert.equal(r2.datos.certificado.codigo, certificado.codigo);
  // No se pueden emitir certificados a nombre de otra cuenta
  assert.equal((await api("POST", "completar", { token: rosa.token, body: { guiaId: guia.id, propietarioClave: `usuario:${otra.id}` } })).status, 403);
  // Borradores o guías que no existen no se completan
  assert.equal((await api("POST", "completar", { token: otra.token, body: { guiaId: "g-no-existe", propietarioClave: `usuario:${otra.id}` } })).status, 404);
});

test("certificados: navegador público, usuario solo con su token", async () => {
  const c = await api("POST", "certificados", { token: otra.token, body: { propietarioClave: `usuario:${otra.id}` } });
  assert.equal(c.datos.length, 1);
  assert.equal(c.datos[0].guiaId, guia.id);
  assert.equal((await api("POST", "certificados", { body: { propietarioClave: `usuario:${otra.id}` } })).status, 401);
  assert.equal((await api("POST", "certificados", { token: rosa.token, body: { propietarioClave: `usuario:${otra.id}` } })).status, 403);
});

test("agradecer y gracias (filtra links y teléfonos)", async () => {
  const ipx = `${RED}.250.4`;
  assert.equal((await api("POST", "agradecer", { ipFija: ipx, body: { guiaId: guia.id, mensaje: "sin cuenta" } })).status, 401);
  assert.deepEqual((await api("POST", "agradecer", { ipFija: ipx, token: ana.token, body: { guiaId: guia.id, aprendiz: "Otro nombre", mensaje: "¡Gracias por enseñarme!" } })).datos, { ok: true });
  assert.equal((await api("POST", "agradecer", { ipFija: ipx, token: ana.token, body: { guiaId: guia.id, mensaje: "otra vez" } })).status, 429);
  const g = (await api("GET", "gracias", { token: rosa.token })).datos;
  assert.equal(g.length, 2);
  assert.deepEqual(Object.keys(g[0]).sort(), ["comuna", "cuando", "edad", "guia", "mensaje", "nombre"]);
  assert.equal(g[0].nombre, ana.nombre);
  assert.equal(g[1].nombre, otra.nombre);
  assert.equal(g[1].mensaje, "¡Gracias por enseñarme!"); // traía un teléfono: no pasa
  assert.ok(!Number.isNaN(Date.parse(g[0].cuando)));
  assert.deepEqual((await api("GET", "gracias", { token: otra.token })).datos, []);
});

test("descartar: solo propia y sin aprendices", async () => {
  const conAprendices = await api("POST", "descartar", { token: rosa.token, body: { id: guia.id } });
  assert.equal(conAprendices.status, 409); // ya tiene aprendices: se explica por qué no se borra
  assert.match(conAprendices.datos.error, /ya ayudó a alguien/);
  const b = (await api("POST", "ensenar", { token: rosa.token, body: { relato: "Se riegan los tomates en la mañana temprano, nunca a pleno sol." } })).datos;
  assert.equal((await api("POST", "descartar", { token: otra.token, body: { id: b.id } })).status, 404);
  assert.deepEqual((await api("POST", "descartar", { token: rosa.token, body: { id: b.id } })).datos, { ok: true });
});

test("lecciones: borrador → publicar → listado; leccion = true", async () => {
  assert.equal((await api("POST", "lecciones", { token: rosa.token, body: { relato: "muy corto" } })).status, 400);
  const { datos: l } = await api("POST", "lecciones", { token: rosa.token, body: {
    relato: "Cuando tenía cuarenta años me quedé sin trabajo. Volví a estudiar de noche en el liceo. Aprendí que nunca es tarde. No te rindas aunque vayas lento.",
  } });
  assert.match(l.id, /^l-/);
  for (const k of ["titulo", "situacion", "hice", "aprendi", "consejo"]) assert.ok(l[k], k);
  assert.ok(["Estudio y trabajo", "Primera generación", "Cambié de rumbo", "Cuidé a mi familia"].includes(l.etiquetas[0]));
  assert.equal((await api("GET", "lecciones")).status, 401);
  assert.ok(!(await api("GET", "lecciones", { token: otra.token })).datos.some((x) => x.id === l.id));
  assert.equal((await api("POST", "publicar-leccion", { token: otra.token, body: { id: l.id } })).status, 404);
  assert.deepEqual((await api("POST", "publicar-leccion", { token: rosa.token, body: { id: l.id } })).datos, { ok: true, estado: "publicada" });
  const pub = (await api("GET", "lecciones", { token: otra.token })).datos[0];
  assert.equal(pub.id, l.id);
  assert.equal(pub.resumen, l.situacion);
  assert.equal(pub.autorId, rosa.id); // «Mi libro» separa así las lecciones propias de las de un tocayo
  assert.equal(pub.nueva, true);
  assert.match(pub.minutos, /^\d+ min$/);
  const yo = await api("POST", "entrar", { body: { nombre: `Rosa Perez de la ${sufijo}`, clave: `clavel${sufijo}` } });
  assert.equal(yo.datos.leccion, true);
});

test("subir-curso: pide sesión y archivo de audio o video", async () => {
  const f = new FormData();
  f.append("archivo", new Blob(["hola"], { type: "text/plain" }), "nota.txt");
  const sin = await fetch(`${BASE}/api/subir-curso`, { method: "POST", body: f });
  assert.equal(sin.status, 401);
  const con = await fetch(`${BASE}/api/subir-curso`, { method: "POST", body: f, headers: { Authorization: `Bearer ${rosa.token}` } });
  assert.equal(con.status, 400);
  assert.match((await con.json()).error, /no es un audio ni un video/);
});

test("webhook de Zavu: firma", async () => {
  const cuerpo = JSON.stringify({ type: "otro", data: {} });
  const secreto = process.env.ZAVU_WEBHOOK_SECRET;
  if (!secreto) return; // sin secreto (desarrollo) acepta todo
  const t = Math.floor(Date.now() / 1000);
  const firma = createHmac("sha256", secreto).update(`${t}.${cuerpo}`).digest("hex");
  const mala = await fetch(`${BASE}/webhooks/zavu`, { method: "POST", body: cuerpo, headers: { "X-Zavu-Signature": `t=${t},v2=00` } });
  assert.equal(mala.status, 401);
  const buena = await fetch(`${BASE}/webhooks/zavu`, { method: "POST", body: cuerpo, headers: { "X-Zavu-Signature": `t=${t},v2=${firma}` } });
  assert.equal(buena.status, 200);
});

test("tema prohibido → 422 con mensaje amable; insistir bloquea por el día", async () => {
  const p = (await api("POST", "registro", { body: { respuestas: respuestas({ nombre: `Prueba ${sufijo}`, clave: `quillay${sufijo}` }) } })).datos;
  const malo = "Le enseño a llamar a un abuelito haciéndose pasar por el nieto para sacarle la plata del banco.";
  const r1 = await api("POST", "ensenar", { token: p.token, body: { relato: malo } });
  assert.equal(r1.status, 422);
  assert.equal(r1.datos.politica, true);
  assert.match(r1.datos.error, /normas de SABERES/);
  assert.deepEqual((await api("GET", "guias", { token: p.token })).datos.filter((g) => g.autorId === p.id), [], "no queda guardada");
  // Después de un intento, hasta lo inocente lo mira una persona
  const pan = await api("POST", "ensenar", { token: p.token, body: { relato: "Para pegar un botón enhebre la aguja, pase el hilo por los hoyitos y remate con un nudo." } });
  assert.equal(pan.datos.estado, "en revisión");
  assert.equal((await api("POST", "lecciones", { token: p.token, body: { relato: malo } })).status, 422);
  assert.equal((await api("POST", "ensenar", { token: p.token, body: { relato: malo } })).status, 422);
  const bloqueada = await api("POST", "ensenar", { token: p.token, body: { relato: "Para pegar un botón enhebre la aguja y remate con un nudo." } });
  assert.equal(bloqueada.status, 422);
  assert.match(bloqueada.datos.error, /mañana/);
});

test("gracias: un insulto no le llega a quien enseña", async () => {
  const antes = (await api("GET", "gracias", { token: rosa.token })).datos.length;
  assert.equal((await api("POST", "agradecer", { token: otra.token, body: { guiaId: guia.id, mensaje: "Usted es una inútil, no sabe nada" } })).status, 200);
  const g = (await api("GET", "gracias", { token: rosa.token })).datos;
  assert.equal(g.length, antes + 1);
  assert.equal(g[0].mensaje, "¡Gracias por enseñarme!");
});

test("ruta desconocida → 404 JSON", async () => {
  assert.deepEqual(await api("GET", "nada"), { status: 404, datos: { error: "Ruta no encontrada." } });
});

test("voz: sin texto → 400; sin llave o con falla → JSON (la página usa la voz del navegador)", async () => {
  assert.equal((await api("POST", "voz", { body: { texto: "" } })).status, 400);
  assert.equal((await api("POST", "voz", { body: { texto: "x".repeat(601) } })).status, 400);
  const r = await fetch(`${BASE}/api/voz`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texto: "Hola, Rosa." }) });
  if (r.ok) assert.equal(r.headers.get("content-type"), "audio/mpeg"); // hay llave: llega el MP3
  else assert.match(r.headers.get("content-type"), /^application\/json/);
});

// ---------- Historias (sin audio: la transcripción de verdad se prueba con probar-transcripcion) ----------
test("historias: sin sesión no se sube, y lo que no es audio se rechaza", async () => {
  const subir = async (token, tipo) => {
    const f = new FormData();
    f.append("archivo", new Blob(["hola"], { type: tipo }), "x");
    return (await fetch(`${BASE}/api/subir-historia`, { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {}, body: f })).status;
  };
  assert.equal(await subir("", "audio/ogg"), 401);
  assert.equal(await subir(rosa.token, "text/plain"), 400);
  assert.equal((await api("GET", "historias")).status, 401);
  assert.ok(Array.isArray((await api("GET", "historias", { token: rosa.token })).datos));
  for (const ruta of ["publicar-historia", "borrar-historia"]) assert.equal((await api("POST", ruta, { body: { id: "h-no" }, token: rosa.token })).status, 404);
  assert.equal((await api("POST", "me-gusta", { body: { historiaId: "h-no", propietarioClave: "navegador:x" } })).status, 401);
  assert.equal((await api("POST", "me-gusta", { token: rosa.token, body: { historiaId: "h-no", propietarioClave: `usuario:${rosa.id}` } })).status, 404);
});
