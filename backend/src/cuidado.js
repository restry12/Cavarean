// SABERES · Saber cómo está, por WhatsApp. Apagado salvo CUIDADO=1.
// 1. El familiar escribe CUIDAR y recibe un link para reenviar. 2. La persona mayor toca el link y manda el mensaje.
// 3. Se le explica qué se cuenta y a quién; parte solo si responde SÍ. 4. Cada mañana cuatro preguntas, y el familiar recibe el resumen.
// Nadie recibe un mensaje sin haber escrito antes. PARAR lo termina para los dos y borra todo.
// `enviar(tel, texto, { plantilla, variables })` lo pasa zavu.js. Fuera de las 24 h de WhatsApp solo sale una plantilla aprobada por Meta.
import { randomInt } from "node:crypto";
import { callaHoy, leer, PASOS, peligro, permiso, pregunta, quiereParar, resumen, semana, soloSaluda } from "./cuidado-reglas.js";
import { filas, q, una } from "./db.js";
import { dentroDelLimite, norm, primerNombre, textoCorto } from "./util.js";

export const cuidadoPrendido = () => process.env.CUIDADO === "1";
const LETRAS = "bcdfghjkmnpqrstvwxyz"; // sin vocales: no arma palabras ni se confunde con la clave para entrar
const nuevaClave = () => Array.from({ length: 6 }, () => LETRAS[randomInt(LETRAS.length)]).join("");
export const claveDeCuidado = (t) => norm(t).match(/\bcompania ([bcdfghjkmnpqrstvwxyz]{6})\b/)?.[1] || null;
const DIA_CHILE = "(($1::timestamptz) at time zone 'America/Santiago')";

const suyo = (tel) => una("select * from public.cuidados where mayor_tel = $1", [tel]);
const despedida = (tel, ahora) => una("select telefono from public.cuidado_despedidas where telefono = $1 and hasta > $2", [tel, ahora]);
export const vinculoDe = async (tel) => (cuidadoPrendido() ? (await suyo(tel)) || despedida(tel, new Date()) : null);
const PIDE_PUBLICAR = "Esto no lo publico. Si quiere enseñar algo o contar una historia en SABERES, escriba PUBLICAR y mándeme el audio de nuevo.";
const PUBLICARA = "Listo. El audio que me mande en la próxima hora es para SABERES, y lo pueden escuchar otras personas. 💛";
const diaChile = (f) => new Date(f).toLocaleDateString("sv-SE", { timeZone: "America/Santiago" });
const cuando = (f) => new Date(f).toLocaleString("es-CL", { timeZone: "America/Santiago", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hour12: false });
const conFecha = (x, ahora) => (ahora - new Date(x.en) < 30 * 60e3 ? x.texto : `Del ${cuando(x.en)}. No se lo pude mandar antes:\n${x.texto}`);

// Se dice «le avisé» solo si WhatsApp recibió el aviso
const aviso = (f, aviso) => (aviso ? `Ya le avisé a ${f}.` : `No pude avisarle a ${f}: pídale ayuda también a alguien cercano.`);
const AYUDA = {
  salud: (a) => `Si le está pasando ahora, llame al 131: es la ambulancia. ${a}`,
  vida: (a) => `Gracias por decírmelo. No tiene que pasarlo a solas. ${a} Marque *4141 desde su celular: es gratis y atienden a toda hora. Si está en peligro ahora, llame al 131.`,
};

// A la familia se le escribe si su ventana de 24 h está abierta; si no, la novedad espera a que escriba.
// Una emergencia sale con plantilla cuando la ventana está cerrada. Devuelve si salió de verdad
async function alFamiliar(c, texto, enviar, ahora, { urgente = false } = {}) {
  const abierta = ahora - new Date(c.familiar_escribio_en) < 24 * 3600e3, plantilla = process.env.ZAVU_PLANTILLA_CUIDADO_AVISO;
  let salio = false;
  if (abierta) salio = (await enviar(c.familiar_tel, texto)) !== false;
  else if (urgente && plantilla) salio = (await enviar(c.familiar_tel, texto, { plantilla, variables: { 1: c.mayor_nombre } })) !== false;
  if (!abierta || !salio) await q("update public.cuidados set pendiente = pendiente || $2::jsonb where id = $1", [c.id, JSON.stringify([{ texto, urgente, en: ahora }])]);
  return salio;
}
/** El familiar escribió cualquier cosa (texto, audio o foto): se abre su ventana y recibe lo que lo esperaba. */
export async function escribio(tel, enviar, ahora = new Date()) {
  if (!cuidadoPrendido()) return;
  for (const c of await filas("select * from public.cuidados where familiar_tel = $1", [tel])) {
    await q("update public.cuidados set familiar_escribio_en = $2 where id = $1", [c.id, ahora]);
    if (!c.pendiente.length) continue;
    // Primero sale y después se borra: es mejor repetir una novedad que perderla
    if ((await enviar(tel, c.pendiente.map((x) => conFecha(x, ahora)).join("\n\n"))) === false) continue;
    await q("update public.cuidados set pendiente = '[]' where id = $1 and pendiente = $2::jsonb", [c.id, JSON.stringify(c.pendiente)]);
    if (c.estado === "terminado") await q("delete from public.cuidados where id = $1", [c.id]);
  }
}
const despide = (tel, ahora, con = { query: q }) => con.query("insert into public.cuidado_despedidas (telefono, hasta) values ($1, $2) on conflict (telefono) do update set hasta = excluded.hasta", [tel, new Date(+ahora + 24 * 3600e3)]);
/** Alguien borra su cuenta: se borra lo suyo aquí y se devuelve a quién hay que contarle que terminó. */
export async function borrarCuidados(tel, con, ahora = new Date()) {
  const { rows } = await con.query("delete from public.cuidados where familiar_tel = $1 or mayor_tel = $1 returning *", [tel]);
  await con.query("delete from public.cuidado_despedidas where telefono = $1", [tel]);
  const vivos = rows.filter((c) => c.estado === "activo" && c.mayor_tel);
  for (const c of vivos) if (c.mayor_tel !== tel) await despide(c.mayor_tel, ahora, con);
  return vivos.map((c) => (c.mayor_tel === tel ? { tel: c.familiar_tel, texto: `Ya no le escribo a ${c.mayor_nombre} en las mañanas. Llámele usted. 💛` }
    : { tel: c.mayor_tel, texto: "Desde mañana ya no le escribo en las mañanas. Gracias por conversar conmigo. 💛" }));
}
// Se borra todo lo de ella. Si el aviso al familiar no pudo salir, queda solo el aviso
async function cierraVinculo(c, texto, enviar, ahora) {
  if (c.mayor_tel) await despide(c.mayor_tel, ahora);
  await q("delete from public.cuidado_dias where cuidado_id = $1", [c.id]);
  await q("update public.cuidados set estado = 'terminado', terminado_en = $2, mayor_tel = null, mayor_nombre = '', paso = null, dichos = '{}', pendiente = '[]' where id = $1", [c.id, ahora]);
  if (!texto || await alFamiliar(c, texto, enviar, ahora)) await q("delete from public.cuidados where id = $1", [c.id]);
}

async function cerrarDia(c, enviar, ahora) {
  // Quien logra cerrar el paso manda el resumen, con lo último que quedó guardado: dos mensajes a la vez no lo mandan dos veces
  const { rows: [v] } = await q(`with v as (select id, dichos, callar from public.cuidados where id = $1 and paso is not null for update)
    update public.cuidados c set paso = null, dichos = '{}', callar = false from v where c.id = v.id returning v.dichos, v.callar`, [c.id]);
  if (!v) return;
  c = { ...c, ...v };
  const contado = !c.callar, dia = Object.fromEntries(PASOS.slice(1).map((p) => [p, contado && c.dichos[p] ? leer(p, c.dichos[p]) : "no dijo"]));
  await q(`update public.cuidado_dias set contesto = true, contado = $3, comida = $4, remedios = $5, converso = $6
           where cuidado_id = $2 and dia = ${DIA_CHILE}::date`, [ahora, c.id, contado, dia.comida, dia.remedios, dia.converso]);
  await alFamiliar(c, resumen({ nombre: c.mayor_nombre, dichos: c.dichos, dia, contado }), enviar, ahora);
}

/** Atiende un mensaje si es de esto. Devuelve true si ya respondió, false si sigue el camino normal. */
export async function recibir({ tel, texto, perfil, cuenta, audio = false }, enviar, ahora = new Date(), vez = 0) {
  if (!cuidadoPrendido()) return false;
  const t = textoCorto(texto, 1000), decir = async (x) => { await enviar(tel, x); return true; };

  await escribio(tel, enviar, ahora);

  const clave = claveDeCuidado(t);
  if (clave) {
    if (!(await dentroDelLimite(`cuidado:${tel}`, { max: 10, minutos: 60 }))) return decir("Ya probó muchas veces. Espere un rato, por favor. 💛");
    if (await suyo(tel)) return decir("Ya le acompaño en las mañanas. Si quiere cambiar, escriba PARAR y vuelva a tocar el link. 💛");
    const c = await una(`update public.cuidados set mayor_tel = $2, mayor_nombre = $3, estado = 'preguntando', mayor_escribio_en = $4
      where clave = $1 and estado = 'invitado' and familiar_tel <> $2 and creado_en > now() - interval '7 days' returning *`, [clave, tel, primerNombre(textoCorto(perfil, 80)) || "Su familiar", ahora]);
    if (!c) return decir("Ese link ya no sirve. Pídale uno nuevo a su familiar. 💛");
    return decir(`¡Hola! Soy SABERES. No soy una persona, soy un programa.\n\n${c.familiar_nombre || "Un familiar"} quiere saber cómo está usted. Si le parece, cada mañana le escribo y le pregunto cómo está, si comió, si se tomó los remedios y si habló con alguien. `
      + `Lo que me conteste se lo cuento a ${c.familiar_nombre || "esa persona"} y a nadie más. Si me dice algo urgente, le aviso altiro.\n\nUn día puede decirme «no le cuente». Y si se aburre, escriba PARAR.\n\n¿Quiere? Respóndame SÍ o NO.`);
  }

  // Otro mensaje suyo avanzó mientras se leía este: se lee de nuevo con lo que quedó
  const otraVez = () => (vez < 5 ? recibir({ tel, texto, perfil, cuenta, audio }, enviar, ahora, vez + 1) : decir("Me llegaron varios mensajes juntos. ¿Me lo repite, por favor? 💛"));
  const c = await suyo(tel);
  // SEMANA y CUIDAR son de quien acompaña, aunque además le acompañen
  if (c && !["semana", "cuidar"].includes(norm(t))) {
    await q("update public.cuidados set mayor_escribio_en = $2 where id = $1", [c.id, ahora]);
    const riesgo = peligro(t, c.paso), f = c.familiar_nombre || "su familiar";
    // Todavía no aceptó: se le ayuda, y no se le cuenta a nadie
    if (riesgo && c.estado === "preguntando") return decir(AYUDA[riesgo]("Todavía no le aviso a nadie, porque usted no me ha dado permiso."));
    if (riesgo) {
      const salio = await alFamiliar(c, `⚠️ ${c.mayor_nombre} me escribió recién: «${textoCorto(t, 200)}». Llámele ahora. ${riesgo === "salud" ? "Si no contesta, llame al 131 y dé su dirección." : "Acompáñele y no corte. Si está en peligro, llame al 131."}`, enviar, ahora, { urgente: true });
      await q(`update public.cuidados set aviso_dia = ${DIA_CHILE}::date where id = $2`, [ahora, c.id]);
      // El resto del día no se le pregunta más
      await q("update public.cuidados set paso = null, dichos = '{}', callar = false where id = $1", [c.id]);
      await q(`update public.cuidado_dias set contesto = true where cuidado_id = $2 and dia = ${DIA_CHILE}::date`, [ahora, c.id]);
      return decir(AYUDA[riesgo](aviso(f, salio)));
    }
    if (quiereParar(t)) { await cierraVinculo(c, c.estado === "activo" ? `${c.mayor_nombre} prefirió que ya no le escriba en las mañanas. Borré lo que tenía anotado.` : `${c.mayor_nombre} prefirió que no le escriba en las mañanas.`, enviar, ahora); const otros = await filas("select mayor_nombre from public.cuidados where familiar_tel = $1 and estado = 'activo'", [tel]); return decir(`Listo. Ya no le escribo más en las mañanas y borré lo que tenía anotado. 💛${otros.length ? ` Para dejar de saber de ${otros.map((x) => x.mayor_nombre).join(" y ")}, escriba PARAR otra vez.` : ""}`); }
    if (c.estado === "preguntando") {
      const quiere = permiso(t);
      if (quiere === false) { await cierraVinculo(c, `${c.mayor_nombre} prefirió que no le escriba en las mañanas.`, enviar, ahora); return decir("Está bien, no le escribo. Gracias por contestarme. 💛"); }
      if (!quiere) return decir(`Con calma. Parto solo si usted quiere. ¿Le escribo cada mañana y se lo cuento a ${f}? Respóndame SÍ o NO.`);
      await q("update public.cuidados set estado = 'activo', aceptado_en = $2 where id = $1", [c.id, ahora]);
      await alFamiliar(c, `${c.mayor_nombre} aceptó. Desde mañana le escribo a las ${c.hora} y le cuento a usted. Escriba SEMANA para ver los últimos días, o PARAR para terminar.\n\nWhatsApp me deja escribirle solo si usted me escribió en las últimas 24 horas. Si no, su novedad le espera aquí: mándeme cualquier mensaje.`, enviar, ahora);
      return decir(`¡Qué bueno! Mañana a las ${c.hora} le escribo. Puede contestarme escribiendo o con un audio. 💛`);
    }
    if (!c.paso) {
      if (norm(t) === "publicar" && cuenta) { await q("update public.cuidados set publicar_hasta = $2 where id = $1", [c.id, new Date(+ahora + 3600e3)]); return decir(PUBLICARA); }
      if (callaHoy(t)) {
        // Lo que no ha salido, no sale; lo que ya salió no se puede deshacer, y se le dice
        await q(`update public.cuidados set callar_dia = ${DIA_CHILE}::date where id = $2`, [ahora, c.id]);
        const urgente = c.aviso_dia && diaChile(c.aviso_dia) === diaChile(ahora) ? ` El aviso urgente de hoy sí es para ${f}.` : "";
        const espera = c.pendiente.filter((x) => !x.urgente).length;
        await q("update public.cuidados set pendiente = $2::jsonb where id = $1", [c.id, JSON.stringify(c.pendiente.filter((x) => x.urgente))]);
        const { rowCount } = await q(`update public.cuidado_dias set contado = false, comida = 'no dijo', remedios = 'no dijo', converso = 'no dijo' where cuidado_id = $2 and dia = ${DIA_CHILE}::date and contado`, [ahora, c.id]);
        return decir(rowCount && !espera ? `Lo de hoy ya se lo conté a ${f} y eso no lo puedo deshacer. Lo borré de lo que tengo anotado.${urgente} 💛` : urgente ? `Está bien.${urgente} Lo demás no se lo cuento. 💛` : `Está bien. Lo de hoy no se lo cuento a ${f}. 💛`);
      }
      if (cuenta && c.publicar_hasta > ahora) return false; // pidió publicar: sigue el camino de las guías y las historias
      if (cuenta && !audio) return false;
      return decir(`Gracias. ${cuenta ? PIDE_PUBLICAR : `En la mañana le pregunto cómo está. Si necesita algo antes, llame a ${f}.`} 💛`);
    }
    if (c.paso === "como" && soloSaluda(t)) return decir("¡Hola! Cuénteme, ¿cómo está hoy?");
    // Llegó pegado a la respuesta anterior, antes de que pudiera leer la pregunta: es parte de esa respuesta
    const previo = PASOS[PASOS.indexOf(c.paso) - 1];
    // Un «sí» o un «no» solo, pasados dos segundos, ya contesta la pregunta nueva
    const pegado = ahora - new Date(c.paso_en) < (/^(si|no|ya)$/.test(norm(t)) ? 2000 : 6000);
    if (previo && pegado) {
      const { rowCount } = await q("update public.cuidados set dichos = jsonb_set(dichos, array[$2::text], to_jsonb(left(concat_ws('. ', dichos->>($2::text), $3::text), 300))), callar = callar or $4 where id = $1 and paso = $5", [c.id, previo, textoCorto(t, 300), callaHoy(t), c.paso]);
      return rowCount ? decir(pregunta(c.paso, "")) : otraVez();
    }
    // Avanza solo si nadie avanzó antes: dos mensajes seguidos no se saltan una pregunta
    const sigue = PASOS[PASOS.indexOf(c.paso) + 1], dichos = { [c.paso]: textoCorto(t, 300) };
    const { rows: [quedo] } = await q(`update public.cuidados set dichos = dichos || $3::jsonb, callar = callar or $4, paso = coalesce($5, paso), paso_en = $6 where id = $1 and paso = $2 returning callar`,
      [c.id, c.paso, dichos, callaHoy(t), sigue ?? null, ahora]);
    if (!quedo) return otraVez();
    if (sigue) return decir(pregunta(sigue, c.paso === "remedios" ? leer("remedios", t) : ""));
    await decir(quedo.callar ? `Gracias por conversar conmigo. A ${f} solo le digo que me contestó. Hasta mañana. 💛` : `Gracias por conversar conmigo. Se lo cuento a ${f}. Hasta mañana. 💛`);
    await cerrarDia(c, enviar, ahora);
    return true;
  }

  // Terminó hace poco: un audio suyo puede ser la respuesta de la mañana, no una historia para publicar
  if ((audio || norm(t) === "publicar") && await despedida(tel, ahora)) {
    if (norm(t) === "publicar") { await q("delete from public.cuidado_despedidas where telefono = $1", [tel]); return decir(PUBLICARA.replace("en la próxima hora ", "")); }
    const riesgo = peligro(t);
    return decir(riesgo ? AYUDA[riesgo]("Ya no le aviso a nadie: pídale ayuda a alguien cercano.") : `Gracias. ${PIDE_PUBLICAR} 💛`);
  }

  const mios = norm(t).split(" ").length <= 2 ? await filas("select * from public.cuidados where familiar_tel = $1 and estado in ('preguntando', 'activo') order by creado_en", [tel]) : [];
  if (norm(t) === "cuidar") {
    const numero = String(process.env.WHATSAPP_NUMERO || "").replace(/\D/g, "");
    if (!cuenta || !numero) return false;
    if (!(await dentroDelLimite(`cuidar:${tel}`, { max: 5, minutos: 24 * 60 }))) return decir("Hoy ya pidió varios links. Mañana le doy otro. 💛");
    const nueva = nuevaClave();
    await q("insert into public.cuidados (clave, familiar_tel, familiar_nombre, familiar_escribio_en) values ($1, $2, $3, $4)", [nueva, tel, primerNombre(cuenta.nombre), ahora]);
    return decir(`Reenvíe este link a quien quiere acompañar. Tiene que tocarlo y mandar el mensaje que aparece. Yo le explico qué le voy a contar a usted, y parto solo si dice que sí:\n\nhttps://wa.me/${numero}?text=${encodeURIComponent(`Hola SABERES, quiero compañía ${nueva}`)}`);
  }
  if (!mios.length) return false;
  if (quiereParar(t)) { for (const x of mios) { await cierraVinculo(x, "", enviar, ahora); await decir(`Listo. Ya no le escribo a ${x.mayor_nombre} y borré lo que tenía anotado. 💛`); if (x.estado === "activo") await enviar(x.mayor_tel, `${x.familiar_nombre || "Su familiar"} pidió que ya no le escriba en las mañanas. Gracias por conversar conmigo. 💛`); } return true; }
  if (norm(t) === "semana") {
    for (const x of mios) await decir(semana(x.mayor_nombre, await filas(`select dia::text, contesto, contado, comida, remedios, converso from public.cuidado_dias where cuidado_id = $2 and dia > ${DIA_CHILE}::date - 7 order by dia`, [ahora, x.id])));
    return true;
  }
  return false;
}

/** Cada pocos minutos: saluda a quien le toca, recuerda una vez y cierra el día de quien no contestó. Se puede repetir sin duplicar. */
export async function vuelta(enviar, ahora = new Date()) {
  if (!cuidadoPrendido()) return;
  const toca = await filas(`select * from public.cuidados c where estado = 'activo' and paso is null
      and extract(hour from ${DIA_CHILE}) between hora and 19 and (aceptado_en at time zone 'America/Santiago')::date < ${DIA_CHILE}::date
      and not exists (select 1 from public.cuidado_dias d where d.cuidado_id = c.id and d.dia = ${DIA_CHILE}::date)`, [ahora]);
  for (const c of toca) {
    const { rowCount } = await q(`insert into public.cuidado_dias (cuidado_id, dia) values ($2, ${DIA_CHILE}::date) on conflict do nothing`, [ahora, c.id]);
    if (!rowCount) continue;
    const cerrada = ahora - new Date(c.mayor_escribio_en) >= 24 * 3600e3, plantilla = process.env.ZAVU_PLANTILLA_CUIDADO;
    if (cerrada && !plantilla) {
      await alFamiliar(c, `Hoy no pude escribirle a ${c.mayor_nombre}: WhatsApp me deja solo si me escribió en las últimas 24 horas. Llámele, y pídale que me mande un «hola» para seguir mañana.`, enviar, ahora);
      continue;
    }
    await q("update public.cuidados set paso = 'como', paso_en = $2, recordado = false, callar = coalesce(callar_dia = ($2::timestamptz at time zone 'America/Santiago')::date, false), dichos = '{}' where id = $1", [c.id, ahora]);
    const salio = await enviar(c.mayor_tel, `Buenos días, ${c.mayor_nombre}. Soy SABERES, el programa que le acompaña. ¿Cómo amaneció? Me puede escribir o mandar un audio. 💛`, cerrada ? { plantilla, variables: { 1: c.mayor_nombre } } : undefined);
    if (salio === false) {
      await q("update public.cuidados set paso = null where id = $1 and paso = 'como'", [c.id]);
      await alFamiliar(c, `Hoy no pude escribirle a ${c.mayor_nombre}: WhatsApp no recibió el mensaje. Llámele usted.`, enviar, ahora);
    }
  }
  const callados = await filas("select * from public.cuidados where paso is not null and paso_en < $1::timestamptz - interval '2 hours'", [ahora]);
  for (const c of callados) {
    if (c.paso !== "como") { await cerrarDia(c, enviar, ahora); continue; } // contestó una parte: se cuenta lo que alcanzó a decir
    if (!c.recordado) {
      const { rowCount } = await q("update public.cuidados set recordado = true, paso_en = $2 where id = $1 and paso = 'como' and not recordado", [c.id, ahora]);
      // Fuera de sus 24 h no saldría: se espera igual, sin mandarlo
      if (rowCount && ahora - new Date(c.mayor_escribio_en) < 24 * 3600e3) await enviar(c.mayor_tel, `${c.mayor_nombre}, cuando pueda me cuenta cómo está. 💛`);
      continue;
    }
    const { rowCount } = await q("update public.cuidados set paso = null where id = $1 and paso = 'como'", [c.id]);
    if (rowCount) await alFamiliar(c, `${c.mayor_nombre} no me ha contestado hoy. Puede haber salido. Llámele usted.`, enviar, ahora);
  }
  await q("delete from public.cuidado_despedidas where hasta < now()");
  await q("delete from public.cuidado_dias where dia < current_date - 30");
  await q("delete from public.cuidados where (estado in ('invitado', 'preguntando') and creado_en < now() - interval '7 days') or terminado_en < now() - interval '7 days'");
}
