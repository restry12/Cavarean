// SABERES · Soledad: 3 preguntas (UCLA), una vez al mes, con un permiso aparte (sin IA ni terceros)
// Dato sensible. Nadie ve las respuestas ni el puntaje de una persona: el equipo recibe solo cifras de
// grupos de 10 o más, y no pasa ninguna respuesta a los registros del servidor (ver sinRastro).
import { transaccion, una } from "../db.js";
import { REGIONES, regionDe } from "../ortografia.js";
import { ErrorAmable, falla } from "../util.js";

const DIAS_ENTRE = 28;    // entre una respuesta y la siguiente
const DIAS_ESPERA = 30;   // tras un «Ahora no»
const DIAS_CUENTA = 3;    // antes de la primera invitación
const MAX_SALTOS = 2;     // a la segunda vez no se vuelve a invitar
const CON_SOLEDAD = 6;    // de 3 a 9
export const MINIMO = 10; // personas en un grupo para mostrarlo

// Un error de Postgres trae la fila completa en «detail» y el manejador general lo anota.
// De aquí solo sale su código.
export const sinRastro = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (e) {
    if (e instanceof ErrorAmable) throw e;
    throw new Error(`falló bienestar (${e?.code || e?.name || "?"})`);
  }
};

// ---------- GET /api/bienestar: qué mostrarle, nunca lo que respondió ----------
// En un aparato compartido alguien puede estar mirando: ahí no se invita ni se pregunta.
export const estado = sinRastro(async (req, res) => {
  const f = await una(
    `select u.bienestar_desde is not null as participa,
       exists (select 1 from public.bienestar b where b.usuario_id = u.id) as respondio,
       u.bienestar_preguntado_en is null or u.bienestar_preguntado_en <= now() - make_interval(days => $2) as descanso,
       not exists (select 1 from public.bienestar b where b.usuario_id = u.id and b.creado_en > now() - make_interval(days => $3)) as toca,
       not u.bienestar_no_invitar and u.creado_en <= now() - make_interval(days => $4)
         and exists (select 1 from public.certificados c where c.usuario_id = u.id) as invitable
     from public.usuarios u where u.id = $1`, [req.usuario.id, DIAS_ESPERA, DIAS_ENTRE, DIAS_CUENTA]);
  const participa = !!f?.participa;
  let mostrar = null;
  if (f?.descanso && !req.usuario.sesion_compartida) {
    if (participa) mostrar = f.toca ? "preguntas" : null;
    else mostrar = f.invitable ? "permiso" : null;
  }
  res.json({ participa, mostrar, conAcompana: participa && f.respondio });
});

// ---------- POST /api/bienestar-permiso ----------
const PERMISO = {
  // Aceptar dos veces no cambia nada
  si: `update public.usuarios set bienestar_desde = now(), bienestar_preguntado_en = null, bienestar_saltos = 0, bienestar_no_invitar = false
    where id = $1 and bienestar_desde is null`,
  // Dos toques seguidos, o dos pestañas, cuentan como una sola vez. A quien ya participa no le cambia nada.
  "ahora-no": `update public.usuarios set bienestar_preguntado_en = now(), bienestar_saltos = bienestar_saltos + 1,
      bienestar_no_invitar = bienestar_saltos + 1 >= ${MAX_SALTOS}
    where id = $1 and bienestar_desde is null and not bienestar_no_invitar
      and (bienestar_preguntado_en is null or bienestar_preguntado_en <= now() - make_interval(days => ${DIAS_ESPERA}))`,
  no: `update public.usuarios set bienestar_desde = null, bienestar_preguntado_en = now(), bienestar_no_invitar = true where id = $1`,
};

export const permiso = sinRastro(async (req, res) => {
  const respuesta = req.body?.respuesta;
  if (typeof respuesta !== "string" || !Object.hasOwn(PERMISO, respuesta)) throw falla(400, "No entendí su respuesta. ¿Lo intentamos de nuevo?");
  const id = req.usuario.id;
  const participa = await transaccion(async (c) => {
    // Primero la cuenta: su fila queda tomada, y una respuesta que venga llegando espera (ver responder)
    await c.query(PERMISO[respuesta], [id]);
    if (respuesta === "no") await c.query("delete from public.bienestar where usuario_id = $1", [id]);
    const { rows: [u] } = await c.query("select bienestar_desde is not null as si from public.usuarios where id = $1", [id]);
    return !!u?.si;
  });
  res.json({ ok: true, participa });
});

// ---------- POST /api/bienestar: las respuestas, o { saltar: true } ----------
const de1a3 = (x) => Number.isInteger(x) && x >= 1 && x <= 3;

export const responder = sinRastro(async (req, res) => {
  const b = req.body || {}, id = req.usuario.id;
  const saltar = b.saltar === true;
  const conAcompana = b.acompana !== undefined && b.acompana !== null;
  if (!saltar && (![b.faltaCompania, b.dejadoDeLado, b.lejos].every(de1a3) || (conAcompana && !de1a3(b.acompana)))) {
    throw falla(400, "Falta responder una pregunta. ¿Lo intentamos de nuevo?");
  }
  const puntaje = await transaccion(async (c) => {
    // La fila de la cuenta queda tomada: si está retirando el permiso o borrando la cuenta, se espera
    // y no se guarda nada; dos envíos a la vez pasan de a uno. Lo demás se mira DESPUÉS de tomarla.
    const { rows: [u] } = await c.query("select bienestar_desde from public.usuarios where id = $1 for update", [id]);
    if (!u?.bienestar_desde) throw falla(403, "Para esto necesito su permiso. Lo puede dar en Configuración, cuando quiera.");
    if (saltar) {
      await c.query("update public.usuarios set bienestar_preguntado_en = now() where id = $1", [id]);
      return null;
    }
    const { rows: [antes] } = await c.query(
      `select count(*) > 0 as alguna, coalesce(max(creado_en) > now() - make_interval(days => $2), false) as reciente
       from public.bienestar where usuario_id = $1`, [id, DIAS_ENTRE]);
    if (antes.reciente) throw falla(409, "Ya me respondió hace poco, ¡muchas gracias! Le pregunto de nuevo en unas semanas.");
    // «¿SABERES le ha ayudado…?» se pregunta desde la segunda vez
    const { rows: [r] } = await c.query(
      `insert into public.bienestar (usuario_id, falta_compania, dejado_de_lado, lejos, acompana)
       values ($1, $2, $3, $4, $5) returning puntaje`,
      [id, b.faltaCompania, b.dejadoDeLado, b.lejos, conAcompana && antes.alguna ? b.acompana : null]);
    await c.query("update public.usuarios set bienestar_preguntado_en = null where id = $1", [id]);
    return r.puntaje;
  });
  res.json(saltar ? { ok: true } : { ok: true, apoyoPrimero: puntaje >= CON_SOLEDAD });
});

// =========================================================
// Resumen para el equipo
// =========================================================
const SIN_DATO = "Sin dato";
const EDADES = ["Menos de 60", "60 a 69", "70 a 79", "80 o más", SIN_DATO];
const tramoEdad = (e) => (e == null ? SIN_DATO : e < 60 ? EDADES[0] : e < 70 ? EDADES[1] : e < 80 ? EDADES[2] : EDADES[3]);

const redondo = (x) => Math.round(x * 10) / 10;
const promedio = (rs) => redondo(rs.reduce((s, r) => s + r.puntaje, 0) / rs.length);
const porciento = (rs, si) => Math.round((100 * rs.filter(si).length) / rs.length);
const cifras = (rs) => ({ personas: rs.length, promedio: promedio(rs), conSoledad: porciento(rs, (r) => r.puntaje >= CON_SOLEDAD) });
const OCULTO = { personas: null, promedio: null, conSoledad: null };

const pocas = (n) => n > 0 && n < MINIMO;
// ¿Se diferencian en 1 a 9 respuestas? Entonces, restando sus cifras, se sabría de esas pocas personas
function seRestan(a, b) {
  if (Math.abs(a.size - b.size) >= MINIMO) return false;
  let comunes = 0;
  for (const x of a) if (b.has(x)) comunes++;
  return pocas(a.size + b.size - 2 * comunes);
}

/**
 * Un corte (edad, región): qué grupos se pueden mostrar sin que se sepa de menos de 10 personas,
 * ni directo ni restándole al total los grupos que se ven: mientras los ocultos sumen 1 a 9,
 * se oculta también el visible más chico.
 */
function cortar(nombres, grupoDe, ultimas, publicados) {
  const grupos = nombres.map((nombre) => ({ nombre, filas: ultimas.filter((r) => grupoDe(r) === nombre) }));
  for (const g of grupos) {
    g.conjunto = new Set(g.filas);
    g.visible = g.filas.length >= MINIMO && !publicados.some((p) => seRestan(p, g.conjunto));
  }
  const ocultas = () => grupos.reduce((s, g) => s + (g.visible ? 0 : g.filas.length), 0);
  while (grupos.some((g) => g.visible) && pocas(ocultas())) {
    grupos.filter((g) => g.visible).reduce((a, b) => (b.filas.length < a.filas.length ? b : a)).visible = false;
  }
  publicados.push(...grupos.filter((g) => g.visible).map((g) => g.conjunto));
  return grupos;
}

// ---------- De un resumen al siguiente ----------
// Comparar el de ayer con el de hoy tampoco puede decir qué respondió alguien. Por eso se anota qué se mostró
// (cuántas personas y hasta cuándo) y se exige que cada parte siga igual o tenga 10 respuestas nuevas.
const RESTO = "(resto)"; // lo que no se mostró: se sabe restando
const anotar = (rs) => ({ personas: rs.length, hasta: Math.max(0, ...rs.map((r) => r.creado ?? 0)) });
const nuevas = (visto, rs) => rs.filter((r) => r.creado > visto.hasta).length;
const sinCambioChico = (visto, rs) => nuevas(visto, rs) >= MINIMO || (nuevas(visto, rs) === 0 && rs.length === visto.personas);

/** ¿Se puede renovar este corte? Se revisan las partes que se mostraron la vez pasada, y también el resto. */
function renovable(vistos, ultimas, grupoDe) {
  if (!vistos) return true;
  const parte = (r) => (Object.hasOwn(vistos, grupoDe(r)) ? grupoDe(r) : RESTO);
  return Object.entries(vistos).every(([nombre, visto]) => sinCambioChico(visto, ultimas.filter((r) => parte(r) === nombre)));
}
function anotarCorte(visibles, ultimas, grupoDe) {
  const vistos = Object.fromEntries(visibles.map((nombre) => [nombre, anotar(ultimas.filter((r) => grupoDe(r) === nombre))]));
  return { ...vistos, [RESTO]: anotar(ultimas.filter((r) => !visibles.includes(grupoDe(r)))) };
}

/**
 * @param {{ persona: string, puntaje: number, acompana: number|null, edad: number|null, comuna: string, creado: number }[]} respuestas
 *   de la más antigua a la más nueva
 * @param {{ datos: object, vistos: object }|null} previo lo último que se mostró
 * @returns {{ datos: object, vistos: object }|null} null: siga mostrando el anterior
 * Un grupo vacío y uno de 1 a 9 personas se ven igual: así no se sabe si hay alguien.
 * Todo se renueva junto o no cambia nada: ocultar solo el grupo que cambió poco no basta (se saca restando),
 * y una lista vieja al lado de una nueva también se puede cruzar.
 */
export function resumir(respuestas, previo = null) {
  const personas = new Map();
  for (const r of respuestas) personas.set(r.persona, [...(personas.get(r.persona) || []), r]);
  const todas = [...personas.values()];
  const ultimas = todas.map((rs) => rs.at(-1));
  if (previo && nuevas(previo.vistos.total, ultimas) < MINIMO) return null;
  const hay = ultimas.length >= MINIMO;
  // Todo lo que ya se muestra: cada grupo nuevo se compara con esto
  const publicados = hay ? [new Set(ultimas)] : [];
  const { personas: participantes, ...general } = hay ? cifras(ultimas) : OCULTO;
  const datos = { minimo: MINIMO, participantes, ...general }, vistos = { total: anotar(ultimas) };
  const partes = {
    porEdad: (r) => tramoEdad(r.edad),
    porRegion: (r) => regionDe(r.comuna) || SIN_DATO,
    // Quienes respondieron dos veces o más, y el resto (una sola vez)
    cambio: (r) => (personas.get(r.persona).length > 1 ? "repite" : "una"),
  };
  const repiten = todas.filter((rs) => rs.length > 1);
  const segundas = repiten.map((rs) => rs[1]); // quiénes entraron a «cambio»: de ellas depende el promedio de la primera vez
  const opinan = ultimas.filter((r) => r.acompana != null);
  if (previo) {
    const v = previo.vistos;
    if (!Object.entries(partes).every(([clave, grupoDe]) => renovable(v[clave], ultimas, grupoDe))) return null;
    if ((v.segundas && !sinCambioChico(v.segundas, segundas)) || (v.acompana && !sinCambioChico(v.acompana, opinan))) return null;
  }

  const corte = (clave, nombres) => {
    const grupoDe = partes[clave];
    const grupos = cortar(nombres, grupoDe, ultimas, publicados);
    datos[clave] = grupos.map((g) => ({ grupo: g.nombre, ...(g.visible ? cifras(g.filas) : OCULTO) }));
    vistos[clave] = anotarCorte(grupos.filter((g) => g.visible).map((g) => g.nombre), ultimas, grupoDe);
  };
  corte("porEdad", EDADES);
  corte("porRegion", [...REGIONES, SIN_DATO]);

  const primeras = repiten.map((rs) => rs[0]), finales = repiten.map((rs) => rs.at(-1));
  const hayCambio = repiten.length >= MINIMO && ![primeras, finales].some((rs) => publicados.some((p) => seRestan(p, new Set(rs))));
  datos.cambio = {
    personas: hayCambio ? repiten.length : null,
    promedioPrimera: hayCambio ? promedio(primeras) : null, promedioUltima: hayCambio ? promedio(finales) : null,
  };
  vistos.cambio = anotarCorte(hayCambio ? ["repite"] : [], ultimas, partes.cambio);
  if (hayCambio) vistos.segundas = anotar(segundas);

  const hayOpinion = opinan.length >= MINIMO;
  const opina = (n) => (hayOpinion ? porciento(opinan, (r) => r.acompana === n) : null);
  datos.acompana = { personas: hayOpinion ? opinan.length : null, nada: opina(1), unPoco: opina(2), mucho: opina(3) };
  if (hayOpinion) vistos.acompana = anotar(opinan);
  return { datos, vistos };
}

// ---------- GET /api/admin-bienestar (soloEquipo) ----------
// No es en vivo. «historia»: el total de cada vez que se renovó (la evolución en el tiempo, sin mostrar nada nuevo).
export const resumenEquipo = sinRastro(async (_req, res) => {
  const datos = await transaccion(async (c) => {
    await c.query("select pg_advisory_xact_lock(hashtext('bienestar_resumen'))"); // de a uno: comparan con lo último mostrado
    const previo = (await c.query("select datos, vistos from public.bienestar_resumen")).rows[0] || null;
    const { rows } = await c.query(`select b.usuario_id as persona, b.puntaje, b.acompana, u.edad, u.comuna, extract(epoch from b.creado_en)::float8 as creado
      from public.bienestar b join public.usuarios u on u.id = b.usuario_id
      where u.bienestar_desde is not null order by b.creado_en, b.id`);
    const r = resumir(rows, previo);
    if (!r) return previo.datos;
    if (r.datos.participantes === null) return { ...r.datos, historia: [], actualizado: null };
    const { rows: [{ dia }] } = await c.query("select to_char(now() at time zone 'America/Santiago', 'YYYY-MM-DD') as dia");
    const { participantes, promedio, conSoledad } = r.datos;
    const datos = { ...r.datos, historia: [...(previo?.datos.historia || []), { dia, participantes, promedio, conSoledad }], actualizado: dia };
    await c.query(`insert into public.bienestar_resumen (datos, vistos) values ($1, $2)
      on conflict (id) do update set datos = excluded.datos, vistos = excluded.vistos, hecho_en = now()`, [JSON.stringify(datos), JSON.stringify(r.vistos)]);
    return datos;
  });
  res.json(datos);
});
