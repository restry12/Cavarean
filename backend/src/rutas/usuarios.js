// SABERES · Registro y entrada (sin IA)
import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { CONDICIONES_VIGENTES, DIAS_PRUEBA, GRATIS, GUIAS_PRUEBA, PRECIO_MENSUAL, RESUMEN_GRATIS, accesoActivo, datosDeAcceso, enGratis, fechaDePrueba, leerPase, pagoActivo, sinAcceso } from "../acceso.js";
import { filas, q, transaccion, una } from "../db.js";
import {
  aUsted, anotarFallo, celularChileno, claveCorrecta, crearSesion, falla, hashClave, hashToken, ipDe, limitar, norm, primerNombre,
  reservarIntentos, revisarFallos, telefonoLimpio, textoCorto,
} from "../util.js";
import { anotarPorBorrar, borrarPendientes } from "../borrado.js";
import { borrarCuidados } from "../cuidado.js";
import { adivinable } from "../palabras.js";
import { comunaOficial, nombrePropio, textoLimpio } from "../ortografia.js";
import { datosDeTarjeta, quitarTarjeta, tarjetaDe } from "../tarjeta.js";
import { avisarCuidado, avisarTraspaso, mandarCodigo, numeroEntradas, ofrecerTraspaso, pasarSueltas, puedeMandarCodigos } from "../zavu.js";
import { anotarBorrada, anotarConvenio } from "../movimientos.js";

const NO_ENCONTRE = "No encontré una cuenta con ese nombre y esa palabra clave.";

// Lo que ve el navegador: nunca la palabra clave ni su hash
export async function aUsuario(u, extra = {}) {
  const leccion = await una(
    "select exists (select 1 from public.lecciones where autor_id = $1 and estado = 'publicada') as si", [u.id]);
  return {
    id: u.id, nombre: u.nombre, comuna: u.comuna, edad: u.edad, oficio: u.oficio, sueno: u.sueno,
    intereses: u.intereses, saberes: u.saberes, telefono: u.telefono, ensenados: u.ensenados,
    leccion: !!leccion?.si, telefonoVerificado: !!u.telefono_verificado, mostrarDatos: !!u.mostrar_datos,
    consentimiento: !!u.consentimiento_en, medicion: u.medicion !== false,
    condiciones: u.condiciones_version || null,
    ...datosDeAcceso(u), ...extra,
  };
}

// ---------- Condiciones de uso ----------
// La persona marcó «Leí y acepto»: se anota qué versión y cuándo (sirve aunque su acceso no esté activo)
export async function aceptarCondiciones(req, res) {
  if (!req.usuario) throw falla(401, "Su sesión se cerró. Por favor, entre de nuevo.");
  if (req.body?.version !== CONDICIONES_VIGENTES) {
    throw Object.assign(falla(400, "Las condiciones cambiaron. Recargue la página y léalas de nuevo."), { datos: { vigente: CONDICIONES_VIGENTES } });
  }
  await una("update public.usuarios set condiciones_version = $2, condiciones_en = now(), condiciones_por = 'pagina' where id = $1", [req.usuario.id, CONDICIONES_VIGENTES]);
  res.json({ ok: true, condiciones: CONDICIONES_VIGENTES });
}

// «Este aparato lo usan otras personas»: la sesión se cierra sola tras 30 minutos sin uso
const opcionesSesion = (req) => ({ compartida: req.body?.compartido === true || req.usuario?.sesion_compartida === true }); // quien ya venía en un aparato compartido, sigue así;

// Entra solo con el acceso pagado al día. Si no, 403 { sinPago } (la página explica cómo activarla)
export async function entregarSesion(req, res, u, extra = {}) {
  if (!accesoActivo(u)) throw sinAcceso(u);
  res.json(await aUsuario(u, { token: await crearSesion(u.id, undefined, opcionesSesion(req)), ...extra }));
}

// Una palabra, minúsculas, sin tildes ni puntuación ("Es CLAVEL." → "clavel")
const palabraClave = (c) => norm(c).split(" ").filter(Boolean).pop() || "";
// Al entrar por voz la palabra viene dentro de una frase («mi palabra clave es clavel»): se quita el relleno y se
// prueban a lo más 4. Cada una cuenta como un intento: si no, una sola frase probaría muchas palabras a la vez.
const RELLENO = new Set(["mi", "la", "el", "una", "un", "es", "era", "de", "con", "y", "que", "sea", "sera", "elijo", "quiero", "palabra", "clave", "creo", "bueno", "ya"]);
export function palabrasDe(c) {
  const todas = [...new Set(norm(c).split(" ").filter(Boolean))];
  const utiles = todas.filter((p) => !RELLENO.has(p));
  return (utiles.length ? utiles : todas).slice(0, 4);
}
const LARGO_CLAVE = 4;
// null si sirve; si no, qué decirle a la persona
function claveMala(clave, { nombre, comuna }) {
  if (clave.length < LARGO_CLAVE) return `La palabra clave debe tener al menos ${LARGO_CLAVE} letras.`;
  if (adivinable(clave, { nombre, comuna })) return "Esa palabra es fácil de adivinar para otra persona. Elija una más suya, que nadie se imagine.";
  return null;
}

// ---------- Personas con el mismo primer nombre ----------
// Cada palabra clave se revisa con scrypt, lento a propósito: con 50 «María» no se pueden probar todas cada vez.
// Reglas: quien dice su nombre tal como se registró siempre entra, sean cuantas sean; las demás se prueban solo
// si son pocas. Si son muchas, a la persona se le piden también sus apellidos.
const MAX_PARECIDAS = 8;
// Con nombre y dos apellidos ya no se pide más
const nombreCorto = (nombre) => norm(nombre).split(" ").length < 3;

// Con su palabra clave y el mismo primer nombre, de la más nueva a la más antigua.
// Una cuenta con su WhatsApp verificado entra solo con WhatsApp: su palabra clave ya no abre nada.
const tocayas = (nombre) => filas(
  `select * from public.usuarios
   where clave_hash <> '' and not telefono_verificado and split_part(nombre_busqueda, ' ', 1) = $1
   order by creado_en desc`, [norm(nombre).split(" ")[0]]);

// «rosa» cabe en «rosa munoz»: la misma persona puede decir su nombre de las dos formas
const cabeEn = (corto, largo) => corto.split(" ").every((p) => largo.split(" ").includes(p));

// De 0 a 1, según los pares de letras en común: «gonzales» se parece mucho a «gonzalez»
const pares = (t) => new Set(Array.from(t.slice(1), (letra, i) => t[i] + letra));
function parecido(a, b) {
  const x = pares(a), y = pares(b);
  return (2 * [...x].filter((p) => y.has(p)).length) / (x.size + y.size || 1);
}

// Devuelve { u } con la cuenta, o { u: null }. sinProbar: eran demasiadas y no se probó ninguna palabra.
// Solo el nombre exacto abre directo: si no, dos personas pueden calzar con lo dicho y tener la misma palabra,
// así que se entra solo cuando abre una sola cuenta.
async function buscarCuenta(nombre, clave) {
  const n = norm(nombre);
  const palabras = palabrasDe(clave);
  if (!n || !palabras.length) return { u: null };
  const abre = async (u) => {
    for (const p of palabras) if (await claveCorrecta(p, u.clave_hash)) return true;
    return false;
  };
  const todas = await tocayas(n);

  const lasQueAbren = async (cuentas) => {
    const abiertas = [];
    for (const u of cuentas) if (await abre(u)) abiertas.push(u);
    return abiertas;
  };

  for (const u of todas.filter((x) => x.nombre_busqueda === n)) if (await abre(u)) return { u };

  // Las que se registraron con menos («Rosa», y dijo «Rosa Muñoz»)
  const dichas = todas.filter((u) => cabeEn(u.nombre_busqueda, n));
  const conMenos = await lasQueAbren(dichas.filter((u) => u.nombre_busqueda !== n));
  if (conMenos.length) return { u: conMenos.length === 1 ? conMenos[0] : null };

  // Las que se registraron con más («Rosa Muñoz», y dijo «Rosa»). Si no se pueden probar todas, no se prueba ninguna
  const otras = todas.filter((u) => !dichas.includes(u));
  const conMas = otras.filter((u) => cabeEn(n, u.nombre_busqueda));
  if (conMas.length > MAX_PARECIDAS) return { u: null, sinProbar: !dichas.length };
  // Y las de otro apellido, por si se escuchó o se escribió distinto. Si no caben todas, solo las de apellido parecido
  const apellidos = (nombreCompleto) => nombreCompleto.split(" ").slice(1).join(" ");
  const parecidas = otras.filter((u) => !conMas.includes(u))
    .map((u) => ({ u, p: parecido(apellidos(u.nombre_busqueda), apellidos(n)) }))
    .filter(({ p }) => otras.length <= MAX_PARECIDAS || p >= 0.5)
    .sort((a, b) => b.p - a.p).map(({ u }) => u);
  const abiertas = await lasQueAbren([...conMas, ...parecidas].slice(0, MAX_PARECIDAS));
  return { u: abiertas.length === 1 ? abiertas[0] : null };
}

// ¿Ya hay tantas personas que se podrían llamar así que no la reconoceríamos al entrar?
const faltanApellidos = (nombre, otras) =>
  nombreCorto(nombre) && otras.filter((u) => cabeEn(norm(nombre), u.nombre_busqueda)).length >= MAX_PARECIDAS;

// Dos personas que podrían decir el mismo nombre no pueden tener la misma palabra. Si las tocayas son muchas,
// se compara solo con las que calzan («Rosa Muñoz» y «Rosa Soto» sí pueden repetirla): buscarCuenta no elige entre dos
async function palabraOcupada(nombre, clave, otras) {
  const n = norm(nombre);
  const confundibles = otras.length <= MAX_PARECIDAS ? otras
    : otras.filter((u) => cabeEn(n, u.nombre_busqueda) || cabeEn(u.nombre_busqueda, n));
  for (const u of confundibles) if (await claveCorrecta(clave, u.clave_hash)) return true;
  return false;
}

// Límites. En un centro todos comparten el mismo WiFi (la misma IP): el límite por IP es amplio
// y el estricto va por nombre, para que nadie pueda adivinar la palabra clave de otra persona.
const POR_IP_REGISTRO = { max: 60, minutos: 60 };
// Crear una cuenta también dice que nadie con ese nombre usa la palabra: desde una conexión, pocas con el mismo primer nombre
const POR_IP_Y_NOMBRE_REGISTRO = { max: 20, minutos: 24 * 60 };
const POR_IP_ENTRAR = { max: 100, minutos: 10 };
// Por nombre cuentan solo los fallos (y las palabras repetidas al registrarse): así varias
// "María" de un mismo centro pueden entrar sin bloquearse entre ellas.
const POR_NOMBRE = { max: 20, minutos: 10 };
// Y en dos horas (lo que guarda la tabla de límites), para que probar palabras de a poco tampoco sirva
const POR_NOMBRE_LARGO = { max: 40, minutos: 120 };
// Primer nombre: "Rosa" y "Rosa Muñoz" comparten el límite (al entrar basta el primer nombre)
// Desde una misma conexión, además, 60 palabras por nombre en un día
const POR_NOMBRE_DIA = { max: 60, minutos: 24 * 60 };
// Se anotan antes de probar (reservarIntentos): devuelve cómo quitarlos si acierta
const reservar = (req, nombre, veces = 1) => reservarIntentos([
  { clave: claveNombre(nombre), veces, ventanas: [POR_NOMBRE, POR_NOMBRE_LARGO] },
  { clave: `${claveNombre(nombre)}:${ipDe(req)}`, veces, ventanas: [POR_NOMBRE_DIA] },
]);
const claveNombre = (nombre) => `nombre:${norm(nombre).split(" ")[0]}`;

// Nombre, comuna, oficio, sueño y lo que enseña: solo letras (con tildes y ñ), espacios y signos simples.
// La página ya lo filtra, pero el backend no confía en lo que llega.
const soloLetras = (t) => String(t ?? "").replace(/[^\p{L}\s.,'-]/gu, "").replace(/\s{2,}/g, " ").trim();

function nombreLimpio(x) {
  const nombre = nombrePropio(textoCorto(soloLetras(x), 80));
  if (!nombre || nombre.replace(/[^\p{L}]/gu, "").length < 2) {
    throw Object.assign(falla(400, "Me faltó su nombre. Dígalo con letras, por favor."), { campo: "nombre" });
  }
  return nombre;
}

export async function registro(req, res) {
  const r = req.body?.respuestas || {};
  const nombre = nombreLimpio(r.nombre);
  const clave = palabraClave(soloLetras(r.clave));
  if (!clave) throw Object.assign(falla(400, "Me faltó su palabra clave."), { campo: "clave" });
  const mala = claveMala(clave, { nombre, comuna: r.comuna });
  if (mala) throw Object.assign(falla(400, mala), { campo: "clave" });
  // Revisar si la palabra está usada también es probar una palabra clave: si ya estaba, cuenta como fallo
  const noEraIntento = await reservar(req, nombre);
  // Si otra persona con el mismo nombre ya usa esa palabra, no se podría saber quién entra
  // (campo: "clave" le permite a la página volver a preguntar solo la palabra clave)
  const otras = await tocayas(nombre);
  if (faltanApellidos(nombre, otras)) {
    const cuales = norm(nombre).includes(" ") ? "sus dos apellidos" : "su apellido";
    await noEraIntento();   // no se probó ninguna palabra
    throw Object.assign(falla(400, `Para reconocerle cuando entre, dígame su nombre con ${cuales}, por favor.`), { campo: "nombre" });
  }
  if (await palabraOcupada(nombre, clave, otras)) {
    throw Object.assign(falla(400, "Esa palabra clave ya la usa otra persona con su nombre. Diga otra palabra, por favor."), { campo: "clave" });
  }
  // El límite por IP cuenta solo las cuentas creadas, no las palabras repetidas. Va antes de devolver el intento:
  // quien ya lo pasó también gasta intentos, o podría probar palabras de otra persona sin tope
  await limitar(`registro:${ipDe(req)}:${claveNombre(nombre)}`, POR_IP_Y_NOMBRE_REGISTRO);
  await limitar(`registro:${ipDe(req)}`, POR_IP_REGISTRO);
  await noEraIntento();
  const ensenar = textoLimpio(textoCorto(soloLetras(r.ensenar), 120));
  const aprender = textoLimpio(textoCorto(soloLetras(r.aprender), 120));
  // Su prueba gratis (salvo que desde esta conexión ya se crearon varias cuentas)
  const prueba = await fechaDePrueba(ipDe(req));
  const u = await una(
    `insert into public.usuarios (nombre, nombre_busqueda, comuna, oficio, sueno, intereses, saberes, clave_hash, telefono, prueba_hasta)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning *`,
    [nombre, norm(nombre), comunaOficial(textoCorto(soloLetras(r.comuna), 60)), textoLimpio(textoCorto(soloLetras(r.oficio), 120)), textoLimpio(textoCorto(soloLetras(r.sueno), 160)),
      aprender ? [aprender] : [], ensenar ? [ensenar] : [], await hashClave(clave), telefonoLimpio(r.telefono), prueba]);

  // Lo que mandó por WhatsApp sin cuenta: se le pregunta por WhatsApp si lo pasa a esta cuenta
  ofrecerTraspaso(u).catch((e) => console.warn("[zavu] no se ofreció el traspaso:", e.message));

  // Mismo texto que mock.js: la pantalla de perfil lo lee y pregunta si está bien
  const bienvenida = [
    `Así quedó su perfil: ${u.nombre}${u.comuna ? ", de " + u.comuna : ""}.`,
    u.oficio && `Se dedicó a ${aUsted(u.oficio.toLowerCase())}`,
    u.sueno ? `${u.oficio ? "y" : "Usted"} soñaba con ${aUsted(u.sueno.toLowerCase())}.` : (u.oficio ? "." : ""),
    ensenar && `Puede enseñar ${aUsted(ensenar.charAt(0).toLowerCase() + ensenar.slice(1))}.`,
    "¿Está todo bien?",
  ].filter(Boolean).join(" ").replace(" .", ".");

  // Sin pago, la cuenta queda creada («pendiente») y la página explica cómo activarla
  if (!accesoActivo(u)) throw Object.assign(sinAcceso(u), { datos: { ...sinAcceso(u).datos, cuentaCreada: true } });
  await entregarSesion(req, res, u, { bienvenida });
}

export async function entrar(req, res) {
  await limitar(`entrar:${ipDe(req)}`, POR_IP_ENTRAR);
  const nombre = textoCorto(req.body?.nombre, 80), clave = textoCorto(req.body?.clave, 120);
  const acerto = await reservar(req, nombre, Math.max(1, palabrasDe(clave).length));
  const { u, sinProbar } = await buscarCuenta(nombre, clave);
  if (!u) {
    // Si no se probó ninguna palabra, nadie adivinó nada: contarlo bloquearía a todas las personas de ese nombre
    if (sinProbar) await acerto();
    // La ayuda depende solo de lo que dijo la persona: no cuenta si ese nombre existe ni cuántas lo tienen
    throw falla(404, nombreCorto(nombre) ? `${NO_ENCONTRE} Pruebe con su nombre y sus apellidos.` : NO_ENCONTRE);
  }
  await acerto();
  // Las cuentas de antes pueden tener una palabra fácil de adivinar: entran igual, y la página les propone cambiarla
  const debil = palabrasDe(clave).some((p) => claveMala(p, u));
  await entregarSesion(req, res, u, debil ? { claveDebil: true } : {});
}

// ---------- Entrar con WhatsApp: celular → código por WhatsApp → adentro ----------
// Si es la primera vez, después del código se pregunta solo el nombre; lo demás se completa en Mi perfil.
// /pedir-codigo no mira si hay cuenta: la respuesta es la misma para cualquier número.
const CODIGO = { minutos: 10, intentos: 5, esperaSegundos: 45 };
// Un centro comparte el WiFi: el límite por IP es amplio. Por número cuentan solo los códigos mandados
// (cada uno es un WhatsApp que se paga)
const POR_IP_CODIGO = { max: 60, minutos: 60 };
const POR_TELEFONO_CODIGO = { max: 5, minutos: 60, mensaje: "Ya le mandé varios códigos. Espere un rato y vuelva a pedir uno." };
const POR_IP_VERIFICAR = { max: 100, minutos: 10 };
// Tiempo para decir su nombre después de un código correcto
const MINUTOS_PARA_EL_NOMBRE = 15;

const hashCodigo = (telefono, codigo) => hashToken(`${telefono}:${codigo}`);
const mismoHash = (a, b) => timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
const legible = (t) => t.replace(/^\+56(9)(\d{4})(\d{4})$/, "+56 $1 $2 $3");
const sinWhatsapp = (mensaje) => Object.assign(falla(503, mensaje), { datos: { sinWhatsapp: true } });
const codigoMalo = (mensaje, datos) => Object.assign(falla(400, mensaje), { campo: "codigo", datos });

export async function pedirCodigo(req, res) {
  const telefono = celularChileno(req.body?.telefono);
  if (!telefono) {
    throw Object.assign(falla(400, "Ese número no me sirve. Escríbalo con el 9 adelante, por ejemplo: 9 1234 5678."), { campo: "telefono" });
  }
  if (!puedeMandarCodigos()) throw sinWhatsapp("Ahora no puedo mandar códigos por WhatsApp. Entre con su nombre y su palabra clave.");
  await limitar(`codigo:${ipDe(req)}`, POR_IP_CODIGO);
  await revisarFallos(`codigo:${telefono}`, POR_TELEFONO_CODIGO);
  const codigo = String(randomInt(0, 1e6)).padStart(6, "0");
  // Uno nuevo reemplaza al anterior, pero no antes de 45 s (si no, cada toque manda otro WhatsApp)
  const nuevo = await una(
    `insert into public.codigos_whatsapp (telefono, codigo_hash, vence_en) values ($1, $2, now() + make_interval(mins => $3))
     on conflict (telefono) do update set codigo_hash = excluded.codigo_hash, intentos = 0, creado_en = now(), vence_en = excluded.vence_en
       where public.codigos_whatsapp.creado_en < now() - make_interval(secs => $4)
     returning 1 as ok`, [telefono, hashCodigo(telefono, codigo), CODIGO.minutos, CODIGO.esperaSegundos]);
  if (!nuevo) throw falla(429, "Ya le mandé un código. Espere un momento antes de pedir otro.");
  await anotarFallo(`codigo:${telefono}`);
  if (!(await mandarCodigo(telefono, codigo))) {
    // Que pueda pedir otro al tiro
    await q("delete from public.codigos_whatsapp where telefono = $1 and codigo_hash = $2", [telefono, hashCodigo(telefono, codigo)]);
    throw sinWhatsapp("No pude mandarle el código por WhatsApp. Pruebe de nuevo en un rato, o entre con su nombre y su palabra clave.");
  }
  res.json({ ok: true, telefono: legible(telefono), minutos: CODIGO.minutos, espera: CODIGO.esperaSegundos });
}

// La primera vez con WhatsApp, si ya tenía cuenta con palabra clave y ese número, es esa misma cuenta.
// Se pide además el nombre: un número dicho al registrarse puede tener un dígito mal.
const cuentaSinVerificar = async (c, telefono, nombre) => (await c.query(
  `select * from public.usuarios where telefono = $1 and not telefono_verificado
     and (nombre_busqueda = $2 or split_part(nombre_busqueda, ' ', 1) = $3)
   order by creado_en limit 1`, [telefono, norm(nombre), norm(nombre).split(" ")[0]])).rows[0];

// La cuenta del número que ya se probó (con el código o con el mensaje), dentro de la transacción `c`.
// Sin cuenta y sin nombre: { necesitaNombre: true }. Si no: { u, nueva, sueltas }
// Al crear la cuenta se guardan también la comuna y lo que sabe enseñar (las mismas preguntas que sin WhatsApp)
// darPrueba(): la fecha de su prueba gratis; se pide solo si de verdad se crea una cuenta
async function cuentaDelNumero(c, telefono, nombreDicho, extra = {}, darPrueba = async () => null) {
  let u = (await c.query("select * from public.usuarios where telefono = $1 and telefono_verificado", [telefono])).rows[0];
  let nueva = false;
  if (!u) {
    if (!nombreDicho) return { necesitaNombre: true };
    const nombre = nombreLimpio(nombreDicho);
    const antigua = await cuentaSinVerificar(c, telefono, nombre);
    u = antigua
      ? (await c.query("update public.usuarios set telefono_verificado = true where id = $1 returning *", [antigua.id])).rows[0]
      : (await c.query(
        `insert into public.usuarios (nombre, nombre_busqueda, telefono, telefono_verificado, comuna, saberes, prueba_hasta)
         values ($1, $2, $3, true, $4, $5, $6) returning *`,
        [nombre, norm(nombre), telefono, comunaOficial(textoCorto(soloLetras(extra.comuna), 60)),
          textoLimpio(textoCorto(soloLetras(extra.ensenar), 120)) ? [textoLimpio(textoCorto(soloLetras(extra.ensenar), 120))] : [], await darPrueba()])).rows[0];
    nueva = !antigua;
  }
  // El número es suyo: lo que mandó por WhatsApp sin cuenta pasa a esta cuenta
  const sueltas = await pasarSueltas(c, telefono, u.id);
  if (sueltas.guias) u = (await c.query("select * from public.usuarios where id = $1", [u.id])).rows[0];
  return { u, nueva, sueltas };
}

// Lo que recibe la página al entrar con WhatsApp (igual con el código o con el mensaje)
async function datosDeEntrada(telefono, { u, nueva, sueltas }, token) {
  avisarTraspaso(telefono, u.nombre, sueltas);
  const extra = { token };
  if (sueltas.guias || sueltas.historias) extra.traspasadas = sueltas;
  if (nueva) {
    extra.nueva = true;
    extra.bienvenida = `¡Listo, ${primerNombre(u.nombre)}! Ya tiene su cuenta en SABERES.${enGratis(u) ? ` ${RESUMEN_GRATIS}.` : u.prueba_hasta ? ` Tiene ${DIAS_PRUEBA} días o ${GUIAS_PRUEBA} guías gratis para probar, lo que pase primero.` : ""}`;
  }
  return aUsuario(u, extra);
}

export async function verificarCodigo(req, res) {
  await limitar(`verificar:${ipDe(req)}`, POR_IP_VERIFICAR);
  const telefono = celularChileno(req.body?.telefono);
  if (!telefono) throw Object.assign(falla(400, "Me faltó su número de WhatsApp."), { campo: "telefono" });
  const codigo = String(req.body?.codigo ?? "").replace(/\D/g, "");
  if (codigo.length !== 6) throw codigoMalo("El código tiene 6 números. Mírelo en su WhatsApp y escríbalo otra vez.");

  // El código se revisa con la fila bloqueada: dos intentos a la vez no se saltan el límite ni crean dos cuentas
  const r = await transaccion(async (c) => {
    const fila = (await c.query("select * from public.codigos_whatsapp where telefono = $1 and vence_en > now() for update", [telefono])).rows[0];
    if (!fila || fila.intentos >= CODIGO.intentos) return { vencido: true };
    if (!mismoHash(fila.codigo_hash, hashCodigo(telefono, codigo))) {
      await c.query("update public.codigos_whatsapp set intentos = intentos + 1 where telefono = $1", [telefono]);
      return { equivocado: true, quedan: CODIGO.intentos - fila.intentos - 1 };
    }
    const cuenta = await cuentaDelNumero(c, telefono, req.body?.nombre, req.body || {}, () => fechaDePrueba(ipDe(req)));
    if (cuenta.necesitaNombre) {
      // El código sigue sirviendo, para volver con el nombre
      await c.query(
        "update public.codigos_whatsapp set vence_en = greatest(vence_en, now() + make_interval(mins => $2)) where telefono = $1",
        [telefono, MINUTOS_PARA_EL_NOMBRE]);
      return cuenta;
    }
    await c.query("delete from public.codigos_whatsapp where telefono = $1", [telefono]);
    return cuenta;
  });

  if (r.vencido) throw codigoMalo("Ese código ya no sirve. Pídame uno nuevo.", { vencido: true });
  if (r.equivocado) {
    if (!r.quedan) throw codigoMalo("Ese código no es. Ya no sirve: pídame uno nuevo.", { vencido: true });
    throw codigoMalo("Ese código no es el que le mandé. Mírelo en su WhatsApp y escríbalo otra vez.");
  }
  if (r.necesitaNombre) return res.json({ necesitaNombre: true });
  if (!accesoActivo(r.u)) throw Object.assign(sinAcceso(r.u), { datos: { ...sinAcceso(r.u).datos, cuentaCreada: r.nueva } });
  res.json(await datosDeEntrada(telefono, r, await crearSesion(r.u.id, undefined, opcionesSesion(req))));
}

// ---------- Entrar mandando un mensaje: la página abre WhatsApp con el mensaje listo, la persona toca Enviar ----------
// El webhook de Zavu (zavu.js) ve los 6 números del mensaje y anota desde qué número llegó; la página
// pregunta con /estado-entrada hasta que llegue. El id es un secreto que tiene solo ese navegador (se guarda su hash).
// Mientras no llega el mensaje no se sabe ningún número: nada dice si hay una cuenta.
const ENTRADA = { minutos: 10 };
const POR_IP_ENTRADA = { max: 120, minutos: 60 };
// La página pregunta cada 3 s; en un centro muchas personas comparten la IP
const POR_IP_ESTADO = { max: 600, minutos: 10 };
const entradaVencida = () => Object.assign(
  falla(400, "Esa entrada ya no sirve. Toque otra vez «Entrar con WhatsApp»."), { datos: { vencida: true } });

export async function pedirEntrada(req, res) {
  const numero = numeroEntradas();
  if (!numero) {
    // `codigos` le dice a la página si vale la pena ofrecer el código o si conviene ir directo a la palabra clave
    const e = sinWhatsapp("Ahora no puedo recibir mensajes por WhatsApp. Pídame un código, o entre con su nombre y su palabra clave.");
    e.datos.codigos = puedeMandarCodigos();
    throw e;
  }
  await limitar(`entrada:${ipDe(req)}`, POR_IP_ENTRADA);
  const id = randomBytes(16).toString("base64url");
  // La clave no puede ser la de otra entrada vigente: si sale repetida, se prueba otra
  for (let i = 0; i < 5; i++) {
    const clave = String(randomInt(100000, 1e6));
    const fila = await una(
      `insert into public.entradas_whatsapp (id_hash, clave, vence_en) values ($1, $2, now() + make_interval(mins => $3))
       on conflict (clave) do update set id_hash = excluded.id_hash, estado = 'pendiente', telefono = null, sesion_hash = null,
         creado_en = now(), vence_en = excluded.vence_en
         where public.entradas_whatsapp.vence_en < now()
       returning vence_en`, [hashToken(id), clave, ENTRADA.minutos]);
    if (fila) return res.json({ id, clave, numero, vence: fila.vence_en });
  }
  throw falla(503, "No pude preparar su entrada. Pruebe de nuevo en un momento.");
}

export async function estadoEntrada(req, res) {
  await limitar(`estado:${ipDe(req)}`, POR_IP_ESTADO);
  const id = String(req.body?.id ?? "");
  if (!/^[\w-]{22}$/.test(id)) throw entradaVencida();
  // Con la fila bloqueada: dos preguntas a la vez no entregan dos sesiones ni crean dos cuentas
  const r = await transaccion(async (c) => {
    const e = (await c.query(
      "select * from public.entradas_whatsapp where id_hash = $1 and vence_en > now() for update", [hashToken(id)])).rows[0];
    if (!e || e.estado === "usada" || e.estado === "anulada") return { vencida: true };
    if (e.estado === "pendiente") return { pendiente: true };
    const cuenta = await cuentaDelNumero(c, e.telefono, req.body?.nombre, req.body || {}, () => fechaDePrueba(ipDe(req)));
    if (cuenta.necesitaNombre) {
      await c.query(
        "update public.entradas_whatsapp set vence_en = greatest(vence_en, now() + make_interval(mins => $2)) where id_hash = $1",
        [e.id_hash, MINUTOS_PARA_EL_NOMBRE]);
      return cuenta;
    }
    // Sin pago no hay sesión: la entrada se cierra y la página explica cómo activar la cuenta
    if (!accesoActivo(cuenta.u)) {
      await c.query("update public.entradas_whatsapp set estado = 'usada' where id_hash = $1", [e.id_hash]);
      return { sinPago: true, ...cuenta };
    }
    // Se anota la sesión: si la persona responde NO por WhatsApp, se cierra
    const token = await crearSesion(cuenta.u.id, c, opcionesSesion(req));
    await c.query("update public.entradas_whatsapp set estado = 'usada', sesion_hash = $2 where id_hash = $1", [e.id_hash, hashToken(token)]);
    return { ...cuenta, telefono: e.telefono, token };
  });
  if (r.vencida) throw entradaVencida();
  if (r.pendiente) return res.json({ estado: "pendiente" });
  if (r.necesitaNombre) return res.json({ necesitaNombre: true });
  if (r.sinPago) throw Object.assign(sinAcceso(r.u), { datos: { ...sinAcceso(r.u).datos, cuentaCreada: r.nueva } });
  res.json(await datosDeEntrada(r.telefono, r, r.token));
}

// ---------- Código de una municipalidad, centro o club: la organización paga la cuenta ----------
// El link saberesdetodos.cl/?codigo=LAREINA trae el código; la página pregunta de quién es para saludar.
// Usarlo activa la cuenta hasta el fin del convenio y gasta un cupo (una sola vez por cuenta).
const POR_IP_CODIGO_ORG = { max: 60, minutos: 10 };
const codigoLimpio = (c) => String(c ?? "").toUpperCase().normalize("NFD").replace(/[^A-Z0-9]/g, "").slice(0, 20);
const codigoOrgMalo = (mensaje) => Object.assign(falla(400, mensaje), { campo: "codigo" });

/** null si el código no sirve hoy; si sirve, { organizacion, hasta } */
const codigoVigente = (c) => una(
  `select codigo, organizacion, acceso_hasta as hasta from public.codigos_acceso
   where codigo = $1 and activo and acceso_hasta > now() and usados < cupos`, [codigoLimpio(c)]);

export async function infoCodigo(req, res) {
  await limitar(`codigo-org:${ipDe(req)}`, POR_IP_CODIGO_ORG);
  const c = await codigoVigente(req.body?.codigo);
  if (!c) throw falla(404, "Ese código no está vigente.");
  res.json({ codigo: c.codigo, organizacion: c.organizacion, hasta: c.hasta });
}

export async function activarCodigo(req, res) {
  await limitar(`codigo-org:${ipDe(req)}`, POR_IP_CODIGO_ORG);
  // Con el pase (cuenta sin acceso) o con su sesión (por ejemplo, durante la prueba gratis)
  const id = leerPase(req.body?.pase) || req.usuario?.id;
  if (!id) throw Object.assign(falla(400, "Pasó mucho rato. Entre de nuevo y escriba el código otra vez."), { datos: { paseVencido: true } });
  const codigo = codigoLimpio(req.body?.codigo);
  if (!codigo) throw codigoOrgMalo("Me faltó el código. Está en la invitación de su municipalidad, centro o club.");
  const r = await transaccion(async (c) => {
    const org = (await c.query("select * from public.codigos_acceso where codigo = $1 for update", [codigo])).rows[0];
    if (!org || !org.activo) return { error: "Ese código no existe. Revíselo en su invitación y escríbalo otra vez." };
    if (new Date(org.acceso_hasta) <= new Date()) return { error: `El convenio de ${org.organizacion} con SABERES ya terminó. Pregúnteles si lo van a renovar.` };
    const u = (await c.query("select * from public.usuarios where id = $1 for update", [id])).rows[0];
    if (!u) return { error: "No encontré su cuenta. Entre de nuevo, por favor." };
    if (u.estado_acceso === "bloqueado") return { u };
    // Ya usó este mismo código antes (por ejemplo, el convenio se renovó): no gasta otro cupo
    const yaLoUso = u.codigo_acceso === codigo;
    if (!yaLoUso && org.usados >= org.cupos) return { error: `Los cupos de ${org.organizacion} ya se ocuparon. Pregúnteles si pueden sumar más.` };
    if (!yaLoUso) {
      await c.query("update public.codigos_acceso set usados = usados + 1 where codigo = $1", [codigo]);
      await anotarConvenio(id, codigo, c);
    }
    const activa = (await c.query(
      `update public.usuarios set estado_acceso = 'activo', codigo_acceso = $2,
         acceso_hasta = greatest(coalesce(acceso_hasta, now()), $3)
       where id = $1 returning *`, [id, codigo, org.acceso_hasta])).rows[0];
    return { u: activa, organizacion: org.organizacion };
  });
  if (r.error) throw codigoOrgMalo(r.error);
  await entregarSesion(req, res, r.u, {
    bienvenida: `¡Listo, ${primerNombre(r.u.nombre)}! ${r.organizacion} paga su cuenta. Ya puede aprender y enseñar en SABERES.`,
    organizacion: r.organizacion,
  });
}

// ---------- POST /api/salir: cierra la sesión EN EL SERVIDOR (el token deja de servir al tiro) ----------
// todas: true cierra también las sesiones de la cuenta en otros aparatos
export async function salir(req, res) {
  if (req.tokenHash) {
    if (req.body?.todas === true && req.usuario) await q("delete from public.sesiones where usuario_id = $1", [req.usuario.id]);
    else await q("delete from public.sesiones where token_hash = $1", [req.tokenHash]);
  }
  res.json({ ok: true });
}

// ---------- GET /api/cuenta: los datos de la cuenta, frescos (acceso, perfil) ----------
export async function cuenta(req, res) {
  res.json(await aUsuario(req.usuario));
}

// ---------- GET /api/mi-plan: su plan, hasta cuándo y sus pagos (pantalla «Mi plan») ----------
// Sin sesión válida no se llega aquí; con la prueba terminada tampoco (403 → «active su cuenta»).
export async function miPlan(req, res) {
  const u = req.usuario;
  const org = u.codigo_acceso
    ? await una("select organizacion, acceso_hasta from public.codigos_acceso where codigo = $1", [u.codigo_acceso])
    : null;
  const pagos = await filas(
    `select creado_en, monto, medio, periodo_desde, periodo_hasta from public.pagos
     where usuario_id = $1 order by creado_en desc limit 24`, [u.id]);
  const tarjeta = datosDeTarjeta(await tarjetaDe(u.id), u);
  // Convenio mientras su organización pague; después (con tarjeta o pagando), plan Persona
  const conConvenio = org && u.estado_acceso === "activo" && new Date(org.acceso_hasta) > new Date() && new Date(u.acceso_hasta) <= new Date(org.acceso_hasta);
  res.json({
    ...datosDeAcceso(u),
    plan: conConvenio ? "convenio" : enGratis(u) ? "gratis" : u.estado_acceso === "activo" ? "persona" : "prueba",
    pagoActivo: pagoActivo(),
    tarjeta,
    organizacion: org?.organizacion || null,
    precio: PRECIO_MENSUAL,
    pagos: pagos.map((p) => ({ fecha: p.creado_en, monto: p.monto, medio: p.medio, desde: p.periodo_desde, hasta: p.periodo_hasta })),
  });
}

// ---------- GET /api/planes: lo que la portada debe decir de los planes (sin sesión) ----------
export function planes(_req, res) {
  res.json({ pagoActivo: pagoActivo(), precio: PRECIO_MENSUAL, gratis: GRATIS, prueba: { dias: DIAS_PRUEBA, guias: GUIAS_PRUEBA } });
}

// ---------- POST /api/perfil: la persona corrige sus datos desde «Mi perfil» ----------
// El teléfono NO se cambia aquí: con él se entra (cambiarlo sería otra cuenta).
const POR_USUARIO_PERFIL = { max: 60, minutos: 60 };
export async function perfil(req, res) {
  const u = req.usuario;
  await limitar(`perfil:${u.id}`, POR_USUARIO_PERFIL);
  const b = req.body || {};
  const cambios = {};
  if ("nombre" in b) {
    const nombre = nombreLimpio(b.nombre);
    cambios.nombre = nombre;
    cambios.nombre_busqueda = norm(nombre);
  }
  if ("comuna" in b) cambios.comuna = comunaOficial(textoCorto(soloLetras(b.comuna), 60));
  if ("oficio" in b) cambios.oficio = textoLimpio(textoCorto(soloLetras(b.oficio), 120));
  if ("sueno" in b) cambios.sueno = textoLimpio(textoCorto(soloLetras(b.sueno), 160));
  if ("saberes" in b) {
    cambios.saberes = (Array.isArray(b.saberes) ? b.saberes : String(b.saberes ?? "").split(","))
      .map((x) => textoLimpio(textoCorto(soloLetras(x), 60))).filter(Boolean).slice(0, 8);
  }
  if ("edad" in b) {
    const edad = Number.parseInt(b.edad, 10);
    cambios.edad = Number.isFinite(edad) && edad >= 18 && edad <= 120 ? edad : null;
  }
  // Mostrar edad y comuna junto a sus guías: solo si la persona lo permite
  if ("mostrarDatos" in b) cambios.mostrar_datos = b.mostrarDatos === true;
  const columnas = Object.keys(cambios);
  if (!columnas.length) throw falla(400, "No me llegó ningún cambio.");
  const nuevo = await una(
    `update public.usuarios set ${columnas.map((c, i) => `${c} = $${i + 2}`).join(", ")} where id = $1 returning *`,
    [u.id, ...columnas.map((c) => cambios[c])]);
  // Su nombre también va en sus guías, lecciones e historias
  if (cambios.nombre) {
    await q("update public.guias set autor = $2 where autor_id = $1", [u.id, cambios.nombre]);
    await q("update public.lecciones set autor = $2 where autor_id = $1", [u.id, cambios.nombre]);
    await q("update public.historias set autor = $2 where autor_id = $1", [u.id, cambios.nombre]);
  }
  res.json(await aUsuario(nuevo));
}

// ---------- POST /api/cambiar-clave: palabra clave nueva (con sesión). Cierra la cuenta en los demás aparatos ----------
export async function cambiarClave(req, res) {
  const u = req.usuario;
  await limitar(`cambiar-clave:${u.id}`, { max: 10, minutos: 60 });
  const clave = palabraClave(soloLetras(req.body?.clave));
  const mala = claveMala(clave, u);
  if (mala) throw Object.assign(falla(400, mala), { campo: "clave" });
  // Saber si otra persona usa esa palabra es probarla: cuenta como intento con ese nombre, y no se devuelve
  await reservar(req, u.nombre);
  const otras = (await tocayas(u.nombre)).filter((o) => o.id !== u.id);
  if (await palabraOcupada(u.nombre, clave, otras)) throw Object.assign(falla(400, "Esa palabra ya la usa otra persona con su nombre. Elija otra, por favor."), { campo: "clave" });
  await q("update public.usuarios set clave_hash = $2 where id = $1", [u.id, await hashClave(clave)]);
  // Si alguien más había entrado con la palabra anterior, queda afuera
  await q("delete from public.sesiones where usuario_id = $1 and token_hash <> $2", [u.id, req.tokenHash]);
  res.json({ ok: true });
}

// ---------- POST /api/borrar-cuenta: la persona borra su cuenta y sus datos (Ley 19.628) ----------
// guias: "borrar" (por defecto) o "anonimas" (las publicadas quedan como «Una persona de SABERES»).
// Las guías con las que alguien ya aprendió (tienen certificados) siempre quedan, pero anónimas: sin su nombre, sin su
// voz ni su video, y sin lo que contó con sus palabras. Quedan solo los pasos.
// Todo lo que diga public/privacidad.html sobre borrar tiene que cumplirse aquí (test/privacidad.test.js).
const ANONIMO = "Una persona de SABERES";
export async function borrarCuenta(req, res) {
  const u = req.usuario;
  if (req.body?.confirmo !== true) throw falla(400, "Para borrar su cuenta, primero confírmelo.");
  const anonimas = req.body?.guias === "anonimas";
  // Su tarjeta se borra también en Transbank: no se le vuelve a cobrar
  await quitarTarjeta(u.id);
  // Lo que mandó por WhatsApp antes de tener cuenta también es suyo, si el número está comprobado
  const tel = u.telefono_verificado ? u.telefono : "";
  const suyas = "(autor_id = $1 or ($2 <> '' and autor_id is null and telefono = $2))";
  let avisos = [];
  await transaccion(async (c) => {
    // Sus audios y videos, los de todas sus guías e historias: se borran aunque la guía quede anónima
    const { rows } = await c.query(
      `select media->>'url' as url from public.guias where ${suyas}
       union all select media_url from public.historias where ${suyas}`, [u.id, tel]);
    await anotarPorBorrar(rows.map((r) => r.url), c);
    // Los certificados de otras personas dicen quién les enseñó
    await c.query(`update public.certificados set autor = $3 where guia_id in (select id from public.guias where ${suyas})`, [u.id, tel, ANONIMO]);
    const anonimizar = anonimas ? "estado = 'publicada' or aprendieron > 0" : "aprendieron > 0";
    // Preguntas al autor (las suyas y las de sus guías): solo queda lo ya contestado, sin su nombre
    await c.query(`delete from public.preguntas where estado <> 'respondida'
      and (de_id = $1 or guia_id in (select id from public.guias where ${suyas}))`, [u.id, tel]);
    await c.query(`update public.guias set autor = $3, autor_id = null, edad = null, comuna = '', telefono = '', media = null,
        relato = null, transcripcion = null, resumen_voz = '', revision = case when estado = 'publicada' then null else revision end
      where ${suyas} and (${anonimizar})`, [u.id, tel, ANONIMO]);
    await c.query(`delete from public.guias where ${suyas}`, [u.id, tel]);
    await c.query(`delete from public.historias where ${suyas}`, [u.id, tel]);
    // Sus certificados llevan su nombre; los «gracias» que mandó quedan sin él
    await c.query("delete from public.certificados where usuario_id = $1 or propietario_clave = $2", [u.id, `usuario:${u.id}`]);
    await c.query("delete from public.historias_me_gusta where propietario_clave = $1", [`usuario:${u.id}`]);
    await c.query("update public.gracias set nombre = $2, edad = null, comuna = '' where de_usuario_id = $1", [u.id, ANONIMO]);
    // Alarmas: solo lo prohibido se conserva, sin su cuenta ni su teléfono, hasta cumplir 90 días (por si hay que denunciarlo)
    await c.query("delete from public.alarmas where nivel <> 'prohibido' and (usuario_id = $1 or ($2 <> '' and telefono = $2))", [u.id, tel]);
    await c.query("update public.alarmas set usuario_id = null, telefono = '' where usuario_id = $1 or ($2 <> '' and telefono = $2)", [u.id, tel]);
    if (tel) for (const tabla of ["zavu_pendientes", "zavu_traspasos", "codigos_whatsapp", "entradas_whatsapp"]) {
      await c.query(`delete from public.${tabla} where telefono = $1`, [tel]);
    }
    if (tel) avisos = await borrarCuidados(tel, c);
    await anotarBorrada(u.id, c);
    // Lo demás se va con la cuenta (on delete cascade): sesiones, lecciones, pagos, tarjeta, uso, respuestas y compañía
    await c.query("delete from public.usuarios where id = $1", [u.id]);
  });
  for (const a of avisos) avisarCuidado(a.tel, a.texto);
  borrarPendientes();
  console.info(`[cuenta] ${u.id} borrada por la persona (${anonimas ? "guías anónimas" : "guías borradas"})`);
  res.json({ ok: true });
}
