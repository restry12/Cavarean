// Datos personales y seguridad de punta a punta, contra un backend corriendo con ACCESO_LIBRE=1 y su misma base:
//   BASE=http://localhost:8787 PRUEBA_DATABASE_URL=<la base local del backend> node --test test/privacidad.test.js
// Lo que promete public/privacidad.html se comprueba aquí.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import pg from "pg";
import { SIN_ENTREGAR, TABLAS_ENTREGADAS } from "../src/rutas/datos.js";
import { hashToken } from "../src/util.js";

const BASE = (process.env.BASE || "http://localhost:8787").replace(/\/+$/, "");
const BD = process.env.PRUEBA_DATABASE_URL;
const prueba = (nombre, fn) => test(nombre, { skip: !BD && "falta PRUEBA_DATABASE_URL (la base local del backend)" }, fn);
const pool = BD && new pg.Pool({ connectionString: BD });
const sql = async (t, v) => (await pool.query(t, v)).rows;
after(() => pool?.end());

let ip = 0;
const RED = `10.${Math.floor(Math.random() * 250)}`;
async function api(metodo, ruta, { body, token, admin, desde } = {}) {
  const headers = { "X-Forwarded-For": desde || `${RED}.${Math.floor(++ip / 250)}.${ip % 250}` };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  if (admin) headers.Authorization = `Admin ${admin}`;
  const r = await fetch(`${BASE}/api/${ruta}`, { method: metodo, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, datos: await r.json(), cabeceras: r.headers };
}
const letras = (n) => String(n).replace(/\d/g, (d) => "abcdefghij"[d]);
const sufijo = letras(String(Date.now()).slice(-6));
let n = 0;
async function persona(respuestas = {}) {
  const i = letras(++n);
  const clave = `aromo${i}${sufijo}`, nombre = `Elba${i}${sufijo} Soto`;
  const { status, datos } = await api("POST", "registro", { body: { respuestas: { nombre, clave, telefono: "ninguno", comuna: "Ñuñoa", ...respuestas } } });
  assert.equal(status, 200, JSON.stringify(datos));
  return { ...datos, clave };
}
const id = (p) => `${p}-${randomUUID().slice(0, 12)}`;
async function guiaDe(u, extra = {}) {
  const g = { id: id("g"), estado: "publicada", aprendieron: 0, telefono: "", autor_id: u?.id ?? null, media: { tipo: "audio", url: `/media/${randomUUID()}.mp3` }, ...extra };
  await sql(`insert into public.guias (id, autor_id, autor, edad, comuna, titulo, pasos, estado, aprendieron, telefono, media, relato, transcripcion, resumen_voz)
    values ($1, $2, $3, 71, 'Ñuñoa', 'Pan amasado', '{Amase}', $4, $5, $6, $7, 'mi relato secreto', 'mi relato secreto', $8)`,
  [g.id, g.autor_id, u?.nombre || "WhatsApp", g.estado, g.aprendieron, g.telefono, g.media, `Esta es la guía de ${u?.nombre}`]);
  return g;
}

// ---------- Palabra clave ----------
prueba("palabra clave: no se aceptan las cortas ni las fáciles de adivinar", async () => {
  for (const clave of ["sol", "Clavel", "luna", "Ñuñoa", "aaaaaa", "Zoila"]) {
    const r = await api("POST", "registro", { body: { respuestas: { nombre: "Zoila Rivas", comuna: "Ñuñoa", telefono: "ninguno", clave } } });
    assert.equal(r.status, 400, clave);
    assert.equal(r.datos.campo, "clave", clave);
  }
  const u = await persona();
  assert.equal((await api("POST", "cambiar-clave", { token: u.token, body: { clave: "girasol" } })).status, 400);
});

prueba("palabra clave: cada palabra dicha cuenta como un intento y hay tope", async () => {
  const u = await persona();
  const desde = "10.251.0.9", nombre = u.nombre;
  let veces = 0, r;
  do { r = await api("POST", "entrar", { desde, body: { nombre, clave: `perro${letras(veces)} gato${letras(veces)} mesa${letras(veces)} silla${letras(veces)} ${u.clave}` } }); veces++; } while (r.status === 404 && veces < 40);
  assert.equal(r.status, 429, "la quinta palabra no se prueba, y al final se bloquea");
  assert.ok(veces <= 6, `con 4 palabras por frase se llega antes al tope (fueron ${veces} frases)`);
  const [l] = await sql("select max(guardar_hasta) - now() > interval '20 hours' as largo from public.limites");
  assert.equal(l.largo, true, "el intento se recuerda un día entero");
});

prueba("palabra clave: muchos intentos a la vez no se saltan el tope, y acertar no gasta intentos", async () => {
  const u = await persona();
  const probar = (clave) => api("POST", "entrar", { body: { nombre: u.nombre, clave } });
  for (let i = 0; i < 25; i++) assert.equal((await probar(u.clave)).status, 200, `acierto ${i + 1}`);
  const r = await Promise.all(Array.from({ length: 60 }, (_, i) => probar(`mala${letras(i)}${sufijo}`)));
  assert.equal(r.filter((x) => x.status === 404).length, 20, "solo se prueban 20 palabras");
  assert.equal(r.filter((x) => x.status === 429).length, 40);
});

prueba("palabra clave: creando cuentas o cambiando la propia tampoco se adivina la de otra persona", async () => {
  const u = await persona(), desde = "10.252.0.9", nombre = `${u.nombre.split(" ")[0]} Rivas`;
  // Una conexión que ya creó todas las cuentas que puede
  await sql("insert into public.limites (clave, guardar_hasta) select $1, now() + interval '1 hour' from generate_series(1, 60)", [hashToken(`registro:${desde}`)]);
  const probar = (clave) => api("POST", "registro", { desde, body: { respuestas: { nombre, clave, telefono: "ninguno" } } });
  for (let i = 0; i < 20; i++) assert.equal((await probar(`mala${letras(i)}${sufijo}`)).status, 429);
  assert.equal((await probar(u.clave)).status, 429, "después de 20 palabras ya no dice si es la de otra persona");

  // Una cuenta creada también descarta una palabra: hay tope por conexión y primer nombre, y no afecta a otros nombres
  const crear = (quien, i) => api("POST", "registro", { desde: "10.252.0.10", body: { respuestas: { nombre: `${quien}${sufijo} Vera Lagos`, clave: `propia${letras(i)}${sufijo}`, telefono: "ninguno" } } });
  for (let i = 0; i < 20; i++) assert.equal((await crear("Olga", i)).status, 200);
  assert.equal((await crear("Olga", 20)).status, 429);
  assert.equal((await crear("Irma", 20)).status, 200);

  const [a, b] = [await persona(), await persona()];
  await sql("update public.usuarios set nombre = $2, nombre_busqueda = $3 where id = any($1)", [[a.id, b.id], `${a.nombre.split(" ")[0]} Vera`, `${a.nombre.split(" ")[0].toLowerCase()} vera`]);
  for (let i = 0; i < 20; i++) assert.equal((await api("POST", "cambiar-clave", { token: (i < 10 ? a : b).token, body: { clave: `otra${letras(i)}${sufijo}` } })).status, 200);
  const c = await persona();
  await sql("update public.usuarios set nombre = $2 where id = $1", [c.id, `${a.nombre.split(" ")[0]} Soto`]);
  assert.equal((await api("POST", "cambiar-clave", { token: c.token, body: { clave: `otra${letras(3)}${sufijo}z` } })).status, 429, "20 cambios entre varias cuentas con ese nombre");
});

prueba("buscar: la edad y la comuna de quien enseña, solo si lo permite", async () => {
  const autora = await persona(), otra = await persona();
  const g = await guiaDe(autora);
  await sql("update public.guias set titulo = $2 where id = $1", [g.id, `Volantín ${sufijo}`]);
  const buscar = async () => (await api("POST", "buscar", { token: otra.token, body: { pregunta: sufijo } })).datos;
  let r = await buscar();
  assert.deepEqual([r.id, r.edad, r.comuna], [g.id, null, ""]);
  assert.ok(!("mostrar_datos" in r) && !("telefono" in r));
  await sql("update public.usuarios set mostrar_datos = true where id = $1", [autora.id]);
  r = await buscar();
  assert.deepEqual([r.edad, r.comuna], [71, "Ñuñoa"]);
});

prueba("palabra clave: cambiarla cierra las demás sesiones, y una fácil se avisa al entrar", async () => {
  const u = await persona();
  const otra = await api("POST", "entrar", { body: { nombre: u.nombre, clave: u.clave } });
  assert.equal(otra.status, 200);
  assert.ok(!otra.datos.claveDebil);
  assert.equal((await api("POST", "cambiar-clave", { token: u.token, body: { clave: `boldo${sufijo}` } })).status, 200);
  assert.equal((await api("GET", "cuenta", { token: otra.datos.token })).status, 401, "el otro aparato queda afuera");
  assert.equal((await api("GET", "cuenta", { token: u.token })).status, 200);
  const { hashClave } = await import("../src/util.js");
  await sql("update public.usuarios set clave_hash = $2 where id = $1", [u.id, await hashClave("clavel")]);
  const debil = await api("POST", "entrar", { body: { nombre: u.nombre, clave: "clavel" } });
  assert.equal(debil.datos.claveDebil, true);
});

prueba("sesión: aunque se use todos los días, no dura más de 180 días", async () => {
  const u = await persona();
  await sql("update public.sesiones set creado_en = now() - interval '179 days', ultimo_uso = now() where usuario_id = $1", [u.id]);
  assert.equal((await api("GET", "cuenta", { token: u.token })).status, 200);
  await sql("update public.sesiones set creado_en = now() - interval '181 days', ultimo_uso = now() where usuario_id = $1", [u.id]);
  assert.equal((await api("GET", "cuenta", { token: u.token })).status, 401);
});

// ---------- Permiso y qué ven los demás ----------
prueba("permiso: también se pide para historias y lecciones, y queda qué texto aceptó", async () => {
  const u = await persona();
  const h = id("h"), l = id("l");
  await sql("insert into public.historias (id, autor_id, autor, edad, comuna, titulo, texto, media_url, estado) values ($1, $2, 'Elba', 71, 'Ñuñoa', 'Mi barrio', 'texto', '/media/x.mp3', 'borrador')", [h, u.id]);
  await sql("insert into public.lecciones (id, autor_id, autor, edad, comuna, titulo, situacion, estado) values ($1, $2, 'Elba', 71, 'Ñuñoa', 'Volver a empezar', 'x', 'borrador')", [l, u.id]);
  for (const [ruta, x] of [["publicar-historia", h], ["publicar-leccion", l]]) {
    const r = await api("POST", ruta, { token: u.token, body: { id: x } });
    assert.equal(r.status, 409, ruta);
    assert.equal(r.datos.pedirConsentimiento, true);
  }
  assert.equal((await api("POST", "publicar-leccion", { token: u.token, body: { id: l, consentimiento: { mostrarDatos: false } } })).status, 200);
  const [c] = await sql("select consentimiento_en, consentimiento_version, mostrar_datos from public.usuarios where id = $1", [u.id]);
  assert.ok(c.consentimiento_en && c.consentimiento_version);
  assert.equal(c.mostrar_datos, false);
  await sql("update public.lecciones set estado = 'publicada', publicada_en = now() where id = $1", [l]);
  await sql("update public.historias set estado = 'publicada', publicada_en = now() where id = $1", [h]);
  const otra = await persona();
  const ver = async () => [
    (await api("GET", "lecciones", { token: otra.token })).datos.find((x) => x.titulo === "Volver a empezar" && x.autor === "Elba"),
    (await api("GET", "historias", { token: otra.token })).datos.find((x) => x.id === h)];
  for (const x of await ver()) { assert.ok(!x.edad); assert.ok(!x.comuna, "sin permiso no se ve la comuna"); }
  await sql("update public.usuarios set mostrar_datos = true where id = $1", [u.id]);
  for (const x of await ver()) { assert.equal(x.edad, 71); assert.equal(x.comuna, "Ñuñoa"); }
});

prueba("gracias: la edad y la comuna de quien agradece, solo si lo permite", async () => {
  const autora = await persona(), fan = await persona();
  await sql("update public.usuarios set edad = 66 where id = $1", [fan.id]);
  const g = await guiaDe(autora);
  assert.equal((await api("POST", "agradecer", { token: fan.token, body: { guiaId: g.id, mensaje: "Muchas gracias" } })).status, 200);
  const leer = async () => (await api("GET", "gracias", { token: autora.token })).datos[0];
  assert.deepEqual([(await leer()).edad, (await leer()).comuna], [null, ""]);
  await sql("update public.usuarios set mostrar_datos = true where id = $1", [fan.id]);
  assert.deepEqual([(await leer()).edad, (await leer()).comuna], [66, "Ñuñoa"]);
  await api("POST", "borrar-cuenta", { token: fan.token, body: { confirmo: true } });
  const queda = await leer();
  assert.equal(queda.nombre, "Una persona de SABERES");
  assert.deepEqual([queda.edad, queda.comuna], [null, ""]);
});

// ---------- Copia de los datos ----------
prueba("mis-datos: todo lo de la persona, nada de otras y ningún secreto", async () => {
  const u = await persona({ telefono: "9 8765 4321" }), otra = await persona();
  const g = await guiaDe(u), ajena = await guiaDe(otra);
  await sql("insert into public.bienestar (usuario_id, falta_compania, dejado_de_lado, lejos) values ($1, 1, 2, 3)", [u.id]);
  assert.equal((await api("GET", "mis-datos")).status, 401);
  const { status, datos } = await api("GET", "mis-datos", { token: u.token });
  assert.equal(status, 200);
  const texto = JSON.stringify(datos);
  assert.equal(datos.perfil.telefono, "+56987654321");
  assert.equal(datos.guias.length, 1);
  assert.equal(datos.guias[0].relato, "mi relato secreto");
  assert.equal(datos.bienestar.length, 1);
  assert.equal(datos.sesiones.length, 1);
  assert.ok(texto.includes(g.id) && !texto.includes(ajena.id));
  const [s] = await sql("select token_hash from public.sesiones where usuario_id = $1", [u.id]);
  const [c] = await sql("select clave_hash from public.usuarios where id = $1", [u.id]);
  for (const secreto of [s.token_hash, c.clave_hash, u.token, "tbk_user", "token_hash", "clave_hash"]) assert.ok(!texto.includes(secreto), secreto);
});

prueba("mis-datos: ninguna tabla con datos de personas queda fuera", async () => {
  const tablas = (await sql("select table_name from information_schema.columns where table_schema = 'public' and column_name = 'usuario_id' order by 1")).map((x) => x.table_name);
  assert.deepEqual(tablas.filter((t) => !TABLAS_ENTREGADAS.includes(t) && !SIN_ENTREGAR.includes(t)), []);
});

// ---------- Borrar la cuenta ----------
prueba("borrar la cuenta: no queda su nombre, su voz, su relato ni su teléfono en ninguna tabla", async () => {
  const u = await persona();
  const tel = `+5697${String(Date.now()).slice(-7)}`;
  await sql("update public.usuarios set telefono = $2, telefono_verificado = true where id = $1", [u.id, tel]);
  const usada = await guiaDe(u, { aprendieron: 1 }), sinUso = await guiaDe(u), suelta = await guiaDe(null, { telefono: tel });
  const alumna = await persona();
  await sql("insert into public.certificados (guia_id, usuario_id, propietario_clave, aprendiz, curso_titulo, autor) values ($1, $2, 'usuario:' || $2, 'Alumna', 'Pan', $3)", [usada.id, alumna.id, u.nombre]);
  await sql("insert into public.zavu_pendientes (telefono, titulo, autor) values ($1, 'algo', $2)", [tel, u.nombre]);
  for (const nivel of ["prohibido", "persona en riesgo"]) await sql("insert into public.alarmas (nivel, categoria, motivo, donde, contenido, usuario_id, telefono) values ($1, 'x', 'x', 'guía', 'x', $2, $3)", [nivel, u.id, tel]);
  assert.equal((await api("POST", "borrar-cuenta", { token: u.token, body: { confirmo: true, guias: "borrar" } })).status, 200);

  const [g] = await sql("select * from public.guias where id = $1", [usada.id]);
  assert.equal(g.autor, "Una persona de SABERES");
  assert.deepEqual([g.autor_id, g.media, g.relato, g.transcripcion, g.telefono, g.resumen_voz], [null, null, null, null, "", ""]);
  assert.equal((await sql("select 1 from public.guias where id = any($1)", [[sinUso.id, suelta.id]])).length, 0);
  assert.equal((await sql("select autor from public.certificados where guia_id = $1", [usada.id]))[0].autor, "Una persona de SABERES");
  // En ninguna tabla queda su nombre, su teléfono ni su id (la auditoría y los límites no los llevan)
  const tablas = (await sql("select tablename from pg_tables where schemaname = 'public'")).map((t) => t.tablename);
  for (const t of tablas) for (const dato of [u.nombre, tel, u.id]) {
    const [{ hay }] = await sql(`select count(*)::int as hay from public.${t} x where strpos(to_jsonb(x)::text, $1) > 0`, [dato]);
    assert.equal(hay, 0, `en ${t} queda ${dato === tel ? "el teléfono" : dato === u.id ? "el id" : "el nombre"}`);
  }
});

prueba("borrar la cuenta: los ingresos siguen cuadrando, sin nada que diga de quién eran", async () => {
  const u = await persona(), monto = 1000 + Math.floor(Math.random() * 9_000_000);
  await sql("insert into public.pagos (usuario_id, monto, periodo_desde, periodo_hasta, creado_en) values ($1, $2, now() - interval '40 days', now() - interval '10 days', now() - interval '40 days')", [u.id, monto]);
  await sql("insert into public.movimientos_cuenta (usuario_id, tipo) values ($1, 'tarjeta_quitada')", [u.id]);
  await sql("update public.usuarios set estado_acceso = 'activo', acceso_hasta = now() + interval '5 days' where id = $1", [u.id]);
  const borradas = async () => (await sql("select count(*)::int as n from public.movimientos_cuenta where tipo = 'cuenta_borrada' and plan = 'Persona'"))[0].n;
  const antes = await borradas();
  assert.equal((await api("POST", "borrar-cuenta", { token: u.token, body: { confirmo: true, guias: "borrar" } })).status, 200);
  assert.equal(await borradas(), antes + 1);
  const r = await sql("select usuario_id, now() - creado_en > interval '39 days' as vieja from public.movimientos_cuenta where tipo = 'pago_de_cuenta_borrada' and monto = $1", [monto]);
  assert.deepEqual(r, [{ usuario_id: null, vieja: true }]);
});

// ---------- Limpieza ----------
prueba("limpieza: los límites largos siguen, y un borrador de guía viejo se va con su audio en la lista por borrar", async () => {
  await sql("insert into public.limites (clave, creado_en, guardar_hasta) values ('prueba-largo', now() - interval '3 hours', now() + interval '21 hours'), ('prueba-corto', now() - interval '3 hours', now() - interval '1 hour')");
  await sql("select public.limpiar_saberes()");
  assert.deepEqual((await sql("select clave from public.limites where clave like 'prueba-%'")).map((x) => x.clave), ["prueba-largo"]);
  const { limpiarGuias } = await import("../src/borrado.js");
  const { pool: suyo } = await import("../src/db.js");
  const g = await guiaDe(null, { estado: "borrador" });
  await sql("update public.guias set creado_en = now() - interval '25 hours' where id = $1", [g.id]);
  await limpiarGuias();
  await suyo.end();
  assert.equal((await sql("select 1 from public.guias where id = $1", [g.id])).length, 0);
  assert.equal((await sql("select 1 from public.media_por_borrar where url = $1", [g.media.url])).length, 1);
});

// ---------- Panel del equipo ----------
prueba("auditoría: queda quién hizo qué, y no se puede cambiar ni borrar", async () => {
  const admin = process.env.ADMIN_CLAVE;
  const u = await persona(), g = await guiaDe(u);
  assert.equal((await api("POST", "admin-accion", { admin, body: { accion: "ocultar", tipo: "guia", id: g.id } })).status, 200);
  const [a] = await sql("select * from public.auditoria where objeto = $1", [g.id]);
  assert.deepEqual([a.quien, a.accion, a.detalle], ["equipo", "ocultar", "guia"]);
  await assert.rejects(sql("update public.auditoria set quien = 'otra' where id = $1", [a.id]), /no se modifica/);
  await assert.rejects(sql("delete from public.auditoria where id = $1", [a.id]), /no se modifica/);
});

prueba("base: toda tabla tiene seguridad por filas y nadie anónimo puede leerla", async () => {
  assert.deepEqual(await sql("select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity"), []);
});

test("cabeceras: la API no se puede abrir como página ni bajar a http", async () => {
  const { cabeceras } = await api("GET", "guias");
  assert.match(cabeceras.get("strict-transport-security"), /max-age=31536000/);
  assert.match(cabeceras.get("content-security-policy"), /default-src 'none'/);
  assert.equal(cabeceras.get("x-powered-by"), null);
});
