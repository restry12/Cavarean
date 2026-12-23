// Indicadores: las cifras son las correctas y nunca dejan ver a una persona (sin red ni base)
import assert from "node:assert/strict";
import { test } from "node:test";
process.env.DATABASE_URL ||= "postgres://prueba@localhost:1/prueba"; // no se conecta
const { calcular, DIA, indice, MINIMO, tramoEdad } = await import("../src/indicadores.js");
const { bienestarDeEjemplo, datosDeEjemplo } = await import("../src/ejemplo.js");
const { leerFiltros } = await import("../src/rutas/indicadores.js");

const AHORA = Date.UTC(2027, 0, 1), hace = (d) => AHORA - d * DIA;
const vacio = () => ({ desde: hace(200), personas: [], visitas: [], pantallas: [], guias: [{ id: "g", titulo: "Pan", tema: "cocina", pasos: 4, publicada: true }], sesiones: [], pasos: [],
  historias: [], escuchas: [], meGusta: [], respuestas: [], certificados: [], eventos: [], ensenaron: [], gracias: [], pagos: [], ia: [] });
const F = { dias: 30, region: "", comuna: "", edad: "", plan: "", aparato: "", tema: "" };
const persona = (d, id, extra = {}) => { const p = { id, creado: hace(100), edad: 72, comuna: "Maipú", region: "Metropolitana", plan: "Gratis", mide: true, ...extra }; d.personas.push({ ...p, t: p.creado, tramo: tramoEdad(p.edad) }); };
let n = 0;
const visita = (d, u, dias, extra = {}) => { const id = `v${++n}`; d.visitas.push({ id, u, t: hace(dias), ms: 60000, aparato: "celular", letra: 0, voz: true, dia: 0, hora: 10, ...extra }); return id; };
const abre = (d, u, v, extra = {}) => d.sesiones.push({ id: `s${++n}`, v, u, g: "g", ms: 120000, total: 4, max: 2, ay: 0, ok: false, ...extra });
const gente = (d, cuantas, extra = {}, prefijo = "p") => { for (let i = 0; i < cuantas; i++) { persona(d, `${prefijo}${i}`, extra); visita(d, `${prefijo}${i}`, 3); } };

test("índice: pesos, se reparte lo que falta, y sin la mitad del peso no hay índice", () => {
  const r = (m, x) => ({ m, x });
  assert.equal(indice([r("comprension", 100), r("practica", 0), r("recuerdo7", 50), r("recuerdo30", 100)], 2, 1).total, 40 + 0 + 15 + 5);
  assert.equal(indice([r("comprension", 50)], 10, 10).total, (50 * 40 + 100 * 10) / 50);
  assert.equal(indice([], 10, 10).total, null, "terminar no dice que aprendió");
  assert.equal(indice([r("practica", 1)], 1, 1).total, null);
});

test("sin ningún dato no falla ni inventa ceros", () => {
  const r = calcular({ ...vacio(), desde: null }, F, AHORA);
  assert.deepEqual([r.ahora.activas, r.ahora.indice, r.ahora.msPersona, r.ahora.terminan, r.antes], [0, null, null, null, null]);
  assert.ok(r.series.activas.every((x) => x === null));
});

test("tiempo por cada vez que se abre, y terminar al segundo intento cuenta como terminada", () => {
  const d = vacio(); gente(d, 5);
  for (let i = 0; i < 5; i++) { abre(d, `p${i}`, visita(d, `p${i}`, 5)); abre(d, `p${i}`, visita(d, `p${i}`, 4), { ok: true, max: 4, ms: 240000 }); }
  const r = calcular(d, F, AHORA);
  assert.deepEqual([r.ahora.abiertas, r.ahora.msGuia, r.ahora.terminan], [10, 180000, 100]);
  assert.deepEqual(r.guias[0].pasos.map((p) => [p.llegan, p.dejaron]), [[100, 0], [100, 0], [100, 0], [100, 0]]);
});

test("solo se compara con un período medido entero, y antes de medir no hay ceros", () => {
  const d = vacio(); gente(d, 6);
  assert.ok(calcular({ ...d, desde: hace(60) }, F, AHORA).antes);
  const r = calcular({ ...d, desde: hace(10) }, F, AHORA);
  assert.equal(r.antes, null);
  assert.deepEqual(r.series.activas, [null, null, null, null, null, null, 0, 0, 6, 0]);
});

test("volver: no cuenta a quien se registró antes de medir ni a quien lo apagó", () => {
  const d = { ...vacio(), desde: hace(50) };
  for (let i = 0; i < 5; i++) { persona(d, `n${i}`, { creado: hace(20) }); if (i < 2) visita(d, `n${i}`, 18.5); }
  persona(d, "vieja", { creado: hace(60) }); persona(d, "apagada", { creado: hace(20), mide: false });
  assert.equal(calcular(d, F, AHORA).ahora.dia1, 40);
});

test("filtrar hasta menos de 5 personas no muestra nada, tampoco del período anterior", () => {
  const d = vacio(); gente(d, 8); gente(d, MINIMO - 1, { comuna: "Arica", region: "Arica y Parinacota" }, "x");
  const r = calcular(d, { ...F, comuna: "Arica" }, AHORA);
  assert.deepEqual(r, { dias: 30, desde: d.desde, minimo: MINIMO, comparable: false, pocas: true });
  visita(d, "p0", 40);
  assert.equal(calcular(d, { ...F, region: "Metropolitana" }, AHORA).antes, null);
  // En la lista general, el grupo chico se avisa sin decir cuántas son ni cómo les va
  assert.deepEqual(calcular(d, F, AHORA).porRegion.find((x) => x.nombre === "Arica y Parinacota"), { nombre: "Arica y Parinacota", personas: null });
  assert.deepEqual(calcular(d, F, AHORA).porComuna.visibles.map((x) => x.nombre), ["Maipú"]);
});

test("antes y después: solo quien respondió las dos en la misma guía", () => {
  const d = vacio(); gente(d, 7);
  const resp = (u, m, x, dias = 2) => d.respuestas.push({ u, g: "g", m, x, t: hace(dias) });
  resp("p5", "antes", 5); resp("p6", "despues", 1);
  for (let i = 0; i < 4; i++) { resp(`p${i}`, "antes", 2, 40); resp(`p${i}`, "despues", 4); }
  assert.deepEqual(calcular(d, F, AHORA).aprendizaje.cambio, { n: null, antes: null, despues: null }, "con 4 personas se reserva");
  resp("p4", "antes", 2, 40); resp("p4", "despues", 4);
  assert.deepEqual(calcular(d, F, AHORA).aprendizaje.cambio, { n: 5, antes: 2, despues: 4 });
});

test("lo que respondieron menos de 5 no se muestra, y filtrar por tema también exige 5", () => {
  const d = vacio(); gente(d, 8);
  for (let i = 0; i < 4; i++) { abre(d, `p${i}`, visita(d, `p${i}`, 2)); d.respuestas.push({ u: `p${i}`, g: "g", m: "comprension", x: 100, t: hace(1) }); }
  const r = calcular(d, F, AHORA);
  assert.deepEqual([r.ahora.comprension, r.ahora.indice, r.aprendizaje.entendieron, r.aprendizaje.recuerdo[0].valor, r.temas[0].indice], [null, null, null, null, null]);
  assert.deepEqual([r.guias[0].pocas, r.guias[0].terminan, r.guias[0].pasos], [true, null, []]);
  assert.deepEqual(r.embudo.map((e) => e.personas), [8, null, 0, 0, 0]);
  assert.equal(calcular(d, { ...F, tema: "cocina" }, AHORA).pocas, true);
});

test("las visitas sin cuenta no completan el mínimo de 5", () => {
  const d = vacio(); gente(d, 8); abre(d, "p0", visita(d, "p0", 2));
  for (let i = 0; i < 6; i++) abre(d, null, visita(d, null, 2));
  assert.equal(calcular(d, F, AHORA).guias[0].pocas, true);
});

test("un grupo reservado no se puede deducir restando", () => {
  const d = vacio();
  gente(d, 20, { edad: 65 }, "a"); gente(d, 7, { edad: 72 }, "b"); gente(d, 2, { edad: 85 }, "c");
  assert.deepEqual(calcular(d, F, AHORA).porEdad.map((g) => g.personas), [0, 20, null, null, 0]);
});

test("el embudo nunca crece de una etapa a la otra", () => {
  const d = datosDeEjemplo(AHORA);
  for (const dias of [7, 30, 90, 365]) {
    const e = calcular(d, { ...F, dias }, AHORA).embudo.map((x) => x.personas);
    assert.ok(e.every((x, i) => !i || x <= e[i - 1]), e.join());
  }
});

test("lo que sale no trae ids de personas, visitas ni sesiones", () => {
  const d = vacio();
  gente(d, 7, {}, "u-secreta-"); abre(d, "u-secreta-1", "v-secreta"); d.visitas[1].id = "v-secreta";
  d.respuestas.push({ u: "u-secreta-1", g: "g", m: "comprension", x: 100, t: hace(1) }); d.certificados.push({ u: "u-secreta-1", g: "g", t: hace(1) });
  assert.doesNotMatch(JSON.stringify(calcular(d, F, AHORA)), /secreta/);
});

test("filtros: solo valores conocidos", () => {
  assert.deepEqual(leerFiltros(undefined), F);
  assert.equal(leerFiltros({ comuna: "maipu" }).comuna, "Maipú");
  for (const malo of [{ dias: 31 }, { dias: "30" }, { region: "x" }, { comuna: "Springfield" }, { edad: ["60 a 69"] }, { plan: {} }, { tema: "'; drop" }]) assert.throws(() => leerFiltros(malo), { status: 400 }, JSON.stringify(malo));
});

test("ejemplo: siempre igual, con todas las cifras, y la soledad en grupos de 10 o más", () => {
  const a = calcular(datosDeEjemplo(AHORA), F, AHORA);
  datosDeEjemplo(AHORA + DIA);
  assert.deepEqual(calcular(datosDeEjemplo(AHORA), F, AHORA), a);
  for (const [k, v] of Object.entries(a.ahora)) assert.ok(v !== null && !Number.isNaN(v), k);
  assert.ok(bienestarDeEjemplo(AHORA).porEdad.every((g) => g.personas === null || g.personas >= 10));
});

test("negocio: con un filtro, de 1 a 4 personas que pagan no se muestran ni se deducen; sin filtro, los totales sí", () => {
  const d = vacio(); gente(d, 8, { comuna: "Arica", region: "Arica y Parinacota" }, "a"); gente(d, 3, { comuna: "Arica", region: "Arica y Parinacota", plan: "Persona" }, "b"); gente(d, 6, { plan: "Persona" }, "c");
  for (const p of d.personas) if (p.plan === "Persona") d.pagos.push({ u: p.id, monto: 9990, t: hace(2) });
  const cuentas = (r) => Object.fromEntries(r.porPlan.map((p) => [p.nombre, p.cuentas]));
  const arica = calcular(d, { ...F, region: "Arica y Parinacota" }, AHORA);
  assert.deepEqual([arica.negocio.cuentas, arica.negocio.pagan, arica.negocio.ingresos, arica.negocio.pagos], [11, null, null, null]);
  assert.deepEqual(cuentas(arica), { Gratis: null, Convenio: 0, Persona: null }, "con Gratis a la vista bastaría restar");
  const rm = calcular(d, { ...F, region: "Metropolitana" }, AHORA);
  assert.deepEqual([rm.negocio.pagan, rm.negocio.ingresos, rm.negocio.pagos], [6, 6 * 9990, 6]);
  const todo = calcular(d, F, AHORA);
  assert.deepEqual([todo.negocio.pagan, todo.negocio.ingresos], [9, 9 * 9990]);
});
