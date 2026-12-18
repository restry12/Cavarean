// SABERES · Registro y entrada (sin IA)
import { tipoNombre } from "../../../supabase/functions/api/ia.js";
import { filas, una } from "../db.js";
import { ofrecerTraspaso } from "../zavu.js";
import {
  aUsted, anotarFallo, claveCorrecta, crearSesion, falla, hashClave, ipDe, limitar, norm, revisarFallos, telefonoLimpio, textoCorto,
} from "../util.js";

const NO_ENCONTRE = "No encontré una cuenta con ese nombre y esa palabra clave.";

// Lo que ve el navegador: nunca la palabra clave ni su hash
export async function aUsuario(u, extra = {}) {
  const leccion = await una(
    "select exists (select 1 from public.lecciones where autor_id = $1 and estado = 'publicada') as si", [u.id]);
  return {
    id: u.id, nombre: u.nombre, comuna: u.comuna, edad: u.edad, oficio: u.oficio, sueno: u.sueno,
    intereses: u.intereses, saberes: u.saberes, telefono: u.telefono, ensenados: u.ensenados,
    leccion: !!leccion?.si, ...extra,
  };
}

// Una palabra, minúsculas, sin tildes ni puntuación ("Es CLAVEL." → "clavel")
const palabraClave = (c) => norm(c).split(" ").filter(Boolean).pop() || "";
const palabrasDe = (c) => [...new Set(norm(c).split(" ").filter(Boolean))].slice(0, 8);

// Personas con ese nombre (completo o solo el primero) que tienen palabra clave
async function candidatos(nombre) {
  const n = norm(nombre);
  if (!n) return [];
  return filas(
    `select * from public.usuarios
     where clave_hash <> '' and (nombre_busqueda = $1 or split_part(nombre_busqueda, ' ', 1) = $2)
     order by creado_en desc limit 20`, [n, n.split(" ")[0]]);
}

async function buscarCuenta(nombre, clave) {
  const palabras = palabrasDe(clave);
  if (!palabras.length) return null;
  for (const u of await candidatos(nombre)) {
    for (const p of palabras) if (await claveCorrecta(p, u.clave_hash)) return u;
  }
  return null;
}

// Límites. En un centro todos comparten el mismo WiFi (la misma IP): el límite por IP es amplio
// y el estricto va por nombre, para que nadie pueda adivinar la palabra clave de otra persona.
const POR_IP_REGISTRO = { max: 60, minutos: 60 };
const POR_IP_ENTRAR = { max: 100, minutos: 10 };
// Por nombre cuentan solo los fallos (y las palabras repetidas al registrarse): así varias
// "María" de un mismo centro pueden entrar sin bloquearse entre ellas.
const POR_NOMBRE = { max: 20, minutos: 10 };
// Primer nombre: "Rosa" y "Rosa Muñoz" comparten el límite (al entrar basta el primer nombre)
const claveNombre = (nombre) => `nombre:${norm(nombre).split(" ")[0]}`;

// Nombre, comuna, oficio, sueño y lo que enseña: solo letras (con tildes y ñ), espacios y signos simples.
// La página ya lo filtra, pero el backend no confía en lo que llega.
const soloLetras = (t) => String(t ?? "").replace(/[^\p{L}\s.,'-]/gu, "").replace(/\s{2,}/g, " ").trim();

export async function registro(req, res) {
  const r = req.body?.respuestas || {};
  const nombre = tipoNombre(textoCorto(soloLetras(r.nombre), 80));
  if (!nombre || nombre.replace(/[^\p{L}]/gu, "").length < 2) {
    throw Object.assign(falla(400, "Me faltó su nombre. Dígalo con letras, por favor."), { campo: "nombre" });
  }
  const clave = palabraClave(soloLetras(r.clave));
  if (!clave) throw Object.assign(falla(400, "Me faltó su palabra clave."), { campo: "clave" });
  // Revisar si la palabra está usada también es probar una palabra clave: si ya estaba, cuenta como fallo
  await revisarFallos(claveNombre(nombre), POR_NOMBRE);
  // Si otra persona con el mismo nombre ya usa esa palabra, no se podría saber quién entra
  // (campo: "clave" le permite a la página volver a preguntar solo la palabra clave)
  if (await buscarCuenta(nombre, clave)) {
    await anotarFallo(claveNombre(nombre));
    throw Object.assign(falla(400, "Esa palabra clave ya la usa otra persona con su nombre. Diga otra palabra, por favor."), { campo: "clave" });
  }
  // El límite por IP cuenta solo las cuentas creadas, no las palabras repetidas
  await limitar(`registro:${ipDe(req)}`, POR_IP_REGISTRO);
  const ensenar = textoCorto(soloLetras(r.ensenar), 120);
  const aprender = textoCorto(soloLetras(r.aprender), 120);
  const u = await una(
    `insert into public.usuarios (nombre, nombre_busqueda, comuna, oficio, sueno, intereses, saberes, clave_hash, telefono)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning *`,
    [nombre, norm(nombre), tipoNombre(textoCorto(soloLetras(r.comuna), 60)), textoCorto(soloLetras(r.oficio), 120), textoCorto(soloLetras(r.sueno), 160),
      aprender ? [aprender] : [], ensenar ? [ensenar] : [], await hashClave(clave), telefonoLimpio(r.telefono)]);

  // Lo que mandó por WhatsApp sin cuenta: se le pregunta por WhatsApp si lo pasa a esta cuenta
  ofrecerTraspaso(u).catch((e) => console.warn("[zavu] no se ofreció el traspaso:", e.message));

  // Mismo texto que mock.js: la pantalla de perfil lo lee y pregunta si está bien
  const bienvenida = [
    `Así quedó su perfil: ${u.nombre}${u.comuna ? ", de " + u.comuna : ""}.`,
    u.oficio && `Se dedicó a ${aUsted(u.oficio.toLowerCase())}`,
    u.sueno ? `${u.oficio ? "y" : "Usted"} soñaba con ${aUsted(u.sueno.toLowerCase())}.` : (u.oficio ? "." : ""),
    ensenar && `Puede enseñar ${aUsted(ensenar)}.`,
    "¿Está todo bien?",
  ].filter(Boolean).join(" ").replace(" .", ".");

  res.json(await aUsuario(u, { token: await crearSesion(u.id), bienvenida }));
}

export async function entrar(req, res) {
  await limitar(`entrar:${ipDe(req)}`, POR_IP_ENTRAR);
  const { nombre, clave } = req.body || {};
  await revisarFallos(claveNombre(textoCorto(nombre, 80)), POR_NOMBRE);
  const u = await buscarCuenta(textoCorto(nombre, 80), textoCorto(clave, 120));
  if (!u) {
    await anotarFallo(claveNombre(textoCorto(nombre, 80)));
    throw falla(404, NO_ENCONTRE);
  }
  res.json(await aUsuario(u, { token: await crearSesion(u.id) }));
}
