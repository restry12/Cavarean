// El patio: lo que sabe plantar. Tierra barrida, pastelones, cuatro lugares esperando planta, ropa al viento y dos gallinas
import { T, SALA, LUCES, VIDA, azar, mat, suave } from '../base.js';
import { PUESTOS } from '../catalogo.js';
import { FAMILIA, aro, barra, bloque, entre, esfera, fundir, hilo, junto, malla, mancha, mezcla, pz, recorte, rollo, torneado } from './taller.js';
const { x: X, z: Z } = SALA, { PI, sin, cos, abs, max, min, exp, floor } = Math, FX = 2.82;
const CAMAS = [1, 2, 3, 4].map((i) => PUESTOS.huerto['cama_' + i].en[0]), CZ = -.95, MX = .535, MZ = .462, GRIS = '#b39d7f', LINEA = -1.8;

// ¿Queda libre este punto del suelo? Todo lo que se levanta del piso pregunta antes
const lugares = Object.values(PUESTOS.huerto).map(({ en: [a, , b], max: [w, , d], gira = 0 }) => [a, b, w / 2, d / 2, cos(gira), sin(gira)]);
const libre = (x, z, m = .03) => lugares.every(([a, b, w, d, c, s]) => { const p = x - a, q = z - b; return abs(p * c - q * s) > w + m || abs(p * s + q * c) > d + m; });
const PASO = [.52, 1.76], enPaso = (x, z) => abs(x - PASO[0]) < .25 && abs(z - PASO[1]) < .22;
const onda = (x, z) => sin(x * 2.1 + z * 1.3) * .5 + sin(x * 5.3 - z * 3.1 + 1) * .3 + sin(x * 11 + z * 9 + 2) * .2;
// La tierra baja en las orillas para fundirse con el campo
const alto = (x, z) => -.03 + onda(x, z) * .008 - .15 * suave(.13, 0, min(FX - abs(x), Z - z)) ** 1.4;
function tonoTierra(x, y, z) {
  const senda = exp(-((z + .1) ** 2) / .07) * .7 + exp(-((z - .85) ** 2) / .5), pasto = max(suave(1.35, 1.95, z), suave(2.25, 2.75, abs(x)), suave(-1.5, -1.8, z)), agua = exp(-((x + 2.25) ** 2 + (z + .02) ** 2) / .07);
  return mezcla(mezcla(mezcla('#86654a', '#ab8b66', min(1, senda) * (.6 + .4 * onda(x * 2, z * 2))), '#5f6538', pasto * .75), '#4c3423', agua * .8);
}
function suelo() {
  const g = [], r = azar(11), paño = (x0, x1, z0, z1, nx, nz) => g.push(pz(malla(nx, nz, (u, v) => { const x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * v; return [x, alto(x, z), z]; }), 'grano', '', [0, 0, 0], [0, 0, 0], { pinta: tonoTierra, varia: 0 }));
  paño(-FX, FX, CZ + MZ, Z, 40, 20); paño(-FX, FX, -Z, CZ - MZ, 30, 5); const b = [-FX, ...CAMAS.flatMap((c) => [c - MX, c + MX]), FX]; for (let i = 0; i < 10; i += 2) paño(b[i], b[i + 1], CZ - MZ, CZ + MZ, i % 8 ? 1 : 4, 5);
  g.push(barra(FX * 2 - .3, .1, 2 * Z - .2, 'grano', '#4c3423', [0, -.12, -.05]));
  // Pastelones de cemento, puestos a mano: ninguno calza perfecto y a uno lo partió la raíz
  const falta = new Set(['0,2', '10,0', '10,2', '9,2']), P = (x, z, w, d, gy) => g.push(pz(bloque(w, .05, d, .012), 'cemento', mezcla('#b8a685', r() > .5 ? '#8a7a60' : '#c9b58f', r() * .9), [x, -.0258, z], [0, gy ?? r.entre(-.022, .022), 0], { varia: .18, tono: (a, b, c) => (b > -.004 ? 1 : .62) * (.88 + .17 * onda(a * 3.1, c * 2.7)) }));
  for (let i = 0; i < 11; i++) for (let j = 0; j < 3; j++) { if (falta.has(i + ',' + j)) continue; const x = -2.52 + i * .452 + r.entre(-.008, .008), z = .47 + j * .39 + r.entre(-.008, .008); if (i === 6 && j === 2) { P(x - .115, z, .19, .36, .03); P(x + .1, z + .01, .205, .355, -.04); } else P(x, z, .428, .366); }
  P(-1.235, -.1, .4, .3, .12); P(0, -.12, .4, .3, -.09); P(1.235, -.09, .4, .3, .06); P(...PASO, .42, .34, .16);
  // Piedrecitas sueltas
  for (let i = 0; i < 70; i++) { const x = r.entre(-2.6, 2.6), z = r.entre(-.4, 1.95); if (libre(x, z, .05)) g.push(pz(esfera(.014, 5), 'grano', r.uno(['#b9ac96', '#8f8573', '#cbbca0', '#7a5a42']), [x, alto(x, z) + .004, z], [r(), r() * 6, 0], { s: [r.entre(.7, 1.6), .7, r.entre(.7, 1.3)] })); }
  return g;
}
// Cuatro lugares esperando planta. El borde rodea el puesto por fuera y es más bajo por delante, para que la planta se vea entera
function camas() {
  const g = [], r = azar(23), T1 = '#6e4830';
  CAMAS.forEach((cx, i) => {
    g.push(pz(malla(9, 24, (u, v) => { const x = (u - .5) * MX * 2, z = (v - .5) * MZ * 2, s = v * 5 * PI * 2; return [cx + x, -.0012 - .03 * (.5 + .5 * cos(s + sin(x * 6 + i) * .3)) - .006 * (.5 + .5 * sin(x * 31 + i * 7) * sin(z * 27)), CZ + z]; }), 'grano', '', [0, 0, 0], [0, 0, 0], { varia: .1, pinta: (x, y, z) => mezcla(T1, y > -.013 ? '#93694a' : '#3a2316', y > -.013 ? .6 : .6) }));
    if (i === 0 || i === 2) {   // tablas viejas con sus estacas
      const c = i ? '#b8976c' : GRIS; g.push(barra(MX * 2 + .07, .085, .032, 'madera', c, [cx, .012, CZ + MZ + .018], [0, r.entre(-.004, .004), r.entre(-.006, .006)]), barra(MX * 2 + .07, .14, .032, 'madera', c, [cx, .04, CZ - MZ - .018], [0, 0, .006]));
      for (const s of [-1, 1]) g.push(barra(.032, .11, MZ * 2, 'madera', mezcla(c, '#5a4632', .2), [cx + s * (MX + .018), .025, CZ], [.02, 0, 0]), barra(.04, .15, .04, 'madera', '#84694e', [cx + s * (MX + .015), .02, CZ + MZ + .055], [0, .1, s * .03]), barra(.04, .22, .04, 'madera', '#84694e', [cx + s * (MX + .015), .07, CZ - MZ - .055]));
    } else if (i === 1) {   // bolones de río pintados con cal
      const pone = (x, z) => g.push(pz(esfera(.05, 7, .75), 'cemento', mezcla('#e2d8c4', '#a89a80', r() * .6), [x, .008, z], [r.entre(-.2, .2), r() * 6, 0], { s: [r.entre(.9, 1.1), r.entre(.75, 1.05), r.entre(.85, 1.02)] }));
      for (let k = 0; k < 11; k++) { const x = cx - MX - .02 + (MX * 2 + .04) * k / 10; pone(x, CZ + MZ + .05); pone(x, CZ - MZ - .05); } for (let k = 0; k < 8; k++) for (const s of [-1, 1]) pone(cx + s * (MX + .046), CZ - MZ + .06 + (MZ * 2 - .12) * k / 7);
    } else {   // ladrillos parados en diagonal
      const L = (x, z, gy) => g.push(pz(new T.BoxGeometry(.115, .115, .055), 'cemento', mezcla('#b8623f', r() > .5 ? '#c47a52' : '#7e3f2c', r() * .6), [x, -.014, z], [0, gy, PI / 4 + r.entre(-.06, .06)], { varia: .2 }));
      for (let k = 0; k < 10; k++) { const x = cx - MX + .06 + (MX * 2 - .12) * k / 9; L(x, CZ + MZ + .032, 0); L(x, CZ - MZ - .032, 0); } for (let k = 0; k < 8; k++) for (const s of [-1, 1]) L(cx + s * (MX + .032), CZ - MZ + .06 + (MZ * 2 - .12) * k / 7, PI / 2);
    }
    // Paletita con el nombre todavía sin escribir
    g.push(junto([barra(.012, .2, .006, 'madera', '#d9b27c', [0, .07, 0]), barra(.085, .05, .007, 'madera', '#fbf0d8', [0, .175, .003])], [cx + MX - .06, 0, CZ + MZ + .1], [-.12, r.entre(-.25, .1), r.entre(-.1, .1)]));
  });
  return g;
}

/* ---------- Verde: cada hoja trae su color y, en uv.y, cuánto la mueve el aire ---------- */
const col = (h) => new T.Color(h);
function follaje() {
  const P = [], N = [], U = [], C = [], tri = (a, b, c, n, pesos, cs) => { [a, b, c].forEach((p, i) => { P.push(...p); N.push(...n); U.push(0, pesos[i]); C.push(cs[i].r, cs[i].g, cs[i].b); }); };
  return { tri, geo() { const g = new T.BufferGeometry(); for (const [k, a, n] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', C, 3]]) g.setAttribute(k, new T.Float32BufferAttribute(a, n)); return g; } };
}
const v = new T.Vector3(), eu = new T.Euler(), mira = (gx, gy, gz, p, en, s) => { eu.set(gx, gy, gz); v.set(...p).multiplyScalar(s).applyEuler(eu); return [v.x + en[0], v.y + en[1], v.z + en[2]]; };
// Hoja acorazonada, doblada por el nervio
function hoja(F, en, gira, s, a, b, peso = .2) { const q = (p) => mira(...gira, p, en, s), [o, i, d, t, m] = [[0, 0, 0], [-.52, .38, .12], [.52, .38, .12], [0, 1, .06], [0, .45, -.06]].map(q), n = [sin(gira[1]) * .55, .5, .72]; F.tri(o, m, i, n, [0, peso, peso], [a, a, b]); F.tri(o, d, m, n, [0, peso, peso], [a, b, a]); F.tri(i, m, t, n, [peso, peso, peso], [b, a, b]); F.tri(m, d, t, n, [peso, peso, peso], [a, b, b]); }
function flor(F, en, gira, s, a, centro, n = 6) { const c = mira(...gira, [0, 0, -.25], en, s), no = [sin(gira[1]) * .5, .45, .75]; for (let i = 0; i < n; i++) { const p = (k, R, z) => mira(...gira, [cos(k / n * PI * 2) * R, sin(k / n * PI * 2) * R, z], en, s); F.tri(c, p(i, 1, .1), p(i + 1, 1, .1), no, [.2, .2, .2], [centro, a, a]); } }
function verdes() {
  const F = follaje(), r = azar(37), base = [col('#33401f'), col('#454d24')], punta = ['#7d8f42', '#94a052', '#66803a', '#b5a75c', '#8a9a4a'].map(col);
  const brizna = (x, z, h, w = .013) => { const y = alto(x, z) - .006, a = r() * 6.28, l = r.entre(.1, .5) * h, b = r() * 6.28; F.tri([x - cos(a) * w / 2, y, z - sin(a) * w / 2], [x + cos(a) * w / 2, y, z + sin(a) * w / 2], [x + cos(b) * l, y + h, z + sin(b) * l * .6], [0, .9, .42], [0, 0, h * 5], [r.uno(base), r.uno(base), r.uno(punta)]); };
  const mata = (x, z, n, h, R) => { for (let i = 0; i < n; i++) { const a = r() * 6.28, d = r() * R, p = x + cos(a) * d, q = z + sin(a) * d; if (libre(p, q, .05) && !enPaso(p, q) && abs(p) < FX && q < Z && q > -Z) brizna(p, q, h * r.entre(.55, 1.2)); } };
  for (let i = 0; i < 118; i++) { const x = -FX + 2 * FX * i / 117 + r.entre(-.03, .03); mata(x, Z - r() ** 1.6 * .36 - .01, 17, r.entre(.06, .14), .07); if (i % 2) mata(x, -1.93 + r.entre(-.1, .12), 6, r.entre(.08, .2), .07); }
  for (let i = 0; i < 34; i++) { const z = -1.7 + 3.7 * i / 33; for (const s of [-1, 1]) mata(s * (FX - .05 - r() ** 2 * .22), z, 9, r.entre(.06, .15), .06); }
  for (let i = 0; i < 46; i++) { const x = -2.75 + floor(r() * 12) * .452 + .0, z = .28 + r() * 1.17; mata(x, z, 5, .05, .018); } for (let i = 0; i < 18; i++) mata(r.entre(-2.5, 2.5), r.uno([.25, 1.47, 1.5]), 7, .065, .04);
  // Margaritas del pasto
  for (let i = 0; i < 26; i++) { const x = r.entre(-2.7, 2.7), z = i % 3 ? r.entre(1.72, 2.0) : r.entre(-.3, 1.6), X1 = i % 3 ? x : r.entre(2.55, 2.74); if (!libre(X1, z, .06) || enPaso(X1, z)) continue; const h = r.entre(.09, .16), y = alto(X1, z); F.tri([X1 - .003, y, z], [X1 + .003, y, z], [X1, y + h, z], [0, .8, .6], [0, 0, .5], [base[0], base[0], punta[2]]); flor(F, [X1, y + h, z], [-.7, r.entre(-.5, .5), r()], r.entre(.017, .024), col('#f4eedf'), col('#e2ae34'), 6); }
  // Suspiros trepando por el cerco: tupido a la izquierda y en el rincón, ralo al medio
  const va = ['#5d8038', '#789a48', '#4b6d31', '#8fa955'].map(col), vb = ['#2f4a24', '#3b5a2a'].map(col), lila = ['#6d63c0', '#8579d6', '#5a56ad', '#a48fdc'].map(col), blanco = col('#f3ead8');
  const cubre = (x) => max(suave(-.7, -1.6, x), suave(1.5, 2.35, x), .16), ata = (x, y, z, gy, n) => { for (let i = 0; i < n; i++) hoja(F, [x + r.entre(-.06, .06), y + r.entre(-.06, .06), z + r.entre(-.01, .05)], [r.entre(-.5, .5), gy + r.entre(-.8, .8), PI + r.entre(-.9, .9)], r.entre(.055, .095), r.uno(vb), r.uno(va)); };
  for (let i = 0; i < 330; i++) { const x = r.entre(-2.72, 2.68), k = cubre(x); if (r() > k) continue; const y = r() ** .8 * (.45 + .5 * k) + .05; ata(x, y, -1.9 + r() * .05, 0, 5); if (r() > .76) flor(F, [x, y + .02, -1.82 + r() * .03], [r.entre(-.3, .1), r.entre(-.4, .4), r()], r.entre(.034, .048), r.uno(lila), blanco); }
  for (let i = 0; i < 46; i++) { const z = r.entre(-1.85, -.75), y = r() * (.95 - (z + 1.85) * .45) + .06; ata(2.62 - r() * .03, y, z, -PI / 2 + .3, 4); if (i % 4 === 0) flor(F, [2.56, y, z], [0, -1.1, r()], .042, r.uno(lila), blanco); }
  for (let i = 0; i < 46; i++) { const y = .5 + r() * 1.45, a = y * 7 + r(); ata(-2.55 + cos(a) * .055, y, LINEA + .02 + abs(sin(a)) * .05, 0, 3); if (i % 5 === 0) flor(F, [-2.55 + cos(a) * .06, y, LINEA + .11], [0, 0, r()], .042, r.uno(lila), blanco); }
  // Cardenales en su macetero
  for (let i = 0; i < 74; i++) { const a = r() * 6.28, d = r() ** .6 * .17, y = .2 + r() * .2 * (1.15 - d * 4); hoja(F, [-2.5 + cos(a) * d, y, 1.52 + sin(a) * d * .8], [r.entre(-1.1, -.2), a + PI / 2, r.entre(2, 4)], r.entre(.045, .072), r.uno(vb), r.uno(va), .1); }
  const rojo = ['#c8372b', '#e0584a', '#b02a24'].map(col), hondo = col('#7c1b1b'); for (let i = 0; i < 7; i++) { const a = i * 2.4, d = .05 + i * .013, x = -2.5 + cos(a) * d, z = 1.52 + sin(a) * d * .8, y = .44 + r.entre(-.04, .06); F.tri([x - .003, .25, z], [x + .003, .25, z], [x, y, z], [0, .7, .7], [0, 0, .1], [vb[0], vb[0], va[0]]); for (let j = 0; j < 9; j++) flor(F, [x + r.entre(-.03, .03), y + r.entre(-.012, .03), z + r.entre(-.02, .03)], [r.entre(-.7, .2), r.entre(-.6, .6), r()], r.entre(.013, .019), r.uno(rojo), hondo, 4); }
  const guia = []; for (const [a, b, h, n] of [[-2.6, -1.5, .78, 1], [-2.3, -.5, .72, 2], [-1.5, .2, .5, 3], [2.5, 1.5, .74, 4], [2.4, .7, .6, 5]]) guia.push(pz(hilo(Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [a + (b - a) * t, -.03 + h * sin(min(1, t * 1.25) * PI / 2) + sin(t * 17 + n) * .05, -1.905 + sin(t * 23) * .012]; }), .006, 26, 4), 'mate', '#5c5a34'));
  return [pz(F.geo(), 'verde', '', [0, 0, 0], [0, 0, 0], { varia: 0 }), guia];
}

/* ---------- Cerco, tendedero y guirnalda ---------- */
function cerco() {
  const g = [], r = azar(43), tinta = [GRIS, '#c2ab88', '#96805f', '#b8976c'];
  const estaca = (x, z, h, R = r.entre(.02, .031)) => g.push(entre([x, -.06, z], [x + r.entre(-.022, .022), h, z + r.entre(-.015, .015)], R, 'madera', r.uno(tinta), { seg: 5, r2: R * r.entre(.35, .85), varia: .3 }));
  for (let i = 0; i < 48; i++) estaca(-2.72 + 5.4 * i / 47 + r.entre(-.02, .02), -1.96, .86 + sin(i * .5) * .05 + r.entre(-.09, .1)); for (let i = 1; i < 11; i++) estaca(2.68 + r.entre(-.01, .01), -1.96 + i * .118, .84 - i * .022 + r.entre(-.07, .07));
  for (const y of [.3, .68]) { g.push(entre([-2.74, y + .01, -1.925], [.1, y - .015, -1.925], .017, 'madera', '#ab9370', { seg: 5, r2: .022 }), entre([-.05, y, -1.925], [2.7, y + .015, -1.925], .021, 'madera', '#9c8461', { seg: 5, r2: .016 }), entre([2.645, y, -1.97], [2.645, y - .03, -.72], .018, 'madera', '#ab9370', { seg: 5 })); }
  return g;
}
const ALTO = { izq: [-2.6, 3.02, .42], der: [2.62, 2.92, .02], fondo: [2.52, 2.78, LINEA] };
function guirnalda() {
  const g = [], r = azar(47), poste = ([x, y, z], R = .042) => g.push(entre([x + .01, -.08, z], [x, y + .06, z], R, 'madera', '#957c5b', { seg: 7, r2: R * .72 }), pz(aro(R * .95, .007, 9, 4), 'metal', '#8d867c', [x, y, z], [PI / 2, 0, 0])); Object.values(ALTO).forEach((p) => poste(p));
  for (const [A, B, cae, n] of [[ALTO.izq, ALTO.der, .34, 11], [ALTO.izq, ALTO.fondo, .5, 10]]) {
    const en = (t) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t - 4 * cae * t * (1 - t), A[2] + (B[2] - A[2]) * t]; g.push(pz(hilo(Array.from({ length: 11 }, (_, i) => en(i / 10)), .0055, 22, 4), 'mate', '#2a2320'));
    for (let i = 0; i < n; i++) { const [x, y, z] = en((i + .6) / (n + .2)), k = r.entre(-.12, .12); g.push(junto([pz(rollo(.013, .016, .042, 7), 'mate', '#2a2320', [0, -.022, 0]), pz(torneado([[.012, -.042], [.03, -.078], [.032, -.095], [.022, -.118], [0, -.126]], 8), 'luzFoco', '#ffffff')], [x, y, z], [0, 0, k])); }
  }
  return g;
}
// Ropa recién lavada. La trama va en el color de cada cuadrito; uv.y dice cuánto cuelga
function ropa() {
  const g = [], r = azar(53), A = [-2.55, 2.06], B = [2.52, 2.1], cae = .16, linea = (x) => { const t = (x - A[0]) / (B[0] - A[0]); return A[1] + (B[1] - A[1]) * t - 4 * cae * t * (1 - t); };
  g.push(entre([-2.54, -.08, LINEA], [-2.56, 2.16, LINEA], .038, 'madera', '#957c5b', { r2: .03 }), pz(hilo(Array.from({ length: 13 }, (_, i) => { const x = A[0] + (B[0] - A[0]) * i / 12; return [x, linea(x), LINEA]; }), .004, 26, 3), 'mate', '#d9cdb2'), entre([-.34, -.05, LINEA + .1], [-.3, linea(-.3) + .02, LINEA], .014, 'madera', '#a08a6c', { seg: 5 }));
  const paño = (cx, w, h, nx, ny, pinta, { fondo = .03, f = 0, cintura = () => 1, y0 = 0 } = {}) => g.push(pz(malla(nx, ny, (u, q) => { const x = (u - .5) * w * cintura(q); return [cx + x, linea(cx + (u - .5) * w) - y0 - h * q - sin(u * PI) * .012, LINEA + sin(u * PI * 2 * (w * 4.2) + f + q * .6) * fondo * (.35 + .65 * q) + .004]; }), 'ropa', '', [0, 0, 0], [0, 0, 0], { plano: 'cuadro', varia: .05, pinta: (k => (x, y, z) => { const c = floor(k++ / 6) % (nx * ny); return pinta(x, y, z, floor(c / nx), c % nx); })(0) }));
  const pinza = (...xs) => xs.forEach((x) => g.push(barra(.012, .05, .02, 'madera', '#d9b27c', [x, linea(x) - .006, LINEA], [0, 0, r.entre(-.15, .15)])));
  // Sábana con guarda, camisa colgada del ruedo, calcetines y el paño de cocina
  paño(.52, .92, .82, 22, 20, (x, y, z, q) => (q === 15 || q === 17 || q === 18 ? '#6f9db4' : '#e6decb'), { f: 1 }); pinza(.09, .52, .95);
  const cam = '#7fa9bd', cx = 1.36; paño(cx, .4, .56, 14, 7, (x, y, z, q, i) => (q === 0 && i > 4 && i < 9 ? '#e9e2d0' : i % 2 ? cam : '#a9c6d0'), { fondo: .018, f: 2, cintura: (q) => 1 + .1 * q });
  for (const s of [-1, 1]) g.push(pz(malla(3, 6, (u, q) => [cx + s * (.165 + u * .085 * (1 - q * .2) + q * .085), linea(cx) - .004 - q * .36 - u * .05, LINEA + .016 + .014 * sin(q * 5 + s)]), 'ropa', '', [0, 0, 0], [0, 0, 0], { plano: 'cuadro', pinta: (x, y) => (y < linea(cx) - .33 ? '#e9e2d0' : cam) })); pinza(1.2, 1.52);
  for (const [x, c] of [[1.78, '#c2502f'], [1.88, '#c2502f']]) { g.push(pz(malla(3, 9, (u, q) => { const pie = suave(.62, 1, q); return [x + (u - .5) * .062 + pie * .045, linea(x) - q * .24 + pie * .018, LINEA + .01 * sin(u * PI)]; }), 'ropa', '', [0, 0, 0], [0, 0, 0], { plano: 'cuadro', pinta: (a, y) => (floor(y * 26) % 2 ? c : '#efe3c4') })); pinza(x); }
  paño(2.2, .36, .36, 12, 12, (x, y, z, q, i) => (i % 2 && q % 2 ? '#b8442f' : i % 2 || q % 2 ? '#d98a76' : '#efe6d3'), { fondo: .016 }); pinza(2.06, 2.34);
  paño(-.82, .4, .56, 10, 14, (x, y, z, q) => (q === 9 || q === 11 || q === 12 ? '#d09a3b' : '#e9ddc2'), { fondo: .02, f: 3 }); pinza(-.98, -.66); return g;
}

/* ---------- Agua, regadera y macetero ---------- */
function agua() {
  const g = [], px = -2.52, pz0 = -.14, br = '#b08a44', cx = -2.3, cz = .03;
  g.push(barra(.09, .98, .09, 'madera', '#957c5b', [px, .43, pz0], [0, .06, .012], { r: .012 }), entre([px + .062, -.05, pz0 + .02], [px + .062, .7, pz0 + .02], .013, 'metal', '#a49d92'), entre([px + .062, .69, pz0 + .02], [px + .15, .69, pz0 + .09], .015, 'metal', br), entre([px + .15, .7, pz0 + .09], [px + .175, .625, pz0 + .11], .013, 'metal', br, { r2: .016 }), entre([px + .115, .7, pz0 + .062], [px + .115, .745, pz0 + .062], .007, 'metal', br), barra(.075, .012, .016, 'brillo', '#b5402c', [px + .115, .75, pz0 + .062], [0, .5, 0], { r: .005 }));
  for (const y of [.3, .6]) g.push(pz(aro(.016, .004, 8, 4), 'metal', '#8d867c', [px + .062, y, pz0 + .02], [PI / 2, 0, 0]));
  // Balde enlozado a medio llenar
  g.push(junto([pz(torneado([[0, .006], [.092, 0], [.098, .01], [.128, .2], [.134, .204], [.126, .208], [.095, .012], [0, .012]], 18), 'brillo', '#5f93a6'), pz(rollo(.118, .118, .004, 16), 'brillo', '#a9c9cf', [0, .15, 0]), pz(aro(.131, .005, 18, 4), 'brillo', '#22394a', [0, .205, 0], [PI / 2, 0, 0]), pz(aro(.128, .0035, 14, 4, PI), 'metal', '#8d867c', [0, .2, 0], [1.25, 0, 0]), entre([-.03, .24, .123], [.03, .24, .123], .009, 'madera', '#b98650', { seg: 6 })], [cx, alto(cx, cz) + .006, cz], [0, .4, 0]));
  // Manguera enrollada en su clavo, y la punta que llega hasta las camas
  for (let i = 0; i < 4; i++) g.push(pz(aro(.15 + i * .006, .011, 20, 5), 'mate', i % 2 ? '#4d7d55' : '#5b8c5f', [px + .01, .33 - i * .008, pz0 + .062 + i * .017], [0, .08 * (i - 1), i])); g.push(entre([px, .48, pz0 + .02], [px, .5, pz0 + .15], .01, 'madera', '#84694e', { seg: 5 }));
  const t = [[px + .1, .2, pz0 + .1], [px + .2, .06, pz0 - .08], [px + .42, 0, pz0 - .14], [-1.75, 0, -.27], [-1.3, .02, -.2], [-.85, 0, -.3], [-.45, 0, -.24], [-.3, 0, -.32]].map(([x, y, z], i) => [x, i < 2 ? y : (i === 4 ? .012 : alto(x, z) + .012), z]); g.push(pz(hilo(t, .0115, 40, 5), 'mate', '#55875b'), entre([-.31, alto(-.3, -.32) + .012, -.315], [-.27, alto(-.3, -.32) + .016, -.335], .014, 'metal', br));
  // Regadera de lata
  const c = '#6f8f7a', R = [pz(torneado([[0, .004], [.1, 0], [.104, .008], [.1, .17], [.09, .19], [.05, .2], [.05, .196]], 16), 'brillo', c), pz(aro(.1025, .004, 16, 4), 'brillo', '#efe3c4', [0, .12, 0], [PI / 2, 0, 0]), entre([-.09, .05, 0], [-.25, .23, 0], .021, 'brillo', c, { r2: .012 }), pz(rollo(.03, .014, .035, 10), 'metal', br, [-.262, .245, 0], [0, 0, .85]), pz(hilo([[.095, .06, 0], [.17, .1, 0], [.165, .2, 0], [.08, .27, 0], [-.03, .25, 0], [-.055, .195, 0]], .009, 14, 5), 'brillo', c)]; g.push(junto(R, [2.5, alto(2.5, -.15) + .004, -.17], [0, .75, 0]));
  // Macetero de greda y un tarro de almácigo vacío a su lado
  g.push(junto([pz(torneado([[0, 0], [.095, 0], [.105, .01], [.142, .18], [.158, .184], [.16, .222], [.146, .226], [.14, .19]], 16), 'grano', '#b5653f'), pz(rollo(.138, .138, .006, 14), 'grano', '#3a2417', [0, .2, 0])], [-2.5, alto(-2.5, 1.52) - .002, 1.52]), junto([pz(rollo(.06, .06, .12, 12, true), 'metal', '#b1a99c', [0, .06, 0]), pz(rollo(.061, .061, .065, 12, true), 'mate', '#c2502f', [0, .06, 0]), pz(rollo(.056, .056, .004, 10), 'grano', '#3a2417', [0, .1, 0])], [-2.32, alto(-2.32, 1.74), 1.76], [0, 0, .03]));
  return g;
}

/* ---------- Gallinas ---------- */
const COLOR = { colorada: { cuerpo: (x, y, z) => mezcla(sin(z * 95 + y * 40 + abs(x) * 60) > .35 ? '#8a3f20' : '#b4602f', '#3a1f16', suave(-.06, -.17, z)), cuello: '#d08a3e', cola: '#2b1c18', ala: '#97481f' }, bataraza: { cuerpo: (x, y, z) => (sin(z * 210 + y * 90) + sin(x * 170 + z * 40) > .1 ? '#ddd5c5' : '#5a5652'), cuello: '#ded6c6', cola: '#5b5754', ala: '#77726c' } };
const uno = (hijos, mate) => fundir(junto(hijos), { mats: { mate } }).children[0];   // todo en la familia mate: una sola malla
function gallina(tipo, [x, z], giro, mate) {
  const K = COLOR[tipo], y = alto(x, z), q = .13, r = azar(tipo.length), g = new T.Group(), tronco = new T.Group(), cuerpo = new T.SphereGeometry(1, 14, 10), p = cuerpo.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), at = max(0, -c), ad = max(0, c); p.setXYZ(i, a * .098 * (1 - .4 * at * at - .15 * ad), .2 + b * .098 * (1 - .3 * at) + at * at * .075 + ad * ad * .04 - q, c * .158); } cuerpo.computeVertexNormals();
  const pluma = (l, w) => malla(2, 3, (u, t) => [(u - .5) * w * sin(PI * (.18 + t * .72)), t * l, -.012 * (1 - abs(u - .5) * 2) - t * t * .02]), partes = [pz(cuerpo, 'mate', '', [0, 0, 0], [0, 0, 0], { pinta: (a, b, c) => K.cuerpo(a, b + q, c), varia: 0, plano: true })];
  for (let i = 0; i < 7; i++) partes.push(pz(pluma(.13 + .03 * sin(i), .055), 'mate', K.cola, [0, .265 - q, -.115], [-.62 - abs(i - 3) * .07, 0, (i - 3) * .2], { varia: .3 }));
  for (const s of [-1, 1]) { partes.push(pz(esfera(1, 9), 'mate', K.ala, [s * .084, .212 - q, -.025], [-.22, s * .1, s * .08], { s: [.022, .056, .098] })); for (let i = 0; i < 3; i++) partes.push(pz(pluma(.075, .04), 'mate', mezcla(K.ala, K.cola, .35), [s * .092, .2 - q + i * .012, -.07], [-1.72 + i * .07, 0, s * .1], { varia: .15 })); }
  tronco.add(uno(partes, mate)); const cab = new T.Group(), roja = '#c22f27'; cab.position.set(0, .262 - q, .108);
  cab.add(uno([entre([0, -.055, -.022], [0, .095, .04], .056, 'mate', K.cuello, { seg: 9, r2: .027 }), pz(esfera(.031, 9), 'mate', K.cuello, [0, .108, .05], [0, 0, 0], { s: [.88, 1, 1.12] }), pz(new T.ConeGeometry(.011, .034, 5), 'mate', '#d9a441', [0, .102, .098], [PI / 2 + .15, 0, 0]), pz(recorte([[-.034, 0], [.03, 0], [.034, .02], [.02, .017], [.014, .034], [.002, .02], [-.008, .036], [-.018, .019], [-.034, .028]], .009), 'mate', roja, [-.0045, .13, .046], [0, -PI / 2, 0]), ...[-1, 1].flatMap((s) => [pz(esfera(.01, 6), 'mate', roja, [s * .008, .076, .08], [0, 0, 0], { s: [.7, 1.5, .9] }), pz(esfera(.0052, 6), 'mate', '#17110d', [s * .0255, .115, .066])])], mate));
  tronco.add(cab); tronco.position.y = q; g.add(tronco); g.position.set(x, y + .004, z); g.rotation.y = giro; const seña = r() * 9;
  const patas = junto([-1, 1].flatMap((s) => [entre([s * .036, .125, .0], [s * .038, .004, .012], .0065, 'mate', '#d09a3b', { seg: 4 }), ...[-.5, 0, .5].map((a) => entre([s * .038, .005, .01], [s * .038 + sin(a) * .045, .003, .012 + cos(a) * .045], .0045, 'mate', '#d09a3b', { seg: 4 }))]), [x, y + .004, z], [0, giro, 0]);
  // Mira, se agacha, picotea dos o tres veces y vuelve a mirar
  return { g, patas, tick(t) { const c = (t + seña) % 7.4, baja = suave(1.6, 2.1, c) * (1 - suave(4.1, 4.7, c)), pica = baja * max(0, sin(c * 9.5)) ** 3, m = t * .7 + seña; tronco.rotation.x = baja * .56 + sin(m) * .015; cab.rotation.x = baja * 1.18 + pica * .28 + (1 - baja) * .07 * sin(t * 2.3 + seña); cab.rotation.y = (1 - baja) * .55 * (suave(-.25, .25, sin(m * 1.7)) * 2 - 1); } };
}

const conAire = (m, mueve, hojas) => { m.onBeforeCompile = (s) => { s.uniforms.uT = VIDA.tiempo; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + mueve); if (hojas) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', T.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); }; m.customProgramCacheKey = () => 'aire' + mueve; return m; };
// Lo que devuelven la tierra, las hojas y la ropa bajo veinte ampolletas: luz propia del color de cada cosa, más fuerte en lo que mira hacia arriba. Se apaga con la casa
function bajoAmpolletas(m, noche) {
  const antes = m.onBeforeCompile, clave = m.customProgramCacheKey(), q = m.clone(); q.emissive.set('#ffb670'); q.userData.luz = { dia: 0, noche, conVida: true }; LUCES.add(q);
  q.onBeforeCompile = (s, R) => { antes.call(q, s, R); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= diffuseColor.rgb * (.6 + .4 * dot(normal, normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz)));'); }; q.customProgramCacheKey = () => 'ampolletas' + clave; return q;
}
let verde, tela;
export function crearHuerto() {
  verde ||= conAire(new T.MeshStandardMaterial({ vertexColors: true, roughness: .82, side: T.DoubleSide }), 'transformed.x += sin(uT * 1.4 + position.x * 3.1 + position.z * 2.) * .014 * uv.y; transformed.z += sin(uT * 1.1 + position.x * 2.3) * .008 * uv.y;', true);   // la hoja se ilumina igual por las dos caras
  tela ||= conAire(new T.MeshStandardMaterial({ vertexColors: true, roughness: .95, side: T.DoubleSide }), 'float cae = 1. - uv.y, soplo = .6 + .4 * sin(uT * .43); transformed.z += (sin(uT * 1.25 + position.x * 2.4) * .05 + sin(uT * 2.1 + position.x * 5.) * .014) * cae * cae * soplo; transformed.x += sin(uT * .9 + position.x) * .014 * cae * cae * soplo;');
  const luzFoco = mat.luz('#ffb65c', { dia: .5, noche: 5.5 }); luzFoco.color.set('#e6c894');
  const mats = { luzFoco, verde: bajoAmpolletas(verde, .62), ropa: bajoAmpolletas(tela, .2) }; for (const [f, n] of [['grano', .55], ['cemento', .26], ['madera', .55], ['mate', .45]]) mats[f] = bajoAmpolletas(FAMILIA[f](), n);
  const gallinas = [gallina('colorada', [.53, 1.42], 2.35, mats.mate), gallina('bataraza', [2.27, 1.02], -2.0, mats.mate)];
  const sombra = (x, y, z) => (1 - .3 * exp(-((z + 1.96) ** 2) / .03) * exp(-max(0, y) / .25)) * (y < .02 ? 1 - .22 * exp(-(min(...CAMAS.map((c) => max(abs(x - c) - MX, abs(z - CZ) - MZ))) ** 2) / .004) : 1);
  const g = fundir(junto([suelo(), camas(), verdes(), cerco(), guirnalda(), ropa(), agua(), gallinas.map((q) => q.patas)]), { mats, sombra }); g.add(...gallinas.map((q) => q.g));
  return { g, tick(t) { for (const q of gallinas) q.tick(t); } };
}
