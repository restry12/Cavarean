// SABERES · Indicadores: de lo medido a las cifras del dashboard (sin base ni red: ver rutas/indicadores.js)
// Reales y de ejemplo pasan por este mismo cálculo. De aquí nunca sale quién es una persona: solo cifras
// de grupos. Un grupo de 1 a 4 personas viene en null, y ninguna cifra de aprendizaje sale de menos de 5.
export const MINIMO = 5;
export const DIA = 24 * 60 * 60 * 1000;
export const PERIODOS = [7, 30, 90, 365];
export const EDADES = ["Menos de 60", "60 a 69", "70 a 79", "80 o más", "Sin dato"];
export const PLANES = ["Gratis", "Convenio", "Persona"];
export const APARATOS = ["celular", "tablet", "computador"];
export const TEMAS = ["cocina", "oficios", "huerto", "hogar", "digital", "historias"];
export const SIN_DATO = "Sin dato";
const ENTENDIO = 60; // de 100
const PESOS = { comprension: 40, practica: 30, recuerdo: 20, avance: 10 };

export const tramoEdad = (e) => (e == null ? EDADES[4] : e < 60 ? EDADES[0] : e < 70 ? EDADES[1] : e < 80 ? EDADES[2] : EDADES[3]);

// ---------- Herramientas ----------
const suma = (a) => a.reduce((s, x) => s + x, 0);
const prom = (a) => (a.length ? suma(a) / a.length : null);
const pct = (a, b) => (b ? (100 * a) / b : null);
function agrupar(lista, clave) {
  const m = new Map();
  for (const x of lista) { const k = clave(x); if (m.has(k)) m.get(k).push(x); else m.set(k, [x]); }
  return m;
}
const distintos = (lista, clave) => new Set(lista.map(clave).filter((x) => x != null)).size;

// Pantallas de la página, juntas como las entiende el equipo
const SECCIONES = [
  ["Guías paso a paso", /^(guia|logro|guia-joven|gracias-joven)$/],
  ["Historias", /^(historias|contar-historia)$/],
  ["Explorar guías", /^(aprender|jovenes)$/],
  ["Enseñar", /^(ensenar|ordenando|guia-creada|publicada|leccion)$/],
  ["Portada, entrar y crear cuenta", /^(bienvenida|entrar.*|registro.*|sin-acceso|transicion)$/],
];
const seccionDe = (p) => SECCIONES.find(([, r]) => r.test(p))?.[0] ?? "Inicio y Mi espacio";

// ---------- Índice de aprendizaje ----------
// Cuatro partes con distinto peso. Si una no tiene respuestas, las demás se reparten su peso; con menos de la
// mitad del peso no hay índice (que alguien termine una guía no dice que aprendió).
export function indice(respuestas, abiertas, terminadas) {
  const de = (...m) => respuestas.filter((r) => m.includes(r.m)).map((r) => r.x);
  const p = prom(de("practica"));
  const partes = {
    comprension: prom(de("comprension")), practica: p == null ? null : p * 100,
    recuerdo: prom(de("recuerdo7", "recuerdo30")), avance: pct(terminadas, abiertas),
  };
  const hay = Object.keys(PESOS).filter((k) => partes[k] != null);
  const peso = suma(hay.map((k) => PESOS[k]));
  return { ...partes, total: peso >= 50 ? suma(hay.map((k) => partes[k] * PESOS[k])) / peso : null };
}

// Lo que una persona hizo con una guía, juntas todas las veces que la abrió (sin cuenta: por visita). Quien la
// termina al segundo intento la terminó. El tiempo y las ayudas, en cambio, van por cada vez que se abre:
// sumados crecerían solo por mirar un período más largo.
function aperturas(sesiones) {
  return [...agrupar(sesiones, (s) => `${s.u ?? s.v}|${s.g}`).values()].map((ss) => ({
    u: ss[0].u, g: ss[0].g, ok: ss.some((s) => s.ok), max: Math.max(...ss.map((s) => s.max)),
  }));
}
const indiceDe = (resp, ap) => indice(resp, ap.length, ap.filter((a) => a.ok).length);

// ---------- Que no se reconozca a nadie ----------
const pocos = (n) => n > 0 && n < MINIMO;
const reservar = (n) => (pocos(n) ? null : n);
// Si hay alguien con cuenta, cuentan solo las cuentas: varias visitas sin cuenta pueden ser de una misma persona
const cuantas = (xs) => distintos(xs, (x) => x.u) || xs.length;
const PARTE = { comprension: "comprension", practica: "practica", recuerdo7: "recuerdo", recuerdo30: "recuerdo" };
// El índice de un grupo: la parte que respondieron menos de 5 personas no cuenta ni se muestra
function indiceGrupo(resp, ap) {
  const partes = [...agrupar(resp, (r) => PARTE[r.m]).values()];
  return indiceDe(partes.filter((rs) => !pocos(cuantas(rs))).flat(), pocos(cuantas(ap)) ? [] : ap);
}
// Qué grupos se reservan: los de 1 a 4, y si entre todos los reservados suman menos de 5, también el siguiente
// más chico (si no, bastaría restar los visibles al total para saber cuántas personas son)
function reservados(tamanos) {
  const orden = [...tamanos].filter(([, n]) => n).sort((a, b) => a[1] - b[1]), fuera = new Set();
  let total = 0;
  for (const [nombre, n] of orden) {
    if (n >= MINIMO && !pocos(total)) break;
    fuera.add(nombre); total += n;
  }
  return fuera;
}

/**
 * Las cifras de un período, con sus filtros.
 * @param d datos: { desde, personas, visitas, pantallas, guias, sesiones, pasos, historias, escuchas, meGusta,
 *   respuestas, certificados, eventos, ensenaron, gracias, pagos, ia } (tiempos en milisegundos)
 * @param f filtros ya revisados: { dias, region, comuna, edad, plan, aparato, tema }
 */
export function calcular(d, f, ahora = Date.now()) {
  const guiaDe = new Map(d.guias.map((g) => [g.id, g]));
  const personaDe = new Map(d.personas.map((p) => [p.id, p]));
  const temaDe = (g) => guiaDe.get(g)?.tema;
  const porPersona = !!(f.region || f.comuna || f.edad || f.plan);
  const personas = d.personas.filter((p) => (!f.region || p.region === f.region) && (!f.comuna || p.comuna === f.comuna)
    && (!f.edad || p.tramo === f.edad) && (!f.plan || p.plan === f.plan));
  const elegidas = new Set(personas.map((p) => p.id));
  const sesionesTema = f.tema ? d.sesiones.filter((s) => temaDe(s.g) === f.tema) : d.sesiones;
  const visitasTema = f.tema && new Set(sesionesTema.map((s) => s.v));
  const visitasTodas = d.visitas.filter((v) => (!porPersona || elegidas.has(v.u)) && (!f.aparato || v.aparato === f.aparato)
    && (!visitasTema || visitasTema.has(v.id)));

  const tramo = (desdeDias, hastaDias) => {
    const a = ahora - desdeDias * DIA, b = ahora - hastaDias * DIA, en = (x) => x.t > a && x.t <= b;
    const visitas = visitasTodas.filter(en), ids = new Set(visitas.map((v) => v.id));
    const activos = new Set(visitas.map((v) => v.u).filter(Boolean));
    // Lo que no trae aparato (respuestas, certificados…): de quienes entraron con ese aparato en el período
    const suyo = (x) => (!porPersona || elegidas.has(x.u)) && (!f.aparato || activos.has(x.u));
    const deTema = (x) => !f.tema || temaDe(x.g) === f.tema;
    const sesiones = sesionesTema.filter((s) => ids.has(s.v));
    const respuestas = d.respuestas.filter((r) => en(r) && suyo(r) && deTema(r));
    return { visitas, ids, activos, sesiones, respuestas, ap: aperturas(sesiones), en, suyo,
      escuchas: d.escuchas.filter((e) => ids.has(e.v)),
      certificados: d.certificados.filter((c) => en(c) && suyo(c) && deTema(c)) };
  };
  const A = tramo(f.dias, 0);
  // Solo se compara con un período que se midió entero
  const previo = d.desde != null && d.desde <= ahora - 2 * f.dias * DIA ? tramo(2 * f.dias, f.dias) : null;
  const filtrado = porPersona || f.aparato || f.tema;
  const B = previo && (!filtrado || previo.activos.size >= MINIMO) ? previo : null;

  const base = { dias: f.dias, desde: d.desde, minimo: MINIMO, comparable: !!B };
  // Filtrando hasta 1 a 4 personas se sabría de ellas: no se muestra nada
  if (filtrado && A.activos.size < MINIMO) return { ...base, pocas: true };

  // ---------- Vuelven: solo quienes se registraron cuando ya se medía, y no apagaron la medición ----------
  const visitasDe = agrupar(visitasTodas.filter((v) => v.u), (v) => v.u);
  const volvio = (p, a, b) => (visitasDe.get(p.id) || []).some((v) => v.t >= p.creado + a * DIA && v.t < p.creado + (b + 1) * DIA);
  const medibles = d.desde == null ? [] : personas.filter((p) => p.mide && p.creado >= d.desde && (!f.aparato && !f.tema || visitasDe.has(p.id)));
  const vuelven = (a, b, corrido = 0) => {
    const fin = ahora - (b + 1 + corrido) * DIA;
    const cohorte = medibles.filter((p) => p.creado <= fin && p.creado > fin - f.dias * DIA);
    return cohorte.length >= MINIMO ? pct(cohorte.filter((p) => volvio(p, a, b)).length, cohorte.length) : null;
  };

  const medir = (T, corrido) => {
    const conCuenta = T.visitas.filter((v) => v.u), ms = suma(T.visitas.map((v) => v.ms)), I = indiceGrupo(T.respuestas, T.ap);
    return {
      indice: I.total, activas: T.activos.size, visitas: T.visitas.length, sinCuenta: T.visitas.length - conCuenta.length,
      msTotal: ms, msPersona: T.activos.size ? suma(conCuenta.map((v) => v.ms)) / T.activos.size : null, msVisita: prom(T.visitas.map((v) => v.ms)),
      visitasPersona: T.activos.size ? conCuenta.length / T.activos.size : null,
      msGuia: prom(T.sesiones.map((s) => s.ms)), abiertas: T.sesiones.length, terminan: I.avance, ayudas: prom(T.sesiones.map((s) => s.ay)),
      comprension: I.comprension, practica: I.practica, recuerdo: I.recuerdo,
      nuevas: personas.filter(T.en).length, certificados: T.certificados.length,
      dia1: vuelven(1, 1, corrido), semana1: vuelven(1, 7, corrido), semana4: vuelven(24, 30, corrido),
      escuchas: T.escuchas.length, msEscuchado: suma(T.escuchas.map((e) => e.ms)),
      completas: pct(T.escuchas.filter((e) => e.pct >= 95).length, T.escuchas.length), parte: prom(T.escuchas.map((e) => e.pct)),
    };
  };
  const ahoraCifras = medir(A, 0), antesCifras = B ? medir(B, f.dias) : null;

  // ---------- Series: tramos del período; antes de empezar a medir no hay cero, hay «sin dato» ----------
  const n = { 7: 7, 30: 10, 90: 9, 365: 12 }[f.dias], ancho = f.dias / n;
  const tramos = Array.from({ length: n }, (_, i) => ({ de: (n - i) * ancho, a: (n - i - 1) * ancho }));
  const midiendo = (t) => d.desde != null && d.desde < ahora - t.a * DIA;
  const cortes = tramos.map((t) => (midiendo(t) ? tramo(t.de, t.a) : null));
  const serie = (fn) => cortes.map((T) => (T ? fn(T) : null));
  const series = {
    dias: tramos.map((t) => Math.ceil(t.a)),
    activas: serie((T) => T.activos.size),
    msVisita: serie((T) => prom(T.visitas.map((v) => v.ms))),
    indice: serie((T) => indiceGrupo(T.respuestas, T.ap).total),
    nuevas: tramos.map((t) => personas.filter((p) => p.t > ahora - t.de * DIA && p.t <= ahora - t.a * DIA).length),
  };

  // ---------- Grupos de personas ----------
  const activas = [...A.activos].map((u) => personaDe.get(u)).filter(Boolean);
  const visitasA = agrupar(A.visitas.filter((v) => v.u), (v) => v.u), respA = agrupar(A.respuestas, (r) => r.u), apA = agrupar(A.ap.filter((a) => a.u), (a) => a.u);
  const juntar = (gente, m) => gente.flatMap((p) => m.get(p.id) || []);
  // personas null: hay alguien, pero el grupo se reserva
  const grupo = (nombre, gente, fuera, extra = {}) => {
    if (!gente.length) return { nombre, personas: 0, ...extra };
    if (fuera.has(nombre)) return { nombre, personas: null, ...extra };
    const ap = juntar(gente, apA), vs = juntar(gente, visitasA);
    return { nombre, personas: gente.length, ...extra, msPersona: suma(vs.map((v) => v.ms)) / gente.length, msVisita: prom(vs.map((v) => v.ms)),
      terminan: pocos(cuantas(ap)) ? null : pct(ap.filter((a) => a.ok).length, ap.length), indice: indiceGrupo(juntar(gente, respA), ap).total };
  };
  const cortar = (gente, de, nombres, extra) => {
    const g = agrupar(gente, de), fuera = reservados([...g].map(([x, y]) => [x, y.length]));
    return (nombres || [...g.keys()]).map((x) => grupo(x, g.get(x) || [], fuera, extra));
  };
  const deMasAMenos = (a, b) => (b.personas ?? 0) - (a.personas ?? 0);
  const regiones = agrupar(activas, (p) => p.region);
  const porRegion = cortar(activas, (p) => p.region).sort(deMasAMenos);
  // Dentro de cada región, porque su total también se ve
  const porComuna = [...regiones].flatMap(([region, g]) => cortar(g, (p) => p.comuna || SIN_DATO, null, { region })).filter((c) => c.nombre !== SIN_DATO).sort(deMasAMenos);
  const aparatos = APARATOS.map((x) => ({ nombre: x, personas: reservar(distintos(A.visitas.filter((v) => v.aparato === x), (v) => v.u)) }));
  const usan = (si) => (pocos(A.activos.size) ? null : pct(distintos(A.visitas.filter(si), (v) => v.u), A.activos.size));
  const indicesPersona = activas.map((p) => indiceDe(respA.get(p.id) || [], apA.get(p.id) || []).total).filter((x) => x != null);

  // ---------- De entrar a hacerlo de verdad: cada etapa sale de la anterior ----------
  const queSi = (lista, si) => new Set(lista.filter(si).map((x) => x.u));
  const etapas = [["Entraron a SABERES", A.activos], ["Abrieron una guía", queSi(A.ap, () => true)], ["Terminaron una guía", queSi(A.ap, (a) => a.ok)],
    ["Demostraron que entendieron", queSi(A.respuestas, (r) => r.m === "comprension" && r.x >= ENTENDIO)],
    ["Contaron que la hicieron", queSi(A.respuestas, (r) => r.m === "practica" && r.x === 1)]];
  let quedan = A.activos;
  const embudo = etapas.map(([nombre, s]) => { quedan = new Set([...quedan].filter((u) => s.has(u))); return { nombre, personas: reservar(quedan.size) }; });

  // ---------- Aprendizaje ----------
  // Antes y después: solo quien respondió las dos en la misma guía (los promedios sueltos exageran)
  const pares = [...agrupar(A.respuestas.filter((r) => r.m === "despues"), (r) => `${r.u}|${r.g}`).keys()];
  const antesDe = new Map(d.respuestas.filter((r) => r.m === "antes").map((r) => [`${r.u}|${r.g}`, r.x]));
  const despuesDe = new Map(A.respuestas.filter((r) => r.m === "despues").map((r) => [`${r.u}|${r.g}`, r.x]));
  const parejas = pares.filter((k) => antesDe.has(k)).map((k) => ({ u: k.slice(0, k.indexOf("|")), g: k.slice(k.indexOf("|") + 1), antes: antesDe.get(k), despues: despuesDe.get(k) }));
  const cambio = (ps) => (pocos(cuantas(ps)) ? { n: null, antes: null, despues: null } : { n: ps.length, antes: prom(ps.map((p) => p.antes)), despues: prom(ps.map((p) => p.despues)) });
  const de = (m) => { const rs = A.respuestas.filter((r) => r.m === m); return pocos(cuantas(rs)) ? null : rs.map((r) => r.x); };
  const comp = de("comprension");
  const aprendizaje = {
    pesos: PESOS, cambio: cambio(parejas), entendieron: comp && pct(comp.filter((x) => x >= ENTENDIO).length, comp.length),
    recuerdo: [["Al terminar", comp], ["7 días", de("recuerdo7")], ["30 días", de("recuerdo30")]].map(([nombre, xs]) => ({ nombre, n: xs && xs.length, valor: xs && prom(xs) })),
    respuestas: A.respuestas.length, personas: distintos(A.respuestas, (r) => r.u),
    reparto: indicesPersona.length < MINIMO ? null : [0, 20, 40, 60, 80].map((a) => ({ nombre: `${a} a ${a === 80 ? 100 : a + 19}`,
      personas: reservar(indicesPersona.filter((x) => Math.floor(Math.min(x, 99) / 20) * 20 === a).length) })),
  };
  const temas = TEMAS.map((t) => {
    const ap = A.ap.filter((a) => temaDe(a.g) === t), ss = A.sesiones.filter((s) => temaDe(s.g) === t), resp = A.respuestas.filter((r) => temaDe(r.g) === t), I = indiceGrupo(resp, ap);
    return { tema: t, abiertas: ss.length, ms: prom(ss.map((s) => s.ms)), terminan: I.avance, indice: I.total, practica: I.practica,
      cambio: cambio(parejas.filter((p) => temaDe(p.g) === t)) };
  }).filter((t) => t.abiertas);

  // ---------- Guías ----------
  const apG = agrupar(A.ap, (a) => a.g), sesionesG = agrupar(A.sesiones, (s) => s.g), respG = agrupar(A.respuestas, (r) => r.g), sesG = new Map(A.sesiones.map((s) => [s.id, s]));
  const pasosG = agrupar(d.pasos.filter((p) => sesG.has(p.s)), (p) => sesG.get(p.s).g), certG = agrupar(A.certificados, (c) => c.g);
  const guias = [...apG].filter(([g]) => guiaDe.has(g)).map(([g, ap]) => {
    const { titulo, tema, pasos } = guiaDe.get(g), I = indiceGrupo(respG.get(g) || [], ap), dejaron = ap.filter((a) => !a.ok), ss = sesionesG.get(g);
    // La abrieron menos de 5: solo que existe y cuántas veces
    if (pocos(cuantas(ap))) return { id: g, titulo, tema, abiertas: ss.length, pocas: true, ms: null, terminan: null, ayudas: null, indice: null, practica: null, comprension: null, aprendieron: null, pasos: [] };
    const porPaso = agrupar(pasosG.get(g) || [], (p) => p.paso);
    return { id: g, titulo, tema, abiertas: ss.length, ms: prom(ss.map((s) => s.ms)), terminan: I.avance, ayudas: prom(ss.map((s) => s.ay)),
      indice: I.total, practica: I.practica, comprension: I.comprension, aprendieron: reservar(distintos(certG.get(g) || [], (c) => c.u)),
      pasos: Array.from({ length: Math.max(pasos, ...porPaso.keys()) }, (_, i) => {
        const x = porPaso.get(i + 1) || [];
        return { paso: i + 1, llegan: pct(ap.filter((a) => a.ok || a.max > i).length, ap.length), dejaron: dejaron.filter((a) => a.max === i + 1).length,
          ms: prom(x.map((p) => p.ms)), ayudas: suma(x.map((p) => p.ay)) };
      }) };
  }).sort((a, b) => b.abiertas - a.abiertas);

  // ---------- Historias ----------
  const gustaron = d.meGusta.filter((m) => A.en(m) && A.suyo(m)), escH = agrupar(A.escuchas, (e) => e.h), gusH = agrupar(gustaron, (m) => m.h);
  const historias = d.historias.filter((h) => escH.has(h.id)).map((h) => {
    const x = escH.get(h.id);
    return { titulo: h.titulo, ms: h.seg * 1000, escuchas: x.length, parte: prom(x.map((e) => e.pct)), msEscuchado: suma(x.map((e) => e.ms)), meGusta: (gusH.get(h.id) || []).length };
  }).sort((a, b) => b.escuchas - a.escuchas);

  // ---------- Cuándo y cuánto ----------
  const calor = Array.from({ length: 7 }, () => Array(12).fill(0));
  for (const v of A.visitas) calor[v.dia][Math.floor(v.hora / 2)]++;
  const porSeccion = agrupar(d.pantallas.filter((p) => A.ids.has(p.v)), (p) => seccionDe(p.p));
  const MIN = 60000, DURAN = [["Menos de 3 min", 0, 3], ["3 a 8 min", 3, 8], ["8 a 15 min", 8, 15], ["15 a 30 min", 15, 30], ["Más de 30 min", 30, Infinity]];

  // ---------- Meses: no depende del período ----------
  const cohortes = [5, 4, 3, 2, 1, 0].map((m) => {
    const g = medibles.filter((p) => p.creado <= ahora - m * 30 * DIA && p.creado > ahora - (m + 1) * 30 * DIA);
    return { deDias: (m + 1) * 30 - 1, aDias: m * 30, personas: g.length && g.length < MINIMO ? null : g.length,
      meses: [1, 2, 3, 4, 5].map((k) => (m < k || g.length < MINIMO ? null : pct(g.filter((p) => volvio(p, (k - 1) * 30 + 1, k * 30)).length, g.length))) };
  });

  // ---------- Impacto y negocio ----------
  const aprendieron = new Set(A.certificados.map((c) => c.u).filter(Boolean));
  const ensenaron = new Set(d.ensenaron.filter((e) => A.en(e) && A.suyo(e) && (!f.tema || e.tema === f.tema)).map((e) => e.u));
  const pagos = d.pagos.filter((p) => A.en(p) && A.suyo(p)), ia = d.ia.filter(A.en);
  const eventos = (tipo) => d.eventos.filter((e) => e.tipo === tipo && A.ids.has(e.v)).length;
  const plan = agrupar(personas, (p) => p.plan);
  // Con un filtro, quiénes pagan también puede ser un grupo de 1 a 4. Sin filtro son los totales de SABERES: se ven siempre
  const planesFuera = porPersona ? reservados([...plan].map(([x, g]) => [x, g.length])) : new Set();
  const cuentasDe = (x) => (planesFuera.has(x) ? null : (plan.get(x) || []).length);
  const pagosReservados = (porPersona || !!f.aparato) && pocos(distintos(pagos, (p) => p.u));
  const dormidas = personas.filter((p) => { const v = visitasDe.get(p.id) || []; const u = Math.max(0, ...v.map((x) => x.t)); return v.length >= 4 && u < ahora - 21 * DIA && u >= ahora - 60 * DIA; }).length;

  return {
    ...base, ahora: ahoraCifras, antes: antesCifras, series, embudo, aprendizaje, temas, guias, historias, calor, cohortes, dormidas,
    guiasPublicadas: d.guias.filter((g) => g.publicada && (!f.tema || g.tema === f.tema)).length,
    meGusta: gustaron.length,
    secciones: [...porSeccion].map(([nombre, x]) => ({ nombre, ms: suma(x.map((p) => p.ms)) })).sort((a, b) => b.ms - a.ms),
    duracion: DURAN.map(([nombre, a, b]) => ({ nombre, visitas: A.visitas.filter((v) => v.ms >= a * MIN && v.ms < b * MIN).length })),
    oyen: [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((q) => pct(A.escuchas.filter((e) => e.pct >= q).length, A.escuchas.length)),
    porEdad: cortar(activas, (p) => p.tramo, EDADES), porPlan: cortar(activas, (p) => p.plan, PLANES).map((g) => ({ ...g, cuentas: cuentasDe(g.nombre) })),
    porRegion, porComuna: { total: porComuna.length, visibles: porComuna.filter((c) => c.personas != null).slice(0, 40) },
    aparatos, usan: { voz: usan((v) => v.voz), letra: usan((v) => v.letra > 0) },
    impacto: { aprendieron: reservar(aprendieron.size), ensenaron: reservar(ensenaron.size), ambos: reservar([...ensenaron].filter((u) => aprendieron.has(u)).length),
      gracias: d.gracias.filter((g) => A.en(g) && A.suyo(g)).length },
    recorrido: { registroEmpezado: eventos("registro_empezado"), registroTerminado: eventos("registro_terminado"), ensenarEmpezado: eventos("ensenar_empezado"),
      ensenarPublicado: eventos("ensenar_publicado"), sinResultado: eventos("busqueda_sin_resultado") },
    negocio: { cuentas: personas.length, pagan: cuentasDe("Persona"), ingresos: pagosReservados ? null : suma(pagos.map((p) => p.monto)), pagos: pagosReservados ? null : pagos.length,
      // El costo de la IA no se anota por persona: es siempre el de toda la plataforma
      iaUsd: suma(ia.map((x) => x.usd)), iaLlamadas: suma(ia.map((x) => x.n)) },
  };
}
