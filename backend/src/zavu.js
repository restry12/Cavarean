// SABERES · Guías e historias por WhatsApp (webhook de Zavu → POST /webhooks/zavu)
// La persona manda un audio o video y nada más. Se transcribe, el agente clasificador decide si enseña algo
// (guía) o cuenta algo (historia), y sigue el mismo camino que en la página: detector, armador, revisor…
// Se le responde con el link. Si el agente se equivocó, escribe CAMBIAR y pasa a la otra sección.
// Lo que escribió antes del audio, si sirve, queda como título.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import express from "express";
import { MENSAJE_RIESGO_PERSONA, clasificar } from "./ia/agentes.js";
import { saleDeVerdad } from "./ia/avisos.js";
import {
  CONDICIONES_VIGENTES, LIMITE_GRATIS_COMPLETO, PRECIO_MENSUAL, RESUMEN_GRATIS, accesoActivo, accesoLibre, apartarHistoriaGratis, devolverGuiaGratis, devolverHistoriaGratis,
  faltanCondiciones, mensajeSinAcceso, modoGratis, quedanGratis, textoQuedan,
} from "./acceso.js";
import { NO_ENTENDI, SIN_IA_GRABACION, procesarArchivo } from "./cursos.js";
import { cuidadoPrendido, escribio, recibir as recibirCuidado, vinculoDe, vuelta } from "./cuidado.js";
import { q, transaccion, una } from "./db.js";
import { guardarGuia } from "./guias.js";
import { borrarArchivo } from "./borrado.js";
import { guardarMedia } from "./media.js";
import { MAX_TEXTO, guardarHistoria, historiaSegura } from "./rutas/historias.js";
import { guiaSegura } from "./seguridad.js";
import { ErrorAmable, dentroDelLimite, enUnaLinea, errorSinDatos, norm, primerNombre, telefonoOculto, textoCorto } from "./util.js";

const ZAVU = "https://api.zavu.dev/v1";
const MAX_BYTES = 60 * 1024 * 1024;
const env = (k) => process.env[k];
const zavuAuth = () => ({ Authorization: `Bearer ${env("ZAVUDEV_API_KEY")}` });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// "t=<unix>,v2=<hex>"; v2 = HMAC-SHA256(`${t}.${cuerpoCrudo}`, ZAVU_WEBHOOK_SECRET).
// Como pide Zavu: se rechaza si tiene más de 5 min o viene más de 1 min «del futuro».
// Solo v2: el webhook de Zavu tiene que estar en v2 (el valor por defecto de los nuevos).
export function firmaValida(cabecera, cuerpo, secreto, ahora = Date.now() / 1000) {
  const partes = Object.fromEntries(String(cabecera || "").split(",").map((p) => p.trim().split("=")));
  const t = Number(partes.t);
  const edad = ahora - t;
  if (!t || !partes.v2 || edad > 300 || edad < -60) return false;
  const esperado = createHmac("sha256", secreto).update(`${t}.`).update(cuerpo).digest();
  const recibido = Buffer.from(partes.v2, "hex");
  return recibido.length === esperado.length && timingSafeEqual(recibido, esperado);
}

const produccion = () => env("NODE_ENV") === "production";
// true si Zavu recibió el mensaje. Nunca lanza errores
async function responder(to, text, { plantilla, variables } = {}) {
  if (!env("ZAVUDEV_API_KEY") || !saleDeVerdad(to)) {
    console.log(produccion() ? `[zavu] sin llave: no se mandó un mensaje a ${enUnaLinea(telefonoOculto(to))}` : `[zavu → ${enUnaLinea(to)}] ${enUnaLinea(text)}`);
    return !produccion();
  }
  try {
    const r = await fetch(`${ZAVU}/messages`, {
      method: "POST", headers: { ...zavuAuth(), "Content-Type": "application/json" },
      body: JSON.stringify(plantilla ? { to, messageType: "template", content: { templateId: plantilla, templateVariables: variables } } : { to, text, channel: "whatsapp" }),
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) console.error(`[zavu] no se envió (${r.status}):`, (await r.text()).slice(0, 200));
    return r.ok;
  } catch (e) { console.error("[zavu] no se envió:", e.message); return false; }
}

// ---------- Código para entrar con WhatsApp ----------
// Plantilla de autenticación aprobada por Meta (docs/WHATSAPP.md): el código va en la variable 1.
const cuerpoCodigo = (to, codigo, plantilla) => ({
  to, messageType: "template", content: { templateId: plantilla, templateVariables: { 1: codigo } },
});

// Mientras Meta no apruebe la plantilla: con ZAVU_CODIGO_TEXTO_LIBRE=1 el código va como texto libre.
// WhatsApp solo lo entrega si la persona le escribió a SABERES en las últimas 24 h (para una demo:
// mandar «Hola» antes desde ese celular). Apagarlo cuando la plantilla esté aprobada.
const textoLibre = () => env("ZAVU_CODIGO_TEXTO_LIBRE") === "1" && !env("ZAVU_PLANTILLA_CODIGO");
export const textoCodigo = (codigo) =>
  `Su código para entrar a SABERES es: ${codigo}\nVence en 10 minutos. No se lo dé a nadie, ni siquiera a alguien que diga ser de SABERES. 💛`;

// Sin llave o sin plantilla, en desarrollo el código sale en la consola; en producción no hay cómo mandarlo
export const puedeMandarCodigos = () =>
  !!(env("ZAVUDEV_API_KEY") && (env("ZAVU_PLANTILLA_CODIGO") || textoLibre())) || env("NODE_ENV") !== "production";

// true si salió. Nunca lanza errores
export async function mandarCodigo(to, codigo) {
  const plantilla = env("ZAVU_PLANTILLA_CODIGO");
  if (!env("ZAVUDEV_API_KEY") || (!plantilla && !textoLibre()) || !saleDeVerdad(to)) {
    if (env("NODE_ENV") === "production") return false;
    console.log(`[código para entrar → ${to}] ${codigo}`);
    return true;
  }
  const cuerpo = plantilla ? cuerpoCodigo(to, codigo, plantilla) : { to, text: textoCodigo(codigo), channel: "whatsapp" };
  try {
    const r = await fetch(`${ZAVU}/messages`, {
      method: "POST", headers: { ...zavuAuth(), "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(10000),
    });
    if (r.ok) return true;
    console.error(`[zavu] no se envió el código (${r.status}):`, (await r.text()).slice(0, 200));
  } catch (e) { console.error("[zavu] no se envió el código:", e.message); }
  return false;
}

async function descargar(url) {
  const u = new URL(url);
  if (u.protocol !== "https:") throw new Error("URL de archivo inválida");
  // La llave solo se manda a Zavu
  const headers = /(^|\.)zavu\.dev$/.test(u.hostname) ? zavuAuth() : {};
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`No pude descargar el archivo (${r.status})`);
  if (Number(r.headers.get("content-length")) > MAX_BYTES) throw new Error("El archivo es muy grande");
  const datos = Buffer.from(await r.arrayBuffer());
  if (datos.length > MAX_BYTES) throw new Error("El archivo es muy grande");
  return { datos, mime: r.headers.get("content-type") || "" };
}

// La URL del archivo: content.mediaUrl del mensaje (tarda unos segundos en aparecer);
// si no, la de /attachments (temporal: se descarga al tiro).
async function bajarArchivo(messageId) {
  const id = encodeURIComponent(messageId);
  for (let i = 0; i < 6; i++) {
    const r = await fetch(`${ZAVU}/messages/${id}`, { headers: zavuAuth(), signal: AbortSignal.timeout(10000) });
    if (r.ok) {
      const m = await r.json();
      const url = (m.message || m.data || m).content?.mediaUrl;
      if (url) return descargar(url);
    }
    await espera(2000);
  }
  const r = await fetch(`${ZAVU}/messages/${id}/attachments`, { headers: zavuAuth(), signal: AbortSignal.timeout(10000) });
  const url = r.ok ? (await r.json()).items?.[0]?.downloadUrl : null;
  if (!url) throw new Error("Zavu no entregó el archivo");
  return descargar(url);
}

const urlPublica = () => (env("URL_PUBLICA") || "http://localhost:3000").replace(/\/+$/, "");
// utm_source: así se sabe que la visita llegó desde WhatsApp (public/medicion.js)
const link = (tipo, id) => `${urlPublica()}/?${tipo}=${encodeURIComponent(id)}&utm_source=whatsapp`;
const lineaHogar = () => `\nVéala en su hogar: ${urlPublica()}/hogar?utm_source=whatsapp`;

// Atender cada messageId una sola vez (aunque Zavu reintente)
async function primeraVez(messageId) {
  if (!messageId) return true;
  const r = await q("insert into public.zavu_vistos (message_id) values ($1) on conflict do nothing", [String(messageId).slice(0, 200)]);
  return r.rowCount === 1;
}

const sumarEnsenado = (c, cuentaId, n) => cuentaId && c.query("update public.usuarios set ensenados = greatest(0, ensenados + $2) where id = $1", [cuentaId, n]);

// Por WhatsApp no hay botón «Publicar»: se publica al tiro, o queda en revisión si la tiene que aprobar una persona.
// p: { texto, titulo, media, segundos, tel, autor, cuenta } · antes(cliente): lo que va en la misma transacción
async function crearGuiaWsp(p, antes) {
  const g = await guiaSegura({
    texto: p.texto, titulo: p.titulo, usuarioId: p.cuenta?.id, telefonoOrigen: p.tel, telefono: p.tel, conVideo: p.media?.tipo === "video",
    autor: p.autor, comuna: p.cuenta?.comuna || "", presupuestoMs: 90000, // nadie espera frente a la pantalla
  });
  // La guía ya se descontó de su plan Gratis (guiaSegura). Si no se alcanza a guardar, se le devuelve
  const guia = await transaccion(async (c) => {
    await antes?.(c);
    const nueva = await guardarGuia({
      ...g, autor_id: p.cuenta?.id, edad: p.cuenta?.edad, origen: "whatsapp", media: p.media, transcripcion: p.texto, telefono: p.tel,
    }, { estado: g.estado, cliente: c });
    await sumarEnsenado(c, p.cuenta?.id, 1);
    return nueva;
  }).catch(async (e) => {
    await devolverGuiaGratis(p.cuenta).catch((x) => console.warn("[zavu] no se devolvió la guía:", x.message));
    throw e;
  });
  const n = guia.pasos?.length || 0, pasos = `${n} ${n === 1 ? "paso" : "pasos"}`;
  const cambiar = " Si no estaba enseñando sino contando una historia, escríbame CAMBIAR.";
  if (g.estado !== "en revisión") return `✅ ¡Listo! Su guía "${guia.titulo}" quedó con ${pasos} en SABERES. Véala aquí: ${link("guia", guia.id)} 💛${cambiar}${lineaHogar()}${await lineaPlan(p.cuenta)}`;
  // Alguien que puede estar en peligro: solo la ayuda, sin hablarle de guías
  if (g.revision.aviso === MENSAJE_RIESGO_PERSONA) return g.revision.aviso;
  // Sin link: nadie la ve hasta que el equipo la apruebe
  return (g.dudas.length
    ? `Recibí su guía "${guia.titulo}", pero tengo una duda 🤔 ${g.dudas[0]} Si quiere, mándemela otra vez explicándolo. Mientras tanto, una persona del equipo la va a revisar. 💛${cambiar}`
    : `✅ Recibí su guía "${guia.titulo}", con ${pasos}. ${g.revision.aviso} 💛${cambiar}`) + await lineaPlan(p.cuenta);
}

// Plan Gratis: la misma historia única que en la página. Se aparta antes de revisarla con IA y se devuelve si no se guarda
async function crearHistoriaWsp(p, antes) {
  const gratis = await apartarHistoriaGratis(p.cuenta);
  try {
    return await guardarHistoriaWsp(p, antes);
  } catch (e) {
    await gratis.devolver().catch((x) => console.warn("[zavu] no se devolvió la historia:", x.message));
    throw e;
  }
}

async function guardarHistoriaWsp(p, antes) {
  const h = await historiaSegura({
    texto: p.texto, titulo: p.titulo, telefono: p.tel, presupuestoMs: 30000,
    usuario: { id: p.cuenta?.id, nombre: p.autor, comuna: p.cuenta?.comuna || "" },
  });
  const estado = h.revision ? "en revisión" : "publicada";
  const fila = await transaccion(async (c) => {
    await antes?.(c);
    return guardarHistoria({
      ...h, autor_id: p.cuenta?.id, autor: p.autor || "Alguien", edad: p.cuenta?.edad, comuna: p.cuenta?.comuna,
      media_url: p.media.url, segundos: p.segundos, origen: "whatsapp", telefono: p.tel,
    }, { estado, cliente: c });
  });
  if (h.revision?.aviso === MENSAJE_RIESGO_PERSONA) return h.revision.aviso;
  const cambiar = " Si quería enseñar a hacer algo, escríbame CAMBIAR.";
  return (estado === "publicada"
    ? `✅ ¡Gracias por contarla! Su historia "${fila.titulo}" ya se puede escuchar en SABERES: ${link("historia", fila.id)} 💛${cambiar}${lineaHogar()}`
    : `✅ Recibí su historia "${fila.titulo}". ${h.revision.aviso} 💛${cambiar}`) + await lineaPlan(p.cuenta);
}

// Si el teléfono es de una cuenta de SABERES, lo que mande queda a su nombre
// Solo una cuenta que verificó este teléfono (respondiendo SÍ por WhatsApp): el teléfono del registro puede ser de otra persona
const cuentaDe = (tel) => una(
  `select * from public.usuarios
   where telefono = $1 and telefono_verificado order by creado_en limit 1`, [tel]);

// «En su plan gratis le quedan 1 guía y 1 historia.» Vacío si su cuenta no tiene límites. Vuelve a leer la cuenta:
// los contadores cambian desde la página y desde WhatsApp. Nunca falla: lo que mandó ya quedó guardado
async function lineaPlan(cuenta) {
  try {
    const quedan = cuenta && quedanGratis(await una("select * from public.usuarios where id = $1", [cuenta.id]));
    return quedan ? `\n\nEn su plan gratis ${textoQuedan(quedan)}.` : "";
  } catch (e) {
    console.warn("[zavu] no se pudo leer el plan:", e.message);
    return "";
  }
}

// Acceso solo con pago: enseñar o contar por WhatsApp también pide una cuenta activa
const sinCuentaActiva = (cuenta) => cuenta
  ? `${mensajeSinAcceso(cuenta)} 💛`
  : modoGratis()
    ? `Para enseñar o contar historias en SABERES necesita una cuenta. Es gratis: entre a ${urlPublica()} y toque «Entrar con WhatsApp». ${RESUMEN_GRATIS}. `
      + "Si ya tiene cuenta en la página, entre igual con WhatsApp y con el mismo nombre, para conectar este número. Cuando esté lista, mándeme su audio. 💛"
    : `Para enseñar o contar historias en SABERES necesita una cuenta activa. Créela en ${urlPublica()} y, cuando esté activa, mándeme su audio. 💛`;

// Lo que mandó por WhatsApp sin una cuenta verificada. Pasa a una cuenta solo si responde SÍ desde ese teléfono:
// el teléfono del registro no se verifica, el de WhatsApp sí. Al responder SÍ, la cuenta queda verificada.
const sinCuenta = (tel) => una(
  `select (select count(*) from public.guias where autor_id is null and origen = 'whatsapp' and telefono = $1)::int as guias,
          (select count(*) from public.historias where autor_id is null and origen = 'whatsapp' and telefono = $1)::int as historias`, [tel]);
const cuantas = ({ guias, historias }) => [
  guias && `${guias} ${guias === 1 ? "guía" : "guías"}`, historias && `${historias} ${historias === 1 ? "historia" : "historias"}`,
].filter(Boolean).join(" y ");

// «Sí», «Sí, gracias», «Si po», «Sí, son mías»… (respuesta corta que empieza diciendo que sí)
const AFIRMA = new Set(["si", "sii", "siii", "sip", "sipo", "claro", "dale", "ok", "okey"]);
export const esSi = (t) => {
  const p = norm(t).split(" ").filter(Boolean);
  return p.length > 0 && p.length <= 6 && AFIRMA.has(p[0]);
};

// La cuenta sin verificar más nueva con ese teléfono: la que la persona acaba de crear, si fue ella
const cuentaPorVerificar = (tel) => una(
  "select id, nombre from public.usuarios where telefono = $1 and not telefono_verificado order by creado_en desc limit 1", [tel]);

// Texto de la pregunta, o null si no hay nada que pasar. Pregunta como mucho una vez al día por teléfono
// (salvo `forzar`, al registrarse). Anota a qué cuenta se le ofreció: el SÍ pasa todo a esa.
async function ofertaTraspaso(tel, { cuenta, forzar = false } = {}) {
  cuenta ||= await cuentaPorVerificar(tel);
  if (!cuenta) return null;
  const n = await sinCuenta(tel);
  if (!n.guias && !n.historias) return null;
  const r = await q(
    `insert into public.zavu_traspasos (telefono, cuenta_id) values ($1, $2)
     on conflict (telefono) do update set cuenta_id = excluded.cuenta_id, preguntado_en = now()
       where $3 or zavu_traspasos.preguntado_en < now() - interval '24 hours'`, [tel, cuenta.id, forzar]);
  if (!r.rowCount) return null;
  return `¡Hola! 👋 Con este número se creó una cuenta de SABERES a nombre de ${cuenta.nombre}. `
    + `Por WhatsApp usted nos mandó ${cuantas(n)}. Si esa cuenta es suya y quiere que queden ahí, respóndame SÍ. `
    + "Si no es suya, no responda. 💛";
}

// Después del registro en la página (sin esperar): si con ese teléfono hay cosas sin cuenta, se le pregunta
export async function ofrecerTraspaso(cuenta) {
  if (!cuenta?.telefono) return;
  const texto = await ofertaTraspaso(cuenta.telefono, { cuenta, forzar: true });
  if (texto) await responder(cuenta.telefono, texto);
}

// Lo que mandó por WhatsApp sin cuenta pasa a la cuenta (dentro de la transacción `c`). Se llama cuando el
// teléfono ya se probó: respondió SÍ desde él, o entró con el código que le llegó a ese WhatsApp.
export async function pasarSueltas(c, tel, cuentaId) {
  const g = await c.query("update public.guias set autor_id = $2 where autor_id is null and origen = 'whatsapp' and telefono = $1", [tel, cuentaId]);
  const h = await c.query("update public.historias set autor_id = $2 where autor_id is null and origen = 'whatsapp' and telefono = $1", [tel, cuentaId]);
  await sumarEnsenado(c, cuentaId, g.rowCount);
  await c.query("delete from public.zavu_traspasos where telefono = $1", [tel]);
  return { guias: g.rowCount, historias: h.rowCount };
}

// Aviso por WhatsApp después de entrar con el código, si se pasó algo (sin esperar; si no llega, no pasa nada:
// lo ve igual en Mis guías)
export function avisarTraspaso(tel, nombre, n) {
  if (!n?.guias && !n?.historias) return;
  responder(tel, `✅ ¡Hola, ${primerNombre(nombre)}! Lo que me mandó antes por WhatsApp ya quedó en su cuenta de SABERES: ${cuantas(n)}. 💛`)
    .catch((e) => console.warn("[zavu] no se avisó el traspaso:", e.message));
}

// Solo si se le preguntó (en las últimas 24 h) y la cuenta sigue con ese teléfono
async function traspasar(tel) {
  const cuenta = await una(
    `select u.id, u.nombre from public.zavu_traspasos t join public.usuarios u on u.id = t.cuenta_id
     where t.telefono = $1 and u.telefono = $1 and t.preguntado_en > now() - interval '24 hours'`, [tel]);
  if (!cuenta) return null;
  const n = await transaccion(async (c) => {
    // Si este número ya abre otra cuenta (entró con el código de WhatsApp), esa sigue siendo la del número
    await c.query(
      `update public.usuarios set telefono_verificado = true where id = $1
       and not exists (select 1 from public.usuarios where telefono = $2 and telefono_verificado and id <> $1)`, [cuenta.id, tel]);
    return pasarSueltas(c, tel, cuenta.id);
  });
  const que = !n.guias && !n.historias ? "Lo que me mande desde ahora va a quedar en su cuenta de SABERES."
    : n.guias + n.historias === 1
      ? `${n.guias ? "Su guía ya quedó" : "Su historia ya quedó"} en su cuenta de SABERES.`
      : `Ya quedaron en su cuenta de SABERES: ${cuantas(n)}.`;
  return `✅ ¡Listo, ${primerNombre(cuenta.nombre)}! ${que} Lo puede ver cuando entre a la página. 💛`;
}

// ---------- Entrar mandando un mensaje (rutas/usuarios.js: /pedir-entrada y /estado-entrada) ----------
// El número de SABERES al que se manda el mensaje. Sin él (o en producción sin Zavu) no hay cómo recibirlo
export function numeroEntradas() {
  const n = String(env("WHATSAPP_NUMERO") || "").replace(/\D/g, "");
  if (n.length < 8 || n.length > 15) return "";
  if (env("NODE_ENV") === "production" && !(env("ZAVUDEV_API_KEY") && env("ZAVU_WEBHOOK_SECRET"))) return "";
  return "+" + n;
}

// «Hola SABERES, quiero entrar (código 482193)», aunque la persona cambie el texto; o solo los 6 números
export function claveDeEntrada(texto) {
  const n = norm(texto);
  const clave = n.match(/(?<!\d)\d{6}(?!\d)/)?.[0];
  return clave && (/entrar|codigo/.test(n) || n === clave) ? clave : null;
}

// El mensaje llegó: la entrada con esa clave queda a nombre de este número, y la página entra sola.
// Desde ahí hay 10 minutos para entrar o para responder NO
async function confirmarEntrada(tel, clave, perfil) {
  const e = await una(
    `update public.entradas_whatsapp set estado = 'confirmada', telefono = $2, vence_en = now() + interval '10 minutes'
     where clave = $1 and estado = 'pendiente' and vence_en > now() returning 1 as ok`, [clave, tel]);
  if (!e) return "Ese código ya no sirve. Vuelva a la página de SABERES y toque otra vez «Entrar con WhatsApp». 💛";
  const cuenta = await cuentaDe(tel);
  // Con cuenta pero sin el pago al día: la página le explica cómo activarla
  if (cuenta && !accesoActivo(cuenta)) return `Recibí su mensaje. ${mensajeSinAcceso(cuenta)} Vuelva a la página para ver cómo. 💛`;
  const nombre = primerNombre(cuenta?.nombre || perfil);
  // Número nuevo: la cuenta se crea en la página y queda esperando el pago (salvo ACCESO_LIBRE)
  if (!cuenta && !accesoLibre()) {
    return `✅ Recibí su mensaje${nombre ? ", " + nombre : ""}. Vuelva a la página de SABERES para terminar de crear su cuenta: ${urlPublica()}\n\nSi no fue usted, responda NO.`;
  }
  return `✅ ¡Listo${nombre ? ", " + nombre : ""}! Ya entró a SABERES. Vuelva aquí: ${urlPublica()}\n\nSi no fue usted, responda NO.`;
}

export const esNo = (t) => {
  const p = norm(t).split(" ").filter(Boolean);
  return p[0] === "no" && p.length <= 4;
};

// NO en los 10 minutos después de entrar: esa entrada se anula y su sesión se cierra
async function anularEntrada(tel) {
  const anuladas = await transaccion(async (c) => {
    const r = await c.query(
      `update public.entradas_whatsapp set estado = 'anulada'
       where telefono = $1 and estado in ('confirmada', 'usada') and vence_en > now() returning sesion_hash`, [tel]);
    const sesiones = r.rows.map((x) => x.sesion_hash).filter(Boolean);
    if (sesiones.length) await c.query("delete from public.sesiones where token_hash = any($1)", [sesiones]);
    return r.rowCount;
  });
  return anuladas ? "Listo: cerré esa entrada. Nadie quedó adentro de SABERES con su WhatsApp. 💛" : null;
}

// CAMBIAR: lo último que mandó (en 24 h) pasa de guía a historia o al revés, sin volver a transcribir
async function cambiarUltimo(tel) {
  const u = await una(
    `select * from (
       select 'guia' as tipo, id, autor_id, transcripcion as texto, autor, media, 0 as segundos, creado_en from public.guias
         where origen = 'whatsapp' and telefono = $1 and aprendieron = 0
       union all
       select 'historia', id, autor_id, texto, autor, jsonb_build_object('tipo', 'audio', 'url', media_url), segundos, creado_en from public.historias
         where origen = 'whatsapp' and telefono = $1
     ) x where creado_en > now() - interval '24 hours' order by creado_en desc limit 1`, [tel]);
  if (!u?.texto) return "No encontré nada suyo para cambiar. Mándeme un audio enseñando algo o contando una historia. 💛";
  if (u.tipo === "guia" && u.media?.tipo !== "audio") return "Para dejarlo como historia, cuéntemela otra vez en un audio, por favor. 🙏";
  const cuenta = await cuentaDe(tel);
  const p = { texto: u.texto, titulo: "", media: u.media, segundos: u.segundos, tel, autor: u.autor, cuenta };
  // La anterior se borra junto con guardar la nueva: si algo falla, queda como estaba
  const quitar = async (c) => {
    const { rowCount } = await c.query(`delete from public.${u.tipo === "guia" ? "guias" : "historias"} where id = $1`, [u.id]);
    if (!rowCount) throw new Error("ya se había cambiado");
    if (u.tipo === "guia") await sumarEnsenado(c, cuenta?.id, -1);
    // Plan Gratis: es un cambio, no una más. Se descuenta la nueva y se devuelve la anterior, todo junto
    if (cuenta && u.autor_id === cuenta.id) await (u.tipo === "guia" ? devolverGuiaGratis : devolverHistoriaGratis)(cuenta, c);
  };
  try {
    return await (u.tipo === "guia" ? crearHistoriaWsp(p, quitar) : crearGuiaWsp(p, quitar));
  } catch (e) {
    if (e.datos?.limiteGratis) e.message += ` ${u.tipo === "guia" ? "Su guía" : "Su historia"} quedó como estaba.`;
    throw e;
  }
}

const hola = (nombreCompleto) => {
  const nombre = primerNombre(nombreCompleto);
  return `¡Hola${nombre ? ", " + nombre : ""}! 👋`;
};
/** quedan: lo que le queda en el plan Gratis (quedanGratis), o null si no tiene límites */
export const textoSaludo = (nombreCompleto, quedan = null) => {
  if (quedan && !quedan.guias && !quedan.historias) return `${hola(nombreCompleto)} ${LIMITE_GRATIS_COMPLETO} 💛`;
  const que = quedan && !quedan.historias ? "enseñando algo que sepa hacer" : quedan && !quedan.guias ? "contando una historia"
    : "enseñando algo que sepa hacer, o contando una historia";
  return `${hola(nombreCompleto)} Mándeme un audio ${que}. Hable tranquilo, yo me encargo del resto. 💛${quedan ? `\n\nEn su plan gratis ${textoQuedan(quedan)}.` : ""}`;
};

// Lo mismo que muestra la página antes de la casilla «Leí y acepto». Por WhatsApp se acepta respondiendo ACEPTO.
// conAudio: si mandó un audio, que lo vuelva a mandar (no se escuchó ni se guardó)
export const textoCondiciones = (nombreCompleto, conAudio = false) => `${hola(nombreCompleto)} Antes de publicar, lo importante:\n\n`
  + "• Lo que publique se muestra con su nombre y su voz. Lo puede borrar cuando quiera.\n"
  + `• El plan pagado cuesta ${PRECIO_MENSUAL} al mes. Una vez pagado, el mes no se devuelve. Nunca lo pasamos a un plan pagado sin que usted lo decida.\n`
  + "• Nunca le pedimos su tarjeta ni su palabra clave por WhatsApp ni por teléfono.\n\n"
  + `Las condiciones completas están en ${urlPublica()}/legal.html\n\n`
  + `Si está de acuerdo, responda *ACEPTO*${conAudio ? " y mándeme su audio otra vez" : ""}. 💛`;
// «Acepto», «ACEPTO!», «Sí, acepto», «acepto las condiciones». No: «no acepto», ni una frase larga que lo nombre
export const esAcepto = (t) => {
  const p = norm(t).split(" ").filter(Boolean);
  return p.length > 0 && p.length <= 4 && p.some((x) => /^acept[oa]$/.test(x)) && !p.includes("no");
};

// Para los indicadores: qué tipo de mensaje era, en qué terminó y cuánto demoró. Nunca lo que dice ni el número.
// De quien tiene cuenta y no quiere participar no se anota nada.
const anotarMensaje = (tel, { tipo, resultado, desde }) => q(
  `with c as (select id, medicion from public.usuarios where telefono = $1 and telefono_verificado order by creado_en limit 1)
   insert into public.mensajes_whatsapp (usuario_id, tipo, resultado, ms)
   select (select id from c), $2, $3, $4 where not exists (select 1 from c where not medicion)`,
  [tel, tipo, resultado, Date.now() - desde]).catch((e) => console.warn("[zavu] no se anotó el mensaje:", e.message));

// Cuentas oficiales de WhatsApp/Meta: mandan avisos al número de SABERES (p. ej. «Verify your business»).
// No son personas: no se les contesta ni se anotan. Se pueden sumar otras con ZAVU_IGNORAR (separadas por coma).
const CUENTAS_DE_META = ["16465894168"];
export const esCuentaDeMeta = (tel) => {
  const n = String(tel ?? "").replace(/\D/g, "");
  return [...CUENTAS_DE_META, ...String(env("ZAVU_IGNORAR") || "").split(",").map((x) => x.replace(/\D/g, ""))].some((x) => x && x === n);
};

async function procesar(evento) {
  const d = evento.data || {};
  const tel = String(d.from || "");
  if (!tel || esCuentaDeMeta(tel) || !(await primeraVez(d.messageId))) return;
  const nota = { tipo: ["text", "audio", "video"].includes(d.messageType) ? d.messageType.replace("text", "texto") : "otro", resultado: "saludo", desde: Date.now() };
  await atender(d, tel, nota);
  await anotarMensaje(tel, nota);
}

// Lo que dice un audio, sin guardar el audio
async function soloTexto(d) {
  const { datos, mime } = await bajarArchivo(d.messageId);
  const { texto, media } = await procesarArchivo({ datos, tipo: d.messageType, mime: d.content?.mimeType || mime, presupuestoMs: 60000, soloVoz: true, maxSegundos: 300 });
  if (media?.url) await borrarArchivo(media.url);
  return texto;
}
export const avisarCuidado = (tel, texto) => responder(tel, texto);
export const vueltaCuidado = () => vuelta(responder).catch((e) => console.warn("[cuidado]", errorSinDatos(e)));

async function atender(d, tel, nota) {
  const decir = (t) => responder(tel, t);
  // La última respuesta: en qué terminó el mensaje
  const fin = (resultado, t) => { nota.resultado = resultado; return decir(t); };
  // Con cuenta verificada, su nombre de SABERES; si no, el de su perfil de WhatsApp
  const saludo = async () => {
    let cuenta;
    try { cuenta = await cuentaDe(tel); } catch { return textoSaludo(d.profileName); }
    // Sin cuenta, o con la cuenta suspendida o vencida: se le dice al tiro, antes de que grabe un audio
    if (!accesoActivo(cuenta)) nota.resultado = "sin_cuenta";
    if (!accesoActivo(cuenta)) return `${hola(cuenta?.nombre || d.profileName)} ${sinCuentaActiva(cuenta)}`;
    if (faltanCondiciones(cuenta)) { nota.resultado = "condiciones"; return textoCondiciones(cuenta.nombre); }
    return textoSaludo(cuenta.nombre, quedanGratis(cuenta));
  };
  // Cada audio y cada cambio gasta IA
  const puede = () => dentroDelLimite(`zavu:${tel}`, { max: 10, minutos: 60 });
  const descanso = "Ya me mandó muchos en esta hora. Descanse un ratito y seguimos después. 💛";

  try {
    // Saber cómo está (cuidado.js): si el mensaje es de eso, ahí se contesta. Entrar a la página, y anular una entrada, van primero
    if (cuidadoPrendido() && !claveDeEntrada(textoCorto(d.text, 80))) {
      if (d.messageType === "text" && esNo(d.text)) { const anulada = await anularEntrada(tel); if (anulada) return fin("entrar", anulada); }
      const v = await vinculoDe(tel), grabado = d.messageType === "audio" || d.messageType === "video", cuenta = await cuentaDe(tel);
      let texto = d.messageType === "text" ? d.text : "";
      // A quien acompañamos se le escucha siempre antes de publicar algo: puede estar pidiendo ayuda
      if (v && grabado) {
        if (!(await puede())) return fin("limite", descanso);
        texto = await soloTexto(d);
        if (!texto) return fin("no_se_entendio", `${NO_ENTENDI} 🙏 Mándeme el audio otra vez, hablando cerquita del celular.`);
      }
      if (!texto) await escribio(tel, responder);
      else if (await recibirCuidado({ tel, texto, perfil: d.profileName, cuenta: accesoActivo(cuenta) ? cuenta : null, audio: grabado }, responder)) return;
    }
    if (d.messageType === "text") {
      const escrito = textoCorto(d.text, 80);
      const clave = claveDeEntrada(escrito);
      if (clave) {
        // Cada número prueba pocas claves por hora: nadie puede ir adivinando las de otros
        const puedeEntrar = await dentroDelLimite(`entrada:${tel}`, { max: 10, minutos: 60 });
        return puedeEntrar ? fin("entrar", await confirmarEntrada(tel, clave, d.profileName)) : fin("limite", descanso);
      }
      if (esNo(escrito)) {
        const anulada = await anularEntrada(tel);
        if (anulada) return fin("entrar", anulada);
      }
      if (esAcepto(escrito)) {
        const cuenta = await cuentaDe(tel);
        if (cuenta && accesoActivo(cuenta)) {
          if (!faltanCondiciones(cuenta)) return fin("saludo", `${hola(cuenta.nombre)} Ya las tenía aceptadas. Mándeme su audio cuando quiera. 💛`);
          await q(`update public.usuarios set condiciones_version = $2, condiciones_en = now(), condiciones_por = 'whatsapp' where id = $1`,
            [cuenta.id, CONDICIONES_VIGENTES]);
          return fin("condiciones", `¡Gracias, ${primerNombre(cuenta.nombre)}! Quedó anotado. ${textoSaludo("", quedanGratis(cuenta)).replace(/^¡Hola! 👋 /, "")}`);
        }
      }
      if (norm(escrito) === "cambiar") {
        const activa = await cuentaDe(tel);
        if (!activa || !accesoActivo(activa)) return fin("sin_cuenta", sinCuentaActiva(activa));
        return await puede() ? fin("cambio", await cambiarUltimo(tel)) : fin("limite", descanso);
      }
      if (esSi(escrito)) {
        const listo = await traspasar(tel);
        if (listo) return fin("traspaso", listo);
      }
      if (escrito) {
        await q(
          `insert into public.zavu_pendientes (telefono, titulo, autor) values ($1, $2, $3)
           on conflict (telefono) do update set titulo = excluded.titulo, autor = excluded.autor, actualizado_en = now()`,
          [tel, escrito, textoCorto(d.profileName, 80)]);
      }
      // Si tiene cosas sin cuenta y no se le preguntó hoy, la pregunta va en vez del saludo
      return decir((await ofertaTraspaso(tel)) || (await saludo()));
    }
    if (d.messageType !== "audio" && d.messageType !== "video") return decir(await saludo());

    const tipo = d.messageType;
    // Sin cuenta activa no se escucha ni se transcribe (cada audio gasta IA)
    const activa = await cuentaDe(tel);
    if (!activa || !accesoActivo(activa)) return fin("sin_cuenta", sinCuentaActiva(activa));
    // Sin aceptar las condiciones vigentes no se publica: ni se baja ni se transcribe
    if (faltanCondiciones(activa)) return fin("condiciones", textoCondiciones(activa.nombre, true));
    // Plan Gratis sin nada disponible: no se baja ni se transcribe el audio
    const quedan = quedanGratis(activa);
    if (quedan && !quedan.guias && !quedan.historias) return fin("limite", `${LIMITE_GRATIS_COMPLETO} 💛`);
    if (!(await puede())) return fin("limite", descanso);
    await decir("🎧 ¡Recibido! Lo estoy escuchando… ⏳");
    const pendiente = await una("select titulo, autor from public.zavu_pendientes where telefono = $1", [tel]);
    const cuenta = activa;

    const { datos, mime } = await bajarArchivo(d.messageId);
    const { texto, media, segundos, voz, iaCaida } = await procesarArchivo({
      datos, tipo, mime: d.content?.mimeType || mime, presupuestoMs: 120000, buenSonido: true, maxTexto: MAX_TEXTO,
    });
    if (!texto && iaCaida) return fin("error", `${SIN_IA_GRABACION.replace("o cuénteme escribiendo", "mándemelo otra vez")} 🙏`);
    if (!texto) return fin("no_se_entendio", `${NO_ENTENDI} 🙏 Mándeme el ${tipo} otra vez, hablando cerquita del celular.`);

    // Lo que viene escrito con el mismo video vale más que lo que escribió antes
    const que = await clasificar({ texto, escrito: textoCorto(d.text, 80) || pendiente?.titulo || "" });
    const p = { texto, titulo: que.titulo, media, segundos, tel, autor: cuenta?.nombre || pendiente?.autor || textoCorto(d.profileName, 80), cuenta };
    const olvidarEscrito = (c) => c.query("delete from public.zavu_pendientes where telefono = $1", [tel]);
    const archivos = [media?.url];
    try {
      // Si lo que mandó quedó sin cuenta y hay una por verificar con su teléfono, se le pregunta (una vez al día)
      const preguntar = () => ofertaTraspaso(tel).then((o) => o && decir(o)).catch((e) => console.warn("[zavu] no se ofreció el traspaso:", e.message));
      if (que.tipo === "guia") { await fin("guia", await crearGuiaWsp(p, olvidarEscrito)); return preguntar(); }
      // De una historia en video se publica solo la voz
      if (!media || media.tipo === "video") {
        p.media = { tipo: "audio", url: await guardarMedia(voz, `c-${randomBytes(16).toString("hex")}.mp3`, "audio/mpeg") };
        archivos.push(p.media.url);
      }
      const respuesta = await crearHistoriaWsp(p, olvidarEscrito);
      if (media?.tipo === "video") borrarArchivo(media.url);
      await fin("historia", respuesta);
      return preguntar();
    } catch (e) {
      archivos.filter(Boolean).forEach(borrarArchivo); // lo prohibido, o lo que no se guardó, no queda en internet
      throw e;
    }
  } catch (e) {
    // Se le acabó una de las dos cosas del plan Gratis: se le dice también lo que le queda
    if (e instanceof ErrorAmable) return fin(e.datos?.limiteGratis ? "limite" : e.politica ? "no_permitido" : "error", e.message + (e.datos?.limiteGratis ? await lineaPlan(await cuentaDe(tel).catch(() => null)) : ""));
    console.error("[zavu] error con el mensaje:", errorSinDatos(e));
    return fin("error", "Tuve un problema con su mensaje. ¿Lo intentamos de nuevo? 🙏");
  }
}

// Se monta ANTES de express.json(): la firma se calcula sobre el cuerpo crudo
export function montarZavu(app) {
  app.post("/webhooks/zavu", express.raw({ type: "*/*", limit: "1mb" }), (req, res) => {
    const secreto = env("ZAVU_WEBHOOK_SECRET");
    if (!secreto && env("NODE_ENV") === "production") {
      console.error("[zavu] falta ZAVU_WEBHOOK_SECRET: el webhook está apagado");
      return res.status(503).json({ error: "Webhook sin configurar" });
    }
    const cuerpo = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (secreto && !firmaValida(req.get("X-Zavu-Signature"), cuerpo, secreto)) {
      return res.status(401).json({ error: "Firma inválida" });
    }
    let evento;
    try { evento = JSON.parse(cuerpo.toString("utf8")); } catch { return res.status(400).json({ error: "JSON inválido" }); }
    // Zavu exige 2xx en menos de 30 s: se responde al tiro y se procesa en segundo plano
    res.status(200).json({ ok: true });
    if (evento.type !== "message.inbound" || evento.data?.channel !== "whatsapp") return;
    setImmediate(() => procesar(evento).catch((e) => console.error("[zavu]", errorSinDatos(e))));
  });
}
