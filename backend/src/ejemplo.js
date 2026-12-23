// SABERES · Personas inventadas para mostrar el dashboard antes de tener uso de verdad.
// Nunca tocan la base, y la página las rotula «Datos de ejemplo». Semilla fija: siempre salen las mismas.
import { APARATOS, DIA, tramoEdad } from "./indicadores.js";
import { regionDe } from "./ortografia.js";
import { resumir } from "./rutas/bienestar.js";

const GUIAS = [["Porotos con riendas", "cocina", 8, 3], ["Pan amasado en horno de casa", "cocina", 9, 5], ["Pebre de la casa", "cocina", 5, 1], ["Humitas paso a paso", "cocina", 10, 6],
  ["Encolar una silla suelta", "oficios", 7, 5], ["Afilar un formón", "oficios", 6, 6], ["Arreglar una mesa coja", "oficios", 5, 2],
  ["Almácigo de tomates", "huerto", 7, 3], ["Podar un rosal", "huerto", 6, 5], ["Compost en casa", "huerto", 6, 3],
  ["Tejer un gorro de lana", "hogar", 9, 6], ["Subir la basta de un pantalón", "hogar", 7, 4], ["Coser un botón", "hogar", 5, 1],
  ["Hacer una videollamada", "digital", 6, 4], ["Reconocer una estafa", "digital", 6, 4], ["Agrandar la letra del celular", "digital", 4, 1]];
const HISTORIAS = ["El tren a Puerto Montt", "Mi primer televisor", "Las cartas del pololeo", "La primera vez que vi el mar", "El circo en el barrio", "Mi abuela partera", "Los veranos en el campo"];
const COMUNAS = { Maipú: 14, "Puente Alto": 13, "La Florida": 11, Ñuñoa: 9, Santiago: 9, Peñalolén: 6, "Viña del Mar": 9, Valparaíso: 7, Quilpué: 4, Concepción: 8, Talcahuano: 4, "Los Ángeles": 3,
  Talca: 5, Curicó: 3, Temuco: 6, Rancagua: 5, "La Serena": 4, Coquimbo: 2, "Puerto Montt": 4, Osorno: 2, Chillán: 3, Valdivia: 3, Antofagasta: 3, Iquique: 1, Copiapó: 1, Arica: 1, "Punta Arenas": 1 };
const CONVENIOS = { "Municipalidad Los Aromos": [46, 220], "Club Tercera Juventud": [24, 120], "Caja El Boldo": [22, 100], "Centro Comunitario El Roble": [8, 60] };
const HORAS = { 8: 3, 10: 12, 12: 9, 14: 7, 16: 14, 18: 13, 20: 9, 22: 2 };

let guardado = null;
export function datosDeEjemplo(ahora) {
  if (guardado?.ahora === ahora) return guardado.datos;
  const dado = (semilla) => () => { semilla = (semilla + 0x6D2B79F5) | 0; let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const azar = dado(20261222), otro = dado(20261225);
  const normal = () => (azar() + azar() + azar() + azar() - 2) * 1.2, entre = (x, a, b) => Math.max(a, Math.min(b, x)), MIN = 60000;
  const segun = (pesos, azar_ = azar) => { let t = azar_() * Object.values(pesos).reduce((s, x) => s + x, 0); for (const k in pesos) if ((t -= pesos[k]) < 0) return k; return Object.keys(pesos)[0]; };
  const d = { desde: ahora - 390 * DIA, personas: [], visitas: [], pantallas: [], sesiones: [], pasos: [], escuchas: [], meGusta: [], respuestas: [], saltadas: [], certificados: [], eventos: [], ensenaron: [], gracias: [], pagos: [], ia: [],
    mensajes: [], movimientos: [], cobros: [], alarmas: [], precios: {}, iaTiempos: [{ servicio: "texto", tipico: 4200, lento: 11800 }, { servicio: "voz", tipico: 900, lento: 2100 }, { servicio: "transcripcion", tipico: 2600, lento: 6400 }],
    guias: GUIAS.map(([titulo, tema, pasos], i) => { const creada = ahora - (3 + i * 19) * DIA; return { id: `g${i}`, titulo, tema, pasos, publicada: true, origen: i % 3 ? "web" : "whatsapp", u: null, creada, salio: creada + (i % 4 ? 0 : (6 + i) * 60 * MIN), revisada: i % 4 === 0 }; }),
    historias: HISTORIAS.map((titulo, i) => ({ id: `h${i}`, titulo, seg: 150 + Math.floor(azar() * 420), origen: i % 2 ? "web" : "whatsapp", u: null, t: ahora - (5 + i * 31) * DIA })) };
  const gustoG = GUIAS.map(() => 0.4 + azar() * 1.6), cuesta = GUIAS.map((g) => 1 + Math.floor(azar() * (g[2] - 1)));
  let n = 0;
  for (let i = 0; i < 1100; i++) {
    const edad = entre(Math.round(67 + normal() * 13), 50, 91), comuna = segun(COMUNAS), creado = ahora - Math.floor(385 * azar() ** 1.25) * DIA - Math.floor(azar() * 12) * 60 * MIN;
    const u = `e${i}`, plan = segun({ Gratis: 62, Convenio: 27, Persona: 11 }), aparato = segun({ celular: 66, computador: 21, tablet: 13 });
    d.personas.push({ id: u, t: creado, creado, edad, tramo: tramoEdad(edad), comuna, region: regionDe(comuna), plan, mide: true, convenio: plan === "Convenio" ? segun(Object.fromEntries(Object.entries(CONVENIOS).map(([k, [p]]) => [k, p])), otro) : null });
    if (plan === "Convenio") d.movimientos.push({ u, tipo: "convenio", t: creado });
    // Quien paga hoy viene pagando mes a mes; algunas personas pagaron unos meses y dejaron de hacerlo
    const mesesPagos = plan === "Persona" ? Infinity : plan === "Gratis" && otro() < 0.07 ? 1 + Math.floor(otro() * 5) : 0, tarjeta = otro() < 0.82;
    if (mesesPagos) {
      d.movimientos.push({ u, tipo: "pago_empezado", t: creado });
      if (tarjeta) d.movimientos.push({ u, tipo: "tarjeta_inscrita", t: creado });
      let k = 0;
      for (let t = creado; t < ahora && k < mesesPagos; t += 30 * DIA, k++) {
        d.pagos.push({ u, monto: 9990, medio: tarjeta ? "tarjeta" : "transferencia", t, de: t, a: t + 30 * DIA });
        if (tarjeta) { if (otro() < 0.06) d.cobros.push({ u, estado: "rechazado", t }); d.cobros.push({ u, estado: "pagado", t }); }
      }
      if (k === mesesPagos && tarjeta && creado + k * 30 * DIA < ahora) d.movimientos.push({ u, tipo: "tarjeta_quitada", t: creado + k * 30 * DIA - DIA });
    } else if (plan === "Gratis" && otro() < 0.05) d.movimientos.push({ u, tipo: "pago_empezado", t: creado + DIA }, { u, tipo: otro() < 0.6 ? "pago_anulado" : "pago_rechazado", t: creado + DIA });
    const origen = plan === "Convenio" ? "convenio" : segun({ directo: 22, buscador: 17, redes: 26, whatsapp: 15, compartido: 13, campana: 7 }, otro), escribe = otro() < 0.24;
    const habil = entre(0.55 + normal() * 0.2, 0.15, 0.95), dura = -Math.log(azar() + 0.001) * 130 + 6, frec = 0.05 + azar() * 0.2, voz = azar() < 0.68, letra = azar() < 0.44 ? 1 : 0, hechas = new Set();
    if (escribe) for (let k = 0; k < 3; k++) d.mensajes.push({ u, tipo: "audio", r: segun({ guia: 5, historia: 4, no_se_entendio: 1 }, otro), ms: (9 + otro() * 22) * 1000, t: creado + otro() * (ahora - creado) });
    if (azar() < 0.12) d.ensenaron.push({ u, tema: GUIAS[Math.floor(azar() * GUIAS.length)][1], t: creado + azar() * (ahora - creado) });
    for (let k = 0; k <= dura; k++) {
      if (k && azar() > frec) continue;
      const hora = +segun(HORAS) + Math.floor(azar() * 2), t = k ? creado + k * DIA : creado;
      if (t > ahora) break;
      const v = `v${n++}`, usa = {};
      usa.inicio = (1 + azar() * 3) * MIN;
      if (azar() < 0.6) usa.aprender = azar() * 3 * MIN;
      if (!k) { d.eventos.push({ v, tipo: "registro_empezado" }, { v, tipo: "registro_terminado" }); usa["registro-nombre"] = 2 * MIN; }
      if (azar() < 0.06) { usa.ensenar = (6 + azar() * 14) * MIN; d.eventos.push({ v, tipo: "ensenar_empezado" }); if (azar() < 0.6) d.eventos.push({ v, tipo: "ensenar_publicado" }); }
      if (azar() < 0.05) d.eventos.push({ v, tipo: "busqueda_sin_resultado" });
      if (otro() < 0.31) d.eventos.push({ v, tipo: "busqueda_con_resultado" });
      if (otro() < 0.03) d.eventos.push({ v, tipo: "microfono_fallo" });
      if (otro() < 0.02) d.eventos.push({ v, tipo: "sin_conexion" });
      if (plan === "Gratis" && otro() < 0.03) d.eventos.push({ v, tipo: "limite_gratis" });
      if (escribe && otro() < 0.3) {
        const tipo = segun({ texto: 34, audio: 58, video: 8 }, otro), r = tipo === "texto" ? "saludo" : segun({ guia: 46, historia: 33, no_se_entendio: 9, limite: 6, error: 4, no_permitido: 2 }, otro);
        d.mensajes.push({ u, tipo, r, ms: (tipo === "texto" ? 0.6 : 9 + otro() * 22) * 1000, t });
      }
      if (azar() < 0.78) {
        const g = +segun(Object.fromEntries(gustoG.map((x, j) => [j, x]))), [, , total, dificil] = GUIAS[g], s = `s${n}`, practica = Math.min(hechas.size, 10) * 0.022;
        const ok = azar() < entre(0.72 + habil * 0.25 + practica - dificil * 0.055, 0.15, 0.97), max = ok ? total : azar() < 0.5 ? cuesta[g] : Math.floor(1 + azar() * (total - 1));
        const cada = (0.65 + dificil * 0.09) * (0.75 + azar() * 0.6) * (1 + Math.max(0, edad - 60) * 0.008) * MIN;
        let ms = 0, ay = 0;
        for (let p = 1; p <= max; p++) {
          const x = { s, paso: p, ms: cada * (p === cuesta[g] ? 1.7 : 0.8 + azar() * 0.4), ay: azar() < dificil * 0.05 + (p === cuesta[g] ? 0.15 : 0) - practica ? 1 : 0 };
          d.pasos.push(x); ms += x.ms; ay += x.ay;
        }
        d.sesiones.push({ id: s, v, u, g: `g${g}`, ms, total, max, ay, ok });
        usa.guia = ms;
        if (ok && !hechas.has(g)) {
          hechas.add(g);
          const responde = (m, x, dias = 0) => { if (t + dias * DIA <= ahora) d.respuestas.push({ u, g: `g${g}`, m, x, t: t + dias * DIA }); };
          const saber = entre(38 + habil * 52 + practica * 70 - dificil * 2 + normal() * 22, 0, 100), antes = entre(Math.round(1.6 + habil * 1.3 + normal()), 1, 5), nota = (x) => (x > 66 ? 100 : x > 33 ? 50 : 0);
          d.certificados.push({ u, g: `g${g}`, t });
          if (azar() < 0.2) d.gracias.push({ u, t });
          if (otro() < 0.3) d.eventos.push({ v, tipo: "certificado_descargado" });
          for (const m of ["antes", "comprension", "practica"]) if (otro() < 0.12) d.saltadas.push({ u, g: `g${g}`, m, t });
          if (azar() < 0.8) { responde("antes", antes); responde("despues", entre(Math.round(antes + 0.7 + habil * 0.9 + normal() * 0.5), 1, 5)); }
          if (azar() < 0.8) responde("comprension", nota(saber));
          if (azar() < 0.6) responde("practica", azar() < 0.4 + habil * 0.45 ? 1 : 0, 3);
          if (azar() < 0.55) responde("recuerdo7", nota(saber - 7 + normal() * 13), 7);
          if (azar() < 0.4) responde("recuerdo30", nota(saber - 15 + normal() * 15), 30);
        }
      }
      if (azar() < 0.36) {
        const h = Math.floor(azar() * HISTORIAS.length), parte = azar() < 0.52 ? 1 : azar(), ms = d.historias[h].seg * 1000 * parte;
        d.escuchas.push({ v, h: `h${h}`, ms, pct: Math.round(parte * 100) });
        if (azar() < parte * 0.3) d.meGusta.push({ h: `h${h}`, u, t });
        usa.historias = ms;
      }
      if (otro() < 0.35) {
        usa["hogar-casa"] = (0.5 + otro() * 1.5) * MIN;
        if (otro() < 0.8) {
          usa["hogar-cosa"] = (0.5 + otro() * 2) * MIN;
          if (otro() < 0.3) usa["hogar-barrio"] = (0.4 + otro()) * MIN;   // al barrio se llega desde una cosa
        }
      }
      for (const p in usa) d.pantallas.push({ v, p, ms: usa[p] });
      d.visitas.push({ id: v, u, t, ms: Object.values(usa).reduce((s, x) => s + x, 0), aparato: azar() < 0.93 ? aparato : APARATOS[Math.floor(azar() * 3)], letra, voz,
        origen: !k || otro() < 0.25 ? origen : "directo", campana: origen === "campana" && !k ? (i % 2 ? "feria-otono" : "radio-local") : null,
        dia: (new Date(t).getUTCDay() + 6) % 7, hora });
    }
  }
  for (let k = 0; k < 385; k++) d.ia.push({ t: ahora - k * DIA, servicio: "texto", usd: 0.05 + azar() * 0.12, n: 20 + Math.floor(azar() * 40), fallas: otro() < 0.3 ? 1 : 0, unidades: 0 });
  for (let k = 0; k < 385; k++) d.ia.push({ t: ahora - k * DIA, servicio: "voz", usd: 0, n: 60 + Math.floor(otro() * 80), fallas: otro() < 0.1 ? 1 : 0, unidades: 9000 + Math.floor(otro() * 9000) },
    { t: ahora - k * DIA, servicio: "transcripcion", usd: 0, n: 4 + Math.floor(otro() * 9), fallas: 0, unidades: 400 + Math.floor(otro() * 900) });
  // Visitas de quienes miran sin crear su cuenta
  for (let k = 0; k < 900; k++) {
    const v = `v${n++}`, t = ahora - Math.floor(385 * otro() ** 1.25) * DIA - 60 * MIN, ms = (0.5 + otro() * 5) * MIN;
    d.visitas.push({ id: v, u: null, t, ms, aparato: otro() < 0.7 ? "celular" : "computador", letra: 0, voz: false, origen: segun({ directo: 20, buscador: 22, redes: 34, compartido: 16, campana: 8 }, otro), campana: null, dia: (new Date(t).getUTCDay() + 6) % 7, hora: 16 });
    d.pantallas.push({ v, p: "bienvenida", ms });
    if (otro() < 0.22) d.eventos.push({ v, tipo: "registro_empezado" });
  }
  for (let k = 0; k < 60; k++) d.mensajes.push({ u: null, tipo: "texto", r: "sin_cuenta", ms: 600, t: ahora - Math.floor(385 * otro()) * DIA });
  for (let k = 0; k < 14; k++) { const t = ahora - (2 + k * 26) * DIA; d.alarmas.push({ nivel: k % 5 ? "sospecha" : "prohibido", t, atendida: k ? t + (1 + otro() * 20) * 60 * MIN : null }); }
  d.guias.push({ id: "gp", titulo: "Empanadas de pino", tema: "cocina", pasos: 8, publicada: false, origen: "web", u: null, creada: ahora - 2 * DIA, salio: null, revisada: true });
  for (let k = 0; k < 9; k++) { const t = ahora - (6 + k * 38) * DIA; d.movimientos.push({ u: null, tipo: "cuenta_borrada", plan: k % 4 ? "Gratis" : "Persona", t }); if (!(k % 4)) d.movimientos.push({ u: null, tipo: "pago_de_cuenta_borrada", monto: 9990, t: t - 20 * DIA }); }
  d.convenios = Object.entries(CONVENIOS).map(([nombre, [, cupos]], i) => ({ nombre, cupos, usados: d.personas.filter((p) => p.convenio === nombre).length, hasta: ahora + [200, 95, 21, 310][i] * DIA, vigente: true }));
  guardado = { ahora, datos: d };
  return d;
}

/** Soledad inventada, por el mismo resumen que protege la de verdad (nunca grupos de menos de 10). */
export function bienestarDeEjemplo(ahora) {
  const respuestas = datosDeEjemplo(ahora).personas.filter((_, i) => i % 6 === 0).flatMap((p, i) => {
    const primera = 4 + (i * 7 % 5), una = { persona: p.id, puntaje: primera, acompana: null, edad: p.edad, comuna: p.comuna, creado: 1 };
    return i % 3 ? [una, { ...una, puntaje: Math.max(3, primera - (i % 4 ? 1 : 0)), acompana: 1 + (i % 7 ? (i % 2) + 1 : 0), creado: 2 }] : [una];
  });
  const { datos } = resumir(respuestas), { participantes, promedio, conSoledad } = datos;
  const fecha = (dias) => new Date(ahora - dias * DIA).toISOString().slice(0, 10);
  return { ...datos, actualizado: fecha(2), historia: [[92, 0.5, 6], [61, 0.3, 4], [31, 0.2, 2], [2, 0, 0]].map(([dias, a, b]) => (
    { dia: fecha(dias), participantes: Math.round(participantes * (1 - dias / 150)), promedio: Math.round((promedio + a) * 10) / 10, conSoledad: conSoledad + b })) };
}
