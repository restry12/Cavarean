// La cocina: el mismo código para las tres casas. Lo que cambia entre adobe, tabique y block está en CARACTER
import { T, SALA, LUCES, VIDA, caja, cilindro, bola, tubo, extruir, grupo, girar, juntar, lienzo, azar, mat, color } from './base.js';
import { PUESTOS } from './catalogo.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
const { x: X, z: Z, alto: H } = SALA, PI = Math.PI;

/* ---------- Lo que distingue a cada casa ---------- */
// ventana: x = centro, w = ancho, y0/y1 = abajo y arriba del hueco, abre = cuánto se ensancha hacia adentro
export const CARACTER = {
  campo: {
    muro: 'adobe', espesor: .36, zocalo: .98, filete: '#efe4cf', antes: '#cdbb98', humo: .13,
    ventana: { x: .13, w: .84, y0: 1.05, y1: 1.94, abre: .1, r: .05, marco: '#f0e6d2', ancho: .042, alto: 3, corredera: false },
    cielo: { tipo: 'tabla', hex: '#d3b283' }, viga: { hex: '#a5764a', w: .1, h: .13 },
    mueble: { frente: 'cortina', hex: null, cubierta: '#9c6c42', madera: '#8a5a37' }, silla: { hex: '#a8794c', asiento: 'paja', patas: 'torneada' },
    pantalla: '#2f5d4a', mesa: '#8a5a37', puerta: '#6f8f7a', maceta: 'greda', puntilla: 'crochet', agua: 'jarro'
  },
  cerro: {
    muro: 'tabla', espesor: .13, zocalo: .92, filete: '#e6b64c', antes: '#d79a78', humo: .1,
    ventana: { x: .08, w: 1.1, y0: .99, y1: 2.06, abre: 0, r: .004, marco: '#f2ead9', ancho: .036, alto: 2, corredera: false, tapajunta: true },
    cielo: { tipo: 'tabla', hex: '#e9e0c8' }, viga: { hex: '#dcd3ba', w: .062, h: .085 },
    mueble: { frente: 'puertas', hex: '#e9dfc6', cubierta: '#a87446', madera: '#8a5a37' }, silla: { hex: '#3f7f86', asiento: 'paja', patas: 'torneada', pintada: true },
    pantalla: '#e9dfca', mesa: '#8a5a37', puerta: '#e9dfc6', maceta: 'tarro', puntilla: 'picado', agua: 'llave'
  },
  poblacion: {
    muro: 'estuco', espesor: .2, zocalo: .9, filete: '#a8452f', antes: '#bfcdb4', humo: .09, azulejo: true,
    ventana: { x: .13, w: 1.0, y0: 1.03, y1: 1.98, abre: 0, r: .012, marco: '#d9d6cc', ancho: .026, alto: 1, corredera: true },
    cielo: { tipo: 'losa', hex: '#bfb39d' }, viga: null,
    mueble: { frente: 'puertas', hex: '#f1eadb', cubierta: '#b7a58a', madera: '#8a5a37', formica: true }, silla: { hex: '#7c5233', asiento: 'madera', patas: 'recta' },
    pantalla: '#d9773a', mesa: '#8a5a37', puerta: '#f1eadb', maceta: 'plastico', puntilla: 'crochet', agua: 'llave'
  }
};

/* ---------- Mallas a mano ---------- */
const listo = (geom, m, en = [0, 0, 0]) => { const o = new T.Mesh(geom, m); o.position.set(...en); o.castShadow = o.receiveShadow = true; return o; };
const sinSombra = (o) => { o.traverse((q) => { q.castShadow = false; }); return o; };
// Rejilla de (n+1)×(k+1) puntos; f(i, j) → [x, y, z, u, v]. La cara mira hacia (avance de i) × (avance de j)
function tejer(n, k, f, { cierra = false, alReves = false } = {}) {
  const p = [], uv = [], ix = [];
  for (let j = 0; j <= k; j++) for (let i = 0; i <= n; i++) { const q = f(i, j); p.push(q[0], q[1], q[2]); uv.push(q[3], q[4]); }
  const a = (i, j) => j * (n + 1) + i;
  for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) { const t = [a(i, j), a(i + 1, j), a(i, j + 1), a(i + 1, j), a(i + 1, j + 1), a(i, j + 1)]; ix.push(...(alReves ? [t[0], t[2], t[1], t[3], t[5], t[4]] : t)); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  if (cierra) { const N = g.attributes.normal, v = new T.Vector3(), w = new T.Vector3(); for (let j = 0; j <= k; j++) { v.fromBufferAttribute(N, a(0, j)).add(w.fromBufferAttribute(N, a(n, j))).normalize(); N.setXYZ(a(0, j), ...v); N.setXYZ(a(n, j), ...v); } }
  return g;
}
// Rectángulo de esquinas redondas, en contra del reloj, con su normal hacia afuera; el primer punto se repite al final
function contorno(w, h, r, paso = 9, arco = 7) {
  const P = [], q = [[1, -1, -90], [1, 1, 0], [-1, 1, 90], [-1, -1, 180]];
  for (const [sx, sy, a0] of q) for (let i = 0; i <= arco; i++) { const a = (a0 + 90 * i / arco) * PI / 180; P.push({ x: sx * (w / 2 - r) + Math.cos(a) * r, y: sy * (h / 2 - r) + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) }); }
  P.push({ ...P[0] }); const S = [P[0]];
  for (let i = 1; i < P.length; i++) { const A = P[i - 1], B = P[i], n = Math.max(1, Math.ceil(Math.hypot(B.x - A.x, B.y - A.y) / paso)); for (let j = 1; j <= n; j++) { const t = j / n; S.push({ x: A.x + (B.x - A.x) * t, y: A.y + (B.y - A.y) * t, nx: A.nx + (B.nx - A.nx) * t, ny: A.ny + (B.ny - A.ny) * t }); } }
  let s = 0; S.forEach((p, i) => { if (i) s += Math.hypot(p.x - S[i - 1].x, p.y - S[i - 1].y); p.s = s; }); return S;
}
// Reparte la textura en metros, con la veta a lo largo de la pieza
let corre = 0;
function vetear(o, eu = .9, ev = 1.5) {
  const g = o.geometry = o.geometry.clone(); g.computeBoundingBox(); const t = g.boundingBox.getSize(new T.Vector3()).toArray(), L = t.indexOf(Math.max(...t)), [A, B] = [0, 1, 2].filter((i) => i !== L), P = g.attributes.position, U = g.attributes.uv, c = (i, e) => P.array[i * 3 + e]; corre += .371;
  for (let i = 0; i < P.count; i++) U.setXY(i, c(i, L) * eu + corre * 1.7, (c(i, A) + c(i, B)) * ev + corre); return o;
}
// Como `caja` pero con el canto en un solo chaflán: hay cientos
const palo = (w, h, d, m, en, r = .008) => vetear(listo(new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), m, en));
// Torno liviano: pocos cortes entre punto y punto
const torno = (puntos, m, en = [0, 0, 0], seg = 20, cortes = 2) => listo(new T.LatheGeometry(new T.SplineCurve(puntos.map(([x, y]) => new T.Vector2(x, y))).getPoints((puntos.length - 1) * cortes), seg), m, en);
const vara = (r1, r2, h, m, en, seg = 10) => vetear(cilindro(r1, r2, h, m, en, seg));
// Tela que cuelga: nace arriba (y = 0) y cae h. Pliegues parejos arriba, sueltos abajo
function telon(w, h, m, en, { pliegues = 8, fondo = .02, semilla = 1, nx = 0, ny = 8, ancho = () => 1, esc = 1 } = {}) {
  const r = azar(semilla), f = [r() * 6, r() * 6, r() * 6], n = nx || pliegues * 6;
  return listo(tejer(n, ny, (i, j) => { const u = i / n, v = j / ny, c = 1 - v, a = u * PI * 2 * pliegues, k = .45 + .55 * c; return [(u - .5) * w * ancho(c), -h * c + Math.sin(u * 9 + f[2]) * .006 * c, fondo * k * (Math.sin(a + f[0] + Math.sin(u * 7 + f[1]) * .9 * c) * .8 + Math.sin(a * .5 + f[1]) * .35 * c), u * w * 1.25 * esc, v * h * esc]; }), m, en);
}

/* ---------- Pintar con brocha: todo en metros, con y hacia arriba ---------- */
const rgba = (hex, a) => { const c = new T.Color(hex).convertLinearToSRGB(); return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`; };
const mezcla = (a, b, k) => '#' + new T.Color(a).convertLinearToSRGB().lerp(new T.Color(b).convertLinearToSRGB(), k).convertSRGBToLinear().getHexString();
const enMetros = (L, A, S, pinta, op) => lienzo(Math.round(L * S), Math.round(A * S), (g, w, h) => { g.setTransform(w / L, 0, 0, -h / A, 0, h); pinta(g); }, op);
function mancha(g, x, y, rx, hex, a, ry = rx) { g.save(); g.translate(x, y); g.scale(1, ry / rx); const d = g.createRadialGradient(0, 0, 0, 0, 0, rx); d.addColorStop(0, rgba(hex, a)); d.addColorStop(.45, rgba(hex, a * .55)); d.addColorStop(1, rgba(hex, 0)); g.fillStyle = d; g.fillRect(-rx, -rx, rx * 2, rx * 2); g.restore(); }
function raya(g, pts, grueso, tono) { g.strokeStyle = tono; g.lineWidth = grueso; g.lineCap = 'round'; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); }
function parche(g, r, x, y, R, tono) { g.fillStyle = tono; g.beginPath(); const n = 11; for (let i = 0; i < n; i++) { const a = i / n * PI * 2, k = R * r.entre(.45, 1.1); g.lineTo(x + Math.cos(a) * k * 1.3, y + Math.sin(a) * k * .8); } g.closePath(); g.fill(); }
const guardado = new Map(), una = (k, f) => { if (!guardado.has(k)) guardado.set(k, f()); return guardado.get(k); };

// El borde del zócalo, trazado a pulso. `u` corre por los tres muros seguidos, para que calce en las esquinas
const pulso = (u) => Math.sin(u * 1.3 + .4) * .007 + Math.sin(u * 3.7 + 2) * .0045 + Math.sin(u * 9.1) * .0022 + Math.sin(u * 23.3) * .001;
const LADOS = { izq: { L: 2 * Z, u: 0, fogon: Z + 1.68 }, fondo: { L: 2 * X, u: 2 * Z, fogon: X - 1.75 }, der: { L: 2 * Z, u: 2 * Z + 2 * X, fogon: null } }, TABLA = .1125;
const AZULEJOS = { fondo: [[.03, 1.62], [3.45, 5.4]], izq: [[3.0, 4.2]], der: [[0, .6]] }, AZ = .15;   // tramos de cada muro, de y = .9 a 1.35
function pintarMuro(lado, c, K) {
  const { L, u, fogon } = LADOS[lado], muro = color(c.muro), zoc = color(c.zocalo, 'azul'), S = 380, r = azar(31 + u * 10), y = (x) => K.zocalo + pulso(u + x), adobe = K.muro === 'adobe', tabla = K.muro === 'tabla';
  const mapa = enMetros(L, H, S, (g) => {
    g.fillStyle = muro; g.fillRect(0, 0, L, H);
    for (let i = 0; i < 90; i++) mancha(g, r() * L, r() * H, r.entre(.15, .6), r() > .5 ? '#fff4dd' : mezcla(muro, '#4a3a2c', .55), r.entre(.04, adobe ? .17 : .1));
    for (let i = 0; i < 1500; i++) { const x = r() * L, q = r() * H, l = r.entre(.05, .24), a = tabla ? PI / 2 + r.entre(-.03, .03) : r.entre(-.5, .5) + (r() > .5 ? PI / 2 : 0); raya(g, [[x, q], [x + Math.cos(a) * l, q + Math.sin(a) * l]], r.entre(.004, .014), rgba(r() > .5 ? '#ffffff' : mezcla(muro, '#3c3026', .5), r.entre(.012, .042))); }
    // Zócalo: dos manos de pintura, la de abajo asoma en el borde
    const cinta = (dy, tono) => { g.fillStyle = tono; g.beginPath(); g.moveTo(0, -.1); for (let x = 0; x <= L + .02; x += .02) g.lineTo(x, y(x) + dy + (r() - .5) * .0016); g.lineTo(L, -.1); g.fill(); };
    cinta(.005, rgba(zoc, .55)); cinta(0, zoc); g.save(); g.beginPath(); g.rect(0, 0, L, K.zocalo - .012); g.clip();
    for (let i = 0; i < 70; i++) mancha(g, r() * L, r() * K.zocalo, r.entre(.12, .45), r() > .45 ? mezcla(zoc, '#fff2dc', .6) : mezcla(zoc, '#1d1712', .5), r.entre(.05, .2));
    for (let i = 0; i < 900; i++) { const x = r() * L, q = r() * K.zocalo, l = r.entre(.06, .3), v = tabla || r() > .8; raya(g, [[x, q], [x + (v ? 0 : l), q + (v ? l : r.entre(-.012, .012))]], r.entre(.004, .015), rgba(r() > .5 ? mezcla(zoc, '#ffffff', .5) : mezcla(zoc, '#15110d', .5), r.entre(.02, .06))); }
    g.restore();
    for (let x = 0; x < L; x += .02) if (r() > .012) raya(g, [[x, y(x) + .03 + pulso(u * 2 + x * 1.7) * .5], [x + .021, y(x + .02) + .03 + pulso(u * 2 + (x + .02) * 1.7) * .5]], .0115 + Math.sin(x * 5) * .002, rgba(K.filete, .93));
    if (K.azulejo) for (const [a, b] of AZULEJOS[lado]) { g.fillStyle = '#b9ab93'; g.fillRect(a, .9, b - a, AZ * 3 + .004); for (let i = 0; a + i * AZ < b - .01; i++) for (let j = 0; j < 3; j++) azulejo(g, r, a + i * AZ, .9 + j * AZ, Math.min(AZ, b - a - i * AZ), (i + j * 2) % 4 === 1); }
    if (adobe) { g.fillStyle = mezcla(zoc, '#1c1410', .62); g.beginPath(); g.moveTo(0, -.1); for (let x = 0; x <= L + .02; x += .02) g.lineTo(x, .115 + pulso(u * 3 + x * 1.4) * .7); g.lineTo(L, -.1); g.fill(); }
    // Humo del fogón, sombra del cielo y polvo del piso
    if (fogon !== null) { for (let i = 0; i < 60; i++) { const q = r.entre(1.1, 2.6), k = (q - 1) / 1.6; mancha(g, fogon + r.entre(-1, 1) * (.18 + k * .5), q, r.entre(.16, .3) + k * .15, '#5a4028', K.humo * (.12 + k * .2), r.entre(.16, .3)); } mancha(g, fogon, 2.62, 1.2, '#4a3220', K.humo * 1.3, .4); for (let i = 0; i < 46; i++) mancha(g, fogon + r.entre(-.6, .6), r.entre(.9, 1.7), r.entre(.004, .016), '#5a3a1c', r.entre(.1, .32)); }
    let d = g.createLinearGradient(0, H, 0, H - .5); d.addColorStop(0, 'rgba(60,40,26,.24)'); d.addColorStop(1, 'rgba(60,40,26,0)'); g.fillStyle = d; g.fillRect(0, H - .5, L, .5);
    d = g.createLinearGradient(0, 0, 0, .34); d.addColorStop(0, 'rgba(50,34,24,.42)'); d.addColorStop(1, 'rgba(50,34,24,0)'); g.fillStyle = d; g.fillRect(0, 0, L, .34);
    // Roces, saltaduras que muestran la pintura de antes, y el barro o la tabla debajo
    for (let i = 0; i < 14; i++) { const x = r() * L, q = r.entre(.1, .86); raya(g, [[x, q], [x + r.entre(.03, .16), q + r.entre(-.02, .02)]], r.entre(.0015, .004), rgba(mezcla(zoc, '#fff4e0', .6), r.entre(.12, .3))); }
    for (let i = 0; i < 9; i++) { const x = r() * L, abajo = r() > .3, q = abajo ? r.entre(.15, .4) : r.entre(1.1, 2.4), R = r.entre(.012, abajo ? .042 : .02), viejo = mezcla(K.antes, abajo ? zoc : muro, .45); parche(g, r, x, q - .003, R * 1.12, 'rgba(40,26,18,.4)'); parche(g, r, x, q, R, viejo); if (R > .02) parche(g, r, x, q, R * .5, adobe ? '#a07a52' : tabla ? '#9b7347' : '#b9b0a0'); }
    if (!tabla) for (let i = 0; i < (adobe ? 3 : 1); i++) { let x = r() * L, q = r.entre(1.7, 2.6); const p = [[x, q]]; for (let j = 0; j < 14; j++) p.push([x += r.entre(-.013, .017), q -= r.entre(.01, .045)]); raya(g, p, .0016, 'rgba(60,42,30,.3)'); }
    if (tabla) for (let i = 0; i * TABLA < L; i++) { const x = i * TABLA; g.fillStyle = r() > .5 ? `rgba(255,244,220,${r() * .09})` : `rgba(50,36,24,${r() * .09})`; g.fillRect(x, 0, TABLA, H); g.fillStyle = 'rgba(38,28,20,.62)'; g.fillRect(x - .0024, 0, .0048, H); g.fillStyle = 'rgba(38,28,20,.16)'; g.fillRect(x + .0024, 0, .007, H); g.fillStyle = 'rgba(255,248,230,.3)'; g.fillRect(x - .0062, 0, .0036, H); for (const q of [.12, 1.3, 2.5]) mancha(g, x + TABLA / 2, q + r.entre(-.01, .01), .006, '#3a2414', .7); }
  });
  const relieve = enMetros(L, H, 230, (g) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, L, H); const n = adobe ? 620 : 240;
    for (let i = 0; i < n; i++) mancha(g, r() * L, r() * H, adobe ? r.entre(.03, .3) : r.entre(.02, .14), r() > .5 ? '#ffffff' : '#000000', r.entre(.05, adobe ? .3 : .1));
    if (!tabla) for (let i = 0; i < (adobe ? 5000 : 14000); i++) { g.fillStyle = r() > .5 ? 'rgba(255,255,255,.13)' : 'rgba(0,0,0,.13)'; g.fillRect(r() * L, r() * H, .005, .005); }
    if (tabla) for (let i = 0; i * TABLA < L + .01; i++) { const x = i * TABLA, d = g.createLinearGradient(x - .012, 0, x + .012, 0); d.addColorStop(0, 'rgba(0,0,0,0)'); d.addColorStop(.5, 'rgba(0,0,0,.95)'); d.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = d; g.fillRect(x - .012, 0, .024, H); }
    if (K.azulejo) for (const [a, b] of AZULEJOS[lado]) { g.fillStyle = '#404040'; g.fillRect(a, .9, b - a, AZ * 3 + .005); for (let i = 0; a + i * AZ < b - .01; i++) for (let j = 0; j < 3; j++) { g.fillStyle = '#b8b8b8'; g.fillRect(a + i * AZ + .004, .9 + j * AZ + .004, Math.min(AZ, b - a - i * AZ) - .008, AZ - .008); } }
  }, { color: false });
  return new T.MeshStandardMaterial({ map: mapa, bumpMap: relieve, bumpScale: adobe ? 5 : tabla ? 4 : 2.2, roughness: adobe ? .95 : .74 });
}
function azulejo(g, r, x, y, w, flor) {
  g.fillStyle = mezcla('#f4eddc', r() > .5 ? '#d9cdb2' : '#ffffff', r() * .4); g.fillRect(x + .002, y + .002, w - .004, AZ - .004);
  if (flor && w > .14) { const cx = x + AZ / 2, cy = y + AZ / 2; for (let i = 0; i < 6; i++) { g.fillStyle = '#c96a3c'; g.beginPath(); g.ellipse(cx + Math.cos(i * PI / 3) * .02, cy + Math.sin(i * PI / 3) * .02, .013, .009, i * PI / 3, 0, 7); g.fill(); } g.fillStyle = '#e8b94a'; g.beginPath(); g.arc(cx, cy, .011, 0, 7); g.fill(); g.fillStyle = '#6f8f5b'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(cx + s * .037, cy - .037, .019, .007, s * -.8, 0, 7); g.fill(); } }
  g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + .004, y + AZ - .012, w - .008, .005);
}
function pintarPiso(tipo) {
  const L = 2 * X, A = 2 * Z, r = azar(77), B = tipo === 'tabla' ? { f: .5, b: 3.4 } : tipo === 'damero' ? { f: .4, b: 1.6 } : { f: .34, b: 1.1 };
  const baldosas = (g, dibuja) => { const n = .3; for (let i = 0; i < 18; i++) for (let j = 0; j < 14; j++) dibuja(i * n, j * n, n, i, j); };
  const mapa = enMetros(L, A, 380, (g) => {
    if (tipo === 'tabla') {
      const w = .135; for (let i = 0; i * w < L; i++) {
        const x = i * w; let y = -r() * 2; while (y < A) { const l = r.entre(1.5, 2.9), base = mezcla(mezcla('#9a6742', '#6e452a', r()), '#c08f5e', r() * .35); g.fillStyle = base; g.fillRect(x, y, w, l); g.save(); g.beginPath(); g.rect(x, y, w, l); g.clip();
          for (let k = 0; k < 26; k++) { const q = x + r() * w, a = r.entre(.002, .008), f = r.entre(1, 3), p = r() * 6, pts = []; for (let t = 0; t <= 12; t++) pts.push([q + Math.sin(t / 12 * f * 3 + p) * a, y + l * t / 12]); raya(g, pts, r.entre(.0012, .005), rgba(r() > .62 ? '#d9ab78' : '#38200f', r.entre(.06, .24))); }
          if (r() > .5) { const q = x + r.entre(.03, w - .03), t = y + r() * l; for (let k = 4; k > 0; k--) { g.strokeStyle = rgba('#3a2112', .34); g.lineWidth = .002; g.beginPath(); g.ellipse(q, t, .004 * k, .009 * k, 0, 0, 7); g.stroke(); } }
          g.restore(); g.fillStyle = 'rgba(20,11,6,.85)'; g.fillRect(x, y - .002, w, .004); for (const q of [y + .03, y + l - .03]) for (const s of [.03, w - .03]) mancha(g, x + s, q, .006, '#160c06', .9); y += l; }
        g.fillStyle = 'rgba(20,11,6,.88)'; g.fillRect(x - .0024, 0, .0048, A); g.fillStyle = 'rgba(255,225,180,.12)'; g.fillRect(x + .003, 0, .003, A);
      }
    } else if (tipo === 'damero') {
      g.fillStyle = '#8f8778'; g.fillRect(0, 0, L, A);
      baldosas(g, (x, y, n, i, j) => { const osc = (i + j) % 2; g.fillStyle = osc ? mezcla('#33474b', '#566a69', r() * .6) : mezcla('#e9dec4', '#d2c3a2', r() * .7); g.fillRect(x + .0016, y + .0016, n - .0032, n - .0032); for (let k = 0; k < 5; k++) mancha(g, x + r() * n, y + r() * n, r.entre(.04, .1), osc ? '#8fa09c' : '#9a8763', .13); if (r() > .82) parche(g, r, x + (r() > .5 ? .01 : n - .01), y + (r() > .5 ? .01 : n - .01), r.entre(.012, .028), osc ? '#8b8a80' : '#a69a84'); });
    } else {
      g.fillStyle = '#4a261b'; g.fillRect(0, 0, L, A);
      baldosas(g, (x, y, n, i, j) => { g.save(); g.beginPath(); g.rect(x + .0009, y + .0009, n - .0018, n - .0018); g.clip(); g.fillStyle = (i * 7 + j * 5) % 37 === 3 ? '#5f4433' : mezcla((i + j) % 2 ? '#8f5e3e' : '#77482f', '#9c6b48', r() * .3); g.fillRect(x, y, n, n); const v = (i + j) % 2; for (let k = 0; k < 34; k++) { const a = r() * n, b = r() * n, l = r.entre(.03, .16), q = r.entre(-.01, .01); raya(g, v ? [[x + a, y + b], [x + a + q, y + b + l]] : [[x + a, y + b], [x + a + l, y + b + q]], r.entre(.0015, .007), rgba(r() > .4 ? '#dcb48f' : '#43200f', r.entre(.08, .3))); } g.restore(); });
    }
    // Por donde se camina, la cera se gastó. En las orillas quedó oscuro. y = 2,1 - z
    const paso = tipo === 'tabla' ? '#d8b48a' : '#e6d4ba'; for (const [x, z, R] of [[-1.7, -.85, .8], [-1.0, .3, .7], [-.6, 1.3, 1.0], [.6, 1.35, 1.1], [1.5, -.95, .8], [.2, -1.1, .8]]) for (let k = 0; k < 5; k++) mancha(g, x + X + r.entre(-.3, .3), Z - z + r.entre(-.2, .2), R * r.entre(.5, 1), paso, .075);
    for (const [a, b, x1, y1] of [[0, 0, .5, 0], [L, 0, -.5, 0], [0, A, 0, -.6], [0, 0, 0, .25]]) { const d = g.createLinearGradient(a, b, a + x1, b + y1); d.addColorStop(0, 'rgba(26,15,9,.55)'); d.addColorStop(1, 'rgba(26,15,9,0)'); g.fillStyle = d; g.fillRect(0, 0, L, A); }
    for (let i = 0; i < 60; i++) { const x = r() * L, y = r() * A, a = r() * 6; raya(g, [[x, y], [x + Math.cos(a) * .09, y + Math.sin(a) * .09]], .0016, rgba(r() > .5 ? '#f3dfc0' : '#20120a', .2)); }
  });
  const relieve = enMetros(L, A, 230, (g) => { g.fillStyle = '#909090'; g.fillRect(0, 0, L, A); for (let i = 0; i < 300; i++) mancha(g, r() * L, r() * A, r.entre(.05, .3), r() > .5 ? '#ffffff' : '#000000', .1); g.fillStyle = '#101010'; const n = tipo === 'tabla' ? .135 : .3; for (let x = 0; x < L; x += n) g.fillRect(x - .004, 0, .008, A); if (tipo !== 'tabla') for (let y = 0; y < A; y += n) g.fillRect(0, y - .004, L, .008); }, { color: false });
  return new T.MeshPhysicalMaterial({ map: mapa, bumpMap: relieve, bumpScale: B.b, roughness: B.f, clearcoat: tipo === 'tabla' ? .12 : .3, clearcoatRoughness: .35 });
}
// Lo que en una pieza de verdad devuelven la mesa y el piso hacia arriba: una pizca de luz propia, que se apaga con la casa
const rebota = (m, noche) => { m.emissive = new T.Color('#ff9f57'); m.emissiveMap = m.map; m.userData.luz = { dia: noche * .35, noche, conVida: true }; LUCES.add(m); return m; };
function pintarCielo(K) {
  const { tipo, hex } = K.cielo;
  const L = 2 * X, A = 2 * Z, r = azar(5), w = .14, tabla = tipo === 'tabla';
  const mapa = enMetros(L, A, 200, (g) => { g.fillStyle = hex; g.fillRect(0, 0, L, A);
    if (tabla) for (let i = 0; i * w < L; i++) { const x = i * w; g.fillStyle = rgba(r() > .5 ? '#fff0d0' : '#3a2414', r() * .2); g.fillRect(x, 0, w, A); for (let k = 0; k < 12; k++) { const q = x + r() * w; raya(g, [[q, 0], [q + r.entre(-.01, .01), A]], r.entre(.002, .006), rgba('#4a2f1b', r.entre(.03, .16))); } g.fillStyle = 'rgba(28,17,9,.8)'; g.fillRect(x - .003, 0, .006, A); }
    else for (let i = 0; i < 120; i++) mancha(g, r() * L, r() * A, r.entre(.1, .6), r() > .5 ? '#ffffff' : '#b7a88c', .12);
    mancha(g, X - 1.75, Z + 1.68, 1.3, '#23170e', .5); mancha(g, X + .55, Z - .35, .9, '#6a4a2a', .12); });
  const m = new T.MeshStandardMaterial({ map: mapa, bumpMap: mapa, bumpScale: tabla ? 2.5 : .6, roughness: .92 }); return rebota(m, K.muro === 'adobe' ? .17 : .06);
}
// Madera pintada: brochazos y saltaduras que dejan ver la tabla
const pintada = (hex, aspero = .5) => una('pintada' + hex + aspero, () => { const r = azar(12); const t = enMetros(1, 1, 768, (g) => { g.fillStyle = hex; g.fillRect(0, 0, 1, 1); for (let i = 0; i < 500; i++) { const x = r() * 1.2 - .1, y = r(), l = r.entre(.08, .4); raya(g, [[x, y], [x + l, y + r.entre(-.003, .003)]], r.entre(.001, .005), rgba(r() > .5 ? '#ffffff' : mezcla(hex, '#2a1c12', .6), r.entre(.03, .13))); } for (let i = 0; i < 26; i++) mancha(g, r(), r(), r.entre(.05, .18), mezcla(hex, '#4b3522', .7), .09); for (let i = 0; i < 22; i++) { const x = r.entre(.03, .97), y = r.entre(.03, .97), R = r.entre(.0025, .009); parche(g, r, x, y - .0014, R * 1.2, 'rgba(40,24,14,.5)'); parche(g, r, x, y, R, '#96693f'); } }); return new T.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: .6, roughness: aspero }); });
// Hule de la mesa: cuadrillé o ramitos según el color, con las marcas de haber estado doblado
const QUEMA = { value: 0 }, CUADROS = new Set(['rojo', 'azul', 'negro', 'naranjo', 'cafe', 'turquesa']);
const hule = (nombre) => una('hule' + nombre, () => { const c = color(nombre, 'rojo'), n = .64, r = azar(3), cuadros = CUADROS.has(nombre);
  const mapa = enMetros(n, n, 1600, (g) => { g.fillStyle = '#f5ecd9'; g.fillRect(0, 0, n, n);
    if (cuadros) { const q = .04; for (let i = 0; i < 8; i++) { g.fillStyle = rgba(c, .52); g.fillRect(i * q * 2, 0, q, n); } for (let i = 0; i < 8; i++) { g.fillStyle = rgba(c, .52); g.fillRect(0, i * q * 2, n, q); } for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = rgba(c, .62); g.fillRect(i * q * 2, j * q * 2, q, q); } for (let i = 0; i < 256; i++) raya(g, [[0, i * n / 256], [n, i * n / 256]], .0006, 'rgba(255,255,255,.1)'); }
    else { g.strokeStyle = rgba(c, .3); g.lineWidth = .002; for (let i = 0; i < 8; i++) for (const s of [0, n]) { g.beginPath(); g.moveTo(i * .16 - n + s, 0); g.lineTo(i * .16 + s, n); g.moveTo(i * .16 + s, 0); g.lineTo(i * .16 - n + s, n); g.stroke(); } for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) ramito(g, r, i * .16 + .08, j * .16 + (i % 2 ? .04 : .12), .034, ['#c8553f', '#e0a096', '#e8b94a', '#c8553f'][(i + j) % 4], c); }
  });
  const relieve = enMetros(n, n, 800, (g) => { g.fillStyle = '#808080'; g.fillRect(0, 0, n, n); for (let i = 0; i < 90; i++) mancha(g, r() * n, r() * n, r.entre(.03, .12), r() > .5 ? '#fff' : '#000', .09); for (const q of [.16, .48]) { g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(q, 0, .004, n); g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, q, n, .004); } }, { color: false });
  for (const t of [mapa, relieve]) t.repeat.set(1 / n, 1 / n);
  const m = new T.MeshPhysicalMaterial({ color: '#e9e2d8', map: mapa, bumpMap: relieve, bumpScale: 1.1, roughness: .46, clearcoat: .35, clearcoatRoughness: .3, side: T.DoubleSide });
  // La lámpara queda a metro y medio y de noche quema la cubierta: ahí el hule devuelve menos luz. Lo que cae a los lados no cambia
  m.onBeforeCompile = (q) => { q.uniforms.quema = QUEMA; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying float alto;').replace('#include <begin_vertex>', '#include <begin_vertex>\nalto = (modelMatrix * vec4(position, 1.)).y;'); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying float alto; uniform float quema;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= mix(1., .27, quema * smoothstep(.72, .779, alto));'); };
  return m; });
function ramito(g, r, x, y, R, flor, hoja) { const a0 = r() * 6; g.fillStyle = hoja; for (const k of [-.55, .55, 2.9]) { const a = a0 + k; g.beginPath(); g.ellipse(x + Math.cos(a) * R * 1.02, y + Math.sin(a) * R * 1.02, R * .5, R * .24, a, 0, 7); g.fill(); } const claro = mezcla(flor, '#fff4e2', .35), hondo = mezcla(flor, '#5a2018', .3); g.fillStyle = flor; for (let i = 0; i < 6; i++) { const a = a0 + i * 1.047; g.beginPath(); g.arc(x + Math.cos(a) * R * .4, y + Math.sin(a) * R * .4, R * .36, 0, 7); g.fill(); } g.fillStyle = claro; g.beginPath(); g.arc(x - R * .06, y + R * .06, R * .42, 0, 7); g.fill(); g.strokeStyle = hondo; g.lineWidth = R * .09; for (const [q, b] of [[.34, 0], [.2, 2]]) { g.beginPath(); g.arc(x, y, R * q, a0 + b, a0 + b + 4); g.stroke(); } }
// Género de las cortinas y la cortinita del mueble: fondo liso con florcitas
const genero = (hex, op) => una('genero' + hex + (op || ''), () => { const r = azar(8), n = .4, claro = new T.Color(hex).getHSL({}).l > .75, t = enMetros(n, n, 1280, (g) => { g.fillStyle = hex; g.fillRect(0, 0, n, n); for (let i = 0; i < 170; i++) { raya(g, [[0, i * n / 170], [n, i * n / 170]], .0008, 'rgba(255,255,255,.12)'); raya(g, [[i * n / 170, 0], [i * n / 170, n]], .0008, 'rgba(60,40,20,.07)'); } for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) ramito(g, r, i * .08 + (j % 2 ? .02 : .06), j * .08 + .04, .015, claro ? ['#7fa7c4', '#c9776a', '#d9a94a'][(i + j) % 3] : '#f7ecd6', claro ? '#7d9a6c' : mezcla(hex, '#4c5a34', .6)); }); t.repeat.set(1 / n, 1 / n); return new T.MeshStandardMaterial({ map: t, roughness: 1, side: T.DoubleSide, transparent: !!op, opacity: op || 1 }); });
// Puntilla de las repisas: tejida a crochet o papel picado. Se repite cada 16 cm
const puntilla = (tipo) => una('puntilla' + tipo, () => { const t = lienzo(512, 320, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#f6efe0'; const hoyo = (x, y, rx, ry = rx, a = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, 7); g.fill(); };
    g.fillRect(0, 0, w, h * .3); for (let i = 0; i < 2; i++) { g.beginPath(); if (tipo === 'picado') { g.moveTo(i * 256, h * .28); g.lineTo(i * 256 + 256, h * .28); g.lineTo(i * 256 + 128, h * .98); } else g.ellipse(i * 256 + 128, h * .28, 127, h * .68, 0, 0, PI); g.fill(); }
    g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 16; i++) hoyo(i * 32 + 16, h * .13, 7, 11); for (let i = 0; i < 2; i++) { const x = i * 256 + 128; if (tipo === 'picado') { for (let k = 0; k < 4; k++) hoyo(x + Math.cos(k * PI / 2 + .785) * 34, h * .47 + Math.sin(k * PI / 2 + .785) * 34, 24, 12, k * PI / 2 + .785); hoyo(x, h * .78, 11, 20); hoyo(x - 86, h * .36, 13, 13); hoyo(x + 86, h * .36, 13, 13); } else { for (let k = 0; k < 7; k++) { const a = (k + .5) / 7 * PI; hoyo(x + Math.cos(a) * 88, h * .3 + Math.sin(a) * h * .47, 12); } for (let k = 0; k < 5; k++) { const a = (k + .5) / 5 * PI; hoyo(x + Math.cos(a) * 48, h * .3 + Math.sin(a) * h * .25, 11, 17, a); } } } }); t.wrapT = T.ClampToEdgeWrapping; return new T.MeshStandardMaterial({ map: t, alphaTest: .5, side: T.DoubleSide, roughness: 1 }); });
const paja = () => una('paja', () => { const t = lienzo(512, 512, (g, w) => { const r = azar(4); g.fillStyle = '#c99d57'; g.fillRect(0, 0, w, w); for (let q = 0; q < 4; q++) { g.save(); g.translate(w / 2, w / 2); g.rotate(q * PI / 2); g.beginPath(); g.moveTo(0, 0); g.lineTo(-w / 2, -w / 2); g.lineTo(w / 2, -w / 2); g.clip(); for (let y = 2; y < w / 2; y += 7) { g.fillStyle = mezcla('#dcb36a', '#9a6e34', r()); g.fillRect(-w / 2, -y - 6, w, 6); g.fillStyle = 'rgba(60,36,12,.6)'; g.fillRect(-w / 2, -y - 1, w, 1.6); } g.restore(); } g.strokeStyle = 'rgba(70,42,14,.5)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, w); g.moveTo(w, 0); g.lineTo(0, w); g.stroke(); }); return new T.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 2, roughness: .9 }); });
const formica = (hex) => una('formica' + hex, () => { const r = azar(2), t = enMetros(1, 1, 512, (g) => { g.fillStyle = hex; g.fillRect(0, 0, 1, 1); for (let i = 0; i < 2600; i++) { g.fillStyle = rgba(r() > .5 ? '#fff6e2' : '#5d4a34', r.entre(.15, .5)); g.fillRect(r(), r(), r.entre(.002, .008), .002); } }); return new T.MeshStandardMaterial({ map: t, roughness: .34 }); });
// Muchos colores chicos en un solo material: cada pieza apunta su textura a un cuadrito de la paleta
const TONOS = ['#3f6b3a', '#587f42', '#79994f', '#c23a2c', '#d9604a', '#3a2417', '#8a2f2a', '#c98a2e', '#6b2f3c', '#efe3c4', '#f4eddd', '#3f6f92', '#b5402c', '#c9a15a', '#8b5f35', '#2b2624', '#e0a096', '#d8b84e', '#5f8f93', '#a65a35'];
const paleta = (brilla) => una('paleta' + brilla, () => { const t = lienzo(TONOS.length * 8, 8, (g) => TONOS.forEach((c, i) => { g.fillStyle = c; g.fillRect(i * 8, 0, 8, 8); })); t.minFilter = t.magFilter = T.NearestFilter; t.generateMipmaps = false; return brilla ? new T.MeshPhysicalMaterial({ map: t, roughness: .3, clearcoat: .7, clearcoatRoughness: .25, side: T.DoubleSide }) : new T.MeshStandardMaterial({ map: t, roughness: .85, side: T.DoubleSide }); });
const MATE = Symbol(), LOZA = Symbol();   // se cambian por la paleta al teñir
function de(hex, o) { const i = TONOS.indexOf(hex); if (i < 0) throw new Error('Falta en TONOS: ' + hex); o.traverse((q) => { if (!q.isMesh || !(q.material === MATE || q.material === LOZA)) return; q.material = paleta(q.material === LOZA); q.geometry = q.geometry.clone(); const u = q.geometry.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, (i + .5) / TONOS.length, .5); }); return o; }

/* ---------- La pieza vacía ---------- */
function muros(c, K) {
  const g = new T.Group(), V = K.ventana, cx = V.x, cy = (V.y0 + V.y1) / 2, liso = mat.muro(color(c.muro), { rep: 1 }), e = .12, borde = V.abre + (V.abre ? .045 : .004); liso.shadowSide = T.DoubleSide;   // si no, el sol se cuela por la esquina
  const forma = new T.Shape([[-X, 0], [X, 0], [X, H], [-X, H]].map((p) => new T.Vector2(...p))), P = contorno(V.w, V.y1 - V.y0, V.r, .07), suelta = (p) => 1 - Math.max(0, -p.ny);   // abajo no se ensancha: ahí va el alféizar
  const hoyo = P.slice(0, -1).map((p) => new T.Vector2(cx + p.x + p.nx * borde * suelta(p), cy + p.y + p.ny * borde * suelta(p))); forma.holes.push(new T.Path(hoyo.reverse()));
  const cara = (geom, L) => { const p = geom.attributes.position, u = geom.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / L + .5, p.getY(i) / H); return geom; };
  g.add(listo(cara(new T.ShapeGeometry(forma), 2 * X), pintarMuro('fondo', c, K), [0, 0, -Z]));
  for (const [lado, s] of [['izq', -1], ['der', 1]]) { g.add(girar(listo(new T.PlaneGeometry(2 * Z, H), pintarMuro(lado, c, K), [s * X, H / 2, 0]), 0, -s * PI / 2), caja(e, H, 2 * Z + K.espesor, liso, [s * (X + e / 2 + .002), H / 2, -K.espesor / 2], .02)); }
  // Derrame de la ventana: el canto redondeado del adobe o el corte limpio de la tabla
  const perfil = V.abre ? [[borde, 0], [borde - .016, -.005], [borde - .034, -.02], [V.abre, -.05], [V.abre * .55, -.15], [V.abre * .16, -.25], [0, -.29], [0, -K.espesor], [.6, -K.espesor - .002]] : [[borde, 0], [.0006, -.004], [0, -K.espesor / 2], [0, -K.espesor], [.6, -K.espesor - .002]], r = azar(6), R = P.map(() => r.entre(-.004, .004)); R[R.length - 1] = R[0];
  g.add(listo(tejer(P.length - 1, perfil.length - 1, (i, j) => { const p = P[i], o = (perfil[j][0] + (V.abre && j > 1 && j < 7 ? R[i] : 0)) * suelta(p); return [cx + p.x + p.nx * o, cy + p.y + p.ny * o, -Z + perfil[j][1], p.s * .5, j * .08]; }, { cierra: true }), liso));
  return g;
}
function pisoYCielo(c, K) {
  const g = new T.Group(), oscura = mat.madera(K.mesa, { brillo: .2 }), e = .12, liso = mat.muro(K.cielo.hex, { rep: 1 });
  const piso = girar(listo(new T.PlaneGeometry(2 * X, 2 * Z), una('piso' + c.piso, () => pintarPiso(c.piso))), -PI / 2); piso.castShadow = false;
  const cielo = girar(listo(new T.PlaneGeometry(2 * X, 2 * Z), una('cielo' + K.cielo.hex, () => pintarCielo(K)), [0, H, 0]), PI / 2); cielo.castShadow = false;
  g.add(piso, cielo, palo(2 * X + e * 2, .1, 2 * Z + K.espesor, K.muro === 'estuco' ? liso : oscura, [0, -.053, -K.espesor / 2]), palo(2 * X + e * 2, .12, 2 * Z + K.espesor, K.muro === 'estuco' ? liso : oscura, [0, H + .064, -K.espesor / 2]));
  // Las vigas corren de lado a lado y esquivan el cañón del fogón y el gancho de la jaula
  if (K.viga) { const m = una('viga' + K.viga.hex, () => rebota((K.muro === 'adobe' ? mat.madera(K.viga.hex, { brillo: 0 }) : pintada(K.viga.hex)).clone(), .15)), r = azar(14); for (const z of [-1.2, -.58, .03, .67, 1.32]) g.add(girar(palo(2 * X, K.viga.h, K.viga.w, m, [0, H - K.viga.h / 2 + .006, z], K.muro === 'adobe' ? .03 : .008), 0, r.entre(-.002, .002), r.entre(-.0015, .0015))); }
  if (K.muro === 'adobe') return g;
  const m = pintada(K.muro === 'estuco' ? '#4a372a' : mezcla(color(c.zocalo), '#2a1c14', .5)), a = K.muro === 'estuco' ? .07 : .1, d = .017;
  g.add(palo(2 * X, a, d, m, [0, a / 2, -Z + d / 2], .005), palo(d, a, 2 * Z - .01, m, [-X + d / 2, a / 2, 0], .005), palo(d, a, 1.95, m, [X - d / 2, a / 2, -Z + 1.0], .005), palo(d, a, 1.4, m, [X - d / 2, a / 2, Z - .71], .005));
  return g;
}

/* ---------- Ventana ---------- */
function ventana(K) {
  const g = new T.Group(), V = K.ventana, w = V.w, h = V.y1 - V.y0, cy = (V.y0 + V.y1) / 2, z = -Z - K.espesor + (V.abre ? .055 : .05), a = V.ancho, m = V.corredera ? una('aluminio', () => new T.MeshStandardMaterial({ color: V.marco, metalness: .35, roughness: .45 })) : pintada(V.marco), t = palo;
  const cuadro = (cx, y, W, A, q, f, zz) => { g.add(t(W, q, f, m, [cx, y + A / 2 - q / 2, zz], .004), t(W, q, f, m, [cx, y - A / 2 + q / 2, zz], .004), t(q, A - q * 2, f, m, [cx - W / 2 + q / 2, y, zz], .004), t(q, A - q * 2, f, m, [cx + W / 2 - q / 2, y, zz], .004)); };
  cuadro(V.x, cy, w + .01, h + .01, a, .07, z);
  for (const s of [-1, 1]) { const W = (w - a * 2) / 2 + (V.corredera ? .016 : -.002), A = h - a * 2 - .004, cx = V.x + s * ((w - a * 2) / 4 - (V.corredera ? .008 : 0)), zz = z + (V.corredera ? s * .014 : .012), q = a * .95; cuadro(cx, cy, W, A, q, V.corredera ? .022 : .04, zz); for (let i = 1; i < V.alto; i++) g.add(t(W - q * 2, .018, .024, m, [cx, cy - A / 2 + A * i / V.alto, zz], .004)); const v = sinSombra(listo(new T.PlaneGeometry(W - q, A - q), mat.vidrio(), [cx, cy, zz])); g.add(v); }
  if (!V.corredera) g.add(girar(cilindro(.006, .006, .05, mat.metal('#b3ab9c'), [V.x + .012, cy - .05, z + .05], 8), PI / 2), palo(.012, .07, .01, mat.metal('#b3ab9c'), [V.x + .012, cy - .07, z + .072], .004));
  // Alféizar y tapajuntas
  const fin = -Z + .075; g.add(palo(w + V.abre * 2 + .07, .03, fin - z, m, [V.x, V.y0 - .002, (fin + z) / 2], .01));
  if (V.tapajunta) { const q = .062, zz = -Z + .009; g.add(t(w + q * 2 + .03, q, .02, m, [V.x, V.y1 + q / 2, zz], .005), t(q, h, .018, m, [V.x - w / 2 - q / 2, cy, zz], .005), t(q, h, .018, m, [V.x + w / 2 + q / 2, cy, zz], .005), t(w + q * 2, .05, .018, m, [V.x, V.y0 - .042, zz], .005)); }
  // Barra de las cortinas: entre el puesto del muro y la repisa
  const yb = V.y1 + .115; g.add(girar(cilindro(.008, .008, .74 - V.x + V.w / 2 + .15, mat.metal('#a08a5c'), [(.74 + V.x - V.w / 2 - .15) / 2, yb, -Z + .07], 10), 0, 0, PI / 2)); const izq = V.x - V.w / 2 - .15; for (const x of [izq, .74]) g.add(bola(.014, mat.metal('#a08a5c'), [x, yb, -Z + .07], 10)); for (const x of [izq + .05, .68]) g.add(palo(.012, .03, .07, mat.metal('#a08a5c'), [x, yb, -Z + .035], .004));
  return g;
}
// Dos paños recogidos y una cenefa corta, en una sola malla que respira con el aire
function cortinas(c, K) {
  const V = K.ventana, yb = V.y1 + .115, z = -Z + .07, largo = yb - V.y0 + .1, izq = V.x - V.w / 2 - .135, der = .728, partes = [], n = 34, k = 18;
  for (const s of [-1, 1]) { const borde = s < 0 ? izq : der; partes.push(tejer(n, k, (i, j) => { const u = i / n, v = 1 - j / k, q = s < 0 ? u : 1 - u, amarra = .66, W = v < amarra ? .3 - .205 * Math.pow(v / amarra, 1.5) : .095 + .11 * Math.pow((v - amarra) / (1 - amarra), .8), pl = Math.sin(q * PI * 2 * 5 + v * .8) * (.017 - .006 * Math.exp(-((v - amarra) ** 2) * 90)); return [borde - s * q * W, yb + .012 - largo * v - (v < amarra ? Math.sin(q * PI * .5) * .09 * v * v : 0), z + pl + .006, q * .55, -v * largo]; }, { alReves: s > 0 })); }
  partes.push(tejer(110, 5, (i, j) => { const u = i / 110, v = 1 - j / 5; return [izq + u * (der - izq), yb + .014 - v * (.165 + Math.abs(Math.sin(u * PI * 7)) * .022), z + .022 + Math.sin(u * PI * 2 * 17) * .009 * (.5 + v * .7), u * 1.9, -v * .17]; }));
  const amarras = grupo(...[-1, 1].map((s) => { const borde = s < 0 ? izq : der, y = yb - largo * .66; return girar(listo(new T.TorusGeometry(.05, .008, 6, 20), genero(color(c.cortina)), [borde - s * .052, y, z + .006]), PI / 2, 0, 0); })); amarras.children.forEach((o) => { o.scale.set(1.15, .55, 1); });
  const g = grupo(...partes.map((p) => listo(p, genero(color(c.cortina), .94)))); juntar(g); return { malla: g.children[0], amarras, yb };
}
function maceta(K) {
  const g = new T.Group(), r = azar(19), en = [K.ventana.x - .17, K.ventana.y0 + .013, -Z + (K.ventana.abre ? -.08 : .005)], tarro = K.maceta === 'tarro';
  if (tarro) g.add(cilindro(.052, .052, .125, mat.metal('#b3ab9c'), [0, .0625, 0], 24), de('#b5402c', cilindro(.0528, .0528, .07, LOZA, [0, .062, 0], 24)), de('#efe3c4', cilindro(.0531, .0531, .022, LOZA, [0, .062, 0], 24)));
  else { const m = K.maceta === 'greda' ? mat.greda() : LOZA, o = torno([[.04, 0], [.045, .01], [.058, .085], [.064, .092], [.066, .115], [.058, .118], [.054, .1]], m, [0, 0, 0], 26); g.add(m === LOZA ? de('#d9604a', o) : o); }
  g.add(de('#3a2417', cilindro(.05, .05, .01, MATE, [0, .098, 0], 16)));
  const hoja = new T.CircleGeometry(.027, 8), hp = hoja.attributes.position; for (let i = 0; i < hp.count; i++) hp.setZ(i, (hp.getX(i) ** 2 + hp.getY(i) ** 2) * 9);
  for (let i = 0; i < 58; i++) { const a = r() * 6.28, q = r.entre(.01, .095), y = .13 + r.entre(0, .125) * (1.2 - q * 5) + .012, o = girar(listo(hoja, MATE, [Math.cos(a) * q, y, Math.sin(a) * q * .85]), -PI / 2 + Math.sin(a) * r.entre(.2, .9), Math.cos(a) * r.entre(.2, .9), r() * 6); o.scale.setScalar(r.entre(.7, 1.25)); g.add(de(r.uno(['#3f6b3a', '#587f42', '#587f42', '#79994f']), o)); }
  for (let i = 0; i < 5; i++) { const a = i * 1.35 + .5, x = Math.cos(a) * .06, zz = Math.sin(a) * .05, y = .27 + r.entre(-.03, .05); g.add(de('#587f42', tubo([[x * .3, .1, zz * .3], [x * .8, y * .7, zz * .8], [x, y, zz]], .0025, MATE, 8))); for (let j = 0; j < 11; j++) g.add(de(j % 3 ? '#c23a2c' : '#d9604a', bola(r.entre(.009, .013), MATE, [x + r.entre(-.02, .02), y + r.entre(-.008, .02), zz + r.entre(-.02, .02)], 6))); }
  g.position.set(...en); return g;
}

/* ---------- Mesa y sillas ---------- */
const MESA = { x: .6, z: .35, w: 1.7, d: .95, y: .78 };
function mesa(c, K) {
  const g = new T.Group(), { w, d, y } = MESA, m = mat.madera(K.mesa, { brillo: .2 }), cae = .235;
  g.add(palo(w, .03, d, m, [0, y - .02, 0]), palo(w - .16, .09, .022, m, [0, y - .08, d / 2 - .07]), palo(w - .16, .09, .022, m, [0, y - .08, -d / 2 + .07]), palo(.022, .09, d - .16, m, [w / 2 - .07, y - .08, 0]), palo(.022, .09, d - .16, m, [-w / 2 + .07, y - .08, 0]));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = sx * (w / 2 - .075), z = sz * (d / 2 - .075); g.add(palo(.075, .2, .075, m, [x, y - .135, z])); g.add(K.silla.patas === 'torneada' ? vetear(torno([[.017, 0], [.024, .02], [.02, .06], [.03, .13], [.036, .3], [.027, .42], [.034, .46], [.026, .49], [.035, .55]], m, [x, 0, z], 16)) : vetear(cilindro(.036, .024, .55, m, [x, .275, z], 4))); }
  const P = contorno(w + .012, d + .012, .045, .02, 10), tela = hule(c.mantel), n = P.length - 1, k = 8, r = azar(23), f = [r() * 6, r() * 6], largo = P[n].s;
  // Cada pliegue nace en el canto y se abre abajo; en las esquinas la tela sobra y cuelga más
  g.add(listo(tejer(n, k, (i, j) => { const p = P[i], q = Math.min(1, j / 3), t = Math.max(0, (j - 3) / (k - 3)), esq = Math.abs(p.nx * p.ny) * 2, s = p.s / largo * PI * 2, onda = Math.sin(s * 23 + Math.sin(s * 5 + f[0]) * 1.6) * .6 + Math.sin(s * 9 + f[1]) * .4, baja = (cae + esq * .055 + Math.sin(s * 3 + f[1]) * .006) * t, sale = .009 * Math.sin(q * PI / 2) + t * .03 + Math.pow(t, 1.1) * (.034 * onda * (1 - esq * .3) + esq * .008), dist = q * .012 + baja; return [p.x + p.nx * sale, y - .009 * (1 - Math.cos(q * PI / 2)) - baja - .0005, -(p.y + p.ny * sale), p.x + p.nx * dist, p.y + p.ny * dist]; }, { cierra: true, alReves: true }), tela));
  const tapa = new T.ShapeGeometry(new T.Shape(P.slice(0, -1).map((p) => new T.Vector2(p.x, p.y)))); tapa.rotateX(-PI / 2); g.add(listo(tapa, tela, [0, y - .0005, 0]));
  g.position.set(MESA.x, 0, MESA.z); return g;
}
function silla(K, en, gira) {
  const g = new T.Group(), { hex, asiento, patas, pintada: con } = K.silla, m = con ? pintada(hex) : mat.madera(hex, { brillo: .2 }), alto = .455, R = .0165;
  for (const s of [-1, 1]) {
    g.add(vetear(tubo([[s * .172, 0, -.2], [s * .17, .24, -.183], [s * .168, .46, -.18], [s * .166, .7, -.205], [s * .163, .93, -.243]], R, m, 12)), bola(.021, m, [s * .163, .938, -.244], 10));
    g.add(patas === 'torneada' ? vetear(torno([[.012, 0], [.017, .02], [.015, .1], [.02, .2], [.0165, .3], [.02, .42], [.019, alto + .012], [.004, alto + .02]], m, [s * .19, 0, .175], 10)) : vetear(cilindro(.02, .015, alto + .01, m, [s * .19, alto / 2, .175], 8)));
    for (const [y, r] of [[.15, .009], [.3, .009]]) g.add(girar(vara(r, r, .37, m, [s * .181, y, -.006], 7), PI / 2));
    g.add(palo(.024, .03, .35, m, [s * .181, alto - .005, -.004]));
  }
  for (const y of [.19, .32]) g.add(girar(vara(.0095, .0095, .37, m, [0, y, .176], 7), 0, 0, PI / 2)); g.add(girar(vara(.009, .009, .34, m, [0, .24, -.184], 7), 0, 0, PI / 2), palo(.37, .03, .024, m, [0, alto - .005, .176]), palo(.33, .03, .024, m, [0, alto - .005, -.178]));
  // Asiento con la huella de quien se sienta siempre ahí
  const nA = 10, as = tejer(nA, nA, (i, j) => { const u = i / nA, v = j / nA, b = 1 - Math.pow(Math.max(Math.abs(u - .5), Math.abs(v - .5)) * 2, 5); return [(u - .5) * (.37 - v * .03), .008 + b * .012 - Math.sin(u * PI) * Math.sin(v * PI) * .014, (.5 - v) * .36, u, v]; });
  g.add(listo(as, asiento === 'paja' ? paja() : m, [0, alto + .004, 0]), caja(.35, .022, .34, asiento === 'paja' ? paja() : m, [0, alto - .002, 0]));
  const tabla = (y, h, z) => { const o = palo(.325, h, .013, m, [0, y, z], .005), p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - (1 - (p.getX(i) / .163) ** 2) * .022); o.geometry.computeVertexNormals(); return girar(o, -.13); };
  if (patas === 'torneada') g.add(tabla(.6, .05, -.192), tabla(.735, .055, -.209), tabla(.87, .07, -.231)); else { g.add(tabla(.86, .1, -.229), tabla(.6, .035, -.192)); for (const x of [-.09, 0, .09]) g.add(girar(palo(.022, .2, .01, m, [x, .71, -.223]), -.13)); }
  g.position.set(...en); g.rotation.y = gira; return g;
}

/* ---------- Mueble, lavaplatos y repisas ---------- */
const MUEBLE = { x0: .8, x1: 2.68, y: .9, frente: -1.55, pila: 2.24 };
function mueble(c, K) {
  const g = new T.Group(), { x0, x1, y, frente, pila } = MUEBLE, Q = K.mueble, m = Q.hex ? pintada(Q.hex) : mat.madera(Q.madera, { brillo: .2 }), W = x1 - x0, cx = (x0 + x1) / 2, f = frente - .03, d = f + Z, z = (f - Z) / 2, metal = mat.metal('#b3ab9c');
  // Cubierta con el hueco del lavaplatos
  const forma = new T.Shape([[x0 - .025, .001], [x1, .001], [x1, frente + Z], [x0 - .025, frente + Z]].map((p) => new T.Vector2(...p))), pw = .44, pd = .34, pz = .275, P = contorno(pw, pd, .05, .05); forma.holes.push(new T.Path(P.slice(0, -1).map((p) => new T.Vector2(pila + p.x, pz + p.y)).reverse()));
  const tapa = listo(new T.ExtrudeGeometry(forma, { depth: .03, bevelEnabled: false }), Q.formica ? formica(Q.cubierta) : mat.madera(Q.cubierta, { brillo: .35 })); tapa.rotation.x = PI / 2; tapa.position.set(0, y, -Z); g.add(tapa);   // al acostarla, su «y» queda hacia +z
  const perfil = [[.02, .006], [.012, .011], [.001, .006], [-.006, -.01], [-.014, -.13], [-.05, -.15], [-.15, -.152]]; g.add(de('#f4eddd', listo(tejer(P.length - 1, perfil.length - 1, (i, j) => { const p = P[i], o = perfil[j][0]; return [pila + p.x + p.nx * o, y + perfil[j][1], -Z + pz + p.y + p.ny * o, 0, 0]; }, { cierra: true, alReves: true }), LOZA)), de('#f4eddd', caja(.2, .004, .1, LOZA, [pila, y - .152, -Z + pz])), cilindro(.02, .02, .004, metal, [pila, y - .149, -Z + pz], 14));
  // Cuerpo
  g.add(palo(.028, y - .03, d, m, [x0 + .014, (y - .03) / 2, z]), palo(.028, y - .03, d, m, [x1 - .014, (y - .03) / 2, z]), palo(W, .05, .024, m, [cx, y - .056, f - .012]), palo(W, .07, .024, m, [cx, .035, f - .03]), palo(W - .05, .02, d - .03, m, [cx, .085, z]), de('#2b2624', listo(new T.PlaneGeometry(W, y - .03), MATE, [cx, (y - .03) / 2, f - .06])));
  if (Q.frente === 'cortina') {
    const cw = (W - .06) / 2; g.add(palo(.05, y - .1, .024, m, [cx, .42, f - .012])); for (const s of [-1, 1]) { g.add(telon(cw * .97, .72, genero(color(c.cortina)), [cx + s * (cw / 2 + .012), y - .09, f + .004], { pliegues: 11, fondo: .013, semilla: 40 + s })); }
    g.add(girar(cilindro(.004, .004, W - .02, metal, [cx, y - .096, f + .008], 6), 0, 0, PI / 2));
  } else {
    const n = 4, w = (W - .03) / n; for (let i = 0; i < n; i++) { const x = x0 + .015 + w * (i + .5), h = y - .17, yy = .085 + h / 2, zz = f + .006, o = grupo(palo(w - .012, h, .02, m, [0, 0, 0], .006)); if (!Q.formica) { const q = .055; o.add(palo(w - .012, q, .012, m, [0, h / 2 - q / 2, .013], .004), palo(w - .012, q, .012, m, [0, -h / 2 + q / 2, .013], .004), palo(q, h - q * 2, .012, m, [-w / 2 + q / 2 + .006, 0, .013], .004), palo(q, h - q * 2, .012, m, [w / 2 - q / 2 - .006, 0, .013], .004)); }
      const s = i % 2 ? -1 : 1; o.add(Q.formica ? caja(.012, .12, .018, metal, [s * (w / 2 - .045), h / 2 - .12, .018], .005) : bola(.016, metal, [s * (w / 2 - .034), h / 2 - .13, .03], 12)); o.position.set(x, yy, zz); if (i === 1) { o.position.y -= .003; o.rotation.z = -.006; } g.add(o); }
  }
  // Paño de cocina al borde, y el agua
  const pano = una('pano' + c.mantel, () => { const t = enMetros(.3, .3, 800, (q) => { q.fillStyle = '#f3ead8'; q.fillRect(0, 0, .3, .3); const h = color(c.mantel); for (const x of [.03, .05, .06, .24, .25, .27]) { q.fillStyle = rgba(h, .8); q.fillRect(x, 0, .006, .3); } q.fillStyle = rgba(h, .75); q.fillRect(0, .04, .3, .012); q.fillRect(0, .062, .3, .005); }); t.repeat.set(3.33, 3.33); return new T.MeshStandardMaterial({ map: t, roughness: 1, side: T.DoubleSide }); });
  g.add(telon(.24, .37, pano, [1.98, y - .012, frente + .016], { pliegues: 2.5, fondo: .012, semilla: 5, nx: 22, esc: .95 }), listo(tejer(22, 5, (i, j) => { const u = i / 22 - .5, a = j / 5 * PI / 2, l = .07; return j < 4 ? [1.98 + u * .24, y + .0035 + .001 * Math.sin(u * 20), frente - l + l * j / 4 + .012, u * .285 + .5, .37 + l * (1 - j / 4)] : [1.98 + u * .24, y - .013 * (j - 4), frente + .012 + .004 * (j - 4), u * .285 + .5, .37]; }, { alReves: true }), pano));
  if (K.agua === 'llave') { const zz = -Z + .17; g.add(tubo([[pila, y + .2, -Z + .004], [pila, y + .2, -Z + .07], [pila, y + .215, zz - .03], [pila, y + .2, zz + .03], [pila, y + .15, zz + .045]], .011, metal, 26), cilindro(.024, .024, .012, metal, [pila, y + .2, -Z + .008], 16)); g.children.at(-1).rotation.x = PI / 2; for (const s of [-1, 1]) g.add(cilindro(.008, .01, .05, metal, [pila + s * .06, y + .225, -Z + .045], 10), girar(cilindro(.006, .006, .055, metal, [pila + s * .06, y + .252, -Z + .045], 8), 0, 0, PI / 2), girar(cilindro(.008, .008, .06, metal, [pila + s * .03, y + .2, -Z + .045], 8), 0, 0, PI / 2)); }
  else g.add(grupo(de('#f4eddd', torno([[.05, 0], [.062, .01], [.075, .07], [.066, .15], [.05, .19], [.056, .225], [.054, .226], [.047, .19]], LOZA, [0, 0, 0], 26)), de('#3f6f92', girar(listo(new T.TorusGeometry(.0555, .004, 6, 26), LOZA, [0, .226, 0]), PI / 2)), de('#3f6f92', tubo([[.05, .2, 0], [.1, .19, 0], [.108, .12, 0], [.072, .07, 0]], .007, LOZA, 16))));
  if (K.agua !== 'llave') { const j = g.children.at(-1); j.position.set(2.565, y, -1.9); j.rotation.y = 2.4; }
  return g;
}
function frasco(x, y, z, r, h, hex, tapa) { return grupo(sinSombra(torno([[r * .9, 0], [r, .006], [r, h * .78], [r * .72, h * .9], [r * .74, h]], mat.vidrio(), [x, y, z], 18)), de(hex, cilindro(r * .93, r * .9, h * .7, MATE, [x, y + h * .36, z], 16)), de(tapa, cilindro(r * .82, r * .82, h * .13, LOZA, [x, y + h * .95, z], 18))); }
const plato = (x, y, z, r, borde) => grupo(de('#f4eddd', girar(torno([[.002, .006], [r * .6, .004], [r * .68, .012], [r, .022], [r, .026], [r * .67, .017], [r * .6, .009], [.002, .011]], LOZA, [x, y + r, z], 30), PI / 2 - .16)), de(borde, girar(listo(new T.TorusGeometry(r * .985, .0035, 5, 34), LOZA, [x, y + r + .004, z + .024]), -.16)));
function taza(x, y, z, hex, gira) { const g = grupo(de(hex, torno([[.018, 0], [.024, .004], [.036, .03], [.04, .065], [.037, .066], [.032, .03], [.002, .01]], LOZA, [0, 0, 0], 20)), de(hex, girar(listo(new T.TorusGeometry(.018, .0045, 6, 14, PI * 1.3), LOZA, [.042, .036, 0]), 0, 0, -PI * .65))); g.position.set(x, y, z); g.rotation.set(0, gira, 0); return g; }
function repisas(c, K) {
  const g = new T.Group(), Q = K.mueble, m = Q.hex ? pintada(Q.hex) : mat.madera(Q.madera, { brillo: .2 }), y = 1.52, x0 = .75, x1 = 2.3, d = .3, y2 = 2.06, metal = mat.metal('#a08a5c'), r = azar(66);
  const soporte = (x, yy, p) => extruir([[0, 0], [p, 0], [p * .93, -.022], [p * .5, -p * .3], [p * .18, -p * .62], [.03, -p * .8], [0, -p * .82]], .022, m, [x + .011, yy, -Z + .002], .003);
  for (const [a, b, yy, p] of [[x0, x1, y, d], [.86, 2.2, y2, .19]]) { g.add(palo(b - a, .026, p, m, [(a + b) / 2, yy - .013, -Z + p / 2], .006)); for (const x of [a + .17, b - .17]) g.add(girar(soporte(x, yy - .027, p > .2 ? p * .82 : .1), 0, -PI / 2)); }
  // La puntilla cuelga del canto, un poco pandeada
  for (const [a, b, yy, p] of [[x0, x1, y, d], [.86, 2.2, y2, .19]]) g.add(sinSombra(listo(tejer(60, 3, (i, j) => { const u = i / 60, v = 1 - j / 3; return [a + (b - a) * u, yy + .001 - v * .092, -Z + p + .004 + Math.sin(u * 40) * .0025 * v + v * .003, (b - a) * u / .16, 1 - v]; }), puntilla(K.puntilla))));
  // Tazas colgadas fuera del puesto del mueble, frascos y platos arriba
  [[.87, '#f4eddd'], [1.0, '#5f8f93'], [2.02, '#f4eddd'], [2.15, '#e0a096']].forEach(([x, h], i) => { const t = taza(0, 0, 0, h, 0); t.children.forEach((q) => q.position.x -= .06); const o = grupo(t); o.position.set(x, y - .052, -Z + .17); o.rotation.set(0, .5 + i * .23, PI / 2 + .12, 'YXZ'); g.add(o, tubo([[x, y - .026, -Z + .17], [x + .003, y - .044, -Z + .175], [x, y - .058, -Z + .172], [x - .006, y - .05, -Z + .168]], .002, metal, 8)); });
  const dulces = [['#8a2f2a', '#efe3c4'], ['#c98a2e', '#b5402c'], ['#efe3c4', '#3f6f92'], ['#6b2f3c', '#efe3c4'], ['#8b5f35', '#d8b84e'], ['#d8b84e', '#b5402c']]; [.94, 1.06, 1.17, 1.88, 2.0, 2.11].forEach((x, i) => g.add(frasco(x, y2, -Z + .095 + r.entre(-.012, .012), r.entre(.038, .046), r.entre(.12, .165), ...dulces[i]))); [['#3f6f92', 1.33, .094], ['#b5402c', 1.55, .105], ['#3f6f92', 1.745, .084]].forEach(([b, x, R]) => g.add(plato(x, y2 - .002, -Z + .05, R, b)));
  return g;
}

/* ---------- Lo que cuenta que aquí vive alguien ---------- */
function banca(c, K) {
  const g = new T.Group(), m = K.silla.pintada ? pintada(K.silla.hex) : mat.madera(K.mueble.madera, { brillo: .2 }), y = .43, r = azar(9); g.add(palo(1.12, .034, .31, m, [0, y - .017, 0]), palo(.94, .07, .022, m, [0, y - .07, .11]));
  for (const s of [-1, 1]) g.add(extruir([[-.14, 0], [-.07, 0], [-.04, .07], [.04, .07], [.07, 0], [.14, 0], [.125, y - .036], [-.125, y - .036]], .026, m, [s * .44 - .013, 0, 0], .003)), g.children.at(-1).rotation.y = PI / 2;
  // Cojín del mismo género del mantel y una manta doblada
  const cojin = (x, w, giro, tela) => { const n = 14, cara = (s) => tejer(n, n, (i, j) => { const u = i / n * 2 - 1, v = j / n * 2 - 1, k = Math.pow(Math.max(0, (1 - u * u) * (1 - v * v)), .42), e = 1 - .09 * (u * u * v * v ? Math.abs(u * v) * .2 : 0) - .05 * (1 - Math.abs(u)) * Math.abs(v) - .05 * (1 - Math.abs(v)) * Math.abs(u); return [u * w * e, s * k * .058, -v * w * .82 * e, u * w * 1.6, v * w * 1.6]; }, { alReves: s < 0 }); const o = grupo(listo(cara(1), tela), listo(cara(-1), tela)); o.position.set(x, y + .056, .01); o.rotation.set(.05, giro, 0); return o; };
  g.add(cojin(-.34, .165, .14, hule(c.mantel)), cojin(-.0, .15, -.1, genero(color(c.cortina))));
  const lana = una('lana' + c.zocalo, () => { const t = enMetros(.4, .3, 700, (q) => { const h = [color(c.zocalo), '#efe2c6', '#a8452f', '#efe2c6', '#d6a545']; for (let i = 0; i < 20; i++) { q.fillStyle = h[i % 5]; q.fillRect(i * .02, 0, .0201, .3); } for (let i = 0; i < 90; i++) raya(q, [[0, i * .3 / 90], [.4, i * .3 / 90]], .0011, 'rgba(40,24,14,.28)'); }); return new T.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 1, roughness: 1 }); });
  for (let i = 0; i < 3; i++) g.add(girar(caja(.36 - i * .008, .036, .25, lana, [.34 + r.entre(-.006, .006), y + .02 + i * .034, .0], .016), 0, r.entre(-.03, .03)));
  g.position.set(-.56, 0, -Z + .19); return g;
}
function puertaInterior(c, K) {
  const g = new T.Group(), m = pintada(K.puerta), w = .66, h = 2.0, q = .06, metal = mat.metal('#a08a5c'); g.add(palo(w, h, .02, m, [0, h / 2, .01], .004), palo(q, h + q, .034, m, [-w / 2 - q / 2, (h + q) / 2, .017], .005), palo(q, h + q, .034, m, [w / 2 + q / 2, (h + q) / 2, .017], .005), palo(w + q * 2 + .03, q, .038, m, [0, h + q / 2, .019], .005));
  const s = .09; if (K.muro !== 'estuco') { for (const y of [s / 2, .86, h - s / 2]) g.add(palo(w - .01, s, .014, m, [0, y, .024], .004)); for (const x of [-w / 2 + s / 2 + .005, 0, w / 2 - s / 2 - .005]) g.add(palo(x ? s : s * .8, h, .013, m, [x, h / 2, .0235], .004)); }
  g.add(cilindro(.022, .022, .006, metal, [w / 2 - .05, 1.0, .035], 14), bola(.022, metal, [w / 2 - .05, 1.0, .066], 14)); g.children.at(-2).rotation.x = PI / 2;
  // El delantal colgado de un clavo
  g.add(bola(.009, metal, [-.05, 1.72, .042], 8), tubo([[-.12, 1.52, .044], [-.09, 1.64, .046], [-.05, 1.727, .046], [-.01, 1.64, .046], [.02, 1.52, .044]], .0045, genero(color(c.cortina)), 18), telon(.36, .74, genero(mezcla(color(c.mantel), '#f3e6d0', .25)), [-.05, 1.53, .054], { pliegues: 4, fondo: .015, semilla: 71, ancho: (v) => .42 + .58 * Math.min(1, Math.max(0, (v - .12) / .3)) }));
  g.position.set(X, 0, .27); g.rotation.y = -PI / 2; return g;
}
function calendario(ano) {
  const t = lienzo(384, 576, (g, w, h) => { const r = azar(17); g.fillStyle = '#efe4cb'; g.fillRect(0, 0, w, h); const d = g.createLinearGradient(0, 20, 0, 250); d.addColorStop(0, '#7fa9bd'); d.addColorStop(1, '#f0cf9e'); g.fillStyle = d; g.fillRect(20, 20, w - 40, 250); g.fillStyle = '#e9eef0'; g.beginPath(); g.moveTo(20, 190); for (const [x, y] of [[80, 120], [120, 150], [190, 70], [250, 140], [300, 105], [364, 170]]) g.lineTo(x, y); g.lineTo(364, 270); g.lineTo(20, 270); g.fill(); g.fillStyle = '#7e93a0'; g.beginPath(); g.moveTo(20, 200); for (let x = 20; x <= 364; x += 20) g.lineTo(x, 185 + Math.sin(x * .05) * 16); g.lineTo(364, 270); g.lineTo(20, 270); g.fill(); g.fillStyle = '#8a9a55'; g.fillRect(20, 226, w - 40, 44); for (let i = 0; i < 7; i++) { g.fillStyle = '#4f6a3a'; g.beginPath(); g.ellipse(44 + i * 50, 218, 6, 34, 0, 0, 7); g.fill(); }
    g.fillStyle = '#a8352a'; g.textAlign = 'center'; g.font = '700 40px Georgia'; g.fillText('SEPTIEMBRE', w / 2, 322); g.font = '26px Georgia'; g.fillText(ano, w / 2, 352); g.font = '700 25px Georgia'; for (let i = 0; i < 30; i++) { const x = 46 + (i + 2) % 7 * 49, y = 392 + Math.floor((i + 2) / 7) * 40; g.fillStyle = (i + 2) % 7 === 6 || i === 17 || i === 18 ? '#a8352a' : '#3a2c22'; g.fillText(i + 1, x, y); } g.strokeStyle = '#a8352a'; g.lineWidth = 3; g.beginPath(); g.ellipse(46 + 5 * 49, 392 + 80 - 9, 22, 18, .2, 0, 7); g.stroke(); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(120,84,44,${r() * .06})`; g.beginPath(); g.arc(r() * w, r() * h, r() * 60, 0, 7); g.fill(); } });
  const n = 8, m = una('calendario' + ano, () => new T.MeshStandardMaterial({ map: t, roughness: .9, side: T.DoubleSide })), g = grupo(listo(tejer(n, n, (i, j) => { const u = i / n, v = j / n; return [(u - .5) * .27, (v - 1) * .405, .004 + (1 - v) ** 3 * .022 * (.4 + u * .6), u, v]; }), m), bola(.006, mat.metal('#b3ab9c'), [0, -.004, .008], 8));
  g.position.set(-X, 1.95, .62); g.rotation.set(0, PI / 2, 0); g.children[0].rotation.z = -.018; return g;
}
const pelo = (a, b, r) => { const A = new T.Vector3(...a), D = new T.Vector3(...b).sub(A), o = listo(new T.CylinderGeometry(r, r * .7, D.length(), 5, 1, true), MATE, A.clone().addScaledVector(D, .5).toArray()); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), D.normalize().negate()); return o; };
function escoba() {
  const g = new T.Group(), r = azar(88); g.add(de('#c9a15a', cilindro(.012, .013, 1.05, MATE, [0, .86, 0], 10))); for (let i = 0; i < 46; i++) { const a = r() * 6.28, q = Math.sqrt(r()) * 1, x = Math.cos(a) * q, z = Math.sin(a) * q; g.add(de(i % 3 ? '#c9a15a' : '#8b5f35', pelo([x * .02, .4, z * .018], [x * .1 + r.entre(-.008, .008), .008 + r() * .02, z * .036], .0055))); } for (const y of [.3, .35]) g.add(de('#b5402c', girar(listo(new T.TorusGeometry(.034, .004, 5, 18), MATE, [0, y, 0]), PI / 2))), g.children.at(-1).scale.set(1.12 - (y - .3) * 4, .7, 1);
  g.position.set(2.5, 0, -1.2); g.rotation.set(.03, 0, -.115); return g;
}
// La luz real nace en (0,55, 2,28, 0,35): la pantalla la rodea a menos de medio metro, así que no entra en su mapa de sombras
function lampara(K) {
  const g = new T.Group(), y = 2.195, perfil = [[.21, 0], [.206, .012], [.165, .05], [.085, .1], [.05, .135], [.042, .17], [.03, .185]], dentro = mat.luz('#ffbf74', { dia: .25, noche: 1.15 }); dentro.color.set('#f3e6cc'); dentro.side = T.BackSide;
  g.add(torno(perfil, mat.esmalte(K.pantalla), [0, y, 0], 44), torno(perfil.map(([r, h]) => [r - .003, h - .001]), dentro, [0, y, 0], 44), de('#f4eddd', girar(listo(new T.TorusGeometry(.21, .0055, 8, 48), LOZA, [0, y, 0]), PI / 2)), de('#2b2624', cilindro(.02, .026, .05, MATE, [0, y + .195, 0], 14)), de('#2b2624', cilindro(.017, .017, .05, MATE, [0, y + .125, 0], 12)), torno([[.002, 0], [.018, .006], [.03, .03], [.026, .055], [.015, .078], [.013, .09]], mat.luz('#ffd79a', { dia: 1.6, noche: 9 }), [0, y + .02, 0], 20), de('#2b2624', tubo([[0, y + .21, 0], [.003, y + .31, .002], [0, H - .015, 0]], .0045, MATE, 8)), de('#f4eddd', cilindro(.03, .045, .022, LOZA, [0, H - .012, 0], 20)));
  g.position.set(.55, 0, .35); return g;
}

/* ---------- Todo junto ---------- */
const hechas = new Map();   // volver a una casa no la pinta de nuevo
export function crearCocina(c, ficha) {
  const clave = ficha.lugar + JSON.stringify(c); if (hechas.has(clave)) return hechas.get(clave);
  const K = CARACTER[ficha.lugar], g = new T.Group(), { malla, amarras } = cortinas(c, K), ano = (ficha.donde || '').match(/\d{4}/)?.[0] || '1968';
  g.add(muros(c, K), pisoYCielo(c, K), ventana(K), amarras, maceta(K), mesa(c, K), mueble(c, K), repisas(c, K), banca(c, K), puertaInterior(c, K), calendario(ano), escoba(), lampara(K));
  g.add(silla(K, [-.5, 0, .3], PI / 2 - .12), silla(K, [1.02, 0, -.36], .1), silla(K, [1.93, 0, -.22], -2.25));
  juntar(g); g.add(malla);
  // Aire apenas: se mueve más abajo que arriba, y a ratos se detiene
  const P = malla.geometry.attributes.position, base = P.array.slice(), arriba = K.ventana.y1 + .115;
  const lista = { g, tick(t) { QUEMA.value = (.5 + .5 * VIDA.noche.value) * VIDA.vida.value; const soplo = .55 + .45 * Math.sin(t * .37); for (let i = 0; i < P.count; i++) { const x = base[i * 3], y = base[i * 3 + 1], k = Math.min(1, (arriba - y) / .9), a = k * k * soplo; P.array[i * 3] = x + Math.sin(t * .9 + y * 3) * .006 * a; P.array[i * 3 + 2] = base[i * 3 + 2] + (.5 + .5 * Math.sin(t * 1.25 + x * 5 + y * 2.4)) * .024 * a; } P.needsUpdate = true; } };
  hechas.set(clave, lista); return lista;
}

// Control: ¿algún triángulo de la cocina entra en la caja `max` de un puesto? Devuelve los que pisan
export function pisan(g, holgura = .003) {
  const T3 = [new T.Vector3(), new T.Vector3(), new T.Vector3()], malos = []; g.updateMatrixWorld(true);
  for (const [id, { tipo, en, gira = 0, max: [w, h, d] }] of Object.entries(PUESTOS.cocina)) {
    const aPuesto = new T.Matrix4().makeRotationY(gira).setPosition(...en).invert(), y0 = tipo === 'suelo' ? 0 : tipo === 'muro' ? -h / 2 : -h, z0 = tipo === 'muro' ? 0 : -d / 2;
    const C = new T.Box3(new T.Vector3(-w / 2, y0, z0), new T.Vector3(w / 2, y0 + h, z0 + d)).expandByScalar(-holgura);
    g.traverse((o) => { if (!o.isMesh) return; const M = aPuesto.clone().multiply(o.matrixWorld), MI = M.clone().invert(), p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count; let k = 0; const caja = new T.Box3();
      for (let i = 0; i < n; i += 3) { T3.forEach((v, j) => v.fromBufferAttribute(p, ix ? ix.getX(i + j) : i + j).applyMatrix4(M)); if (Math.min(...T3.map((v) => Math.abs(o.localToWorld(v.clone().applyMatrix4(MI)).x))) > X - .0185) continue;   // el muro mismo: hay un puesto cuya esquina se sale 2 cm de la sala
        if (C.intersectsTriangle({ a: T3[0], b: T3[1], c: T3[2] })) { k++; T3.forEach((v) => caja.expandByPoint(v)); } }
      if (k) malos.push({ puesto: id, triangulos: k, desde: caja.min.toArray().map((v) => +v.toFixed(3)), hasta: caja.max.toArray().map((v) => +v.toFixed(3)) }); });
  }
  return malos;
}
