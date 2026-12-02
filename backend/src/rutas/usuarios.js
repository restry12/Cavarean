// SABERES · Registro y entrada (sin IA)
import { tipoNombre } from "../../../supabase/functions/api/ia.js";
import { filas, una } from "../db.js";
import {
  claveCorrecta, crearSesion, falla, hashClave, ipDe, limitar, norm, telefonoLimpio, textoCorto,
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

export async function registro(req, res) {
  await limitar(`registro:${ipDe(req)}`, { max: 5, minutos: 60 });
  const r = req.body?.respuestas || {};
  const nombre = tipoNombre(textoCorto(r.nombre, 80));
  if (!nombre) throw falla(400, "Me faltó su nombre.");
  const clave = palabraClave(r.clave);
  if (!clave) throw falla(400, "Me faltó su palabra clave.");
  // Si otra persona con el mismo nombre ya usa esa palabra, no se podría saber quién entra
  // (campo: "clave" le permite a la página volver a preguntar solo la palabra clave)
  if (await buscarCuenta(nombre, clave)) {
    throw Object.assign(falla(400, "Esa palabra clave ya la usa otra persona con su nombre. Vuelva al inicio y elija otra palabra, por favor."), { campo: "clave" });
  }
  const ensenar = textoCorto(r.ensenar, 120);
  const aprender = textoCorto(r.aprender, 120);
  const u = await una(
    `insert into public.usuarios (nombre, nombre_busqueda, comuna, oficio, sueno, intereses, saberes, clave_hash, telefono)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning *`,
    [nombre, norm(nombre), tipoNombre(textoCorto(r.comuna, 60)), textoCorto(r.oficio, 120), textoCorto(r.sueno, 160),
      aprender ? [aprender] : [], ensenar ? [ensenar] : [], await hashClave(clave), telefonoLimpio(r.telefono)]);

  // Mismo texto que mock.js: la pantalla de perfil lo lee y pregunta si está bien
  const bienvenida = [
    `Así quedó su perfil: ${u.nombre}${u.comuna ? ", de " + u.comuna : ""}.`,
    u.oficio && `Se dedicó a ${u.oficio.toLowerCase()}`,
    u.sueno ? `${u.oficio ? "y" : "Usted"} soñaba con ${u.sueno.toLowerCase()}.` : (u.oficio ? "." : ""),
    ensenar && `Puede enseñar ${ensenar}.`,
    "¿Está todo bien?",
  ].filter(Boolean).join(" ").replace(" .", ".");

  res.json(await aUsuario(u, { token: await crearSesion(u.id), bienvenida }));
}

export async function entrar(req, res) {
  await limitar(`entrar:${ipDe(req)}`, { max: 10, minutos: 10 });
  const { nombre, clave } = req.body || {};
  const u = await buscarCuenta(textoCorto(nombre, 80), textoCorto(clave, 120));
  if (!u) throw falla(404, NO_ENCONTRE);
  res.json(await aUsuario(u, { token: await crearSesion(u.id) }));
}
