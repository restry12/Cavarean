// SABERES · Dashboard del equipo: POST /api/admin-indicadores (quienMira: el equipo, o una llave que solo mira)
// Trae lo medido, lo resume (../indicadores.js) y manda solo cifras: nunca nombres, teléfonos ni ids de personas.
// Van por POST para que los filtros no queden en ninguna dirección ni registro.
import { filas, una } from "../db.js";
import { APARATOS, calcular, DIA, EDADES, PERIODOS, PLANES, SIN_DATO, TEMAS, tramoEdad } from "../indicadores.js";
import { bienestarDeEjemplo, datosDeEjemplo } from "../ejemplo.js";
import { comunaOficial, regionDe, REGIONES } from "../ortografia.js";
import { falla } from "../util.js";
import { anotarQueMiro } from "./admin.js";

// Las cuentas de la semilla (base-de-datos/datos-de-ejemplo.sql) no son personas. Las del equipo, tampoco cuentan como uso:
// CUENTAS_EQUIPO=+56911112222,+56933334444 (el teléfono o el id de cada una)
const SEMILLA = ["u-rosa", "u-equipo", "u-luis", "u-carmen"];
export function cuentasEquipo(texto = process.env.CUENTAS_EQUIPO) {
  const todas = String(texto || "").split(",").map((x) => x.trim()).filter(Boolean), ids = todas.filter((x) => /^u-/.test(x));
  return { ids, telefonos: todas.filter((x) => !/^u-/.test(x)).map((x) => x.replace(/\D/g, "")).filter((x) => x.length >= 8).map((x) => `+${x.length === 9 ? "56" : ""}${x}`) };
}
async function noCuentan() {
  const { ids, telefonos } = cuentasEquipo();
  const suyas = telefonos.length ? await filas("select id from public.usuarios where telefono = any($1)", [telefonos]) : [];
  return [...SEMILLA, ...ids, ...suyas.map((x) => x.id)];
}

export function leerFiltros(b) {
  const x = b && typeof b === "object" && !Array.isArray(b) ? b : {};
  const de = (clave, validos) => {
    const v = x[clave];
    if (v == null || v === "") return "";
    if (typeof v !== "string" || (validos && !validos.includes(v))) throw falla(400, "Ese filtro no existe.");
    return v;
  };
  const dias = x.dias ?? 30;
  if (!PERIODOS.includes(dias)) throw falla(400, "Ese período no existe.");
  const comuna = de("comuna");
  if (comuna && !regionDe(comuna)) throw falla(400, "Esa comuna no existe.");
  const convenio = de("convenio");
  if (convenio.length > 80) throw falla(400, "Ese convenio no existe.");
  return { dias, region: de("region", [...REGIONES, SIN_DATO]), comuna: comuna && comunaOficial(comuna), edad: de("edad", EDADES),
    plan: de("plan", PLANES), aparato: de("aparato", APARATOS), tema: de("tema", TEMAS), convenio };
}

const MS = (c) => `(extract(epoch from ${c}) * 1000)::float8`;
const numero = (r, ...claves) => { for (const k of claves) r[k] = Number(r[k]); return r; };

// Con 13 meses guardados (limpiar_medicion) alcanza para el año. Se pide solo lo que el período necesita,
// salvo las visitas: dicen quién volvió, desde que se registró.
async function traer(dias) {
  const fuera = await noCuentan();
  const desde = `now() - interval '${2 * dias + 1} days'`; // el período y el anterior. «dias» sale de PERIODOS
  const [inicio, personas, visitas, pantallas, guias, sesiones, pasos, historias, escuchas, meGusta, respuestas, saltadas, certificados, eventos, ensenaron, gracias, pagos, ia, iaTiempos,
    mensajes, movimientos, cobros, convenios, alarmas] = await Promise.all([
    una(`select ${MS("min(inicio)")} as t from public.visitas`),
    // Convenio, igual que en «Mi plan»: mientras su organización pague. Quien después paga por su cuenta es Persona, aunque conserve el código
    filas(`select u.id, ${MS("u.creado_en")} as t, u.edad, u.comuna, u.medicion as mide,
        case when u.estado_acceso = 'activo' and u.acceso_hasta > now() then case when o.acceso_hasta > now() and u.acceso_hasta <= o.acceso_hasta then 'Convenio' else 'Persona' end else 'Gratis' end as plan,
        o.organizacion as convenio
      from public.usuarios u left join public.codigos_acceso o on o.codigo = u.codigo_acceso where u.id <> all($1)`, [fuera]),
    filas(`select id, usuario_id as u, ${MS("inicio")} as t, activo_ms as ms, aparato, letra, voz, origen, campana, to_char(inicio at time zone 'America/Santiago', 'YYYY-MM-DD') as f,
        extract(isodow from inicio at time zone 'America/Santiago')::int - 1 as dia, extract(hour from inicio at time zone 'America/Santiago')::int as hora
      from public.visitas where activo_ms > 0 and (usuario_id is null or usuario_id <> all($1))`, [fuera]),
    filas(`select p.visita_id as v, p.pantalla as p, p.activo_ms as ms from public.visita_pantallas p join public.visitas v on v.id = p.visita_id where v.inicio > ${desde}`),
    filas(`select id, titulo, categoria as tema, cardinality(pasos) as pasos, estado = 'publicada' as publicada, origen, autor_id as u,
        ${MS("creado_en")} as creada, ${MS("publicada_en")} as salio, revision is not null or riesgo = 'alto' as revisada from public.guias where estado <> 'borrador'`),
    filas(`select s.id, s.visita_id as v, s.usuario_id as u, s.guia_id as g, s.activo_ms as ms, s.pasos_total as total, s.paso_max as max, s.ayudas as ay, s.terminada_en is not null as ok
      from public.guia_sesiones s`),
    filas(`select p.sesion_id as s, p.paso, p.activo_ms as ms, p.ayudas as ay from public.guia_pasos p join public.guia_sesiones s on s.id = p.sesion_id where s.inicio > ${desde}`),
    filas(`select id, titulo, segundos as seg, origen, autor_id as u, ${MS("coalesce(publicada_en, creado_en)")} as t from public.historias where estado = 'publicada'`),
    filas(`select visita_id as v, historia_id as h, escuchado_ms as ms, hasta_pct as pct from public.historia_sesiones where inicio > ${desde} and escuchado_ms > 0`),
    filas(`select historia_id as h, case when propietario_clave like 'usuario:%' then substr(propietario_clave, 9) end as u, ${MS("creado_en")} as t from public.historias_me_gusta where creado_en > ${desde}`),
    filas(`select usuario_id as u, guia_id as g, momento as m, valor as x, ${MS("creado_en")} as t from public.respuestas_aprendizaje where usuario_id <> all($1)`, [fuera]),
    filas(`select usuario_id as u, guia_id as g, momento as m, ${MS("creado_en")} as t from public.seguimiento_saltado where usuario_id <> all($1)`, [fuera]),
    filas(`select usuario_id as u, guia_id as g, ${MS("emitido_en")} as t from public.certificados where emitido_en > ${desde} and (usuario_id is null or usuario_id <> all($1))`, [fuera]),
    filas(`select visita_id as v, tipo from public.eventos_uso where creado_en > ${desde}`),
    filas(`select autor_id as u, categoria as tema, ${MS("coalesce(publicada_en, creado_en)")} as t from public.guias where estado = 'publicada' and autor_id is not null and autor_id <> all($1)`, [fuera]),
    filas(`select autor_id as u, ${MS("creado_en")} as t from public.gracias where creado_en > ${desde} and autor_id <> all($1)`, [fuera]),
    // Todos los pagos: dicen quién paga por primera vez, quién renovó y cuánto entró cada mes
    filas(`select usuario_id as u, monto, medio, ${MS("creado_en")} as t, ${MS("periodo_desde")} as de, ${MS("periodo_hasta")} as a from public.pagos where usuario_id <> all($1)`, [fuera]),
    filas(`select ${MS("date_trunc('hour', creado_en)")} as t, servicio, coalesce(sum(costo_usd), 0)::float8 as usd, count(*)::int as n, count(*) filter (where not ok)::int as fallas, coalesce(sum(unidades), 0)::float8 as unidades
      from public.uso_ia where creado_en > ${desde} group by 1, 2`),
    filas(`select servicio, percentile_cont(0.5) within group (order by ms) as tipico, percentile_cont(0.9) within group (order by ms) as lento
      from public.uso_ia where creado_en > now() - interval '${dias} days' and ok and ms is not null group by 1`),
    filas(`select usuario_id as u, tipo, resultado as r, ms, ${MS("creado_en")} as t from public.mensajes_whatsapp where creado_en > ${desde} and (usuario_id is null or usuario_id <> all($1))`, [fuera]),
    filas(`select usuario_id as u, tipo, plan, monto, ${MS("creado_en")} as t from public.movimientos_cuenta where usuario_id is null or usuario_id <> all($1)`, [fuera]),
    filas(`select usuario_id as u, estado, ${MS("creado_en")} as t from public.cobros where creado_en > ${desde} and (usuario_id is null or usuario_id <> all($1))`, [fuera]),
    filas(`select organizacion as nombre, sum(cupos)::int as cupos, sum(usados)::int as usados, ${MS("max(acceso_hasta)")} as hasta, bool_or(activo and acceso_hasta > now()) as vigente from public.codigos_acceso group by 1`),
    filas(`select nivel, ${MS("creado_en")} as t, ${MS("atendida_en")} as atendida from public.alarmas`),
  ]);
  for (const p of personas) {
    const region = regionDe(p.comuna);
    Object.assign(p, { creado: p.t, region: region ?? SIN_DATO, comuna: region ? comunaOficial(p.comuna) : "", tramo: tramoEdad(p.edad) });
  }
  for (const v of visitas) numero(v, "t");
  const usd = (x) => (Number(x) > 0 ? Number(x) : null);
  return { desde: inicio?.t ?? null, personas, visitas, pantallas, guias, sesiones, pasos, historias, escuchas, meGusta, respuestas, saltadas, certificados, eventos, ensenaron, gracias, pagos, ia, iaTiempos,
    mensajes, movimientos, cobros, convenios, alarmas, precios: { voz: usd(process.env.VOZ_USD_MIL_LETRAS), transcripcion: usd(process.env.AUDIO_USD_HORA) } };
}

export async function indicadores(req, res) {
  const f = leerFiltros(req.body);
  if (req.body?.ejemplo === true) {
    // La hora va con el día: durante el mismo día siempre salen las mismas cifras
    const ahora = Math.floor(Date.now() / DIA) * DIA;
    return res.json({ ejemplo: true, ...calcular(datosDeEjemplo(ahora), f, ahora), bienestar: bienestarDeEjemplo(ahora) });
  }
  await anotarQueMiro(req.quien, "ver los indicadores");
  res.json({ ejemplo: false, ...calcular(await traer(f.dias), f) });
}
