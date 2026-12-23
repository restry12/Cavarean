// Uso y aprendizaje, sin red ni base: revisar lo que manda la página y armar/corregir las preguntas.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

process.env.DATABASE_URL ||= "postgres://prueba@localhost:1/prueba"; // las rutas importan la conexión (no se conecta)
const { leerMedicion } = await import("../src/rutas/medicion.js");
const { armarPreguntas, corregir, pasoCorto, sinOrden } = await import("../src/rutas/preguntas.js");

const PASOS = ["Abra WhatsApp.", "Toque el chat de su hija.", "Toque la cámara de arriba.", "Espere que conteste.", "Mire a la cámara.", "Toque el botón rojo."];

test("leerMedicion: sin una visita con id no hay nada que guardar", () => {
  for (const b of [undefined, null, [], "x", 3, {}, { visita: null }, { visita: [] }, { visita: { id: "1" } }, { visita: { id: { toString: () => randomUUID() } } }]) {
    assert.equal(leerMedicion(b), null);
  }
});

test("leerMedicion: valores raros no pasan, y lo bueno se queda", () => {
  const id = randomUUID(), g = randomUUID(), e = randomUUID();
  const m = leerMedicion(JSON.parse(`{
    "visita": { "id": "${id.toUpperCase()}", "aparato": "nevera", "letra": 9, "voz": "sí", "vozLenta": true, "activoMs": 1e999 },
    "pantallas": { "inicio": 5000.9, "guia": -4, "constructor": 7, "__proto__": 9, "MAYUS": 9, "ayuda": "900", "mucho": 1e15 },
    "guias": [null, 3, { "id": "malo", "guiaId": "g-1" }, { "id": "${randomUUID()}", "guiaId": "g-1\\u0000" }, { "id": "${randomUUID()}", "guiaId": { "a": 1 } },
      { "id": "${g}", "guiaId": "g-1", "activoMs": 10, "pasosTotal": 3, "pasoMax": 50, "ayudas": 1e9, "terminada": "true",
        "pasos": { "0": { "activoMs": 1 }, "1": { "activoMs": 8, "ayudas": 2 }, "02": { "activoMs": 1 }, "3": null, "4": { "activoMs": 1 }, "__proto__": { "activoMs": 1 } } },
      { "id": "${g.toUpperCase()}", "guiaId": "g-2", "activoMs": 99, "pasos": { "2": { "activoMs": 99 } } }],
    "historias": { "0": 1 },
    "eventos": [{ "id": "${e}", "tipo": "ensenar_empezado" }, { "id": "${e}", "tipo": "ensenar_publicado" }, { "id": "${randomUUID()}", "tipo": "toString" }]
  }`));
  assert.deepEqual(m.visita, { id, ms: 0, aparato: null, letra: 2, voz: null, vozLenta: true, origen: null, campana: null });
  assert.deepEqual(m.pantallas, [{ pantalla: "inicio", ms: 5000 }, { pantalla: "constructor", ms: 7 }, { pantalla: "mucho", ms: 43200000 }]);
  assert.deepEqual(m.guias, [{ id: g, guia: "g-1", ms: 10, total: 3, paso_max: 3, ayudas: 999, terminada: false }]);
  assert.deepEqual(m.pasos, [{ sesion: g, guia: "g-1", paso: 1, ms: 8, ayudas: 2 }]);
  assert.deepEqual(m.historias, []);
  assert.deepEqual(m.eventos, [{ id: e, tipo: "ensenar_empezado" }]);
});

test("leerMedicion: máximos de cada lista", () => {
  const varios = (n, f) => Array.from({ length: n }, (_, i) => ({ id: randomUUID(), ...f(i) }));
  const letras = (i) => "abcdefghij"[Math.floor(i / 10)] + "abcdefghij"[i % 10];
  const m = leerMedicion({
    visita: { id: randomUUID() },
    pantallas: Object.fromEntries(Array.from({ length: 60 }, (_, i) => [letras(i), 1])),
    guias: varios(50, () => ({ guiaId: "g-1", pasos: Object.fromEntries(Array.from({ length: 99 }, (_, i) => [i + 1, { activoMs: 1 }])) })),
    historias: varios(50, () => ({ historiaId: "h-1", hastaPct: 300 })),
    eventos: varios(50, () => ({ tipo: "ensenar_empezado" })),
  });
  assert.deepEqual([m.pantallas.length, m.guias.length, m.pasos.length, m.historias.length, m.eventos.length], [40, 30, 1800, 30, 30]);
  assert.equal(m.historias[0].pct, 100);
});

test("armarPreguntas: 2 preguntas de 3 opciones, siempre iguales, y la correcta es el paso que sigue", () => {
  const p = armarPreguntas("g-1", PASOS);
  assert.equal(p.length, 2);
  assert.deepEqual(armarPreguntas("g-1", [...PASOS]), p);
  for (const x of p) {
    assert.equal(new Set(x.opciones).size, 3);
    const i = PASOS.findIndex((t) => x.pregunta === `¿Qué viene justo después de «${pasoCorto(t)}»?`);
    assert.equal(x.opciones[x.correcta], pasoCorto(PASOS[i + 1]));
    assert.ok(!x.opciones.includes(pasoCorto(PASOS[i])), "el paso preguntado no es una opción");
  }
  // La correcta no cae siempre en el mismo lugar
  const lugares = new Set(Array.from({ length: 40 }, (_, i) => armarPreguntas(`g-${i}`, PASOS)).flat().map((x) => x.correcta));
  assert.equal(lugares.size, 3);
});

test("armarPreguntas: menos de 4 pasos distintos → ninguna", () => {
  for (const pasos of [null, [], PASOS.slice(0, 3), ["Mezcle.", "mezcle", "MEZCLE", "Amase", "Hornee"], ["", " ", null, "Uno", "Dos", "Tres"]]) {
    assert.deepEqual(armarPreguntas("g-1", pasos), []);
  }
  assert.equal(armarPreguntas("g-1", PASOS.slice(0, 4)).length, 2);
});

test("armarPreguntas: un paso repetido no se pregunta ni sale dos veces", () => {
  const pasos = ["Mezcle la harina.", "Deje reposar.", "Amase bien.", "Deje reposar.", "Hornee el pan."];
  for (let i = 0; i < 40; i++) {
    for (const x of armarPreguntas(`g-${i}`, pasos)) {
      assert.doesNotMatch(x.pregunta, /Deje reposar/);
      assert.equal(new Set(x.opciones).size, 3);
    }
  }
});

test("si la guía se edita (aunque solo cambie el orden), los ids cambian y no se corrige", () => {
  const antes = armarPreguntas("g-1", PASOS);
  const ahora = armarPreguntas("g-1", [PASOS[0], PASOS[2], PASOS[1], ...PASOS.slice(3)]);
  assert.ok(antes.every((a) => !ahora.some((b) => b.id === a.id)));
  const r = antes.map((p) => ({ id: p.id, opcion: p.correcta }));
  assert.throws(() => corregir(ahora, r), { status: 409 });
  assert.throws(() => corregir([], r), { status: 409 });
});

test("corregir: cuenta las buenas y exige una respuesta por pregunta", () => {
  const [a, b] = armarPreguntas("g-1", PASOS);
  const r = corregir([a, b], [{ id: b.id, opcion: (b.correcta + 1) % 3 }, { id: a.id, opcion: a.correcta }]);
  assert.deepEqual(r, { correctas: 1, total: 2, detalle: [{ id: a.id, correcta: a.correcta, acerto: true }, { id: b.id, correcta: b.correcta, acerto: false }] });
  for (const mal of [undefined, null, {}, [], [null], [{ id: a.id, opcion: "1" }], [{ id: a.id, opcion: 3 }], [{ id: a.id, opcion: 0 }],
    [{ id: a.id, opcion: 0 }, { id: a.id, opcion: 1 }], Array(50).fill({ id: a.id, opcion: 0 })]) {
    assert.throws(() => corregir([a, b], mal), { status: 400 });
  }
});

test("pasoCorto: para leerlo en voz alta", () => {
  assert.equal(pasoCorto(" 3)  Toque   el botón. "), "Toque el botón");
  assert.equal(pasoCorto("Paso 2: Amase"), "Amase");
  assert.equal(pasoCorto("1.5 kilos de harina al bol"), "1.5 kilos de harina al bol");
  assert.equal(pasoCorto("Ponga la harina en un bol grande. Después haga un hoyo al medio y eche la manteca tibia con la levadura de a poco."), "Ponga la harina en un bol grande");
  // Hasta una coma, o sin dejar colgando un número ni una palabra chica
  assert.equal(pasoCorto("Ponga la harina con la sal y la manteca derretida en un bol, y mezcle todo muy despacio con las manos limpias hasta que quede lisa"),
    "Ponga la harina con la sal y la manteca derretida en un bol…");
  assert.equal(pasoCorto("Ponga la harina con la sal y la manteca derretida en un bol bien grande y déjela reposar tapada con un paño unos 20 minutos o más"),
    "Ponga la harina con la sal y la manteca derretida en un bol bien grande y déjela reposar tapada con un paño…");
  assert.equal(pasoCorto("a".repeat(300)).length, 111);
  assert.equal(pasoCorto(null), "");
});

test("una guía que es una lista de consejos no tiene preguntas de orden; una con pasos sí", () => {
  const estafa = ["No toque ningún enlace del mensaje todavía.", "Fíjese si le apuran.", "Fíjese si le piden claves.", "Mire quién lo envía.", "Si dice ser un familiar, llámelo.", "Ante la duda, borre el mensaje."];
  assert.deepEqual(armarPreguntas("g-estafa", estafa), []);
  assert.equal(sinOrden(PASOS), false);
  // Una advertencia suelta no la convierte en lista
  assert.equal(armarPreguntas("g-1", ["No abra el horno todavía.", ...PASOS]).length, 2);
});

test("comprensión, recuerdo a los 7 y a los 30: otros pasos si alcanza, y nunca los mismos ids", () => {
  const largos = Array.from({ length: 8 }, (_, i) => `Haga la parte ${"abcdefgh"[i]} del trabajo.`);
  const [a, b, c] = ["comprension", "recuerdo7", "recuerdo30"].map((m) => armarPreguntas("g-1", largos, m));
  assert.equal(new Set([...a, ...b, ...c].map((p) => p.pregunta)).size, 6);
  const cortos = ["comprension", "recuerdo7", "recuerdo30"].flatMap((m) => armarPreguntas("g-1", PASOS.slice(0, 4), m));
  assert.equal(new Set(cortos.map((p) => p.id)).size, 6);
  for (const p of cortos) assert.equal(new Set(p.opciones).size, 3);
});
