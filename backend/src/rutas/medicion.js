// SABERES · Medición de uso: visitas, tiempo activo, guías, historias y eventos (sin IA ni terceros)
// El navegador manda TOTALES acumulados y la base guarda el mayor: repetir un envío, o que llegue
// atrasado, no cuenta doble. Nada de lo que llega es de confianza: lo que no sirve se ignora.
import { transaccion } from "../db.js";
import { MINUTOS_COMPARTIDA, tokenDe } from "../sesion.js";
import { falla, hashToken, ipDe } from "../util.js";

const TOPE_MS = 12 * 60 * 60 * 1000; // por visita
const MARGEN_MS = 60 * 1000;         // sobre el tiempo real desde que empezó la visita
const MAX = { pantallas: 40, guias: 30, historias: 30, eventos: 30, pasos: 60, ayudas: 999 };
const APARATOS = new Set(["celular", "tablet", "computador"]);
const EVENTOS = new Set(["registro_empezado", "registro_terminado", "ensenar_empezado", "ensenar_publicado", "busqueda_sin_resultado",
  "busqueda_con_resultado", "limite_gratis", "microfono_fallo", "sin_conexion", "certificado_descargado"]);
const ORIGENES = new Set(["directo", "buscador", "redes", "whatsapp", "convenio", "compartido", "campana", "otro"]);

// ---------- Revisar lo que llega ----------
const esObjeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const uuid = (x) => (typeof x === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x) ? x.toLowerCase() : null);
export const idTexto = (x) => (typeof x === "string" && /^[\w-]{1,80}$/.test(x) ? x : null);
const entero = (x, max) => (Number.isFinite(x) ? Math.min(max, Math.max(0, Math.trunc(x))) : 0);
const siNo = (x) => (typeof x === "boolean" ? x : null);

// Los que sirven de una lista, sin ids repetidos y hasta el máximo
function lista(x, max, leer) {
  const buenos = new Map();
  for (const e of Array.isArray(x) ? x.slice(0, max) : []) {
    const id = esObjeto(e) && uuid(e.id);
    const fila = id && !buenos.has(id) && leer(e);
    if (fila) buenos.set(id, { id, ...fila });
  }
  return [...buenos.values()];
}

/** Lo que mandó la página, ya revisado. null: no se sabe de qué visita es. */
export function leerMedicion(b) {
  const v = esObjeto(b) && esObjeto(b.visita) ? b.visita : null;
  const id = uuid(v?.id);
  if (!id) return null;
  const pasos = [];
  const guias = lista(b.guias, MAX.guias, (g) => {
    const guia = idTexto(g.guiaId);
    if (!guia) return null;
    const total = entero(g.pasosTotal, MAX.pasos);
    const tope = total || MAX.pasos;
    for (const [n, p] of esObjeto(g.pasos) ? Object.entries(g.pasos) : []) {
      if (!/^[1-9]\d?$/.test(n) || Number(n) > tope || !esObjeto(p)) continue;
      pasos.push({ sesion: uuid(g.id), guia, paso: Number(n), ms: entero(p.activoMs, TOPE_MS), ayudas: entero(p.ayudas, MAX.ayudas) });
    }
    return {
      guia, ms: entero(g.activoMs, TOPE_MS), total, paso_max: entero(g.pasoMax, tope),
      ayudas: entero(g.ayudas, MAX.ayudas), terminada: g.terminada === true,
    };
  });
  return {
    visita: {
      id, ms: entero(v.activoMs, TOPE_MS), aparato: APARATOS.has(v.aparato) ? v.aparato : null,
      letra: entero(v.letra, 2), voz: siNo(v.voz), vozLenta: siNo(v.vozLenta),
      origen: ORIGENES.has(v.origen) ? v.origen : null,
      campana: typeof v.campana === "string" && /^[a-z0-9_-]{1,40}$/.test(v.campana) ? v.campana : null,
    },
    pantallas: (esObjeto(b.pantallas) ? Object.entries(b.pantallas) : [])
      .filter(([pantalla, ms]) => /^[a-z-]{1,40}$/.test(pantalla) && entero(ms, TOPE_MS) > 0)
      .slice(0, MAX.pantallas).map(([pantalla, ms]) => ({ pantalla, ms: entero(ms, TOPE_MS) })),
    guias, pasos,
    historias: lista(b.historias, MAX.historias, (h) => idTexto(h.historiaId)
      && { historia: h.historiaId, ms: entero(h.escuchadoMs, TOPE_MS), pct: entero(h.hastaPct, 100) }),
    eventos: lista(b.eventos, MAX.eventos, (e) => EVENTOS.has(e.tipo) && { tipo: e.tipo }),
  };
}

// ---------- Límites ----------
// En memoria y no en la tabla de límites: esto llega cada 30 segundos por persona y no vale una
// escritura extra. Amplios: un centro entero comparte el WiFi. La IP no se guarda en la base.
const VENTANA_MS = 10 * 60 * 1000;
const POR_VISITA = 120, POR_IP = 3000;
const VISITAS_POR_IP = 300;     // visitas distintas: inventar ids no sirve para llenar la base
const PASOS_SIN_SESION = 200;   // por envío
const MAX_CUENTAS = 50000;      // con esto lleno se deja de medir lo nuevo, y el servidor sigue liviano
const cuentas = new Map();
setInterval(() => { const ahora = Date.now(); for (const [k, c] of cuentas) if (c.hasta < ahora) cuentas.delete(k); }, 60 * 1000).unref();
const muchos = () => falla(429, "Llegaron muchos datos seguidos. Espere unos minutos, por favor.");
const vigente = (clave) => (cuentas.get(clave)?.hasta ?? 0) >= Date.now();
function contar(clave, max) {
  const ahora = Date.now();
  let c = cuentas.get(clave);
  if (!c || c.hasta < ahora) {
    if (!c && cuentas.size >= MAX_CUENTAS) throw muchos();
    cuentas.set(clave, c = { n: 0, hasta: ahora + VENTANA_MS });
  }
  if (++c.n > max) throw muchos();
}

// ---------- Guardar ----------
// La persona del token, SIN renovar ni borrar la sesión (en un aparato compartido se cierra sola tras
// 30 minutos sin uso: medir no es usar). No importa si su acceso venció. «for share»: si justo está
// apagando la medición o borrando su cuenta, se espera a que termine y no se guarda nada después.
const PERSONA = `select u.id, u.medicion
  from public.sesiones s join public.usuarios u on u.id = s.usuario_id
  where s.token_hash = $1 and s.vence_en > now()
    and (not s.compartida or s.ultimo_uso > now() - make_interval(mins => $2))
  for share of u`;

// Nunca más tiempo que el real desde que empezó la visita
const TOPE = `least(${TOPE_MS}, floor(extract(epoch from now() - v.inicio) * 1000) + ${MARGEN_MS})::int`;
// Con dueño, solo escribe su dueño (si no, no devuelve nada). Sin dueño y con sesión, se adopta.
// Aparato y ajustes: los del envío más nuevo (el de más tiempo).
const VISITA = `with previa as (select usuario_id from public.visitas where id = $1)
  insert into public.visitas as v (id, usuario_id, activo_ms, aparato, letra, voz, voz_lenta, origen, campana)
  values ($1, $2, least($3::int, ${MARGEN_MS}), $4, $5, $6, $7, $8, $9)
  on conflict (id) do update set
    usuario_id = coalesce(v.usuario_id, excluded.usuario_id),
    origen = coalesce(v.origen, excluded.origen), campana = coalesce(v.campana, excluded.campana),
    ultimo = case when least($3::int, ${TOPE}) > v.activo_ms then now() else v.ultimo end,
    activo_ms = greatest(v.activo_ms, least($3::int, ${TOPE})),
    aparato = case when $3::int >= v.activo_ms then coalesce(excluded.aparato, v.aparato) else v.aparato end,
    letra = case when $3::int >= v.activo_ms then excluded.letra else v.letra end,
    voz = case when $3::int >= v.activo_ms then coalesce(excluded.voz, v.voz) else v.voz end,
    voz_lenta = case when $3::int >= v.activo_ms then coalesce(excluded.voz_lenta, v.voz_lenta) else v.voz_lenta end
  where v.usuario_id is null or v.usuario_id = excluded.usuario_id
  returning ${TOPE} as tope, (select usuario_id from previa) is distinct from $2::text as adoptar`;

const ADOPTAR = `with g as (update public.guia_sesiones set usuario_id = $2 where visita_id = $1 and usuario_id is null),
       h as (update public.historia_sesiones set usuario_id = $2 where visita_id = $1 and usuario_id is null)
  update public.eventos_uso set usuario_id = $2 where visita_id = $1 and usuario_id is null`;

const PANTALLAS = `insert into public.visita_pantallas as p (visita_id, pantalla, activo_ms)
  select $1, x.pantalla, least(x.ms, $3) from jsonb_to_recordset($2::jsonb) x(pantalla text, ms int)
  on conflict (visita_id, pantalla) do update set activo_ms = excluded.activo_ms where p.activo_ms < excluded.activo_ms`;

// Una guía que no existe (o que se está borrando: «skip locked») se salta sin botar el resto.
// Un id que ya es de otra visita, o de otra guía, no se toca. «ultimo» cambia solo si algo creció:
// cada envío repite todas las guías de la visita.
const GUIAS = `insert into public.guia_sesiones as s (id, visita_id, usuario_id, guia_id, activo_ms, pasos_total, paso_max, ayudas, terminada_en)
  select x.id, $1, $4, g.id, least(x.ms, $3), x.total, x.paso_max, x.ayudas, case when x.terminada then now() end
  from jsonb_to_recordset($2::jsonb) x(id uuid, guia text, ms int, total smallint, paso_max smallint, ayudas smallint, terminada boolean)
  join public.guias g on g.id = x.guia
  for key share of g skip locked
  on conflict (id) do update set
    ultimo = now(),
    activo_ms = greatest(s.activo_ms, excluded.activo_ms),
    pasos_total = greatest(s.pasos_total, excluded.pasos_total),
    paso_max = greatest(s.paso_max, excluded.paso_max),
    ayudas = greatest(s.ayudas, excluded.ayudas),
    terminada_en = coalesce(s.terminada_en, excluded.terminada_en)
  where s.visita_id = excluded.visita_id and s.guia_id = excluded.guia_id
    and (s.activo_ms < excluded.activo_ms or s.pasos_total < excluded.pasos_total or s.paso_max < excluded.paso_max
      or s.ayudas < excluded.ayudas or (s.terminada_en is null and excluded.terminada_en is not null))`;

const PASOS = `insert into public.guia_pasos as p (sesion_id, paso, activo_ms, ayudas)
  select s.id, x.paso, least(x.ms, $3), x.ayudas
  from jsonb_to_recordset($2::jsonb) x(sesion uuid, guia text, paso smallint, ms int, ayudas smallint)
  join public.guia_sesiones s on s.id = x.sesion and s.visita_id = $1 and s.guia_id = x.guia
  on conflict (sesion_id, paso) do update set
    activo_ms = greatest(p.activo_ms, excluded.activo_ms), ayudas = greatest(p.ayudas, excluded.ayudas)
  where p.activo_ms < excluded.activo_ms or p.ayudas < excluded.ayudas`;

const HISTORIAS = `insert into public.historia_sesiones as s (id, visita_id, usuario_id, historia_id, escuchado_ms, hasta_pct)
  select x.id, $1, $4, h.id, least(x.ms, $3), x.pct
  from jsonb_to_recordset($2::jsonb) x(id uuid, historia text, ms int, pct smallint)
  join public.historias h on h.id = x.historia
  for key share of h skip locked
  on conflict (id) do update set
    ultimo = now(),
    escuchado_ms = greatest(s.escuchado_ms, excluded.escuchado_ms),
    hasta_pct = greatest(s.hasta_pct, excluded.hasta_pct)
  where s.visita_id = excluded.visita_id and s.historia_id = excluded.historia_id
    and (s.escuchado_ms < excluded.escuchado_ms or s.hasta_pct < excluded.hasta_pct)`;

const EVENTOS_SQL = `insert into public.eventos_uso (id, visita_id, usuario_id, tipo)
  select x.id, $1, $3, x.tipo from jsonb_to_recordset($2::jsonb) x(id uuid, tipo text)
  on conflict (id) do nothing`;

// ---------- POST /api/medir (sesión opcional, que no se renueva) ----------
// Con un token que ya no sirve no se guarda nada: puede ser otra pestaña de alguien que borró su cuenta,
// y cada envío trae la visita entera. Se responde igual, para que la página no insista.
export async function medir(req, res) {
  contar(`ip:${ipDe(req)}`, POR_IP);
  const m = leerMedicion(req.body);
  if (!m) throw falla(400, "No entendí lo que me mandó.");
  const { visita: v } = m;
  // Primero el tope de la conexión: una visita rechazada no queda anotada como ya vista
  if (!vigente(`visita:${v.id}`)) contar(`nuevas:${ipDe(req)}`, VISITAS_POR_IP);
  contar(`visita:${v.id}`, POR_VISITA);
  const token = tokenDe(req);
  await transaccion(async (c) => {
    const u = token ? (await c.query(PERSONA, [hashToken(token), MINUTOS_COMPARTIDA])).rows[0] : null;
    if (token && !u?.medicion) return;
    if (!u) m.pasos.length = Math.min(m.pasos.length, PASOS_SIN_SESION);
    const quien = u?.id ?? null;
    const { rows: [fila] } = await c.query(VISITA, [v.id, quien, v.ms, v.aparato, v.letra, v.voz, v.vozLenta, v.origen, v.campana]);
    if (!fila) return; // la visita es de otra persona
    if (fila.adoptar) await c.query(ADOPTAR, [v.id, quien]);
    if (m.pantallas.length) await c.query(PANTALLAS, [v.id, JSON.stringify(m.pantallas), fila.tope]);
    if (m.guias.length) await c.query(GUIAS, [v.id, JSON.stringify(m.guias), fila.tope, quien]);
    if (m.pasos.length) await c.query(PASOS, [v.id, JSON.stringify(m.pasos), fila.tope]);
    if (m.historias.length) await c.query(HISTORIAS, [v.id, JSON.stringify(m.historias), fila.tope, quien]);
    if (m.eventos.length) await c.query(EVENTOS_SQL, [v.id, JSON.stringify(m.eventos), quien]);
  });
  res.json({ ok: true });
}

// ---------- POST /api/medicion: «Ayudar a mejorar SABERES con mi uso» ----------
// Apagarla borra también lo medido y lo respondido
export async function medicion(req, res) {
  const activa = req.body?.activa;
  if (typeof activa !== "boolean") throw falla(400, "Dígame si quiere ayudar con su uso: sí o no.");
  const id = req.usuario.id;
  await transaccion(async (c) => {
    // Primero la cuenta: su fila queda tomada y un envío que venga llegando espera (ver PERSONA)
    await c.query("update public.usuarios set medicion = $2 where id = $1", [id, activa]);
    if (activa) return;
    await c.query("delete from public.visitas where usuario_id = $1", [id]);
    await c.query("delete from public.respuestas_aprendizaje where usuario_id = $1", [id]);
    await c.query("delete from public.seguimiento_saltado where usuario_id = $1", [id]);
    await c.query("delete from public.mensajes_whatsapp where usuario_id = $1", [id]);
  });
  res.json({ ok: true, medicion: activa });
}
