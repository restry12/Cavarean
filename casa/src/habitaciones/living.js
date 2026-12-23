// El living: historias y celular. También presta sus herramientas a la pieza de costura.
// Un solo material por tipo de cosa: el color va pintado en los vértices, así cabe todo en menos de 14 mallas.
import { T, SALA, LUCES, VIDA, cilindro, bola, grupo, girar, lienzo, azar, mat, suave } from '../base.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const { x: X, z: Z, alto: H } = SALA, PI = Math.PI;

/* ---------- Mallas a mano ---------- */
export const listo = (geom, m, en = [0, 0, 0]) => { const o = new T.Mesh(geom, m); o.position.set(...en); o.castShadow = o.receiveShadow = true; return o; };
// Normales continuas también donde la malla se cierra o cambia de cara
export function suavizar(g) {
  const p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, suma = new Map(), k = (i) => (Math.round(p.getX(i) * 4e3) * 65536 + Math.round(p.getY(i) * 4e3)) * 65536 + Math.round(p.getZ(i) * 4e3), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), N = new Float32Array(p.count * 3);
  for (let i = 0; i < n; i += 3) { const t = [0, 1, 2].map((j) => ix ? ix.getX(i + j) : i + j); a.fromBufferAttribute(p, t[0]); b.fromBufferAttribute(p, t[1]).sub(a); c.fromBufferAttribute(p, t[2]).sub(a); b.cross(c); for (const j of t) { const q = k(j), s = suma.get(q); s ? s.add(b) : suma.set(q, b.clone()); } }
  for (let i = 0; i < p.count; i++) suma.get(k(i))?.clone().normalize().toArray(N, i * 3); g.setAttribute('normal', new T.BufferAttribute(N, 3)); return g;
}
// Rejilla de (n+1)×(k+1) puntos; f(i, j) → [x, y, z, u, v]. La cara mira hacia (avance de i) × (avance de j)
export function tejer(n, k, f, alReves = false) {
  const p = [], uv = [], ix = [], a = (i, j) => j * (n + 1) + i;
  for (let j = 0; j <= k; j++) for (let i = 0; i <= n; i++) { const q = f(i, j); p.push(q[0], q[1], q[2]); uv.push(q[3] ?? 0, q[4] ?? 0); }
  for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) { const t = [a(i, j), a(i + 1, j), a(i, j + 1), a(i + 1, j), a(i + 1, j + 1), a(i, j + 1)]; ix.push(...(alReves ? [t[0], t[2], t[1], t[3], t[5], t[4]] : t)); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return suavizar(g);
}
// Pinta los vértices. f(x, y, z, i) → brillo, o [brillo, cuánto de hex2]
export function tono(o, hex, f, hex2 = '#ffffff') {
  const A = new T.Color(hex), B = new T.Color(hex2), t = new T.Color();
  o.traverse((q) => { if (!q.isMesh) return; const g = q.geometry = q.geometry.clone(), p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const r = f ? f(p.getX(i), p.getY(i), p.getZ(i), i) : 1; t.copy(A); if (Array.isArray(r)) t.lerp(B, r[1]).multiplyScalar(r[0]); else t.multiplyScalar(r); t.toArray(c, i * 3); } g.setAttribute('color', new T.BufferAttribute(c, 3)); });
  return o;
}
// Junta por material sin perder el color. Lo que toca el piso se oscurece un poco abajo
export function unir(g) {
  g.updateMatrixWorld(true); const por = new Map();
  g.traverse((o) => { if (o.isMesh) por.set(o.material, [...(por.get(o.material) || []), o]); });
  const mallas = [...por].map(([m, os]) => {
    const gs = os.map((o) => {
      const q = o.geometry.clone(), n = q.attributes.position.count; for (const a of Object.keys(q.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(a)) q.deleteAttribute(a);
      if (!q.index) q.setIndex([...Array(n).keys()]); if (!q.attributes.color) q.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); q.clearGroups(); q.applyMatrix4(o.matrixWorld);
      if (o.matrixWorld.determinant() < 0) { const ix = q.index.array; for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; }
      if (m.userData.asienta) { const c = q.attributes.color, p = q.attributes.position; for (let i = 0; i < n; i++) { const k = .52 + .48 * suave(-.02, .42, p.getY(i)); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); } }
      return q;
    });
    const o = listo(mergeGeometries(gs), m); o.castShadow = !m.userData.sinSombra; return o;
  });
  return grupo(...mallas);
}
let corre = 0;
// Reparte la textura en metros, con la veta a lo largo
export function vetear(o, eu = .9, ev = 1.5) {
  const g = o.geometry = o.geometry.clone(); g.computeBoundingBox(); const t = g.boundingBox.getSize(new T.Vector3()).toArray(), L = t.indexOf(Math.max(...t)), [A, B] = [0, 1, 2].filter((i) => i !== L), P = g.attributes.position, U = g.attributes.uv, c = (i, e) => P.array[i * 3 + e]; corre += .371;
  for (let i = 0; i < P.count; i++) U.setXY(i, c(i, L) * eu + corre * 1.7, (c(i, A) + c(i, B)) * ev + corre); return o;
}
export const palo = (w, h, d, m, en, hex, r = .008) => tono(vetear(listo(new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), m, en)), hex, () => 1 + Math.sin(corre * 9) * .05);
export const tabla = (w, h, d, m, en, hex) => tono(vetear(listo(new T.BoxGeometry(w, h, d), m, en)), hex, () => 1 + Math.sin(corre * 9) * .07);
export const torno = (puntos, m, en, hex, seg = 14, cortes = 2) => tono(listo(new T.LatheGeometry(new T.SplineCurve(puntos.map(([x, y]) => new T.Vector2(x, y))).getPoints((puntos.length - 1) * cortes), seg), m, en), hex);
export const cana = (pts, r, m, hex, seg = 8, rad = 6, cerrado = false) => tono(listo(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)), cerrado), seg, r, rad, cerrado), m), hex);
export const rollo = (r1, r2, h, m, en, hex, seg = 12) => tono(cilindro(r1, r2, h, m, en, seg), hex);
export const pelota = (r, m, en, hex, seg = 10) => tono(bola(r, m, en, seg), hex);
export const aro = (r, g, m, en, hex, seg = 20, rad = 5) => tono(listo(new T.TorusGeometry(r, g, rad, seg), m, en), hex);
// Tapa de mesa con esquinas redondas: `y` es la cubierta
export function cubierta(w, d, r, grueso, m, [x, y, z], hex) {
  const s = new T.Shape(), a = w / 2 - .005, b = d / 2 - .005; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b);
  const g = new T.ExtrudeGeometry(s, { depth: grueso - .01, bevelEnabled: true, bevelSize: .005, bevelThickness: .005, bevelSegments: 2, curveSegments: 6 }); g.rotateX(-PI / 2); return tono(vetear(listo(g, m, [x, y - grueso + .005, z])), hex);
}
// Bulto de género: caja de cantos muy redondos, inflada. `f(v)` la deforma a gusto
export function blando(w, h, d, m, en, hex, { r = .06, tosco, n = tosco ? [1, 1, 1] : [3, 1, 2], infla = [0, .02, .015], f, pinta } = {}) {
  const S = [w, h, d], ejes = S.map((s, e) => { const a = s / 2, q = Math.min(r, a * .98), l = tosco ? [-a, -a + q] : [-a, -a + q * .32, -a + q]; for (let i = 1; i < n[e]; i++) l.push(-a + q + (s - q * 2) * i / n[e]); return tosco ? [...l, a - q, a] : [...l, a - q, a - q * .32, a]; }), g = new T.BoxGeometry(1, 1, 1, ...ejes.map((l) => l.length - 1)), p = g.attributes.position, u = g.attributes.uv, v = new T.Vector3(), c = new T.Vector3(), N = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const q = [p.getX(i), p.getY(i), p.getZ(i)].map((t, e) => ejes[e][Math.round((t + .5) * (ejes[e].length - 1))]), nx = Math.abs(N.getX(i)), ny = Math.abs(N.getY(i)); v.set(...q); c.set(...q.map((t, e) => { const a = S[e] / 2 - Math.min(r, S[e] / 2 * .98); return Math.max(-a, Math.min(a, t)); }));
    u.setXY(i, (nx > .5 ? q[2] : q[0]) * 2, (ny > .5 ? q[2] : q[1]) * 2); const R = Math.min(r, w * .49, h * .49, d * .49); v.sub(c); if (v.lengthSq()) v.normalize().multiplyScalar(R); v.add(c); const [a, b, e] = q.map((t, k) => t / (S[k] / 2));
    v.x += a * infla[0] * (1 - b * b) * (1 - e * e); v.y += b * infla[1] * (1 - a * a) * (1 - e * e); v.z += e * infla[2] * (1 - a * a) * (1 - b * b); f?.(v, a, b, e); p.setXYZ(i, v.x, v.y, v.z);
  }
  return tono(listo(suavizar(g), m, en), hex, pinta);
}
export function telon(w, h, m, en, hex, { pliegues = 8, fondo = .02, semilla = 1, nx = 0, ny = 6, ancho = () => 1, pinta } = {}) {
  const r = azar(semilla), f = [r() * 6, r() * 6, r() * 6], n = nx || Math.round(pliegues * 5);
  return tono(listo(tejer(n, ny, (i, j) => { const u = i / n, v = j / ny, c = 1 - v, a = u * PI * 2 * pliegues, k = .45 + .55 * c; return [(u - .5) * w * ancho(c), -h * c + Math.sin(u * 9 + f[2]) * .006 * c, fondo * k * (Math.sin(a + f[0] + Math.sin(u * 7 + f[1]) * .9 * c) * .8 + Math.sin(a * .5 + f[1]) * .35 * c), u * w * 2.5, v * h * 2]; }), m, en), hex, pinta);
}

/* ---------- Pintar con brocha ---------- */
export const rgba = (hex, a) => { const c = new T.Color(hex).convertLinearToSRGB(); return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`; };
export const mezcla = (a, b, k) => '#' + new T.Color(a).convertLinearToSRGB().lerp(new T.Color(b).convertLinearToSRGB(), k).convertSRGBToLinear().getHexString();
export function mancha(g, x, y, R, hex, a) { const w = g.canvas.width; for (const dx of [0, w, -w]) for (const dy of [0, w, -w]) { if (x + dx < -R || x + dx > w + R || y + dy < -R || y + dy > w + R) continue; const d = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, R); d.addColorStop(0, rgba(hex, a)); d.addColorStop(1, rgba(hex, 0)); g.fillStyle = d; g.fillRect(x + dx - R, y + dy - R, R * 2, R * 2); } }
export const raya = (g, pts, grueso, t) => { g.strokeStyle = t; g.lineWidth = grueso; g.lineCap = 'round'; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); };
const guardado = new Map(); export const una = (k, f) => { if (!guardado.has(k)) guardado.set(k, f()); return guardado.get(k); };
const estandar = (k, op, u = {}) => una(k, () => { const m = new T.MeshStandardMaterial({ vertexColors: true, ...op() }); Object.assign(m.userData, u); return m; });

const tMuro = () => una('tMuro', () => lienzo(512, 512, (g, w) => { const r = azar(41); g.fillStyle = '#efefef'; g.fillRect(0, 0, w, w); for (let i = 0; i < 70; i++) mancha(g, r() * w, r() * w, r.entre(20, 90), r() > .5 ? '#ffffff' : '#c4bbb0', r.entre(.05, .15)); for (let i = 0; i < 700; i++) { const x = r() * w, y = r() * w, l = r.entre(20, 80), a = r.entre(-.35, .35) + (r() > .4 ? PI / 2 : 0); raya(g, [[x, y], [x + Math.cos(a) * l, y + Math.sin(a) * l]], r.entre(3, 9), rgba(r() > .5 ? '#ffffff' : '#8a7868', r.entre(.012, .035))); } }));
// Cuatro tablas, una por columna, con su junta oscura. Sirve de piso y de cielo
const tTablas = () => una('tTablas', () => lienzo(512, 512, (g, w) => { const r = azar(77), c = 128;
  for (let i = 0; i < 4; i++) { g.save(); g.beginPath(); g.rect(i * c, 0, c, w); g.clip(); g.fillStyle = mezcla('#d9c6b2', '#c5ab92', r()); g.fillRect(i * c, 0, c, w); for (let k = 0; k < 46; k++) { const x = i * c + r() * c, a = r.entre(1, 8), f = 1 + Math.floor(r() * 2), p = r() * 6, pts = []; for (let t = 0; t <= 24; t++) pts.push([x + Math.sin(t / 24 * f * PI * 2 + p) * a, w * t / 24]); raya(g, pts, r.entre(.8, 4), rgba(r() > .55 ? '#fff0da' : '#4a2c18', r.entre(.07, .3))); } if (i % 2) { const x = i * c + r.entre(34, 94), y = r.entre(80, 430); for (let k = 6; k > 0; k--) { g.strokeStyle = rgba('#3a2112', .32); g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, 3 * k, 6 * k, 0, 0, 7); g.stroke(); } } g.restore(); g.fillStyle = 'rgba(18,10,5,.9)'; g.fillRect(i * c - 2.2, 0, 4.4, w); g.fillStyle = 'rgba(255,240,215,.25)'; g.fillRect(i * c + 3, 0, 3, w); } g.fillStyle = 'rgba(18,10,5,.9)'; g.fillRect(w - 2.2, 0, 3, w); }));
const tPintada = () => una('tPintada', () => lienzo(512, 512, (g, w) => { const r = azar(12); g.fillStyle = '#ededed'; g.fillRect(0, 0, w, w); for (let i = 0; i < 520; i++) { const x = r() * w, y = r() * w, l = r.entre(40, 200); for (const dx of [0, -w]) raya(g, [[x + dx, y], [x + l + dx, y + r.entre(-2, 2)]], r.entre(.6, 3), rgba(r() > .5 ? '#ffffff' : '#3a2a1c', r.entre(.03, .1))); } for (let i = 0; i < 18; i++) mancha(g, r() * w, r() * w, r.entre(26, 90), '#7a5c40', .1); for (let i = 0; i < 9; i++) { const x = r.entre(20, 490), y = r.entre(20, 490), R = r.entre(1.4, 4.6); for (const [d, t] of [[-.7, 'rgba(60,40,26,.4)'], [0, '#b8936a']]) { g.fillStyle = t; g.beginPath(); for (let k = 0; k < 9; k++) { const a = k / 9 * PI * 2, q = R * r.entre(.5, 1.2); g.lineTo(x + Math.cos(a) * q * 1.6, y - d + Math.sin(a) * q); } g.fill(); } } }));
const tTela = () => una('tTela', () => lienzo(256, 256, (g, w) => { const r = azar(8); g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, w, w); for (let i = 0; i < 64; i++) for (let j = 0; j < 64; j++) { const k = (i + j) % 2, q = Math.round(r.entre(236, 255) - k * 9); g.fillStyle = `rgb(${q},${q},${q})`; g.fillRect(i * 4, j * 4, k ? 3.4 : 4, k ? 4 : 3.4); } for (let i = 0; i < 30; i++) mancha(g, r() * w, r() * w, r.entre(12, 46), r() > .5 ? '#ffffff' : '#b8b0a6', .1); }));

// Lámina de tejidos y géneros, en cuadros de 128: seis cuadros de crochet, puntilla, tapete redondo, género de flores y mimbre
export function flor(g, x, y, R, tono, hoja, a0 = 0) { g.fillStyle = hoja; for (const [k, l] of [[0, .5], [.75, .38], [3.5, .44]]) { const a = a0 + k; g.beginPath(); g.ellipse(x + Math.cos(a) * R * .9, y + Math.sin(a) * R * .9, R * l, R * l * .55, a + .3, 0, 7); g.fill(); } g.fillStyle = tono; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(x + Math.cos(a0 + i * 1.047) * R * .4, y + Math.sin(a0 + i * 1.047) * R * .4, R * .44, 0, 7); g.fill(); } g.fillStyle = mezcla(tono, '#fff4e2', .5); g.beginPath(); g.arc(x, y, R * .34, 0, 7); g.fill(); g.strokeStyle = mezcla(tono, '#4a1c14', .4); g.lineWidth = R * .1; g.beginPath(); g.arc(x, y, R * .55, a0, a0 + 4); g.stroke(); }
const tLamina = () => una('tLamina', () => lienzo(512, 512, (g) => { const r = azar(5), C = ['#b5402c', '#e8b94a', '#3f7f86', '#efe2c6', '#6f8f5b', '#8a3b4a', '#d9773a', '#e0a096']; g.clearRect(0, 0, 512, 512);
  // Cuadros de la abuela: vueltas de puntos altos, borde crudo
  [[0, 0, [1, 0, 3]], [128, 0, [3, 2, 1]], [256, 0, [6, 5, 7]], [384, 0, [1, 4, 3]], [0, 128, [7, 2, 0]], [128, 128, [3, 6, 4]]].forEach(([x, y, v]) => { g.save(); g.beginPath(); g.rect(x, y, 128, 128); g.clip(); g.fillStyle = '#2c2422'; g.fillRect(x, y, 128, 128); g.translate(x + 64, y + 64); const punto = (px, py, a, l, t) => { g.save(); g.translate(px, py); g.rotate(a); g.fillStyle = t; g.beginPath(); g.ellipse(0, 0, 4.1, l, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(-.6, -l, 1.2, l * 2); g.restore(); };
    for (let i = 0; i < 12; i++) punto(Math.sin(i * PI / 6) * 10, -Math.cos(i * PI / 6) * 10, i * PI / 6, 8, C[v[0]]);
    [[24, C[v[1]]], [39, C[v[2]]], [53, '#efe2c6']].forEach(([R, t]) => { for (let l = 0; l < 4; l++) { g.save(); g.rotate(l * PI / 2); const n = Math.round(R * 2 / 8.4); for (let i = 0; i <= n; i++) punto(-R + i * R * 2 / n, -R, 0, 8.4, mezcla(t, r() > .5 ? '#ffffff' : '#000000', r() * .1)); g.restore(); } }); g.strokeStyle = '#e8d9ba'; g.lineWidth = 7; g.strokeRect(-61, -61, 122, 122); g.restore(); });
  // Puntilla: dos ondas de 8 cm
  g.save(); g.translate(256, 128); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 40); for (const i of [0, 1]) { g.beginPath(); g.ellipse(i * 128 + 64, 36, 63, 86, 0, 0, PI); g.fill(); } g.globalCompositeOperation = 'destination-out'; const hoyo = (x, y, a, b = a, q = 0) => { g.beginPath(); g.ellipse(x, y, a, b, q, 0, 7); g.fill(); }; for (let i = 0; i < 10; i++) hoyo(i * 25.6 + 12.8, 17, 5, 8); for (const i of [0, 1]) { for (let k = 0; k < 6; k++) { const a = (k + .5) / 6 * PI; hoyo(i * 128 + 64 + Math.cos(a) * 44, 38 + Math.sin(a) * 60, 8); } for (let k = 0; k < 4; k++) { const a = (k + .5) / 4 * PI; hoyo(i * 128 + 64 + Math.cos(a) * 22, 38 + Math.sin(a) * 30, 6, 10, a); } } g.restore();
  // Tapete redondo
  g.save(); g.translate(128, 384); g.fillStyle = '#fff'; for (let i = 0; i < 16; i++) { g.beginPath(); g.arc(Math.cos(i * PI / 8) * 102, Math.sin(i * PI / 8) * 102, 22, 0, 7); g.fill(); } g.beginPath(); g.arc(0, 0, 104, 0, 7); g.fill(); g.globalCompositeOperation = 'destination-out'; for (const [n, R, a, b] of [[16, 103, 8, 10], [32, 82, 4, 8], [16, 62, 7, 9], [16, 42, 4.5, 9], [8, 22, 4.5, 8]]) for (let i = 0; i < n; i++) { const q = (i + .5) / n * PI * 2; hoyo(Math.cos(q) * R, Math.sin(q) * R, a, b, q + PI / 2 * (n === 32 ? 1 : 0)); } g.restore();
  // Género de flores, 256, y mimbre dentro de un cuadro no usado de la puntilla
  g.save(); g.beginPath(); g.rect(256, 256, 256, 256); g.clip(); g.fillStyle = '#f1e6d0'; g.fillRect(256, 256, 256, 256); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (const [dx, dy] of [[0, 0], [0, 256], [0, -256]]) flor(g, 256 + i * 64 + 32, 256 + j * 64 + (i % 2 ? 48 : 16) + dy, 14, ['#b5503f', '#d99a8a', '#d9a94a'][(i + j * 2) % 3], '#7d9468', r() * 6); g.restore(); }));
const tMimbre = () => una('tMimbre', () => lienzo(256, 256, (g, w) => { const r = azar(6); g.fillStyle = '#5a3c1e'; g.fillRect(0, 0, w, w); for (let j = 0; j < 16; j++) for (let i = 0; i < 8; i++) { const x = i * 32 + (j % 2 ? 16 : 0), y = j * 16 + 8, k = r(); for (const dx of [0, -w]) { const d = g.createLinearGradient(0, y - 7, 0, y + 7); d.addColorStop(0, mezcla('#ffeccb', '#e6c79a', k)); d.addColorStop(1, mezcla('#c9a06a', '#a67c48', k)); g.fillStyle = d; g.beginPath(); g.ellipse(x + 16 + dx, y, 18, 6.6, 0, 0, 7); g.fill(); } } }));
export const MADERA = () => estandar('MADERA', () => { const t = mat.madera('#ffffff').map; return { map: t, bumpMap: t, bumpScale: .5, roughness: .62 }; }, { asienta: true });
export const PINTADA = () => estandar('PINTADA', () => ({ map: tPintada(), bumpMap: tPintada(), bumpScale: .6, roughness: .58 }), { asienta: true });
export const LISO = () => estandar('LISO', () => ({ roughness: .86, side: T.DoubleSide }), { asienta: true });
export const LOZA = () => estandar('LOZA', () => ({ roughness: .33, metalness: .22, side: T.DoubleSide }));
export const TELA = () => estandar('TELA', () => ({ map: tTela(), bumpMap: tTela(), bumpScale: .3, roughness: 1, side: T.DoubleSide }), { asienta: true });
export const LAMINA = () => estandar('LAMINA', () => ({ map: tLamina(), alphaTest: .5, roughness: 1, side: T.DoubleSide }));
export const MIMBRE = () => estandar('MIMBRE', () => ({ map: tMimbre(), bumpMap: tMimbre(), bumpScale: 2, roughness: .8, side: T.DoubleSide }), { asienta: true });
const VIDRIO = () => estandar('VIDRIO', () => ({ color: '#dfeef0', roughness: .08, transparent: true, opacity: .15, depthWrite: false }), { sinSombra: true });
const PISO = () => estandar('PISO', () => ({ map: tTablas(), bumpMap: tTablas(), bumpScale: .7, roughness: .56 }), { sinSombra: true });
export const cuadro = (i) => [[0, 384], [128, 384], [256, 384], [384, 384], [0, 256], [128, 256]][i].map((v) => v / 512);   // esquina de cada cuadro de crochet, con v hacia arriba
const TAPETE = [.25, .25], GENERO = [.5, 0];
export const enGenero = (u, v) => { const f = (t) => { const q = ((t % 2) + 2) % 2; return q > 1 ? 2 - q : q; }; return [GENERO[0] + .01 + f(u) * .48, GENERO[1] + .01 + f(v) * .48]; };

/* ---------- La habitación vacía ---------- */
// Echa sombra por las dos caras: si no, el sol se cuela por la esquina
export const muroPintado = (op) => new T.MeshStandardMaterial({ roughness: .94, vertexColors: true, shadowSide: T.DoubleSide, ...op });
const LADOS = { izq: { L: 2 * Z, u: 0, p: (s, y, o) => [-X + o, y, Z - s] }, fondo: { L: 2 * X, u: 2 * Z, p: (s, y, o) => [s - X, y, -Z + o] }, der: { L: 2 * Z, u: 2 * Z + 2 * X, p: (s, y, o) => [X - o, y, s - Z] } };
const lineas = (a, b, paso, extra = []) => { const l = new Set([a, b, ...extra]); for (let i = 1, n = Math.round((b - a) / paso); i < n; i++) { const v = a + (b - a) * i / n; if (!extra.some((e) => Math.abs(e - v) < paso * .3)) l.add(v); } return [...l].sort((p, q) => p - q); };
// c: { muro, pared (material), rep, zocalo, cornisa, piso: [tonos], cielo, viga, ventana: { x, w, y0, y1, fondo, marco }, sombras: [[x, z, w, d, fuerza]] }
export function habitacion(c) {
  const g = new T.Group(), V = c.ventana, r = azar(c.semilla || 3), ZOC = .95, P = PINTADA(), M = MADERA(), hx = [V.x - V.w / 2, V.x + V.w / 2];
  for (const [lado, { L, u, p }] of Object.entries(LADOS)) {
    // Muro: la luz de los rincones y las manchas grandes van en los vértices
    const hoyo = lado === 'fondo' && { x: hx.map((x) => x + X), y: [V.y0, V.y1] }, xs = lineas(0, L, .22, hoyo ? hoyo.x : []), ys = lineas(ZOC - .02, H, .18, hoyo ? hoyo.y : []), pos = [], uv = [], ix = [], n = xs.length;
    for (const y of ys) for (const s of xs) { pos.push(...p(s, y, 0)); uv.push((u + s) / c.rep, y / c.rep); }
    for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < n - 1; i++) { if (hoyo && xs[i] >= hoyo.x[0] - .001 && xs[i + 1] <= hoyo.x[1] + .001 && ys[j] >= hoyo.y[0] - .001 && ys[j + 1] <= hoyo.y[1] + .001) continue; const a = j * n + i; ix.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
    const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); q.setIndex(ix); q.computeVertexNormals(); const f = [r() * 6, r() * 6, r() * 6];
    g.add(tono(listo(q, c.pared), c.muro, (_, y, __, i) => { const s = xs[i % n], k = Math.exp(-(H - y) / .2), e = Math.exp(-s / .2) + Math.exp(-(L - s) / .2); return [1 - .3 * k - .2 * e + .045 * Math.sin(s * 2.1 + f[0]) * Math.sin(y * 3.3 + f[1]) + .03 * Math.sin(s * 5.7 + y * 4 + f[2]), k * .4]; }, '#8a5f42'));
    // Zócalo de machihembrado, con su remate y su guardapolvo
    const T1 = .108, N = Math.round(L / T1), w = L / N, tonos = Array.from({ length: N + 1 }, () => r.entre(.9, 1.07)), hondo = [.003, .013, .013];
    g.add(tono(listo(tejer(N * 3, 2, (i, j) => { const b = Math.floor(i / 3), m = i % 3, s = b * w + [0, .007, w - .007][m], y = [0, .4, ZOC][j]; return [...p(Math.min(L, s), y, hondo[m]), y * .93 + b * .37, (u + s) * .93]; }), P), c.zocalo, (x, y, z, i) => { const k = i % (N * 3 + 1); return (k % 3 ? tonos[Math.floor(k / 3)] : .5) * (1 + .04 * Math.sin(k * 1.7 + y * 9)); }));
    const [mx, , mz] = p(L / 2, 0, 0), sx = lado === 'fondo' ? 0 : lado === 'izq' ? 1 : -1, tira = (alto, d, y, hex) => { g.add(tabla(lado === 'fondo' ? L : d, alto, lado === 'fondo' ? d : L, P, [mx + sx * d / 2, y, mz + (sx ? 0 : d / 2)], hex)); };
    tira(.03, .03, ZOC + .012, c.cornisa); tira(.022, .022, ZOC - .013, c.cornisa); tira(.115, .026, .0575, mezcla(c.zocalo, '#1c1210', .45));
  }
  // Casco: lo que da espesor. Va por fuera de los muros
  const e = .12, F = .36, C = c.pared, casco = (w, h, d, en, hex) => { const o = listo(new T.BoxGeometry(w, h, d), C, en), u = o.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, .074 + u.getX(i) * .004, .5 + u.getY(i) * .004); g.add(tono(o, hex)); };
  for (const s of [-1, 1]) casco(e, H, 2 * Z + F, [s * (X + e / 2 + .002), H / 2, -F / 2], c.muro); const zf = -Z - F / 2 - .003;
  casco(hx[0] + X, H, F, [(hx[0] - X) / 2, H / 2, zf], c.muro); casco(X - hx[1], H, F, [(hx[1] + X) / 2, H / 2, zf], c.muro); casco(V.w, V.y0, F, [V.x, V.y0 / 2, zf], c.muro); casco(V.w, H - V.y1, F, [V.x, (H + V.y1) / 2, zf], c.muro);
  g.add(palo(2 * X + e * 2, .1, 2 * Z + F, M, [0, -.053, -F / 2], '#6b4229'), palo(2 * X + e * 2, .12, 2 * Z + F, M, [0, H + .064, -F / 2], '#6b4229'));
  // Piso: tabla por tabla. Las sombras de los muebles y la cera gastada van en los vértices
  const sombra = (x, z) => { let k = 1; for (const [a, b, w, d, q] of c.sombras) { const dx = Math.max(0, Math.abs(x - a) - w / 2), dz = Math.max(0, Math.abs(z - b) - d / 2); k *= 1 - q * Math.exp(-(dx * dx + dz * dz) / .018); } return k * (1 - .38 * Math.exp(-(X - Math.abs(x)) / .2)) * (1 - .42 * Math.exp(-(z + Z) / .22)); }, gasto = (x, z) => .32 * Math.exp(-((x - .2) ** 2) / 3.2 - ((z - .6) ** 2) / 1.6);
  const tablas = (W, m, y, tonos, color, techo) => {
    const n = Math.round(2 * X / W), w = 2 * X / n, pos = [], uv = [], col = [], ix = [], a = new T.Color(), claro = new T.Color('#e2bd92'), base = tonos.map((t) => new T.Color(t));
    for (let i = 0; i < n; i++) { let z = -Z - r() * 1.6; while (z < Z) { const l = r.entre(1.5, 2.8), z0 = Math.max(-Z, z), z1 = Math.min(Z, z + l), k = Math.max(1, Math.round((z1 - z0) / (techo ? .5 : .3))), q = Math.floor(r() * 4), v = r(), t = r.uno(base).clone().multiplyScalar(r.entre(.86, 1.14)), x0 = i * w - X, B = pos.length / 3; z += l; if (z1 - z0 < .02) continue;
      const fila = (zz, negro) => { for (const s of [0, 1]) { const x = x0 + s * w; pos.push(x, y, zz); uv.push((q + .004 + s * .992) / 4, v + zz / 1.4); a.copy(t); if (negro) a.setRGB(.012, .007, .004); else if (techo) a.multiplyScalar(color(x, zz)); else a.lerp(claro, gasto(x, zz)).multiplyScalar(sombra(x, zz)); col.push(a.r, a.g, a.b); } };
      for (let j = 0; j <= k; j++) fila(z0 + (z1 - z0) * j / k); if (z1 < Z) { fila(z1 - .003, true); fila(z1 + .001, true); for (let h = 4; h > 0; h--) pos[pos.length - h * 3 + 1] += techo ? -.0012 : .0012; ix.push(...[0, 2, 1, 1, 2, 3].map((d) => B + (k + 1) * 2 + d)); }
      for (let j = 0; j < k; j++) ix.push(...[0, 2, 1, 1, 2, 3].map((d) => B + j * 2 + d)); } }
    if (techo) for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
    const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); q.setAttribute('color', new T.Float32BufferAttribute(col, 3)); q.setIndex(ix); q.computeVertexNormals(); return listo(q, m);
  };
  g.add(tablas(.135, PISO(), 0, c.piso));
  // Cielo y vigas devuelven una pizca de luz, que se apaga con la casa
  const cielo = new T.MeshStandardMaterial({ map: tTablas(), bumpMap: tTablas(), bumpScale: 1.6, roughness: .9, vertexColors: true, emissive: '#ff9f57', emissiveMap: tTablas() }); cielo.userData = { sinSombra: true, luz: { dia: .03, noche: c.rebote ?? .1, conVida: true } }; LUCES.add(cielo);
  g.add(tablas(.14, cielo, H, [c.cielo, mezcla(c.cielo, '#6a4022', .14), mezcla(c.cielo, '#ffffff', .12)], (x, z) => 1 - .3 * Math.exp(-(X - Math.abs(x)) / .25) - .3 * Math.exp(-(z + Z) / .3), true));
  for (const z of [-1.2, -.58, .03, .67, 1.32]) { const o = palo(2 * X, c.altoViga ?? .13, .1, cielo, [0, H - (c.altoViga ?? .13) / 2 + .006, z], c.viga, .022), u = o.geometry.attributes.uv, q = o.geometry.attributes.position, k = r() > .5 ? 0 : 2; for (let i = 0; i < u.count; i++) u.setXY(i, (k + .06 + .88 * Math.abs(((q.getY(i) + q.getZ(i)) * 6 + 40) % 2 - 1)) / 4, q.getX(i) / 1.4 + z * 3); g.add(girar(o, 0, r.entre(-.002, .002), r.entre(-.0015, .0015))); }
  // Ventana: derrame, marco, dos hojas, alféizar y tapajuntas
  const { x, y0, y1, w, marco: hex } = V, h = y1 - y0, cy = (y0 + y1) / 2, z = -Z - (V.fondo ?? .24), esq = [[hx[0], y0], [hx[1], y0], [hx[1], y1], [hx[0], y1]];
  for (let i = 0; i < 4; i++) { const [a, b] = [esq[i], esq[(i + 1) % 4]]; g.add(tono(listo(tejer(1, 1, (p, q) => { const t = p ? b : a; return [t[0], t[1], q ? -Z - F : -Z, p, q]; }), C), mezcla(c.muro, '#ffffff', .25), (_, __, zz) => zz < -Z - .01 ? .7 : 1)); }
  const t = (w, h, d, en) => g.add(tabla(w, h, d, P, en, hex)), a = .04; t(w, a, .07, [x, y1 - a / 2, z]); t(w, a, .07, [x, y0 + a / 2, z]); for (const s of [-1, 1]) { t(a, h, .07, [x + s * (w - a) / 2, cy, z]); const W = w / 2 - a, cx = x + s * W / 2, zz = z + .016, A = h - a * 2; for (const k of [-1, 1]) { t(W, .038, .036, [cx, cy + k * (A / 2 - .019), zz]); t(.036, A, .036, [cx + k * (W / 2 - .018), cy, zz]); } for (let k = 1; k < (V.vidrios ?? 2); k++) t(W, .018, .024, [cx, y0 + a + A * k / (V.vidrios ?? 2), zz]); g.add(listo(new T.PlaneGeometry(W, A), VIDRIO(), [cx, cy, zz])); }
  g.add(palo(.012, .075, .012, LOZA(), [x + .012, cy - .06, z + .05], '#a88f5a', .004)); t(w + .16, .03, -Z + .075 - z, [x, y0 - .004, (-Z + .075 + z) / 2]);
  const q = .065, zz = -Z + .01; t(w + q * 2 + .03, q, .022, [x, y1 + q / 2, zz]); for (const s of [-1, 1]) t(q, h, .018, [x + s * (w + q) / 2, cy, zz]); t(w + q * 1.6, .045, .016, [x, y0 - .04, zz]);
  return g;
}
// Cortina que respira sola en la tarjeta de video. Nada se calcula cuadro a cuadro aquí
export function telaAlAire(op, alto) {
  const m = new T.MeshStandardMaterial({ map: tTela(), roughness: 1, side: T.DoubleSide, vertexColors: true, ...op }), A = { value: alto };
  m.onBeforeCompile = (s) => { s.uniforms.hora = VIDA.tiempo; s.uniforms.arriba = A; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float hora, arriba;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float k = clamp((arriba - position.y) / .95, 0., 1.); k *= k * (.55 + .45 * sin(hora * .37)); transformed.x += sin(hora * .9 + position.y * 3.) * .006 * k; transformed.z += (.5 + .5 * sin(hora * 1.25 + position.x * 5. + position.y * 2.4)) * .024 * k; }'); }; return m;
}
// Dos paños amarrados y su barra. `pinta` recibe la altura de 0 (arriba) a 1 (abajo)
export function cortinas(V, m, hex, { largo = .12, sobra = .17, amarra = .64, cenefa = true, barra = '#a08a5c', pinta = () => 1, hex2, uv = 1 } = {}) {
  const g = new T.Group(), yb = V.y1 + .13, L = yb - V.y0 + largo, z = -Z + .075, izq = V.x - V.w / 2 - sobra, der = V.x + V.w / 2 + sobra, n = 26, k = 11;
  for (const s of [-1, 1]) { const o = s < 0 ? izq + .015 : der - .015; g.add(tono(listo(tejer(n, k, (i, j) => { const u = i / n, v = 1 - j / k, q = s < 0 ? u : 1 - u, W = v < amarra ? .3 - .2 * Math.pow(v / amarra, 1.5) : .1 + .11 * Math.pow((v - amarra) / (1 - amarra), .8), pl = Math.sin(q * PI * 2 * 4.5 + v * .8) * (.018 - .007 * Math.exp(-((v - amarra) ** 2) * 90)); return [o - s * q * W, yb + .012 - L * v - (v < amarra ? Math.sin(q * PI * .5) * .09 * v * v : 0), z + pl + .006, q * uv, -v * L * uv]; }), m), hex, (x, y) => pinta((yb - y) / L), hex2)); }
  if (cenefa) g.add(tono(listo(tejer(76, 3, (i, j) => { const u = i / 76, v = 1 - j / 3; return [izq + u * (der - izq), yb + .016 - v * (.16 + Math.abs(Math.sin(u * PI * 6)) * .024), z + .024 + Math.sin(u * PI * 2 * 14) * .01 * (.5 + v * .7), u * 3 * uv, -v * .17 * uv]; }), m), hex, (x, y) => pinta(y < yb - .14 ? 1 : 0), hex2));
  const quieto = new T.Group(), l = LOZA(); quieto.add(girar(rollo(.009, .009, der - izq + .04, l, [(izq + der) / 2, yb, z], barra, 8), 0, 0, PI / 2)); for (const x of [izq - .03, der + .03]) quieto.add(pelota(.018, l, [x, yb, z], barra, 8)); for (const x of [izq + .05, der - .05]) quieto.add(tabla(.012, .03, .075, l, [x, yb, z - .037], barra));
  for (const s of [-1, 1]) { const o = girar(aro(.052, .009, TELA(), [(s < 0 ? izq : der) - s * .065, yb - L * amarra, z + .006], hex2 || hex, 14, 5), PI / 2); o.scale.set(1.15, .55, 1); quieto.add(o); } return { paños: g, quieto };
}
// Tapete de crochet tendido: espera la cosa que va encima
export const tapete = (x, y, z, R, hex = '#d6c6a2', gira = 0) => girar(tono(listo(tejer(1, 1, (i, j) => [(i - .5) * 2 * R, 0, (.5 - j) * 2 * R, .02 + i * .46, .02 + j * .46]), LAMINA(), [x, y + .0014, z]), hex), 0, gira);
// Puntilla en el canto de una repisa: una repetición cada 16 cm
export const puntilla = (a, b, y, z, hex = '#e9dcc0', alto = .075) => { const n = Math.round((b - a) / .16), g = new T.Group(); for (let i = 0; i < n; i++) g.add(tono(listo(tejer(4, 2, (u, v) => { const x = a + (b - a) * (i + u / 4) / n; return [x, y - alto * (1 - v / 2), z + Math.sin(x * 40) * .0025 * (1 - v / 2) + .002, .502 + u / 4 * .496, .502 + v / 2 * .246]; }), LAMINA()), hex)); return g; };
export function cojin(w, h, m, en, gira, hex, uv = (u, v) => [u * w * 3, v * w * 3], pinta) {
  const n = 8, cara = (s) => tejer(n, n, (i, j) => { const u = i / n * 2 - 1, v = j / n * 2 - 1, k = Math.pow(Math.max(0, (1 - u * u) * (1 - v * v)), .42), e = 1 - .06 * (1 - Math.abs(u)) * Math.abs(v) - .06 * (1 - Math.abs(v)) * Math.abs(u); return [u * w * e, v * h * e, s * k * .06, ...uv(i / n, j / n)]; }, s < 0), o = grupo(listo(cara(1), m), listo(cara(-1), m)); tono(o, hex, pinta); o.position.set(...en); o.rotation.set(...gira); return o;
}
// Canasto de mimbre
export function cesto(r1, r2, h, en, hex = '#c99a5c') { const n = 18, o = grupo(tono(listo(tejer(n, 4, (i, j) => { const a = -i / n * PI * 2, t = j / 4, R = (r1 + (r2 - r1) * t + Math.sin(t * PI) * .018); return [Math.cos(a) * R, t * h, Math.sin(a) * R, i / n * 4, t * h * 7]; }, true), MIMBRE()), hex), girar(rollo(r1, r1, .006, MIMBRE(), [0, .006, 0], hex, n)), girar(aro(r2, .013, MIMBRE(), [0, h, 0], mezcla(hex, '#6b4420', .25), n, 5), PI / 2)); o.position.set(...en); return o; }
export const hoja = (l, w, m, hex, claro, cae = .25, k = 5) => tono(listo(tejer(2, k, (i, j) => { const t = j / k, a = (i - 1) * w * Math.pow(Math.sin(Math.min(1, t * 1.02) * PI), .75) * (1 - t * .25); return [a, Math.abs(i - 1) * w * .28 - t * t * l * cae, t * l]; }, true), m), hex, (x) => Math.abs(x) < .001 ? [1, .55] : [1, .06], claro);

/* ---------- Muebles del living ---------- */
const NOGAL = '#8a5836', MIEL = '#b27a45';
const pata = (x, z, h, hex = NOGAL, k = 1) => vetear(torno([[.013 * k, 0], [.02 * k, h * .04], [.015 * k, h * .12], [.024 * k, h * .4], [.029 * k, h * .62], [.018 * k, h * .74], [.027 * k, h * .8], [.022 * k, h * .86], [.03 * k, h]], MADERA(), [x, 0, z], hex, 8));
function sofa() {
  const g = new T.Group(), m = TELA(), V = '#5f7a4e', gas = '#a9a878', r = azar(4), arruga = (v, a, b) => { v.y += b > .5 ? Math.sin(a * 7 + v.z * 13) * .004 : 0; };
  for (const x of [-.86, .86]) for (const z of [-.36, .36]) g.add(torno([[.016, 0], [.03, .03], [.022, .07], [.036, .13]], MADERA(), [x, 0, z], '#5d3a24', 9));
  g.add(blando(1.8, .22, .8, m, [0, .235, 0], V, { r: .045, tosco: true, n: [4, 1, 2], infla: [0, 0, .01], pinta: (x, y) => .82 + .5 * y }), blando(1.84, .64, .17, m, [0, .6, -.365], V, { r: .07, n: [6, 2, 1], infla: [0, 0, .02], f: (v, a, b) => { if (b > 0) v.y += b * (.05 * Math.cos(a * PI) + .015); }, pinta: (x, y) => y > .27 ? [1, .3] : .85 }));
  // Asientos hundidos donde siempre se sienta alguien
  for (const [x, hunde] of [[-.372, .03], [.372, .012]]) g.add(blando(.738, .17, .68, m, [x, .4, .085], V, { r: .055, n: [4, 1, 4], infla: [0, .026, .014], f: (v, a, b, c) => { if (b > 0) v.y -= hunde * Math.exp(-(a * a + c * c) * 2.6); arruga(v, a, b); }, pinta: (px, py, pz) => [1 + py * .5, py > .04 ? .42 * Math.exp(-(px * px * 7 + (pz - .1) ** 2 * 6)) + (pz > .27 ? .2 : 0) : pz > .3 ? .12 : 0] }, gas));
  for (const x of [-.368, .368]) g.add(girar(blando(.725, .44, .17, m, [x, .69, -.205], V, { r: .07, n: [4, 3, 1], infla: [0, .02, .035], f: (v, a, b) => { v.z += Math.sin(a * 5 + b * 4) * .004; }, pinta: (px, py) => [1, .3 * Math.exp(-(px * px + py * py) * 14) + (py > .16 ? .22 : 0)] }), -.13, x * .05));
  // Brazos enrollados, con los cantos pelados
  for (const s of [-1, 1]) {
    g.add(blando(.16, .46, .8, m, [s * .845, .35, .01], V, { r: .04, tosco: true, n: [1, 1, 2], infla: [.01, 0, 0] })); const R = .102, cx = s * .872, cyy = .59;
    g.add(tono(listo(tejer(16, 5, (i, j) => { const a = i / 16 * PI * 2, z = -.42 + .85 * j / 5; return [cx + Math.cos(a) * R, cyy + Math.sin(a) * R * .94, z, a * .3, z * 2]; }), m), V, (x, y, z) => [y > .62 ? 1.05 : .85, y > .62 ? .22 + (z > .3 ? .25 : 0) : 0], gas), tono(listo(new T.CircleGeometry(R * .97, 16), m, [cx, cyy, .43]), V, (x, y) => .82 + Math.hypot(x, y) * 2), aro(R * .96, .009, m, [cx, cyy, .43], '#46603a', 18, 5), pelota(.016, LOZA(), [cx, cyy, .436], '#a88f5a', 8));
    // Tapete de crochet en el apoyabrazos
    g.add(girar(tono(listo(tejer(9, 4, (i, j) => { const a = PI / 2 + (.5 - i / 9) * 2.7, z = -.02 + .3 * j / 4; return [cx + Math.cos(a) * (R + .006), cyy + Math.sin(a) * (R + .006), z, .02 + i / 9 * .46, .02 + j / 4 * .46]; }, true), LAMINA()), '#e3d5b4'), 0, s * .02));
  }
  // Manta de cuadros a crochet, echada sobre el respaldo y el asiento
  const curva = new T.CatmullRomCurve3([[-.475, .82], [-.45, .95], [-.37, 1.0], [-.27, .985], [-.15, .945], [-.075, .84], [-.05, .7], [-.05, .59], [.0, .532], [.18, .535], [.34, .525], [.425, .5], [.455, .43], [.462, .27]].map(([z, y]) => new T.Vector3(0, y, z))), filas = 11, cols = 5, lado = .126;
  for (let f = 0; f < filas; f++) for (let c = 0; c < cols; c++) { const [u0, v0] = cuadro(Math.floor(r() * 6)), k = r.entre(.86, 1.02); g.add(tono(listo(tejer(2, 3, (i, j) => { const t = (f + j / 3) / filas, p = curva.getPointAt(t), x = .1 + (c + i / 2) * lado + Math.sin(t * 4) * .02 - t * .05; return [x, p.y + Math.sin(x * 21 + t * 9) * .004 + .004, p.z + Math.sin(x * 26 + t * 5) * .005 * (t > .85 ? 2.4 : 1), u0 + .004 + i / 2 * .242, v0 + .004 + j / 3 * .242]; }, true), LAMINA()), '#ffffff', () => k)); }
  g.add(cojin(.2, .2, LAMINA(), [-.64, .685, -.03], [-.3, .2, .1], '#f2e4cf', enGenero), cojin(.185, .18, m, [-.3, .665, .0], [-.34, -.1, -.13], '#d29a3c', undefined, (x, y) => 1 - .22 * (Math.round((x + y) * 26) % 2 ? 1 : 0)));
  g.position.set(-1.1, 0, -1.6); return g;
}
function mesita() {
  const g = new T.Group(), M = MADERA(), x = -.285, z = .66; g.add(cubierta(1.16, .66, .09, .03, M, [x, .45, z], NOGAL), tabla(1.0, .07, .02, M, [x, .385, z + .26], NOGAL), tabla(1.0, .07, .02, M, [x, .385, z - .26], NOGAL), tabla(.02, .07, .52, M, [x - .5, .385, z], NOGAL), tabla(.02, .07, .52, M, [x + .5, .385, z], NOGAL));
  for (const a of [-.49, .49]) for (const b of [-.245, .245]) g.add(pata(x + a, z + b, .42, NOGAL, 1.05)); for (let i = -2; i < 3; i++) g.add(tabla(.98, .012, .06, M, [x, .15, z + i * .085], MIEL)); g.add(tabla(.02, .02, .5, M, [x - .47, .137, z], NOGAL), tabla(.02, .02, .5, M, [x + .47, .137, z], NOGAL));
  // Diarios y revistas abajo
  const r = azar(15); [['#d8ccb2', .3, .4], ['#a8483a', .24, .32], ['#d9c08a', .25, .31], ['#5f8f93', .22, .3]].forEach(([h, d, w], i) => g.add(girar(tabla(w, .012, d, LISO(), [x + .2, .163 + i * .0125, z + r.entre(-.02, .02)], h), 0, r.entre(-.14, .14))));
  g.add(tapete(-.55, .45, .6, .19, '#c9b893', .2), tapete(-.02, .45, .72, .17, '#c9b893', .5)); return g;
}
function estante() {
  const g = new T.Group(), M = MADERA(), P = PINTADA(), x0 = .72, x1 = 2.28, cx = 1.5, W = x1 - x0, d = .315, z = -Z + .012 + d / 2, r = azar(29), hexes = ['#7d3b3a', '#3f6470', '#b98a45', '#51683f', '#d9c9a4', '#a8553a', '#5b4a5e', '#8b9a72', '#c47f6b', '#2f4450'];
  g.add(tabla(W - .03, 1.8, .01, P, [cx, .95, -Z + .037], '#9fb8a0')); for (const x of [x0 + .014, x1 - .014]) g.add(palo(.028, 1.86, d, M, [x, .93, z], NOGAL, .006));
  for (const [y, t] of [[.92, .028], [1.4, .028], [.475, .024], [.1, .024]]) g.add(palo(W - .054, t, d - .012, M, [cx, y - t / 2, z], NOGAL, .005)); g.add(palo(W + .07, .034, d + .03, M, [cx, 1.875, z + .012], NOGAL, .01), palo(W - .05, .07, .02, M, [cx, .04, z + d / 2 - .03], '#6d4329'), tabla(W - .05, .05, .016, M, [cx, 1.835, z + d / 2 - .012], NOGAL));
  g.add(puntilla(x0 + .03, x1 - .03, .921, z + d / 2 + .001), puntilla(x0 + .03, x1 - .03, 1.401, z + d / 2 + .001));
  // Postales pegadas al fondo, detrás de lo que venga
  for (const [x, y, a, h1, h2] of [[1.24, 1.6, .06, '#8fb4c4', '#6f8a5a'], [1.77, 1.63, -.07, '#e0b890', '#8a5a48'], [1.26, 1.13, -.05, '#dcd0b4', '#a8705a'], [1.75, 1.12, .05, '#7fa4b8', '#d9c59a']]) g.add(girar(tono(listo(new T.PlaneGeometry(.135, .095, 1, 3), LISO(), [x, y, -Z + .0462]), h1, (_, yy) => [1, yy < 0 ? 1 : 0], h2), 0, 0, a), girar(tabla(.147, .107, .002, LISO(), [x, y, -Z + .0442], '#efe6d2'), 0, 0, a));
  // Libros de verdad: gruesos, delgados, uno que se apoya en otro
  const libros = (a, b, y, alto) => { let x = a; while (x < b) { const w = r.entre(.018, .046), h = r.entre(alto * .68, alto), p = r.entre(.15, .2), hex = r.uno(hexes), o = grupo(tabla(w, h, p, LISO(), [0, h / 2, 0], hex), ...[[.78, .006], [.2, .004]].map(([t, q]) => tono(listo(new T.PlaneGeometry(w, q), LISO(), [0, h * t, p / 2 + .001]), '#d8bd7a'))); o.position.set(x + w / 2, y, z + .1 - p / 2); if (r() > .9) { o.rotation.z = -.16; x += .035; } g.add(o); x += w + .0015; } };
  libros(.77, 1.22, .475, .3); libros(1.86, 2.2, .475, .33); libros(1.5, 2.12, .1, .29); [[.28, '#7d3b3a'], [.26, '#d9c9a4'], [.27, '#3f6470'], [.23, '#b98a45']].forEach(([w, h], i) => g.add(girar(tabla(w, .034, .2, LISO(), [1.5, .492 + i * .0345, z + .02], h), 0, r.entre(-.12, .12))));
  // Caja de galletas donde se guardan los hilos, y un canasto
  g.add(rollo(.1, .1, .085, LOZA(), [1.5, .672, z + .02], '#3f6f92', 20), rollo(.103, .103, .022, LOZA(), [1.5, .722, z + .02], '#d8c48c', 20)); const c = cesto(.13, .155, .2, [1.02, .1, z + .02]); c.scale.set(1.25, 1, .82); g.add(c, blando(.3, .1, .2, TELA(), [1.02, .3, z + .02], '#c98f7e', { r: .045, tosco: true }), blando(.22, .07, .16, TELA(), [1.04, .355, z + .02], '#e2d3b0', { r: .032, tosco: true }));
  // Arriba: jarro, sombrerera y una planta que se descuelga por el lado
  g.add(torno([[.05, 0], [.068, .012], [.078, .08], [.062, .16], [.048, .2], [.058, .235], [.052, .236], [.04, .2]], LOZA(), [.98, 1.892, z], '#e9e0cc', 18), aro(.058, .004, LOZA(), [.98, 2.127, z], '#3f6f92', 18, 4), cana([[1.03, 2.1, z], [1.085, 2.09, z], [1.09, 2.02, z], [1.05, 1.96, z]], .007, LOZA(), '#3f6f92')); g.children.at(-2).rotation.x = PI / 2;
  g.add(rollo(.15, .15, .15, LISO(), [1.42, 1.967, z - .01], '#c98f7e', 22), rollo(.156, .156, .035, LISO(), [1.42, 2.045, z - .01], '#b87a6a', 22), aro(.151, .005, TELA(), [1.42, 1.985, z - .01], '#efe2c6', 22, 4)); g.children.at(-1).rotation.x = PI / 2;
  g.add(torno([[.05, 0], [.056, .01], [.075, .1], [.082, .104], [.082, .125], [.07, .126], [.066, .1]], LISO(), [2.12, 1.892, z], '#a9613d', 16)); for (let i = 0; i < 15; i++) { const a = r() * 6.3, o = hoja(r.entre(.07, .1), .034, LISO(), r.uno(['#5d8246', '#4c7040', '#7a9a55']), '#b6c98a', .5, 3); o.position.set(2.12 + Math.cos(a) * .035, 2.0 + r() * .06, z + Math.sin(a) * .035); o.rotation.set(-r.entre(.1, .9), a, 0, 'YXZ'); g.add(o); }
  for (const [dx, dz, l] of [[.235, .02, .74], [.27, .08, .46], [.225, .12, .96]]) { const pts = [[2.14, 2.01, z], [2.22, 2.03, z + dz * .5], [2.12 + dx, 1.92, z + dz], [2.12 + dx + .015, 1.9 - l * .5, z + dz + .01], [2.12 + dx - .005, 1.9 - l, z + dz]], cur = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p))); g.add(cana(pts, .003, LISO(), '#6d8a4a', 12, 4)); for (let t = .3; t < 1; t += .055 / l) { const p = cur.getPointAt(Math.min(1, t)), o = hoja(r.entre(.055, .085), .03, LISO(), r.uno(['#5d8246', '#4c7040', '#7a9a55']), '#b6c98a', .3, 3); o.position.copy(p); o.rotation.set(r.entre(.4, .9), r.entre(-1.1, 1.1), 0, 'YXZ'); g.add(o); } }
  return g;
}
function arrimo() {
  const g = new T.Group(), M = MADERA(), x = 2.385, z = .2; g.add(cubierta(.6, .98, .05, .028, M, [x, .78, z], NOGAL), tabla(.02, .11, .84, M, [x - .24, .7, z], NOGAL), tabla(.48, .11, .02, M, [x, .7, z + .41], NOGAL), tabla(.48, .11, .02, M, [x, .7, z - .41], NOGAL), palo(.014, .075, .4, M, [x - .254, .7, z], MIEL, .005), pelota(.013, LOZA(), [x - .27, .7, z], '#a88f5a', 8), palo(.44, .02, .82, M, [x, .2, z], NOGAL));
  for (const a of [-.23, .23]) for (const b of [-.4, .4]) g.add(pata(x + a, z + b, .755)); g.add(tapete(2.35, .78, .2, .2, '#c9b893', .1));
  const c = cesto(.12, .16, .17, [x - .02, .21, z + .15]); g.add(c); const r = azar(7); [['#b5402c', -.05, .05], ['#e8b94a', .06, .02], ['#5f8f93', .0, -.06]].forEach(([h, a, b]) => g.add(pelota(.062, TELA(), [x - .02 + a, .4 + r() * .02, z + .15 + b], h, 12))); g.add(tabla(.22, .03, .16, LISO(), [x - .03, .226, z - .22], '#3f6470'), girar(tabla(.2, .026, .15, LISO(), [x - .03, .254, z - .22], '#b98a45'), 0, .2)); return g;
}
function mecedora() {
  const g = new T.Group(), M = MADERA(), W = .245, h = '#7a4a2c', v = (pts, r, seg = 8, rad = 6) => g.add(vetear(cana(pts, r, M, h, seg, rad)));
  for (const s of [-1, 1]) { const x = s * W; v([[x, .085, -.46], [x, .02, -.22], [x, .013, .02], [x, .035, .26], [x, .085, .4]], .015, 14); v([[x, .02, .17], [x, .24, .19], [x * 1.02, .43, .2], [x * 1.08, .62, .19]], .014); v([[x * .94, .02, -.2], [x * .93, .4, -.2], [x * .92, .66, -.265], [x * .9, .93, -.37]], .015, 10); v([[x * .95, .63, -.25], [x * 1.05, .645, -.05], [x * 1.1, .635, .2], [x * 1.1, .615, .25]], .017, 8); v([[x, .22, .185], [x * .93, .22, -.2]], .009, 2); }
  for (const [y, z] of [[.17, .18], [.29, .19], [.2, -.2]]) v([[-W, y, z], [W, y, z]], .009, 2); for (const [y, z] of [[.46, -.205], [.9, -.36]]) g.add(girar(palo(W * 1.85, y > .6 ? .09 : .03, .018, M, [0, y, z], h), -.32)); for (let i = -2; i < 3; i++) v([[i * .078, .47, -.21], [i * .079, .68, -.265], [i * .08, .88, -.35]], .007, 4, 5);
  g.add(blando(.5, .035, .43, MIMBRE(), [0, .425, -.005], '#d3a566', { r: .016, infla: [0, -.008, 0] }), blando(.42, .06, .37, LAMINA(), [0, .468, -.0], '#ead9bf', { r: .028, infla: [0, .012, 0] })); const co = g.children.at(-1), u = co.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, ...enGenero(u.getX(i) * 1.05 + .5, u.getY(i) * 1.05 + .5));
  // El chal de siempre, en el respaldo
  g.add(tono(listo(tejer(12, 9, (i, j) => { const t = j / 9, a = i / 12 - .5, q = t < .3 ? [-.4 + t * .1, .74 + t * .75] : [-.36 + (t - .3) * .32, .972 - (t - .3) * .52]; return [a * (.42 + Math.abs(t - .3) * .1), q[1] + Math.cos(a * 5) * .012, q[0] + .016 + Math.sin(a * 22) * .007 * (.4 + t), i / 3, t * 2]; }), TELA()), '#8a3b4a', (x, y, z) => [1, y < .64 && z > -.3 ? .75 : 0], '#e3c98f'));
  g.position.set(-2.12, 0, -.5); g.rotation.y = .82; return g;
}
function gomero() {
  const g = new T.Group(), L = LISO(), r = azar(52), x = -2.39, z = -1.74; g.add(torno([[.1, 0], [.115, .012], [.155, .24], [.17, .25], [.172, .3], [.152, .302], [.146, .26]], L, [x, .012, z], '#a9613d', 18), rollo(.15, .13, .02, L, [x, .01, z], '#8a4c30', 18), rollo(.146, .146, .01, L, [x, .27, z], '#3a2417', 14));
  for (const [dx, dz, alto, n] of [[.05, .08, 1.45, 17], [-.1, .03, 1.1, 13], [.1, -.05, .85, 11]]) { const pts = [[x + dx * .3, .25, z + dz * .3], [x + dx * .8, .3 + alto * .3, z + dz], [x + dx, .25 + alto * .7, z + dz * 1.1], [x + dx * 1.3, .25 + alto, z + dz]], cur = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p))); g.add(cana(pts, .008, L, '#6b5a35', 8, 5));
    for (let i = 0; i < n; i++) { const t = .22 + .78 * i / (n - 1), p = cur.getPointAt(t), a = i * 2.4 + dx * 20, l = r.entre(.2, .29) * (1.1 - t * .25), o = hoja(l, l * .3, L, r.uno(['#3f6338', '#4a7040', '#365a35', '#587c42']), '#a9bd78', .3); let q = a; if (p.x + Math.sin(q) * l < -X + .03) q = Math.abs(Math.sin(q)) > .2 ? -q : 0; if (p.z + Math.cos(q) * l < -Z + .03) q = PI - q; o.position.copy(p); o.rotation.set((i % 3 ? .35 : -.55) - t * .75 + r.entre(-.2, .3), q, 0, 'YXZ'); g.add(o); } }
  return g;
}
function lanas() {
  const g = new T.Group(), r = azar(61), en = [.36, 0, -1.72]; g.add(cesto(.17, .215, .24, [0, 0, 0])); [['#b5402c', -.08, .05, .085], ['#e8b94a', .07, .07, .078], ['#efe2c6', .03, -.07, .088], ['#5f8f93', -.09, -.08, .075], ['#8a3b4a', .1, -.03, .07]].forEach(([h, a, b, R]) => { const o = grupo(pelota(R, TELA(), [0, 0, 0], h, 10)); for (let k = 0; k < 3; k++) o.add(girar(aro(R * 1.0, .006, TELA(), [0, 0, 0], mezcla(h, '#ffffff', .18), 14, 3), r() * 3, r() * 3)); o.position.set(a, .27 + r() * .03, b); g.add(o); });
  for (const [a, b, q] of [[-.02, .02, .42], [.03, .0, -.3]]) g.add(girar(grupo(rollo(.0045, .0045, .36, LOZA(), [0, .1, 0], '#b9c4c4', 6), pelota(.011, LOZA(), [0, .285, 0], '#b5402c', 8)), .15, 0, q)), g.children.at(-1).position.set(a, .3, b); g.add(cana([[.1, .28, .1], [.2, .27, .16], [.22, .12, .2], [.2, .012, .24], [.05, .008, .34], [-.12, .008, .3]], .004, TELA(), '#b5402c', 18, 4)); g.position.set(...en); return g;
}
function alfombra() {
  const C = ['#e2d1a8', '#8a3b4a', '#e2d1a8', '#5f7a4e', '#d29a3c', '#e2d1a8', '#b5583f', '#3f6f78', '#e2d1a8', '#8a3b4a', '#d29a3c', '#5f7a4e', '#e2d1a8', '#8a3b4a'], t = lienzo(512, 512, (g, w) => { const r = azar(33), F = 34, h = w / F; g.fillStyle = '#4a3426'; g.fillRect(0, 0, w, w); for (let j = 0; j < F; j++) { const base = C[Math.min(C.length - 1, Math.floor(j / F * C.length))], n = Math.round(6 + j * .55); for (let i = 0; i < n; i++) { const x = (i + (j % 2) * .5) * w / n, y = w - (j + .5) * h; for (const dx of [0, -w]) for (const s of [-1, 1]) { g.fillStyle = mezcla(base, r() > .5 ? '#fff6e0' : '#2a1a12', r() * .2); g.save(); g.translate(x + dx + w / n * (.5 + s * .22), y); g.rotate(s * .5); g.beginPath(); g.ellipse(0, 0, w / n * .3, h * .6, 0, 0, 7); g.fill(); g.restore(); } } } });
  const m = new T.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 2.5, roughness: 1, vertexColors: true }), n = 60, k = 9; m.userData.sinSombra = true;
  return tono(listo(tejer(n, k, (i, j) => { const a = i / n * PI * 2, q = j / k, b = 1 + (q > .9 ? Math.sin(a * 13) * .008 + Math.sin(a * 5) * .008 : 0); return [Math.cos(a) * 1.22 * q * b, j === k ? 0 : .012 + Math.sin(a * 7 + q * 9) * .0014, -Math.sin(a) * .86 * q * b, i / n * 10, q * .995]; }, true), m, [-.29, 0, .6]), '#e8dfd2', (x, y, z) => 1 - .5 * Math.exp(-((x / .62) ** 4) - (((z - .05) / .4) ** 4)));
}
function perchero() {
  const g = new T.Group(), M = MADERA(); g.add(palo(.024, .085, .66, M, [.012, 0, 0], NOGAL)); for (const z of [-.24, 0, .24]) g.add(girar(rollo(.01, .013, .085, M, [.055, .008, z], MIEL, 8), 0, 0, -1.3), pelota(.017, M, [.096, .02, z], MIEL, 8));
  // Chupalla de paja con su cinta, y un chaleco tejido
  const s = girar(grupo(torno([[.001, .1], [.06, .102], [.085, .09], [.092, .04], [.095, .012], [.13, .006], [.19, .008], [.215, .014], [.215, .008], [.13, 0], [.09, .004]], LISO(), [0, 0, 0], '#dcb86c', 22, 1), rollo(.0965, .0985, .026, TELA(), [0, .026, 0], '#6d2a33', 22)), 0, 0, -PI / 2 + .16); tono(s.children[0], '#dcb86c', (x, y, z) => .86 + .14 * Math.sin(Math.hypot(x, z) * 420)); s.position.set(.034, -.1, .23); g.add(s);
  const ch = telon(.5, .66, TELA(), [.08, .0, -.13], '#4f7f88', { pliegues: 3.5, fondo: .026, semilla: 9, nx: 20, ny: 8, ancho: (v) => .2 + .8 * Math.sin(Math.min(1, v * 2.4) * PI / 2), pinta: (x, y) => [1, y < -.56 ? 1 : 0] }); ch.rotation.y = PI / 2; g.add(ch); g.position.set(-X, 1.86, -1.2); return g;
}
function pantuflas() { const g = new T.Group(); for (const [x, z, a] of [[0, 0, .3], [.13, .03, .52]]) { const o = grupo(blando(.09, .022, .24, LISO(), [0, .012, 0], '#6b4630', { r: .01, tosco: true, f: (v, a, b, c) => { v.x *= 1 - .22 * Math.max(0, -c); } }), blando(.098, .062, .14, TELA(), [0, .045, .052], '#a8483a', { r: .03, tosco: true, f: (v, a, b, c) => { v.y -= .012 * (c + 1); } }), blando(.07, .02, .03, TELA(), [0, .076, -.012], '#efe2c6', { r: .009, tosco: true })); o.position.set(x, 0, z); o.rotation.y = a; g.add(o); } g.position.set(-1.45, 0, -.72); return g; }
function lampara() {
  const g = new T.Group(), y = 2.13, luz = mat.luz('#ffc07a', { dia: .5, noche: 6 }); luz.side = T.DoubleSide; luz.color.set('#e9cfa0'); luz.vertexColors = true; luz.userData.sinSombra = true;
  luz.emissiveMap = lienzo(64, 128, (c) => { const d = c.createLinearGradient(0, 0, 0, 96); d.addColorStop(0, '#5a4632'); d.addColorStop(.6, '#96794f'); d.addColorStop(1, '#7c6140'); c.fillStyle = d; c.fillRect(0, 0, 64, 96); for (let i = 0; i < 8; i++) { c.fillStyle = 'rgba(60,34,14,.4)'; c.fillRect(i * 8, 0, 2, 96); } c.fillStyle = '#ffffff'; c.fillRect(0, 96, 64, 32); });
  g.add(tono(listo(tejer(64, 4, (i, j) => { const a = i / 64 * PI * 2, t = j / 4, R = .225 - .125 * Math.pow(t, .8) + (i % 2 ? .004 : -.004); return [Math.cos(a) * R, y + t * .2, Math.sin(a) * R, i / 8, .26 + t * .73]; }), luz), '#ffffff'), tono(listo(new T.SphereGeometry(.034, 12, 8), luz, [0, y + .06, 0]), '#ffffff')); const u = g.children[1].geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, .5, .1);
  // Flecos, cordón trenzado y florón
  g.add(girar(aro(.225, .006, TELA(), [0, y, 0], '#8a3b4a', 40, 5), PI / 2), girar(aro(.101, .006, TELA(), [0, y + .2, 0], '#8a3b4a', 24, 5), PI / 2)); for (let i = 0; i < 56; i++) { const a = i / 56 * PI * 2; g.add(girar(tono(listo(new T.PlaneGeometry(.009, .042), TELA(), [Math.cos(a) * .226, y - .024, Math.sin(a) * .226]), '#c08a3a'), 0, PI / 2 - a)); }
  g.add(cana([[0, y + .19, 0], [.003, y + .3, .002], [0, H - .01, 0]], .006, LISO(), '#6b4a2c', 6, 5), rollo(.022, .03, .04, LOZA(), [0, y + .2, 0], '#a88f5a', 12), rollo(.035, .055, .026, LISO(), [0, H - .013, 0], '#d9c9a8', 16)); g.position.set(.55, 0, .35); return g;
}
// Lo que el tiempo le hizo al muro: pintura saltada y una grieta
export function saltaduras(hexViejo, hondo, sitios, semilla = 3) { const g = new T.Group(), r = azar(semilla); for (const [lado, s, y, R] of sitios) { const { p } = LADOS[lado]; for (const [k, h, o] of [[1.1, '#a8745f', .0012], [1, hexViejo, .002], [.5, hondo, .0028]]) { const pos = [...p(s, y - (k > 1 ? .002 : 0), o)], ix = [], n = 10; for (let i = 0; i < n; i++) { const a = i / n * PI * 2, q = R * k * r.entre(.55, 1.15); pos.push(...p(s + Math.cos(a) * q * 1.3, y + Math.sin(a) * q * .85, o)); ix.push(0, i + 1, (i + 1) % n + 1); } const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); q.setIndex(ix); q.computeVertexNormals(); g.add(tono(listo(q, LISO()), h)); } } return g; }

export function crearLiving() {
  const V = { x: .02, w: .8, y0: 1.06, y1: 1.98, marco: '#efe4cf' }, pared = muroPintado({ map: tMuro(), bumpMap: tMuro(), bumpScale: 1.6 }), g = new T.Group(), aire = telaAlAire({}, 2.12);
  g.add(habitacion({ semilla: 11, muro: '#e8bbaa', pared, rep: 1.35, zocalo: '#8f5553', cornisa: '#e6d6b8', piso: ['#a06a42', '#8f5b38', '#b07a4c', '#7f5032'], cielo: '#d8bb8e', viga: '#a5764a', ventana: V, rebote: .16, sombras: [[-1.1, -1.62, 1.9, .8, .6], [1.5, -1.95, 1.5, .3, .6], [2.38, .2, .5, .9, .45], [-2.39, -1.74, .25, .25, .55], [.36, -1.72, .3, .3, .55], [-2.12, -.5, .4, .4, .35]] }));
  const { paños, quieto } = cortinas(V, aire, '#efe3c8', { hex2: '#a8553f', pinta: (v) => [1, (v > .9 && v < .95) || v > .985 ? .85 : 0] });
  g.add(quieto, paños, sofa(), mesita(), estante(), arrimo(), mecedora(), gomero(), lanas(), alfombra(), perchero(), pantuflas(), lampara(), saltaduras('#c9b08a', '#a07a52', [['fondo', .9, 2.28, .03], ['fondo', 3.52, 1.25, .022], ['izq', 1.1, 1.2, .035], ['izq', 3.6, 2.3, .02], ['der', 1.35, 1.35, .03], ['der', 3.6, 1.2, .036], ['fondo', 5.2, 2.2, .024]]));
  return { g: unir(g) };
}
