// El taller: el altillo sobre la cocina, donde está lo que sabe arreglar.
// Todo lo quieto se funde por familias de material con el color en los vértices: pocas mallas, muchas pinturas
import { T, SALA, LUCES, VIDA, azar, lienzo, mat, suave } from '../base.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const { x: X, z: Z, alto: H } = SALA, { PI, sin, cos, abs, max, min, hypot, exp } = Math;

/* ---------- Oficio compartido con el patio ---------- */
const guardado = new Map(), una = (k, f) => { if (!guardado.has(k)) guardado.set(k, f()); return guardado.get(k); };
const tono = (hex) => una('c' + hex, () => new T.Color(hex));
export const mezcla = (a, b, k) => '#' + tono(a).clone().lerp(tono(b), k).getHexString();
// Caja con chaflán en 44 triángulos: cada cara conserva su normal y el canto se redondea solo
export const bloque = (w, h, d, r = .006) => una(`b${w},${h},${d},${r}`, () => {
  const m = [w / 2, h / 2, d / 2], q = min(r, ...m.map((v) => v * .9)), P = [], N = [], I = [], id = (s, a) => ((s[0] > 0) * 4 + (s[1] > 0) * 2 + (s[2] > 0)) * 3 + a, S = [];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const s = [x, y, z]; S.push(s); for (let a = 0; a < 3; a++) { P.push(...s.map((v, e) => v * (m[e] - (e === a ? 0 : q)))); N.push(...s.map((v, e) => (e === a ? v : 0))); } }
  const v = (i) => new T.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), tri = (a, b, c) => { const A = v(a), n = v(b).sub(A).cross(v(c).sub(A)); I.push(...(n.dot(A.add(v(b)).add(v(c))) > 0 ? [a, b, c] : [a, c, b])); }, cuatro = (a, b, c, e) => { tri(a, b, c); tri(b, e, c); };
  for (let a = 0; a < 3; a++) { const [b, c] = [(a + 1) % 3, (a + 2) % 3], con = (x, y, z) => { const s = []; s[a] = x; s[b] = y; s[c] = z; return s; }; for (const s of [-1, 1]) { cuatro(id(con(s, -1, -1), a), id(con(s, 1, -1), a), id(con(s, -1, 1), a), id(con(s, 1, 1), a)); for (const t of [-1, 1]) cuatro(id(con(s, t, -1), a), id(con(s, t, 1), a), id(con(s, t, -1), b), id(con(s, t, 1), b)); } }
  for (const s of S) tri(id(s, 0), id(s, 1), id(s, 2));
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(48), 2)); g.setIndex(I); return g;
});
// Pieza suelta. op: tono(x,y,z) aclara u oscurece · pinta(x,y,z) da el color (en medidas propias) · plano: un color por triángulo (o por 'cuadro') · largo: eje de la veta
export const pz = (geo, fam, hex, en = [0, 0, 0], gira = [0, 0, 0], op = {}) => { const o = new T.Mesh(geo); o.position.set(...en); o.rotation.set(...gira); if (op.s) Array.isArray(op.s) ? o.scale.set(...op.s) : o.scale.setScalar(op.s); o.userData = { fam, hex, ...op }; return o; };
export const barra = (w, h, d, fam, hex, en, gira, op) => pz(bloque(w, h, d, op?.r), fam, hex, en, gira, op);
export const junto = (hijos, en = [0, 0, 0], gira = [0, 0, 0]) => { const g = new T.Group(); g.add(...hijos.flat(9)); g.position.set(...en); g.rotation.set(...gira); return g; };
export const rollo = (r1, r2, h, seg = 8, abierto = false) => una(`r${r1},${r2},${h},${seg},${abierto}`, () => new T.CylinderGeometry(r1, r2, h, seg, 1, abierto));
export const esfera = (r, seg = 8, k = .7) => una(`e${r},${seg},${k}`, () => new T.SphereGeometry(r, seg, max(3, Math.round(seg * k))));
export const aro = (R, r, seg = 20, t = 5, arco = PI * 2) => una(`a${R},${r},${seg},${t},${arco}`, () => new T.TorusGeometry(R, r, t, seg, arco));
export const torneado = (puntos, seg = 14) => new T.LatheGeometry(puntos.map(([x, y]) => new T.Vector2(x, y)), seg);
export const hilo = (puntos, r, n = 12, lados = 5, cierra = false) => new T.TubeGeometry(new T.CatmullRomCurve3(puntos.map((p) => new T.Vector3(...p)), cierra), n, r, lados, cierra);
export function entre(a, b, r, fam, hex, { seg = 7, r2 = r, ...op } = {}) { const A = new T.Vector3(...a), B = new T.Vector3(...b), l = A.distanceTo(B), o = pz(rollo(r2, r, l, seg), fam, hex, [0, 0, 0], [0, 0, 0], { largo: 1, ...op }); o.position.copy(A).add(B).multiplyScalar(.5); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), B.sub(A).normalize()); return o; }
export const recorte = (c, d, hoyo) => { const s = new T.Shape(c.map((p) => new T.Vector2(...p))); if (hoyo) s.holes.push(new T.Path(hoyo.map((p) => new T.Vector2(...p)))); return d ? new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 6 }) : new T.ShapeGeometry(s); };
export const oval = (cx, cy, rx, ry = rx, n = 12) => Array.from({ length: n }, (_, i) => [cx + cos(i / n * PI * 2) * rx, cy + sin(i / n * PI * 2) * ry]);
// Malla de nx por ny puntos; f(u, v) da [x, y, z]
export function malla(nx, ny, f) { const g = new T.PlaneGeometry(1, 1, nx, ny), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, ...f(i % (nx + 1) / nx, Math.floor(i / (nx + 1)) / ny)); g.computeVertexNormals(); return g; }
export const mancha = (r, R, n = 11) => recorte(Array.from({ length: n }, (_, i) => { const k = R * r.entre(.55, 1.15); return [cos(i / n * PI * 2) * k, sin(i / n * PI * 2) * k]; }));

// Pintura al aceite gastada, casi blanca: el color lo pone cada pieza. La brocha corre a lo largo (u)
const pintura = () => una('pintura', () => lienzo(512, 512, (g, w, h) => {
  const r = azar(12); g.fillStyle = '#f4f0e8'; g.fillRect(0, 0, w, h); const calza = (x, y, f) => { for (const a of [0, -w]) for (const b of [0, -h]) { g.save(); g.translate(x + a, y + b); f(); g.restore(); } };
  for (let i = 0; i < 620; i++) { const l = r.entre(50, 230), a = r.entre(.03, .14), c = r() > .45 ? `rgba(255,255,255,${a * 1.6})` : `rgba(74,60,46,${a})`, y = r.entre(1, 4); calza(r() * w, r() * h, () => { g.fillStyle = c; g.fillRect(0, 0, l, y); }); }
  // Saltaduras: pocas, chicas y de borde quebrado; y roces donde la mano pasó mil veces
  for (let i = 0; i < 17; i++) { const n = 17, R = r.entre(1.6, i < 4 ? 8 : 4), k = Array.from({ length: n }, () => r.entre(.55, 1.1)), st = r.entre(1, 2), traza = (z, c) => { g.fillStyle = c; g.beginPath(); k.forEach((q, j) => g.lineTo(cos(j / n * PI * 2) * R * q * st * z, sin(j / n * PI * 2) * R * q * z)); g.fill(); }; calza(r() * w, r() * h, () => { traza(1.2, 'rgba(70,48,30,.25)'); traza(1, 'rgba(178,140,100,.9)'); traza(.5, 'rgba(142,104,68,.8)'); }); }
  for (let i = 0; i < 70; i++) { const l = r.entre(12, 60); calza(r() * w, r() * h, () => { g.fillStyle = `rgba(150,112,76,${r.entre(.1, .3)})`; g.fillRect(0, 0, l, r.entre(.8, 1.8)); }); }
}));
const grano = () => una('grano', () => lienzo(512, 512, (g, w, h) => {
  const r = azar(33); g.fillStyle = '#d2cbc0'; g.fillRect(0, 0, w, h); const calza = (x, y, f) => { for (const a of [0, -w]) for (const b of [0, -h]) { g.save(); g.translate(x + a, y + b); f(); g.restore(); } };
  for (let i = 0; i < 130; i++) { const R = r.entre(18, 90), c = r() > .5 ? '255,250,240' : '70,54,40'; calza(r() * w, r() * h, () => { const d = g.createRadialGradient(R, R, 0, R, R, R); d.addColorStop(0, `rgba(${c},.13)`); d.addColorStop(1, `rgba(${c},0)`); g.fillStyle = d; g.fillRect(0, 0, R * 2, R * 2); }); }
  for (let i = 0; i < 5200; i++) { const k = r() > .5 ? 255 : 40; g.fillStyle = `rgba(${k},${k - 8},${k - 18 < 0 ? 0 : k - 18},${r.entre(.06, .3)})`; g.fillRect(r() * w, r() * h, r.entre(1, 3), r.entre(1, 3)); }
  for (let i = 0; i < 120; i++) { const R = r.entre(2, 6.5), a = r() * 3, k = Math.round(r.entre(150, 235)); calza(r() * w, r() * h, () => { g.rotate(a); g.fillStyle = 'rgba(40,28,18,.45)'; g.beginPath(); g.ellipse(1, 2, R * 1.25, R * .85, 0, 0, 7); g.fill(); g.fillStyle = `rgb(${k},${k - 8},${k - 20})`; g.beginPath(); g.ellipse(0, 0, R * 1.15, R * .75, 0, 0, 7); g.fill(); }); }
}));
const M = (op) => new T.MeshStandardMaterial({ vertexColors: true, ...op });
export const FAMILIA = {
  madera: () => una('f1', () => { const { map } = mat.madera('#ffffff'); return M({ map, bumpMap: map, bumpScale: .6, roughness: .78 }); }),
  pintada: () => una('f2', () => M({ map: pintura(), bumpMap: pintura(), bumpScale: .7, roughness: .62 })),
  grano: () => una('f3', () => M({ map: grano(), bumpMap: grano(), bumpScale: 1.6, roughness: .95 })),
  cemento: () => una('f7', () => { const { map, bumpMap } = mat.muro('#ffffff'); return M({ map, bumpMap, bumpScale: 1.4, roughness: .93 }); }),
  mate: () => una('f4', () => M({ roughness: .92, side: T.DoubleSide })), brillo: () => una('f5', () => M({ roughness: .34, side: T.DoubleSide })),
  metal: () => una('f6', () => M({ metalness: .82, roughness: .42, side: T.DoubleSide })), vidrio: () => mat.vidrio()
};
const VETA = { madera: [.62, 1.15], pintada: [.8, 1.3], cielo: [.62, 1.15] };
// Funde un grupo en una malla por familia. `sombra(x,y,z)`: oscuridad de rincón ya cocida, para no pedírsela a la tarjeta
export function fundir(raiz, { mats = {}, sombra = () => 1, semilla = 5 } = {}) {
  raiz.updateMatrixWorld(true); const r = azar(semilla), por = new Map(), v = new T.Vector3();
  raiz.traverse((o) => {
    if (!o.isMesh) return; const { fam, hex, tono: ton, pinta, plano, varia = .14, largo } = o.userData, q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(), P = q.attributes.position, n = P.count, C = new Float32Array(n * 3), k0 = 1 + (r() - .5) * varia, e = P.array, propio = q.attributes.color;
    for (const a of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(a)) q.deleteAttribute(a); q.morphAttributes = {}; const uv = q.attributes.uv, esc = VETA[fam];
    if (esc) { q.computeBoundingBox(); const S = v.setFromMatrixScale(o.matrixWorld).toArray(), t = q.boundingBox.getSize(new T.Vector3()).toArray().map((x, i) => x * S[i]), L = largo ?? t.indexOf(max(...t)), a = (L + 1) % 3, b = (L + 2) % 3, u0 = r() * 7, v0 = r() * 7; for (let i = 0; i < n; i++) uv.setXY(i, e[i * 3 + L] * S[L] * esc[0] + u0, (e[i * 3 + a] * S[a] + e[i * 3 + b] * S[b]) * esc[1] + v0); }
    if (propio) C.set(propio.array); else if (pinta) for (let i = 0; i < n; i++) { const d = plano === 'cuadro' ? 6 : 3, j = i - i % d, m = plano ? [0, 1, 2].map((c) => { let t = 0; for (let k = 0; k < d; k++) t += e[(j + k) * 3 + c]; return t / d; }) : [e[i * 3], e[i * 3 + 1], e[i * 3 + 2]]; tono(pinta(...m)).toArray(C, i * 3); } else { const c = tono(hex); for (let i = 0; i < n; i++) c.toArray(C, i * 3); }
    q.applyMatrix4(o.matrixWorld);
    if (fam === 'grano' || fam === 'cemento') { const N = q.attributes.normal; for (let i = 0; i < n; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), X1 = abs(N.getX(i)), Y1 = abs(N.getY(i)); uv.setXY(i, (X1 > .7 ? z : x) * .72, (Y1 > .6 ? z : y) * .72); } }
    for (let i = 0; i < n; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = k0 * (ton ? ton(x, y, z) : 1) * sombra(x, y, z); C[i * 3] *= k; C[i * 3 + 1] *= k; C[i * 3 + 2] *= k; }
    q.setAttribute('color', new T.BufferAttribute(C, 3)); if (!por.has(fam)) por.set(fam, []); por.get(fam).push(q);
  });
  const g = new T.Group(); for (const [fam, gs] of por) { const m = new T.Mesh(mergeGeometries(gs), mats[fam] || FAMILIA[fam]()), luz = fam.startsWith('luz') || fam === 'vidrio'; m.name = fam; m.castShadow = !luz; m.receiveShadow = !luz; g.add(m); } return g;
}

/* ---------- La pieza ---------- */
const CREMA = '#dccca4', PETROLEO = '#3c6a68', MIEL = '#b98650', OSCURA = '#6d472d', CLAVO = '#8d867c', FIERRO = '#77726b';
const V = { x: .34, w: .72, y0: 1.14, y1: 1.98 }, BANCO = { x0: -2.6, x1: .42, y: .9, z0: -2.085, z1: -1.29 }, REPISA = { x0: .8, x1: 2.34, y: 1.52 };
const rincon = (a, b, k, l) => 1 - k * exp(-(max(0, a) + max(0, b)) / l);
function sombra(x, y, z) {
  const f = Z + z, l = X - abs(x), s = H - y; let k = rincon(f, l, .3, .22) * rincon(f, y, .34, .2) * rincon(l, y, .3, .2) * rincon(f, s, .3, .3) * rincon(l, s, .26, .3);
  if (x > BANCO.x0 && x < BANCO.x1 && y < .8 && z < BANCO.z1 + .12) k *= .5 + .5 * suave(-1.75, BANCO.z1 + .12, z);
  if (y < .02) for (const [a, b, R] of [[-.95, -.85, .26], [1.38, -1.6, .55], [2.45, -1.5, .4]]) k *= 1 - .3 * exp(-((x - a) ** 2 + (z - b) ** 2) / (R * R)); return k;
}
// Una tabla con sus dos cantos matados; n cortes a lo largo para que la sombra de rincón tenga dónde apoyarse
function tabla(w, l, n) {
  const q = .005, C = [[-w / 2, -.007, -.7], [-w / 2 + q, 0, 0], [w / 2 - q, 0, 0], [w / 2, -.007, .7]], P = [], N = [], I = [];
  for (let j = 0; j <= n; j++) for (const [x, z, a] of C) { P.push(x, l * j / n, z); N.push(sin(a), 0, cos(a)); }
  for (let j = 0; j < n; j++) for (let i = 0; i < 3; i++) { const a = j * 4 + i; I.push(a, a + 1, a + 4, a + 1, a + 5, a + 4); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I); return g;
}
// Muro de tablas paradas en el plano xy, mirando a +z. `hueco` corta las tablas donde va la ventana
function entablado(L, alto, fam, hex, semilla, { ancho = [.13, .2], hueco, op } = {}) {
  const r = azar(semilla), g = [], cortes = hueco ? [hueco.x - hueco.w / 2, hueco.x + hueco.w / 2, L / 2] : [L / 2]; let x = -L / 2;
  for (const fin of cortes) { const n = max(1, Math.round((fin - x) / r.entre(...ancho))), w = (fin - x) / n; for (let i = 0; i < n; i++, x += w) { const cx = x + w / 2, dentro = hueco && abs(cx - hueco.x) < hueco.w / 2, c = r() > .86 ? mezcla(hex, '#b99c6c', .4) : r() > .5 ? mezcla(hex, '#a3946f', r() * .25) : mezcla(hex, '#efe6d0', r() * .3); for (const [a, b] of dentro ? [[0, hueco.y0], [hueco.y1, alto]] : [[0, alto]]) g.push(pz(tabla(w - .003, b - a, max(2, Math.round((b - a) * 4))), fam, c, [cx, a, -r() * .003], [0, 0, 0], { largo: 1, varia: .1, ...op })); } x = fin; }
  return g;
}
function piezaVacia() {
  const e = .12, g = [], r = azar(41), V0 = V.x - V.w / 2, V1 = V.x + V.w / 2, zf = -Z - .068, dorso = (x0, x1, y0, y1) => barra(x1 - x0, y1 - y0, .12, 'madera', '#3a281b', [(x0 + x1) / 2, (y0 + y1) / 2, zf], [0, 0, 0], { varia: 0 });
  g.push(junto(entablado(2 * X, H, 'pintada', CREMA, 3, { hueco: V }), [0, 0, -Z]), dorso(-X - e, V0, 0, H), dorso(V1, X + e, 0, H), dorso(V0, V1, 0, V.y0), dorso(V0, V1, V.y1, H));
  for (const s of [-1, 1]) g.push(junto(entablado(2 * Z, H, 'pintada', CREMA, 8 + s), [s * X, 0, 0], [0, -s * PI / 2, 0]), barra(.112, H, 2 * Z, 'madera', '#3a281b', [s * (X + .064), H / 2, 0], [0, 0, 0], { varia: 0 }), barra(.124, H, .05, 'pintada', mezcla(CREMA, '#8b6b48', .35), [s * (X + .058), H / 2, Z - .022]));
  // Piso de tabla ancha: cada tabla con su tono, su largo y lo que se le ha caído encima
  let x = -X; while (x < X - .01) { let w = r.entre(.19, .25); if (X - x - w < .16) w = X - x; let z = Z; while (z > -Z + .01) { let l = r.entre(1.3, 2.6); if (z - l < -Z + .5) l = z + Z; g.push(pz(tabla(w - .004, l - .003, max(2, Math.round(l * 4))), 'madera', mezcla('#a37a52', r() > .5 ? '#7d5638' : '#bd9464', r() * .5), [x + w / 2, 0, z], [-PI / 2, 0, 0], { largo: 1, tono: (a, b, c) => 1 + .16 * exp(-((a + .7) ** 2 / 2.4 + (c + .35) ** 2 / .5)) - .2 * suave(1.2, 2.2, abs(a) * .55 + abs(c) * .45) })); z -= l; } x += w; }
  g.push(barra(2 * X + e * 2, .095, 2 * Z + .13, 'madera', OSCURA, [0, -.0545, -.065], [0, 0, 0], { varia: 0 }), barra(2 * X + e * 2, .115, 2 * Z + .13, 'madera', OSCURA, [0, H + .0625, -.065], [0, 0, 0], { varia: 0 }));
  // Guardapolvo y cielo: las vigas corren hacia el fondo y una lleva la lámpara
  g.push(barra(2 * X, .11, .018, 'madera', OSCURA, [0, .055, -Z + .009])); for (const s of [-1, 1]) g.push(barra(.018, .11, 2 * Z - .06, 'madera', OSCURA, [s * (X - .009), .055, .02]));
  const cielo = junto(entablado(2 * Z, 2 * X, 'cielo', '#c79a66', 21, { ancho: [.15, .2], op: { varia: .42 } }), [-X, H, 0]); cielo.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3(0, 0, -1), new T.Vector3(1, 0, 0), new T.Vector3(0, -1, 0))); g.push(cielo);
  for (const a of [-2.0, -1.15, -.3, .55, 1.4, 2.25]) { g.push(barra(.095, .135, 2 * Z, 'cielo', '#a06f43', [a, H - .066, r.entre(-.004, 0)], [0, r.entre(-.003, .003), r.entre(-.02, .02)], { r: .012 })); }
  g.push(barra(2 * X, .08, .06, 'cielo', '#a06f43', [0, H - .165, -Z + .031]));
  return g;
}
function ventana() {
  const g = [], { x, w, y0, y1 } = V, h = y1 - y0, cy = (y0 + y1) / 2, z = -Z - .07, c = '#b9c3ac', p = (W, A, D, en, gira) => g.push(barra(W, A, D, 'pintada', c, en, gira, { varia: .06, r: .004 }));
  for (const s of [-1, 1]) { p(.035, h, .13, [x + s * (w / 2 - .017), cy, -Z - .062]); p(.03, h - .1, .032, [x + s * (w / 2 - .055), cy, z]); p(.062, h + .11, .02, [x + s * (w / 2 + .03), cy + .02, -Z + .009]); }
  p(w, .035, .13, [x, y1 - .017, -Z - .062]); p(w - .08, .032, .032, [x, y1 - .055, z]); p(w - .08, .036, .032, [x, y0 + .05, z]); p(.034, h - .1, .034, [x, cy, z + .004]); for (const s of [-1, 1]) p((w - .1) / 2, .018, .024, [x + s * (w / 4 - .02), cy + .07, z]);
  p(w + .16, .07, .022, [x, y1 + .034, -Z + .012], [0, 0, .004]); p(w + .15, .03, .2, [x, y0 + .004, -Z - .02]);
  g.push(pz(new T.PlaneGeometry(w - .09, h - .09), 'vidrio', '#ffffff', [x, cy, z]), barra(.012, .075, .012, 'metal', CLAVO, [x + .008, cy - .1, z + .028], [0, 0, .3]));
  // En el alféizar, un pajarito que alguien talló
  g.push(junto([pz(esfera(.032, 9), 'madera', '#c99a62', [0, .03, 0], [0, 0, .3], { s: [1.35, .85, .8] }), pz(esfera(.019, 8), 'madera', '#c99a62', [.036, .06, 0]), pz(new T.ConeGeometry(.007, .02, 5), 'madera', '#8a5a33', [.06, .06, 0], [0, 0, -PI / 2]), barra(.05, .008, .02, 'madera', '#b3834e', [-.055, .034, 0], [0, 0, .35])], [x + .17, y0 + .018, -Z + .02], [0, -.5, 0])); return g;
}

/* ---------- Herramientas: contornos en su propio plano. El mismo contorno, crecido, es la silueta pintada en el panel ---------- */
const caj = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]], espejo = (c) => c.map(([x, y]) => [-x, y]).reverse();
function crecer(c, d) { const n = c.length, area = c.reduce((s, [x, y], i) => { const [a, b] = c[(i + 1) % n]; return s + x * b - a * y; }, 0), sg = area > 0 ? 1 : -1; return c.map(([x, y], i) => { const [a, b] = c[(i + n - 1) % n], [e, f] = c[(i + 1) % n], n1 = [y - b, a - x], n2 = [f - y, x - e], l1 = hypot(...n1) || 1, l2 = hypot(...n2) || 1, m = [n1[0] / l1 + n2[0] / l2, n1[1] / l1 + n2[1] / l2], l = hypot(...m) || 1, k = sg * d / max(.55, l / 2); return [x + m[0] / l * k, y + m[1] / l * k]; }); }
const dientes = Array.from({ length: 25 }, (_, i) => { const u = i / 24; return [-.3 + u * .5, -.002 - u * .078 + (i % 2 ? -.007 : 0)]; });
const HERRAMIENTA = {
  serrucho: [{ c: [...dientes, [.22, .052], [-.3, .05]], fam: 'metal', hex: '#b4aea4', d: .004 }, { c: [[.18, .064], [.285, .08], [.338, .055], [.325, .008], [.342, -.05], [.33, -.098], [.24, -.106], [.18, -.07]], hoyo: oval(.268, -.012, .024, .042, 9), fam: 'madera', hex: '#a2683a', d: .02 }],
  arco: [{ c: caj(-.21, -.058, .15, -.046), fam: 'metal', hex: '#c0bab0', d: .004 }, { c: [[-.215, -.065], [-.2, -.065], [-.2, .05], [.14, .05], [.14, -.065], [.158, -.065], [.158, .068], [-.215, .068]], fam: 'brillo', hex: '#b5402c', d: .014 }, { c: [[.15, .0], [.19, .012], [.215, -.03], [.21, -.11], [.178, -.112], [.17, -.05], [.15, -.05]], fam: 'madera', hex: '#8a5a33', d: .022 }],
  martillo: [{ c: caj(-.013, -.19, .013, .085), fam: 'madera', hex: '#b98650', d: .02 }, { c: [[-.075, .072], [.02, .072], [.085, .095], [.066, .114], [.02, .122], [-.075, .122]], fam: 'metal', hex: FIERRO, d: .03 }],
  escuadra: [{ c: caj(0, .078, .25, .115), fam: 'metal', hex: '#b4aea4', d: .004 }, { c: caj(-.036, -.13, .004, .12), fam: 'madera', hex: '#7c4a2c', d: .018 }],
  alicate: [{ c: [[-.022, .005], [-.026, .045], [-.009, .1], [.009, .1], [.026, .045], [.022, .005]], fam: 'metal', hex: FIERRO, d: .016 }, ...[1, -1].map((s) => { const c = [[-.002, .02], [-.018, .02], [-.048, -.05], [-.043, -.14], [-.024, -.145], [-.026, -.055]]; return { c: s > 0 ? c : espejo(c), fam: 'brillo', hex: '#c2502f', d: .013 }; })],
  llave: [{ c: caj(-.01, -.1, .01, .088), fam: 'metal', hex: '#a49d92', d: .008 }, { c: oval(0, -.114, .024, .024, 10), hoyo: oval(0, -.114, .012, .012, 6), fam: 'metal', hex: '#a49d92', d: .012 }, { c: [[-.028, .088], [-.036, .125], [-.018, .146], [-.013, .114], [.013, .114], [.018, .146], [.036, .125], [.028, .088], [0, .072]], fam: 'metal', hex: '#a49d92', d: .012 }],
  stillson: [{ c: [[-.016, -.2], [.016, -.2], [.02, .08], [-.02, .08]], fam: 'brillo', hex: '#a8392a', d: .018 }, { c: [[-.026, .07], [.05, .07], [.05, .092], [-.026, .092]], fam: 'metal', hex: FIERRO, d: .024 }, { c: [[-.034, .02], [-.018, .02], [-.018, .135], [.052, .125], [.055, .15], [-.02, .172], [-.034, .16]], fam: 'metal', hex: FIERRO, d: .02 }],
  formon: [{ c: caj(-.011, -.13, .011, -.01), fam: 'metal', hex: '#b4aea4', d: .005 }, { c: [[-.01, -.012], [.01, -.012], [.017, .02], [.015, .085], [.009, .098], [-.009, .098], [-.015, .085], [-.017, .02]], fam: 'madera', hex: '#c2914f', d: .024 }],
  berbiqui: [{ c: oval(0, .165, .034, .014, 10), fam: 'madera', hex: '#7c4a2c', d: .034 }, { c: [[-.008, .155], [-.008, .092], [.062, .078], [.062, -.018], [-.008, -.034], [-.008, -.075], [.008, -.075], [.008, -.046], [.078, -.03], [.078, .09], [.008, .104], [.008, .155]], fam: 'metal', hex: FIERRO, d: .014 }, { c: caj(.056, .0, .084, .062), fam: 'madera', hex: '#7c4a2c', d: .026 }, { c: [[-.017, -.07], [.017, -.07], [.012, -.12], [.004, -.125], [.003, -.2], [-.003, -.2], [-.004, -.125], [-.012, -.12]], fam: 'metal', hex: '#5f5a54', d: .02 }]
};
const herramienta = (id, en, giro = 0, { s = 1, sola } = {}) => { const p = HERRAMIENTA[id], g = [junto([p.map(({ c }) => pz(recorte(crecer(c, .013), 0), 'mate', '#e6dabd', [0, 0, .0125], [0, 0, 0], { varia: .05 })), sola ? [] : p.map(({ c, hoyo, fam, hex, d }, i) => pz(recorte(c, d, hoyo), fam, hex, [0, 0, .034 - d / 2 + i * .0004]))], en, [0, 0, giro])]; g[0].scale.setScalar(s); return g; };
function panel() {
  const w = 2.1, h = .86, g = [], m = MIEL, y = -.31;
  for (let i = 0; i < 4; i++) g.push(barra(w, h / 4 - .003, .012, 'pintada', PETROLEO, [0, -h / 2 + h / 8 + h / 4 * i, .005], [0, 0, 0], { r: .003, varia: .18 }));
  g.push(barra(w + .05, .035, .026, 'madera', m, [0, h / 2 + .012, .012], [0, 0, .002]), barra(w + .05, .035, .026, 'madera', m, [0, -h / 2 - .012, .012])); for (const s of [-1, 1]) g.push(barra(.035, h, .026, 'madera', m, [s * (w / 2 + .008), 0, .012]));
  g.push(herramienta('serrucho', [-.66, .27, 0], .05, { s: 1.06 }), herramienta('arco', [-.04, .275, 0], -.04), herramienta('martillo', [.42, .2, 0], .04, { s: 1.08, sola: true }), herramienta('escuadra', [.68, .21, 0], -.03), herramienta('stillson', [-.93, -.12, 0], .06), herramienta('alicate', [-.7, -.05, 0], -.05, { s: 1.05 }), herramienta('berbiqui', [-.46, -.06, 0], .02, { s: 1.08 }), herramienta('formon', [.91, -.04, 0], .03, { s: 1.1 }), herramienta('formon', [.82, -.045, 0], -.02));
  [.86, 1, .78, .68].forEach((s, i) => g.push(herramienta('llave', [-.19 + i * .1, -.06 - (1 - s) * .05, 0], (i % 2 ? .05 : -.04), { s })));
  // Repisita con hoyos para los destornilladores
  g.push(barra(1.02, .022, .06, 'madera', m, [.44, y, .04])); ['#c2502f', '#d8a63c', '#3f6f92', '#c2502f', '#587f42', '#2b2624', '#d8a63c'].forEach((c, i) => { const x = .0 + i * .145, k = 1.35 - (i % 3) * .16; g.push(pz(torneado([[0, 0], [.009, 0], [.013, .012], [.012, .07], [.015, .085], [.011, .1], [0, .102]], 8), 'brillo', c, [x, y + .012, .045], [.05, 0, (i % 2 - .5) * .1], { s: k }), entre([x, y + .01, .045], [x, y - .09 * k, .045], .0038, 'metal', '#a49d92', { seg: 5 })); });
  return junto(g, [-1.27, 1.87, -Z + .004], [0, 0, .003]);
}

/* ---------- Banco de trabajo ---------- */
const tarro = (r, h, hex, en, seg = 14) => [pz(rollo(r, r, h, seg), 'brillo', hex, [en[0], en[1] + h / 2, en[2]]), pz(aro(r, .004, seg, 4), 'metal', '#a49d92', [en[0], en[1] + h, en[2]], [PI / 2, 0, 0])];
function banco() {
  const g = [], { x0, x1, y, z0, z1 } = BANCO, W = x1 - x0, cx = (x0 + x1) / 2, r = azar(51), D = z1 - z0; let z = z0;
  // Cubierta de tres tablones, con el de adelante más gastado
  for (const [k, c] of [[.3, '#a5753f'], [.34, '#b07f49'], [.36, '#bb8c56']]) { const d = D * k; g.push(barra(W + r.entre(-.01, .01), .085, d - .003, 'madera', c, [cx, y - .0425, z + d / 2], [0, 0, 0], { r: .01, tono: (a, b, c2) => 1 - .22 * exp(-((a + 1.35) ** 2 / .25 + (c2 + 1.45) ** 2 / .02)) })); z += d; }
  for (const [px, pz1] of [[x0 + .12, z1 - .11], [x1 - .14, z1 - .11], [x0 + .12, z0 + .09], [x1 - .14, z0 + .09], [cx, z1 - .11]]) g.push(barra(.105, y - .085, .105, 'madera', '#8f6238', [px, (y - .085) / 2, pz1], [0, r.entre(-.02, .02), 0], { r: .01 }));
  g.push(barra(W - .2, .11, .035, 'madera', '#9a6a3d', [cx, y - .145, z1 - .075]), barra(W - .18, .03, D - .16, 'madera', '#8a6340', [cx, .2, (z0 + z1) / 2]), barra(W - .3, .07, .03, 'madera', '#8f6238', [cx, .165, z1 - .09]));
  // Abajo: caja de herramientas de madera, tarros, recortes y un cajón de feria
  const cajon = (w, h, d, hex, en, gy) => junto([barra(w, .015, d, 'madera', hex, [0, .01, 0]), ...[-1, 1].flatMap((s) => [barra(.018, h, d, 'madera', hex, [s * w / 2, h / 2, 0]), ...[0, 1, 2].map((i) => barra(w, h / 3 - .014, .012, 'madera', mezcla(hex, '#e2bf8c', i * .15), [0, h * (i + .5) / 3, s * d / 2]))])], en, [0, gy, 0]);
  g.push(cajon(.46, .26, .34, '#b78a56', [-2.05, .215, -1.62], .06)); for (let i = 0; i < 9; i++) g.push(barra(.05, .05, r.entre(.24, .36), 'madera', r.uno(['#d2a56c', '#b98650', '#8f6238']), [-2.22 + i % 5 * .085, .27 + Math.floor(i / 5) * .07 + r() * .04, -1.6 + r.entre(-.03, .03)], [r.entre(-.2, .2), r.entre(-.2, .2), r()]));
  g.push(junto([barra(.5, .13, .2, 'pintada', '#a8452f', [0, .065, 0]), ...[-1, 1].map((s) => pz(recorte([[-.1, 0], [.1, 0], [.1, .13], [.03, .25], [-.03, .25], [-.1, .13]], .016), 'pintada', '#a8452f', [s * .25 - .008, 0, 0], [0, PI / 2, 0])), entre([-.25, .225, 0], [.25, .225, 0], .013, 'madera', MIEL), barra(.3, .02, .03, 'metal', FIERRO, [.03, .145, .03], [0, .2, .06]), entre([-.18, .13, -.03], [.08, .18, .02], .01, 'madera', '#d2a56c')], [-1.42, .215, -1.56], [0, -.08, 0]));
  g.push(tarro(.085, .17, '#e3d7bd', [-.72, .215, -1.6]), tarro(.085, .17, '#4b7f86', [-.52, .215, -1.68]), tarro(.06, .11, '#d09a3b', [-.66, .385, -1.63]), tarro(.075, .15, '#a65a35', [-.33, .215, -1.6])); for (let i = 0; i < 4; i++) g.push(barra(.62 - i * .07, .026, .13, 'madera', r.uno(['#d2a56c', '#b98650', '#a5753f']), [.02 + r.entre(-.03, .03), .23 + i * .028, -1.72 + r.entre(-.02, .02)], [0, r.entre(-.08, .08), 0]));
  // Punta izquierda, sin puesto: brochas en un tarro, aceitera, jarro de café y el cepillo de carpintero
  g.push(tarro(.048, .11, '#b9b2a6', [-2.44, y, -1.9])); [['#d8a63c', -.12, .1], ['#7c4a2c', .14, -.08], ['#c2502f', .02, .16], ['#b98650', -.2, -.1]].forEach(([c, a, b], i) => { const q = [-2.44 + a * .12, y + .02, -1.9 + b * .12], t = [-2.44 + a, y + .235 + i * .012, -1.9 + b * .6]; g.push(entre(q, t, .006, 'madera', c, { seg: 5 }), entre(t, t.map((v, k) => v + (v - q[k]) * .2), .012, 'mate', i % 2 ? '#3a2a1e' : '#c9a15a', { seg: 5, r2: .015 })); });
  g.push(pz(torneado([[0, 0], [.045, 0], [.047, .05], [.012, .085], [.006, .1], [.003, .19]], 12), 'metal', '#8a7a52', [-2.22, y, -1.92], [0, 0, 0]), junto([pz(torneado([[0, .004], [.032, 0], [.037, .006], [.037, .078], [.033, .078], [.032, .055], [0, .055]], 12), 'brillo', '#dfe6e2'), pz(aro(.022, .0045, 9, 4, PI), 'brillo', '#3f6f92', [.036, .04, 0], [0, 0, -PI / 2]), pz(aro(.0355, .003, 12, 4), 'brillo', '#3f6f92', [0, .078, 0], [PI / 2, 0, 0])], [-2.07, y, -1.42], [0, .6, 0]));
  g.push(junto([barra(.25, .05, .062, 'madera', '#8a5a33', [0, .025, 0], [0, 0, 0], { r: .008 }), pz(recorte([[-.03, 0], [.03, 0], [.022, .045], [.036, .085], [.008, .092], [-.012, .05]], .02), 'madera', '#6d472d', [-.075, .048, -.01]), pz(torneado([[.012, 0], [.009, .014], [.017, .03], [.011, .043], [0, .046]], 8), 'madera', '#6d472d', [.09, .05, 0]), barra(.012, .085, .045, 'metal', '#b4aea4', [-.018, .072, 0], [0, 0, .7])], [-2.36, y, -1.48], [0, .32, 0]));
  // Metro plegable amarillo, medio abierto
  [[.0, -.5], [.05, .5], [.1, -.5]].forEach(([a, k]) => g.push(barra(.012, .004, .16, 'brillo', '#e0b13c', [.17 + a, y + .003, -1.92], [0, k * .7, 0])));
  return g;
}
function tornillo() {
  const c = '#3f6f92', g = [barra(.15, .03, .17, 'brillo', c, [0, .015, -.02], [0, 0, 0], { r: .01 }), barra(.085, .06, .1, 'brillo', c, [0, .055, -.03], [0, 0, 0], { r: .014 }), barra(.16, .075, .045, 'brillo', c, [0, .12, -.03], [0, 0, 0], { r: .01 }), barra(.165, .05, .014, 'metal', '#8d867c', [0, .138, -.002]), barra(.075, .045, .2, 'brillo', mezcla(c, '#1d3346', .3), [0, .075, .075], [0, 0, 0], { r: .01 }), barra(.16, .085, .04, 'brillo', c, [0, .118, .07], [0, 0, 0], { r: .01 }), barra(.165, .05, .014, 'metal', '#8d867c', [0, .138, .045]), entre([0, .075, .17], [0, .075, .225], .014, 'metal', '#8d867c', { seg: 8 }), entre([-.1, .11, .212], [.1, .04, .212], .006, 'metal', '#a49d92', { seg: 6 }), pz(esfera(.012, 7), 'metal', '#a49d92', [-.1, .11, .212]), pz(esfera(.012, 7), 'metal', '#a49d92', [.1, .04, .212])];
  // Aprieta una pata de silla a medio lijar
  g.push(pz(torneado([[0, 0], [.012, 0], [.017, .03], [.013, .1], [.022, .17], [.015, .24], [.021, .3], [.017, .42], [0, .422]], 9), 'madera', '#d9b27c', [-.18, .128, .021], [0, 0, -PI / 2 - .03]));
  return junto(g, [.17, BANCO.y, -1.42], [0, .06, 0]);
}

/* ---------- Repisas, cajonera y lo demás ---------- */
function repisas() {
  const { x0, x1, y } = REPISA, g = [], r = azar(61), m = '#a5753f', cx = (x0 + x1) / 2, pie = (x, yy, p) => pz(recorte([[0, 0], [p, 0], [p * .92, -.02], [.03, -p * .78], [0, -p * .8]], .024), 'madera', OSCURA, [x + .012, yy, -Z + .002], [0, -PI / 2, 0]);
  g.push(barra(x1 - x0, .03, .3, 'madera', m, [cx, y - .015, -Z + .152], [0, 0, 0], { r: .007 }), barra(1.5, .026, .2, 'madera', m, [cx - .02, 2.127, -Z + .102], [0, 0, .004])); for (const a of [.98, 2.17]) g.push(pie(a, y - .03, .24), pie(a, 2.112, .15));
  // Frascos de clavos: la tapa va atornillada bajo la repisa y el frasco se enrosca
  const lleno = ['#8d867c', '#a08a5c', '#6f6a63', '#b07f49', '#8d867c', '#77726b', '#a08a5c'];
  [1.1, 1.24, 1.38, 1.52, 1.66, 1.8, 1.94].forEach((x, i) => { const R = .046, h = .115, z = -Z + .13 + r.entre(-.01, .01), t = y - .03; g.push(pz(rollo(R * .9, R * .9, .02, 12), 'brillo', ['#b5402c', '#e3d7bd', '#3f6f92', '#d09a3b'][i % 4], [x, t - .01, z]), pz(torneado([[0, -h - .02], [R * .9, -h - .02], [R, -h], [R, -.035], [R * .82, -.018]], 11), 'vidrio', '#ffffff', [x, t, z]), pz(rollo(R * .9, R * .86, h * (.4 + r() * .3), 10), i % 2 ? 'metal' : 'mate', lleno[i], [x, t - h - .014 + h * .28, z])); });
  // Puntas libres de la repisa y la repisa alta
  const lata = (x, yy, R, h, c, faja) => { g.push(tarro(R, h, c, [x, yy, -Z + .1], 12)); if (faja) g.push(pz(rollo(R + .001, R + .001, h * .45, 12, true), 'mate', faja, [x, yy + h * .5, -Z + .1])); };
  g.push(pz(torneado([[0, 0], [.03, 0], [.032, .1], [.025, .115], [.026, .13]], 10), 'vidrio', '#ffffff', [.842, y, -Z + .16]), pz(rollo(.028, .028, .07, 9), 'metal', '#a08a5c', [.842, y + .037, -Z + .16]), pz(rollo(.027, .027, .016, 10), 'brillo', '#b5402c', [.842, y + .13, -Z + .16]));
  lata(.93, 2.14, .055, .13, '#b9b2a6', '#e3d7bd'); lata(1.07, 2.14, .055, .13, '#3f6f92', '#efe3c4'); lata(1.2, 2.14, .042, .09, '#a8452f'); lata(2.12, 2.14, .06, .14, '#587f42', '#efe3c4'); g.push(junto([barra(.36, .13, .15, 'madera', '#b98650', [0, .065, 0]), barra(.37, .02, .16, 'madera', '#8f6238', [0, .14, 0], [0, 0, .02]), barra(.09, .05, .004, 'mate', '#efe3c4', [0, .07, .077])], [1.5, 2.14, -Z + .1], [0, .05, 0]));
  for (let i = 0; i < 3; i++) g.push(pz(aro(.058 - i * .002, .008, 16, 4), 'mate', '#c9a15a', [1.86, 2.15 + i * .014, -Z + .11], [PI / 2, 0, i])); return g;
}
function cajonera() {
  const w = .86, h = .84, d = .42, g = [barra(w, h, d, 'pintada', '#7a5a36', [0, h / 2 + .03, 0]), barra(w + .05, .03, d + .04, 'madera', '#a5753f', [0, h + .045, .005], [0, 0, 0], { r: .008 })], r = azar(71), tinta = ['#c4963f', '#c4963f', '#b98a3a', '#c9a256', '#a8452f', '#6f8f7a'];
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { const alto = .148, y = .115 + i * .158, x = -w / 2 + .115 + j * .21, c = tinta[r() > .82 ? 4 + (r() > .5) : Math.floor(r() * 4)], s = i === 3 && j === 1 ? .07 : r() * .006; g.push(barra(.198, alto, .02 + s, 'pintada', c, [x, y, d / 2 + .004 + s / 2], [0, 0, r.entre(-.008, .008)], { r: .005 }), pz(esfera(.013, 6), 'metal', '#a08a5c', [x, y - .012, d / 2 + .028 + s]), barra(.07, .034, .003, 'mate', '#e9dcc0', [x, y + .034, d / 2 + .0155 + s])); }
  for (const s of [-1, 1]) g.push(barra(.05, .05, d - .04, 'madera', OSCURA, [s * (w / 2 - .04), .02, 0]));
  // Pintura abierta con la brocha encima, y lo que chorreó
  const y = h + .06, a = '#4fa39b'; g.push(pz(rollo(.085, .085, .17, 16, true), 'metal', '#aaa397', [.12, y + .085, .02]), pz(rollo(.0855, .0855, .09, 16, true), 'mate', '#efe3c4', [.12, y + .08, .02]), pz(rollo(.083, .083, .01, 16), 'brillo', a, [.12, y + .14, .02]), pz(aro(.085, .005, 16, 4), 'brillo', a, [.12, y + .17, .02], [PI / 2, 0, 0]));
  for (const [t, l] of [[1.2, .1], [1.62, .15], [2.0, .07], [.7, .05]]) g.push(entre([.12 + cos(t) * .087, y + .172, .02 + sin(t) * .087], [.12 + cos(t) * .088, y + .172 - l, .02 + sin(t) * .088], .0055, 'brillo', a, { seg: 5, r2: .009 }));
  g.push(junto([entre([-.13, 0, 0], [.06, 0, 0], .009, 'madera', '#c2502f', { seg: 6 }), barra(.045, .012, .05, 'metal', '#aaa397', [.08, 0, 0]), barra(.06, .014, .05, 'mate', a, [.13, 0, 0])], [.1, y + .186, .03], [0, .5, -.02]), pz(mancha(r, .05), 'brillo', a, [.21, y + .0015, .1], [-PI / 2, 0, 0]), pz(rollo(.088, .088, .007, 16), 'metal', '#aaa397', [-.13, y + .004, .06]), pz(rollo(.072, .072, .003, 14), 'brillo', a, [-.13, y + .009, .06]));
  // Trapo a medio doblar
  g.push(pz(malla(8, 6, (u, v) => [-.3 + (u - .5) * .2 + sin(v * 5) * .008, y + .012 + abs(sin(u * 7 + v * 2)) * .016 * sin(v * PI), (v - .5) * .17 + .03 + sin(u * 6) * .008]), 'mate', '#b9574a', [0, 0, 0], [0, 0, 0], { plano: true, pinta: (x) => (Math.floor((x + 1) * 42) % 3 ? '#b9574a' : '#efe3c4') }));
  return junto(g, [1.38, 0, -Z + d / 2 + .02]);
}
function suelto() {
  const g = [], r = azar(81);
  // Tablas apoyadas: unas en el rincón del fondo, otras en el muro
  [[2.43, 2.2, .11, '#c79a62'], [2.55, 1.86, .13, '#a5753f'], [2.63, 2.32, .09, '#d9b27c']].forEach(([x, l, w, c], i) => { const p = .24 + i * .03, a = Math.asin(p / l); g.push(barra(w, l, .024, 'madera', c, [x, l / 2 * cos(a) + .004, -Z + .02 + i * .004 + p / 2], [-a, 0, r.entre(-.02, .02)])); });
  [[-1.62, 1.95, .17, '#b98650'], [-1.45, 1.62, .13, '#d2a56c'], [-1.2, 2.12, .15, '#8f6238'], [-1.0, 1.3, .12, '#c79a62']].forEach(([z, l, w, c], i) => { const p = .3 - i * .03, a = Math.asin(p / l); g.push(barra(.024, l, w, 'madera', c, [X - .02 - p / 2 - i * .003, l / 2 * cos(a) + .004, z], [r.entre(-.03, .03), 0, -a])); });
  // Delantal de cuero gastado, en su clavo, al lado del banco
  const cuero = (x, y) => (abs(y - .3) < .012 || abs(abs(x) - .235) < .012 && y < .52 ? '#d0a26a' : '#7f5637');
  g.push(junto([pz(malla(16, 14, (u, v) => { const y = .8 * (1 - v), an = y > .54 ? .15 + .1 * suave(.62, .54, y) : .25; return [(u - .5) * 2 * an, y, .02 + .022 * sin(u * 9 + v * 2) * (.25 + v * .75) + .01 * sin(u * PI)]; }), 'mate', '#7f5637', [0, 0, 0], [0, 0, 0], { pinta: cuero, plano: true }), pz(malla(8, 4, (u, v) => [(u - .5) * .26, .3 - v * .16, .05 + .006 * sin(u * 9)]), 'mate', '#6b472c', [0, 0, 0]), pz(hilo([[-.14, .79, .02], [-.08, .95, .025], [0, 1.03, .03], [.08, .95, .025], [.14, .79, .02]], .006, 12, 4), 'mate', '#5a3a24'), pz(rollo(.007, .007, .06, 6), 'metal', CLAVO, [0, 1.03, .02], [PI / 2, 0, 0]), barra(.012, .1, .02, 'madera', '#e0b13c', [.05, .33, .045], [0, 0, .12])], [-X + .004, .86, -.8], [0, PI / 2, 0]));
  // Rueda de bicicleta que espera su turno
  const R = .3, rueda = [pz(aro(R, .017, 34, 6), 'mate', '#2b2624'), pz(aro(R - .024, .008, 34, 4), 'metal', '#b4aea4'), pz(rollo(.02, .02, .07, 9), 'metal', '#8d867c', [0, 0, 0], [PI / 2, 0, 0])]; for (let i = 0; i < 20; i++) { const a = i / 20 * PI * 2, b = a + (i % 2 ? .35 : -.35); rueda.push(entre([cos(b) * .018, sin(b) * .018, i % 4 < 2 ? .02 : -.02], [cos(a) * (R - .026), sin(a) * (R - .026), 0], .0016, 'metal', '#c0bab0', { seg: 3 })); }
  g.push(junto([rueda, pz(rollo(.008, .008, .09, 6), 'metal', CLAVO, [.0, R - .04, -.01], [PI / 2, 0, 0])], [-X + .055, 1.78, .9], [0, PI / 2, .3]));
  // Corvina de dos mangos, la del abuelo, arriba en el muro derecho
  const n = 38, filo = Array.from({ length: n + 1 }, (_, i) => { const u = i / n; return [(u - .5) * 1.4, -.05 - .055 * sin(u * PI) - (i % 2 ? .016 : 0)]; });
  g.push(junto([pz(recorte([...filo, [.7, .03], [-.7, .03]], .003), 'metal', '#96897a', [0, 0, .02]), ...[-1, 1].map((s) => entre([s * .69, -.06, .022], [s * .7, .13, .022], .014, 'madera', '#8a5a33')), ...[-1, 1].map((s) => pz(rollo(.007, .007, .05, 6), 'metal', CLAVO, [s * .4, .032, .02], [PI / 2, 0, 0]))], [X - .004, 2.18, -.25], [0, -PI / 2, .012]));
  // Rollo de cable en el muro derecho, más adelante
  for (let i = 0; i < 4; i++) g.push(pz(aro(.125 + i * .004, .0075, 22, 4), 'mate', '#c2502f', [X - .03 - i * .013, 1.6 - i * .006, .74], [0, PI / 2, i * .4], { varia: .1 })); g.push(pz(rollo(.008, .008, .1, 6), 'metal', CLAVO, [X - .05, 1.725, .74], [0, 0, PI / 2]));
  // Piso de tres patas
  g.push(junto([pz(torneado([[0, 0], [.15, 0], [.165, .012], [.165, .032], [.15, .042], [0, .036]], 16), 'madera', '#b98650', [0, .47, 0], [0, 0, 0], { largo: 0 }), ...[0, 1, 2].map((i) => { const a = i * 2.094 + .5; return entre([cos(a) * .19, 0, sin(a) * .19], [cos(a) * .1, .475, sin(a) * .1], .017, 'madera', '#8f6238', { r2: .021 }); }), ...[0, 1, 2].map((i) => { const a = i * 2.094 + .5, b = a + 2.094, k = .152; return entre([cos(a) * k, .2, sin(a) * k], [cos(b) * k, .2, sin(b) * k], .01, 'madera', '#8f6238', { seg: 5 }); })], [-.95, 0, -.86], [0, .3, 0]));
  return g;
}
function aserrin() {
  const g = [], r = azar(91), rubio = '#e0b880';
  for (const [x, z, R, h] of [[.12, -1.13, .21, .075], [-.36, -1.16, .12, .03]]) g.push(pz(malla(16, 5, (u, v) => { const a = u * PI * 2, k = (1 - v) * R * (1 + .16 * sin(a * 3 + x * 9) + .12 * sin(a * 7 + v * 4)); return [x + cos(a) * k * 1.25, h * suave(0, 1.25, v) * 1.12 + .001, z + sin(a) * k * .85]; }), 'mate', rubio, [0, 0, 0], [0, 0, 0], { plano: true, pinta: () => r.uno(['#e0b880', '#d6ab70', '#e8c591']) }));
  const pizca = new T.CircleGeometry(.0085, 3); for (let i = 0; i < 420; i++) { const a = r() * PI * 2, d = r() ** 1.1 * .85; g.push(pz(pizca, 'mate', r.uno([rubio, '#cfa066', '#ecd0a0']), [.06 + cos(a) * d * 1.4, .0018, -1.06 + sin(a) * d * .5], [-PI / 2, 0, r() * 6], { s: r.entre(.5, 1.5) })); }
  // Virutas del cepillo: cintas enroscadas
  for (let i = 0; i < 40; i++) { const enBanco = i > 33, a = r() * PI * 2, d = r() ** .7, R = r.entre(.013, .026), v = r.entre(1.2, 2.4), w = r.entre(.014, .024); g.push(pz(malla(11, 1, (u, k) => { const t = u * PI * 2 * v, q = R * (1 - u * .35); return [cos(t) * q, R + sin(t) * q, (k - .5) * w + u * .03]; }), 'mate', r.uno(['#e9c78f', '#dcb074', '#f0d7a8']), enBanco ? [-2.3 + r() * .2, BANCO.y + .001, -1.36 + r() * .04] : [-.1 + cos(a) * d * 1.05, .001, -1.0 + sin(a) * d * .3], [0, r() * 6, 0])); }
  // Goterones de todas las pinturas que han pasado por aquí. Son planos: no estorban a lo que se ponga encima
  const col = ['#4b8a80', '#d6c4a2', '#94422f', '#44637c', '#b98f45', '#d6c4a2', '#4b8a80']; for (let i = 0; i < 58; i++) { const c = r.uno(col), cerca = i < 34, x = cerca ? 1.4 + r.entre(-.75, .75) : r.entre(-2.3, 2.4), z = cerca ? -1.35 + r.entre(-.1, .75) : r.entre(-.7, 1.75), R = r() ** 2.6 * (cerca ? .06 : .045) + .006; g.push(pz(mancha(r, R, R > .02 ? 15 : 8), 'mate', c, [x, .0014 + i * .000012, z], [-PI / 2, 0, r() * 6], { s: [1, r.entre(.65, 1), 1] })); }
  // Redondeles de tarros que se apoyaron mojados
  [[1.02, -.98, .087, '#d6c4a2'], [1.16, -.86, .087, '#4b8a80'], [-1.1, .02, .087, '#d6c4a2'], [2.05, .1, .062, '#94422f'], [-.2, 1.5, .087, '#5d3d27'], [.62, -.72, .062, '#5d3d27']].forEach(([x, z, R, c], i) => g.push(pz(new T.RingGeometry(R - .009, R, 20, 1, i, 4.2 + i * .35), 'mate', c, [x, .0013, z], [-PI / 2, 0, 0])));
  return g;
}
// La luz real nace en (0,55, 2,28, 0,35)
function lampara() {
  const y = 2.19, P = [[.225, 0], [.218, .012], [.11, .085], [.052, .115], [.046, .165], [.03, .18]];
  return junto([pz(torneado(P, 28), 'brillo', '#a8392a', [0, y, 0]), pz(torneado(P.map(([a, b]) => [a - .004, b - .002]), 28), 'luzDentro', '#ffffff', [0, y, 0]), pz(aro(.225, .005, 28, 5), 'brillo', '#e9dcc0', [0, y, 0], [PI / 2, 0, 0]), pz(torneado([[0, 0], [.02, .008], [.031, .034], [.026, .058], [.014, .082]], 12), 'luzFoco', '#ffffff', [0, y + .012, 0]), pz(rollo(.018, .022, .05, 9), 'mate', '#2b2624', [0, y + .2, 0]), pz(hilo([[0, y + .22, 0], [.004, y + .29, .002], [0, H - .13, 0]], .0045, 5, 5), 'mate', '#2b2624'), pz(rollo(.03, .036, .02, 12), 'brillo', '#e9dcc0', [0, H - .14, 0])], [.55, 0, .35]);
}

export function crearTaller() {
  // Lo que el piso y el banco devuelven hacia el cielo de madera
  const { map } = mat.madera('#ffffff'), cielo = new T.MeshStandardMaterial({ vertexColors: true, map, bumpMap: map, bumpScale: .8, roughness: .92, emissive: '#ff9f57', emissiveMap: map }); cielo.userData.luz = { dia: .035, noche: .1, conVida: true }; LUCES.add(cielo);
  const luzDentro = mat.luz('#ffbf74', { dia: .25, noche: 1.15 }), luzFoco = mat.luz('#ffd79a', { dia: 1.6, noche: 9 }); luzDentro.color.set('#f3e6cc'); luzDentro.side = T.BackSide;
  const g = fundir(junto([piezaVacia(), ventana(), panel(), banco(), tornillo(), repisas(), cajonera(), suelto(), aserrin(), lampara()]), { mats: { cielo, luzDentro, luzFoco }, sombra });
  // Una polilla que solo viene de noche a la ampolleta
  const alas = new T.BufferGeometry(); alas.setAttribute('position', new T.Float32BufferAttribute([0, 0, -.012, 0, 0, .012, .02, 0, .004, 0, 0, .012, 0, 0, -.012, -.02, 0, .004], 3)); alas.computeVertexNormals();
  const polilla = new T.Mesh(alas, new T.MeshBasicMaterial({ color: '#d9b98a', side: T.DoubleSide })); g.add(polilla);
  return { g, tick(t) { polilla.visible = VIDA.noche.value > .4; const a = t * 2.1 + sin(t * .7) * 1.4, R = .29 + .06 * sin(t * 1.9); polilla.position.set(.55 + cos(a) * R, 2.13 + .07 * sin(t * 2.7), .35 + sin(a) * R); polilla.rotation.set(0, -a, 0); polilla.scale.y = 1; polilla.scale.x = .35 + .65 * abs(sin(t * 21)); } };
}
