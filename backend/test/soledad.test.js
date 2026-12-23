// Soledad: el resumen para el equipo nunca deja ver a menos de 10 personas (sin red ni base)
import assert from "node:assert/strict";
import { test } from "node:test";
process.env.DATABASE_URL ||= "postgres://prueba@localhost:1/prueba"; // bienestar.js importa la conexión (no se conecta)
const { MINIMO, resumir, sinRastro } = await import("../src/rutas/bienestar.js");
const { REGIONES, regionDe } = await import("../src/ortografia.js");
const { ErrorAmable } = await import("../src/util.js");

let n = 0;
// n personas con una respuesta cada una
const gente = (cuantas, extra = {}) => Array.from({ length: cuantas }, () => ({
  persona: `u-${++n}`, puntaje: 5, acompana: null, edad: 65, comuna: "Maipú", creado: 1, ...extra }));
const resumen = (...grupos) => resumir(grupos.flat()).datos;
const visibles = (lista, clave = "grupo") => Object.fromEntries(lista.filter((g) => g.personas !== null).map((g) => [g[clave], g.personas]));
const NADA = { personas: null, promedio: null, conSoledad: null };

test("regiones: salen de la misma lista de la página", () => {
  assert.equal(REGIONES.length, 16);
  assert.deepEqual(["Maipú", "maipu", "Viña", "Rancagua", "Coihaique"].map(regionDe), ["Metropolitana", "Metropolitana", "Valparaíso", "O'Higgins", "Aysén"]);
  for (const x of ["", null, undefined, "Springfield"]) assert.equal(regionDe(x), null);
});

test("nadie, o 9 personas: todo oculto, y se ven igual", () => {
  const vacio = resumen([]);
  assert.deepEqual(resumen(gente(9, { acompana: 3 })), vacio);
  const { minimo, participantes, promedio, conSoledad, cambio, acompana, porEdad, porRegion } = vacio;
  assert.deepEqual([minimo, participantes, promedio, conSoledad], [10, null, null, null]);
  assert.deepEqual(cambio, { personas: null, promedioPrimera: null, promedioUltima: null });
  assert.deepEqual(acompana, { personas: null, nada: null, unPoco: null, mucho: null });
  assert.deepEqual([porEdad.length, porRegion.length], [5, 17]);
  for (const { grupo, ...x } of [...porEdad, ...porRegion]) assert.deepEqual(x, NADA, grupo);
});

test("10 personas: se ven, con porcentaje y promedio", () => {
  const r = resumen(gente(7, { puntaje: 3 }), gente(3, { puntaje: 6 }));
  assert.deepEqual([r.participantes, r.promedio, r.conSoledad], [10, 3.9, 30]);
  assert.deepEqual(r.porEdad[1], { grupo: "60 a 69", personas: 10, promedio: 3.9, conSoledad: 30 });
  assert.deepEqual(visibles(r.porRegion), { Metropolitana: 10 });
});

test("un solo grupo oculto: se oculta también el siguiente más chico", () => {
  const r = resumen(gente(9, { edad: 82 }), gente(12, { edad: 72 }), gente(30, { edad: 61 }));
  assert.equal(r.participantes, 51);
  assert.deepEqual(visibles(r.porEdad), { "60 a 69": 30 });
});

test("varios ocultos que juntos no llegan a 10: se oculta uno más; si llegan, no", () => {
  const a = resumen(gente(2, { edad: 82 }), gente(3, { edad: 50 }), gente(15, { edad: 72 }), gente(30));
  assert.deepEqual(visibles(a.porEdad), { "60 a 69": 30 });
  const b = resumen(gente(5, { edad: 82 }), gente(5, { edad: 50 }), gente(15, { edad: 72 }), gente(30));
  assert.deepEqual(visibles(b.porEdad), { "60 a 69": 30, "70 a 79": 15 });
});

test("todos ocultos en un corte, aunque el total se vea", () => {
  const r = resumen(gente(6, { edad: 82 }), gente(6));
  assert.equal(r.participantes, 12);
  assert.deepEqual(visibles(r.porEdad), {});
  // Un grupo grande y uno chico: el grande diría cómo es el chico
  assert.deepEqual(visibles(resumen(gente(3, { edad: 82 }), gente(40)).porEdad), {});
});

test("sin edad o con una comuna desconocida: «Sin dato», con la misma regla", () => {
  const r = resumen(gente(10, { edad: null, comuna: "" }), gente(10, { comuna: "Springfield" }), gente(12));
  assert.deepEqual(visibles(r.porEdad), { "60 a 69": 22, "Sin dato": 10 });
  assert.deepEqual(visibles(r.porRegion), { Metropolitana: 12, "Sin dato": 20 });
  const s = resumen(gente(9, { edad: null, comuna: "Springfield" }), gente(20));
  assert.deepEqual([visibles(s.porEdad), visibles(s.porRegion)], [{}, {}]);
});

test("edad contra región: no se muestran dos grupos que casi coinciden", () => {
  // 20 de Maipú, 18 de ellas de 60 a 69: la resta diría cómo están las otras 2
  const r = resumen(gente(18), gente(2, { edad: 72 }), gente(20, { edad: 72, comuna: "Temuco" }));
  assert.deepEqual(visibles(r.porEdad), { "60 a 69": 18, "70 a 79": 22 });
  assert.deepEqual(visibles(r.porRegion), {});
});

// Personas que respondieron en dos meses
const dosVeces = (cuantas, p1, p2, extra = {}) => {
  const a = gente(cuantas, { puntaje: p1 });
  return [a, a.map((r) => ({ ...r, creado: 2, puntaje: p2, ...extra }))];
};

test("cambio: desde 10 personas, y no si las que respondieron una sola vez son 1 a 9", () => {
  const [a, b] = dosVeces(10, 7, 5);
  assert.deepEqual(resumen(a, b).cambio, { personas: 10, promedioPrimera: 7, promedioUltima: 5 });
  const [c, d] = dosVeces(9, 7, 5);
  assert.equal(resumen(c, gente(20), d).cambio.personas, null);
  // Total − cambio = las que respondieron una vez
  assert.deepEqual(resumen(a, gente(9), b).cambio, { personas: null, promedioPrimera: null, promedioUltima: null });
  assert.equal(resumen(a, gente(10), b).cambio.personas, 10);
});

test("acompaña: porcentajes de la última respuesta, desde 10 personas", () => {
  const [a, b] = dosVeces(10, 7, 5);
  const con = (k) => b.map((r, i) => ({ ...r, acompana: i < k ? (i < 2 ? 1 : 3) : null }));
  assert.deepEqual(resumen(a, con(10)).acompana, { personas: 10, nada: 20, unPoco: 0, mucho: 80 });
  assert.deepEqual(resumen(a, con(9)).acompana, { personas: null, nada: null, unPoco: null, mucho: null });
});

// Al azar: con lo que se ve no se puede aislar a 1–9 personas, ni comparando dos cifras cualquiera
// ni restándole al total cualquier combinación de grupos de un mismo corte.
// Y de un resumen al siguiente: cada parte que se mostró (y lo que se saca restando) sigue igual o cambió por 10 o más.
test("al azar: ninguna resta deja a menos de 10 personas, tampoco entre un resumen y el siguiente", () => {
  let semilla = 7;
  const azar = (k) => (semilla = (semilla * 48271) % 2147483647) % k;
  const COMUNAS = ["Maipú", "Maipú", "Maipú", "Temuco", "Arica", ""], edades = [50, 65, 65, 75, 75, 85, null];
  const EDAD = { 50: "Menos de 60", 65: "60 a 69", 75: "70 a 79", 85: "80 o más", null: "Sin dato" };
  const GRUPO = { porEdad: (f) => EDAD[f.edad], porRegion: (f) => regionDe(f.comuna) || "Sin dato" };
  const difieren = (a, b) => [...a].filter((x) => !b.has(x)).length + [...b].filter((x) => !a.has(x)).length;
  const sirve = (k) => k === 0 || k >= MINIMO;
  let mostrados = 0, renovados = 0, quietos = 0, cambios = 0;
  for (let vuelta = 0; vuelta < 200; vuelta++) {
    let filas = [], previo = null, id = 0;
    const visto = {}; // por corte: los conjuntos que se sabían la última vez que se renovó
    for (let t = 1; t <= 5; t++) {
      const antes = [...new Set(filas.map((f) => f.persona))];
      for (const persona of antes) if (azar(4) === 0) filas.push({ ...filas.find((f) => f.persona === persona), puntaje: 3 + azar(7), creado: t });
      for (let i = azar(45); i > 0; i--) filas.push({ persona: `p${id++}`, edad: edades[azar(1 + azar(7))], comuna: COMUNAS[azar(1 + azar(6))], acompana: null, puntaje: 3 + azar(7), creado: t });
      if (azar(3) === 0) { const fuera = `p${azar(id + 1)}`; filas = filas.filter((f) => f.persona !== fuera); }
      const ahora = resumir(filas, previo);
      if (!ahora) { quietos++; continue; }
      const { datos } = ahora;
      const T = new Set([...new Map(filas.map((f) => [f.persona, f])).values()]);
      if (T.size < MINIMO) { assert.equal(datos.participantes, null); continue; }
      const hoy = [T];
      for (const c of ["porEdad", "porRegion"]) {
        const nombres = Object.keys(visibles(datos[c]));
        const partes = nombres.map((k) => new Set([...T].filter((f) => GRUPO[c](f) === k)));
        partes.forEach((s, i) => assert.equal(s.size, visibles(datos[c])[nombres[i]]));
        for (let m = 0; m < 2 ** partes.length; m++) {
          assert.ok(sirve(difieren(T, new Set(partes.filter((_, i) => m & (1 << i)).flatMap((s) => [...s])))), `vuelta ${vuelta}`);
        }
        // Las mismas partes de la vez pasada, con la gente de hoy
        if (visto[c]) {
          renovados++;
          const parte = (f) => (visto[c].nombres.includes(GRUPO[c](f)) ? GRUPO[c](f) : "resto");
          for (const k of [...visto[c].nombres, "resto"]) {
            assert.ok(sirve(difieren(new Set([...visto[c].T].filter((f) => parte(f) === k)), new Set([...T].filter((f) => parte(f) === k)))), `vuelta ${vuelta}, ${c} ${k}`);
          }
        }
        visto[c] = { T, nombres };
        hoy.push(...partes);
      }
      if (datos.cambio.personas !== null) {
        const veces = (p) => filas.filter((f) => f.persona === p);
        const vuelven = [...new Set(filas.map((f) => f.persona))].filter((p) => veces(p).length > 1);
        const primeras = new Set(vuelven.map((p) => veces(p)[0]));
        if (visto.primeras) {
          const entran = [...primeras].filter((f) => !visto.primeras.has(f)).length;
          assert.ok(sirve(entran), `vuelta ${vuelta}: entran ${entran} a «cambio»`);
          cambios++;
        }
        visto.primeras = primeras;
        hoy.push(primeras, new Set(vuelven.map((p) => veces(p).at(-1))));
      }
      for (const a of hoy) for (const b of hoy) assert.ok(a.size >= MINIMO && sirve(difieren(a, b)), `vuelta ${vuelta}`);
      mostrados += hoy.length;
      previo = ahora;
    }
  }
  assert.ok(mostrados > 1000 && renovados > 50 && quietos > 100 && cambios > 5, `se prueba algo (${mostrados}, ${renovados}, ${quietos}, ${cambios})`);
});

test("un error de la base no deja las respuestas en los registros", async () => {
  const dePostgres = Object.assign(new Error('new row violates check constraint "x"'), { code: "23514", detail: "Failing row contains (b-1, u-rosa, 3, 3, 3, 9)." });
  await assert.rejects(sinRastro(async () => { throw dePostgres; })(), (e) => {
    assert.equal(e.message, "falló bienestar (23514)");
    assert.deepEqual([e.detail, e.cause], [undefined, undefined]);
    return !e.stack.includes("Failing row");
  });
  // Los mensajes para la persona pasan igual
  const amable = new ErrorAmable(409, "x");
  await assert.rejects(sinRastro(async () => { throw amable; })(), (e) => e === amable);
});

test("de un resumen al siguiente: por menos de 10 personas no cambia nada, y todo cambia junto o no cambia", () => {
  const en = (t, rs) => rs.map((r) => ({ ...r, creado: t }));
  const base = en(1, [...gente(20), ...gente(20, { comuna: "Viña" })]);
  const uno = resumir(base);
  assert.deepEqual(visibles(uno.datos.porRegion), { Metropolitana: 20, "Valparaíso": 20 });
  assert.equal(resumir([...base, ...en(2, gente(9))], uno), null, "9 respuestas nuevas");
  assert.equal(resumir(base.slice(1), uno), null, "alguien se retiró");
  // 12 nuevas, pero solo 2 en Valparaíso: ocultar esa región no basta (total menos Metropolitana), así que no cambia nada
  const mas = [...base, ...en(2, [...gente(10), ...gente(2, { comuna: "Viña" })])];
  assert.equal(resumir(mas, uno), null);
  const tres = resumir([...mas, ...en(3, gente(10, { comuna: "Viña" }))], uno);
  assert.deepEqual(visibles(tres.datos.porRegion), { Metropolitana: 30, "Valparaíso": 32 });
});

test("de un resumen al siguiente: una sola persona que entra a «cambio» no se nota", () => {
  const [a, b] = dosVeces(20, 7, 5);
  const una = gente(20, { puntaje: 9 });
  const uno = resumir([...a, ...una, ...b]);
  assert.equal(uno.datos.cambio.personas, 20);
  const nuevas = [...b.slice(0, 9), una[0]].map((r) => ({ ...r, creado: 3 }));
  assert.equal(resumir([...a, ...una, ...b, ...nuevas, ...gente(11, { creado: 3 })], uno), null);
  assert.equal(resumir([...a, ...una, ...b, ...una.slice(0, 10).map((r) => ({ ...r, creado: 3 })), ...gente(20, { creado: 3 })], uno).datos.cambio.personas, 30);
});
