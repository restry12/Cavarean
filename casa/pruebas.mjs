// Lo que viene de SABERES, dicho y ordenado como en la casa: npm test
import test from 'node:test'; import assert from 'node:assert/strict';
globalThis.innerWidth = 390; globalThis.innerHeight = 844; const caja = new Map(); globalThis.localStorage = { getItem: (k) => caja.get(k) ?? null, setItem: (k, v) => caja.set(k, v), removeItem: (k) => caja.delete(k) };
const nueva = () => import(`./src/memoria.js?${Math.random()}`), { comoSeDice, cuandoFue, convertir } = await nueva(), { gracias, frase, PIEZAS, DE_LA_CASA } = await import('./src/catalogo.js');
const x = (m) => ({ id: 'guia:1', modo: 'enseñó', titulo: 'Pan amasado', categoria: 'cocina', cuando: '2026-12-20T12:00:00Z', con: null, gente: 0, nota: null, guiaId: 'g1', historiaId: null, aviso: null, ...m });
test('los títulos se dicen como los diría la persona', () => {
  for (const [t, c, d] of [['Pan amasado', 'cocina', 'a hacer pan amasado'], ['Cómo hacer una videollamada por WhatsApp', 'digital', 'a hacer una videollamada por WhatsApp'], ['Cómo saber si un mensaje es una estafa', 'digital', 'a saber si un mensaje es una estafa'], ['Plantar tomates en macetero', 'huerto', 'a plantar tomates en macetero'], ['Coser un botón que se salió', 'hogar', 'a coser un botón que se salió'], ['¿Cómo se poda un rosal?', 'huerto', '«Cómo se poda un rosal»'], ['Collar de cuentas', 'hogar', '«Collar de cuentas»'], ['Taller de telar', 'hogar', '«Taller de telar»'], ['El secreto de la cazuela', 'cocina', '«El secreto de la cazuela»'], ['Una torta de mil hojas', 'cocina', 'a hacer torta de mil hojas'], ['Freír un huevo', 'cocina', 'a freír un huevo'], ['Pelar, picar y sofreír cebolla', 'cocina', 'a pelar, picar y sofreír cebolla'], ['Primer kuchen de mi abuela', 'digital', '«Primer kuchen de mi abuela»'], ['Charla sobre estafas', 'digital', '«Charla sobre estafas»'], ['Néctar de durazno', 'cocina', 'a hacer néctar de durazno'], ['Hacerlo bien', 'hogar', 'a hacerlo bien'], ['...', 'cocina', '«...»'], ['?', 'hogar', '«?»'], ['Cuidarse del frío', 'hogar', 'a cuidarse del frío']]) assert.equal(comoSeDice(t, c), d);
});
test('gracias a quien enseñó, y quién aprendió de ti', () => {
  assert.equal(gracias(convertir(x({ modo: 'aprendió', con: 'Elena Rojas' }))), '¡Gracias a Elena aprendiste a hacer pan amasado!');
  assert.equal(gracias(convertir(x({ modo: 'aprendió', con: 'don Luis' }))), '¡Gracias a don Luis aprendiste a hacer pan amasado!');
  assert.equal(gracias(convertir(x({ aviso: { nombre: 'Tomás Soto', cuando: '2026-12-21T12:00:00Z' } }))), '¡Tomás aprendió de ti a hacer pan amasado!');
  assert.equal(gracias(convertir(x({ aviso: { nombre: 'Una persona de SABERES', cuando: '2026-12-21T12:00:00Z' } }))), '¡Una persona de SABERES aprendió de ti a hacer pan amasado!', 'borró su cuenta');
  assert.equal(gracias(convertir(x({ modo: 'aprendió', con: 'Una persona de SABERES' }))), '¡Gracias a una persona de SABERES aprendiste a hacer pan amasado!');
  assert.equal(gracias(convertir(x({ modo: 'aprendió', con: 'Equipo SABERES' }))), '¡Gracias al Equipo SABERES aprendiste a hacer pan amasado!');
  assert.equal(gracias(convertir(x({ modo: 'aprendió', con: 'Una persona de SABERES' }))), '¡Gracias a una persona de SABERES aprendiste a hacer pan amasado!');
  assert.equal(frase(convertir(x({ modo: 'contó', titulo: 'El día que llegué a Santiago', categoria: 'historias' }))), 'Acá conté «El día que llegué a Santiago»');
});
test('la misma guía es la misma cosa para quien enseña y para quien aprende, en la habitación de su categoría', () => {
  const salas = { cocina: 'cocina', huerto: 'huerto', oficios: 'taller', hogar: 'costura', digital: 'living' };
  for (const [categoria, sala] of Object.entries(salas)) for (const titulo of ['Pan amasado', 'Ñandutí', 'Arreglar la bicicleta', 'Tejer un gorro', 'Mandar un audio', 'Regar']) { const a = convertir(x({ titulo, categoria })), b = convertir(x({ titulo, categoria, modo: 'aprendió', con: 'Elena' })); assert.equal(a.sala, sala); assert.deepEqual([a.pieza, a.color, a.sala], [b.pieza, b.color, b.sala]); assert.ok(PIEZAS[a.pieza].va[sala], `${a.pieza} no cabe en ${sala}`); }
  assert.ok(convertir(x({ modo: 'aprendió', categoria: null, guiaId: null })).sala); assert.equal(convertir(x({ guiaId: null })).abre, null);
});
test('gana la cosa, no el verbo', () => { for (const [titulo, categoria, pieza] of [['Plantar tomates en macetero', 'huerto', 'tomatera'], ['Arreglar una silla coja', 'oficios', 'silla'], ['Regar', 'huerto', 'almacigo'], ['Cómo cambiar una ampolleta', 'oficios', 'enchufe'], ['Coser un botón que se salió', 'hogar', 'maquina_coser']]) assert.equal(convertir(x({ titulo, categoria })).pieza, pieza); });
test('nunca más de 5 en rojo', async () => { caja.clear(); const m = await nueva(); m.recibir({ nombre: 'Ana', cosas: Array.from({ length: 30 }, (_, i) => x({ id: `g${i}`, cuando: new Date(Date.UTC(2026, 11, 20, i % 24, i)).toISOString() })) }, 'u3', Date.parse('2026-12-22T12:00:00Z')); assert.equal(m.nuevas().length, 5); });
test('en cada habitación caben 6 cosas cualesquiera sin botar ninguna', () => {
  const alAzar = (l) => l[Math.floor(Math.random() * l.length)];
  for (const [categoria, sala] of Object.entries({ cocina: 'cocina', huerto: 'huerto', oficios: 'taller', hogar: 'costura', digital: 'living' })) { const hay = Object.keys(PIEZAS).filter((p) => PIEZAS[p].va[sala] && (PIEZAS[p].dicen || p === 'recuerdo')); for (let v = 0; v < 3000; v++) { const usados = new Set(DE_LA_CASA.filter(([h]) => h === sala).map(([, p]) => PIEZAS[p].va[sala][0])), l = Array.from({ length: 6 }, () => (v % 2 ? hay[v % hay.length] : alAzar(hay))); for (const p of l) { const s = [...PIEZAS[p].va[sala], ...PIEZAS.recuerdo.va[sala]].find((q) => !usados.has(q)); assert.ok(s, `${categoria}: no cabe ${p} en ${l}`); usados.add(s); } } }
});
test('cuándo fue', () => { const hoy = new Date(2026, 11, 23, 9); for (const [d, t] of [[new Date(2026, 11, 23, 1), 'Hoy'], [new Date(2026, 11, 22, 23), 'Ayer'], [new Date(2026, 11, 20), 'Hace 3 días'], [new Date(2026, 2, 3), 'Marzo'], [new Date(2025, 2, 3), 'Marzo de 2025']]) assert.equal(cuandoFue(d.toISOString(), hoy), t); });
test('lo nuevo brilla hasta que se ve, y vuelve a brillar si alguien aprende', async () => {
  const ahora = Date.parse('2026-12-22T12:00:00Z'), cosas = [x({ id: 'vieja', cuando: '2026-01-01T00:00:00Z' }), x({ id: 'fresca' })], abre = async (l, t = ahora) => { const m = await nueva(); m.recibir({ nombre: 'Ana', cosas: l }, 'u1', t); return m; }, ids = (m) => m.nuevas().map((c) => c.id);
  let m = await abre(cosas); assert.deepEqual(ids(m), ['fresca']); m = await abre(cosas); assert.deepEqual(ids(m), ['fresca'], 'sin tocarla, sigue nueva'); m.vista(m.nuevas()[0]); m = await abre(cosas); assert.deepEqual(ids(m), []);
  m = await abre([x({ id: 'vieja', cuando: '2026-01-01T00:00:00Z', aviso: { nombre: 'Tomás', cuando: '2026-12-22T11:00:00Z' } }), cosas[1], x({ id: 'otra', cuando: '2026-02-01T00:00:00Z' })]); assert.deepEqual(ids(m), ['vieja', 'otra']);
});
test('con muchas cosas la casa muestra 6 por habitación, sin dejar fuera lo nuevo, y la lista las tiene todas', async () => {
  caja.clear(); const cosas = Array.from({ length: 200 }, (_, i) => x({ id: `g${i}`, cuando: new Date(Date.UTC(2025, 0, 1 + i)).toISOString() })); cosas[3].aviso = { nombre: 'Ana', cuando: '2026-12-22T00:00:00Z' };
  const m = await nueva(); m.recibir({ nombre: 'Ana', cosas }, 'u2', Date.parse('2026-12-22T12:00:00Z')); assert.equal(m.todas.length, 6); assert.equal(m.completas.length, 200); assert.ok(m.todas.some((c) => c.id === 'g3' && c.nuevo)); assert.equal(m.nuevas().length, 1); assert.equal(m.todas.at(-1).id, 'g199'); assert.deepEqual(m.totales, { 'enseñó': 200, 'aprendió': 0, 'contó': 0 });
});
