// La casa de campo de Rosa, cerca de Chillán, 1962. Se abre como casa de muñecas: la tapa del techo gira en la cumbrera
// y cada mitad del frente (muro, corredor, pilares y maceteros) gira en su esquina. El corte pasa por la puerta de dos hojas
import { T, VIDA, azar, lienzo, mat, color, cilindro, torno, tubo, bola, extruir, suave } from '../base.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const { sin, cos, abs, max, min, PI, hypot, floor } = Math, mezcla = (a, b, k) => a + (b - a) * k;
// Como la de la base, con un solo corte en el canto: aquí hay cientos
const caja = (w, h, d, m, en, r = .012) => { const o = new T.Mesh(new RoundedBoxGeometry(w, h, d, 1, min(r, w / 2.01, h / 2.01, d / 2.01)), m); o.position.set(...en); return o; };
const guardado = {}, una = (k, f) => (guardado[k] ||= f());

/* ---------- Ruido ---------- */
const az2 = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function ruido(x, y) { const i = floor(x), j = floor(y), u = suave(0, 1, x - i), v = suave(0, 1, y - j); return mezcla(mezcla(az2(i, j), az2(i + 1, j), u), mezcla(az2(i, j + 1), az2(i + 1, j + 1), u), v); }
const nube = (x, y, n = 4) => { let s = 0, a = .5; for (let i = 0; i < n; i++) { s += ruido(x, y) * a; x = x * 2.03 + 11; y = y * 2.03 + 7; a *= .5; } return s / (1 - .5 ** n); };

// De noche el ojo se acostumbra: se levantan los tonos oscuros sin tocar las luces. `hojas`: la cara de atrás se ilumina igual que la de adelante.
// `canto`: un triángulo visto justo de canto da un valor inválido, que el desenfoque convierte en puntos blancos
function luna(m, { hojas = false, fuerza = 1, techo = false, canto = false } = {}) {
  const antes = m.onBeforeCompile; m.onBeforeCompile = (s, R) => { antes.call(m, s, R); s.uniforms.uN = VIDA.noche; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uN;').replace('#include <color_fragment>', `#include <color_fragment>
    { vec3 q = pow(diffuseColor.rgb, vec3(.66)) * 1.12; float l = dot(q, vec3(.3, .55, .15)); q = mix(vec3(l) * vec3(.8, .95, 1.28), q, .9); diffuseColor.rgb = mix(diffuseColor.rgb, q, uN * ${fuerza.toFixed(2)}); }`);
    if (canto) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = clamp(gl_FragColor.rgb, vec3(0.), vec3(4.));');
    if (techo) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight *= mix(.24, 1., smoothstep(-.3, .2, inverseTransformDirection(normal, viewMatrix).y));\n#include <opaque_fragment>');
    if (hojas) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', T.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); };
  const k = antes.toString().length + '|' + hojas + fuerza + techo + canto; m.customProgramCacheKey = () => 'luna' + k; return m;
}

/* ---------- Pintura por familias: todo lo quieto queda en pocas mallas, con el color en los vértices ---------- */
const P = (fam, hex) => una(`p${fam}${hex}`, () => { const m = new T.MeshBasicMaterial({ color: hex }); m.userData.fam = fam; return m; });
const madera = (hex) => P('madera', hex), mate = (hex) => P('mate', hex);
const FACHADA = { ancho: 6.8, alto: 3.4 };
function fundir(g, mats, eje = [0, 0, 0], semilla = 5) {
  g.updateMatrixWorld(true); const r = azar(semilla), por = new Map(), c = new T.Color(), v = new T.Vector3();
  g.traverse((o) => {
    if (!o.isMesh) return; const fam = o.material.userData.fam, q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const a of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(a)) q.deleteAttribute(a);
    const n = q.attributes.position.count, p = q.attributes.position, col = new Float32Array(n * 3), uv = q.attributes.uv || new T.BufferAttribute(new Float32Array(n * 2), 2);
    if (fam === 'madera') { q.computeBoundingBox(); const S = o.scale.toArray(), t = q.boundingBox.getSize(v).toArray().map((x, i) => x * S[i]), L = t.indexOf(max(...t)), a = (L + 1) % 3, b = (L + 2) % 3, u0 = r(), v0 = r(), e = p.array; for (let i = 0; i < n; i++) uv.setXY(i, e[i * 3 + L] * S[L] * .55 + u0, (e[i * 3 + a] * S[a] + e[i * 3 + b] * S[b]) * 1.1 + v0); }
    q.applyMatrix4(o.matrixWorld);
    if (fam === 'fachada') { const N = q.attributes.normal; for (let i = 0; i < n; i++) uv.setXY(i, (abs(N.getX(i)) > .7 ? p.getZ(i) + 1.3 : p.getX(i)) / FACHADA.ancho + .5, max(.004, p.getY(i) / FACHADA.alto)); }
    q.setAttribute('uv', uv); const claro = 1 + (r() - .5) * (o.userData.var ?? .16); c.copy(o.material.color).multiplyScalar(fam === 'fachada' ? 1 : claro);
    for (let i = 0; i < n; i++) { const k = o.userData.tono ? o.userData.tono(p.getX(i), p.getY(i), p.getZ(i)) : 1; col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k; }
    q.setAttribute('color', new T.BufferAttribute(col, 3)); q.translate(-eje[0], -eje[1], -eje[2]); q.morphAttributes = {};
    if (!por.has(fam)) por.set(fam, []); por.get(fam).push(q);
  });
  const sale = new T.Group(); for (const [fam, gs] of por) { const m = new T.Mesh(mergeGeometries(gs), mats[fam]), luz = fam.startsWith('luz'), derrame = fam.startsWith('derrame'); m.castShadow = !luz && !derrame; m.receiveShadow = !derrame; if (derrame) m.renderOrder = 3; sale.add(m); }
  return sale;
}
const libre = (geo, m, en = [0, 0, 0], gira = [0, 0, 0], s = 1) => { const o = new T.Mesh(geo, m); o.position.set(...en); o.rotation.set(...gira); Array.isArray(s) ? o.scale.set(...s) : o.scale.setScalar(s); return o; };
const G = { cubo: new T.BoxGeometry(1, 1, 1), oct: new T.OctahedronGeometry(1), ico: new T.IcosahedronGeometry(1, 1), palo: new T.CylinderGeometry(.5, .5, 1, 9), disco: new T.CircleGeometry(1, 9), hojita: new T.CircleGeometry(1, 6), cuadro: new T.PlaneGeometry(1, 1), cono: new T.ConeGeometry(1, 1, 7) };
const cubo = (w, h, d, m, en, gira) => libre(G.cubo, m, en, gira, [w, h, d]);
// Palo entre dos puntos, redondo o escuadrado
function palo(a, b, r, m, cuadrado = false) { const A = new T.Vector3(...a), B = new T.Vector3(...b), o = new T.Mesh(cuadrado ? G.cubo : G.palo, m), l = A.distanceTo(B); o.position.copy(A).add(B).multiplyScalar(.5); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), B.sub(A).normalize()); o.scale.set(r * 2, l, r * 2); return o; }

/* ---------- Lienzos ---------- */
function mancha(g, x, y, R, r, fill, clip) { g.beginPath(); const n = 26, f = r() * 9; for (let i = 0; i <= n; i++) { const a = i / n * PI * 2, k = R * (.35 + 1.05 * nube(cos(a) * 2.2 + f, sin(a) * 2.2 + f, 3)); g.lineTo(x + cos(a) * k * 1.4, y + sin(a) * k); } g.closePath(); if (clip) g.clip(); g.fillStyle = fill; g.fill(); }
// Muro pintado a mano: cal, celeste, zócalo de mano alzada, descascarado que deja ver el adobe
const lienzoMuro = (cel, zoc) => una('muro' + cel + zoc, () => lienzo(2048, 1024, (g, w, h) => {
  const r = azar(1962), m = w / FACHADA.ancho, Y = (y) => h - y * m; g.fillStyle = cel; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 1500; i++) { const x = r() * w, y = r() * h, l = r.entre(40, 190), cl = r() > .5; g.save(); g.translate(x, y); g.rotate(r.entre(-.25, .25) + (r() > .6 ? PI / 2 : 0)); g.fillStyle = cl ? `rgba(240,248,244,${r.entre(.02, .1)})` : `rgba(40,90,112,${r.entre(.02, .09)})`; g.fillRect(-l / 2, 0, l, r.entre(4, 17)); g.restore(); }
  for (let i = 0; i < 30; i++) { const x = r() * w, y = r() * h * .8, R = r.entre(60, 190), d = g.createRadialGradient(x, y, 0, x, y, R); d.addColorStop(0, `rgba(${r() > .5 ? '232,226,206' : '70,92,88'},.17)`); d.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = d; g.fillRect(x - R, y - R, R * 2, R * 2); }
  // zócalo
  g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 16) g.lineTo(x, Y(.74 + (nube(x / 130, 3, 3) - .5) * .05)); g.lineTo(w, h); g.fillStyle = zoc; g.fill(); g.save(); g.clip();
  for (let i = 0; i < 520; i++) { const x = r() * w, y = Y(r() * .8), l = r.entre(30, 150); g.fillStyle = r() > .5 ? `rgba(150,190,205,${r.entre(.03, .13)})` : `rgba(12,32,56,${r.entre(.03, .15)})`; g.fillRect(x, y, l, r.entre(3, 11)); } g.restore();
  for (const x of [-1.95, 1.95]) for (let i = 0; i < 26; i++) { const X = (x + r.entre(-.5, .5)) * m + w / 2, l = r.entre(.1, .5) * m, d = g.createLinearGradient(0, Y(.95), 0, Y(.95) + l); d.addColorStop(0, 'rgba(70,62,48,.2)'); d.addColorStop(1, 'rgba(70,62,48,0)'); g.fillStyle = d; g.fillRect(X, Y(.95), r.entre(2, 7), l); }
  // descascarado: cal en el borde, adobe adentro
  const donde = [[-3.1, .3, .17], [-1.12, .16, .12], [2.8, .2, .16], [3.05, 1.72, .1], [1.2, 2.5, .06], [-2.5, .1, .1], [.1, .24, .14]];
  for (const [x, y, R] of donde) { const X = x * m + w / 2, s = floor(x * 100) + 900; mancha(g, X, Y(y), R * m * 1.13, azar(s + 1), 'rgba(222,220,204,.6)'); mancha(g, X, Y(y), R * m * 1.05, azar(s), 'rgba(214,206,184,.85)'); g.save(); mancha(g, X, Y(y), R * m, azar(s), '#a07a54', true);
    for (let j = 0; j < 9; j++) for (let i = -1; i < 4; i++) { const bw = .34 * m, bh = .105 * m, bx = X - R * m * 1.4 + i * bw + (j % 2) * bw / 2, by = Y(y) - R * m * 1.3 + j * bh; g.fillStyle = ['#a47d56', '#94704b', '#b08a63', '#8c6845'][floor(r() * 4)]; g.fillRect(bx, by, bw - 5, bh - 5); }
    for (let i = 0; i < 90; i++) { g.fillStyle = r() > .5 ? 'rgba(224,196,140,.5)' : 'rgba(70,46,26,.4)'; g.fillRect(X + r.entre(-1.4, 1.4) * R * m, Y(y) + r.entre(-1.2, 1.2) * R * m, r.entre(4, 14), 2); } g.restore(); }
  for (let i = 0; i < 16; i++) { g.strokeStyle = 'rgba(58,62,58,.4)'; g.lineWidth = r.entre(.8, 2); g.beginPath(); let x = r() * w, y = r() * h; for (let k = 0; k < 9; k++) { g.lineTo(x, y); x += r.entre(-16, 16); y += r.entre(6, 26); } g.stroke(); }
  // barro que salpica la lluvia
  const b = g.createLinearGradient(0, h, 0, Y(.36)); b.addColorStop(0, 'rgba(134,104,70,.85)'); b.addColorStop(.35, 'rgba(134,104,70,.32)'); b.addColorStop(1, 'rgba(134,104,70,0)'); g.fillStyle = b; g.fillRect(0, Y(.36), w, h);
  for (let i = 0; i < 1300; i++) { g.fillStyle = `rgba(120,92,62,${r.entre(.1, .5)})`; const s = r.entre(1, 4.5); g.fillRect(r() * w, Y(r() ** 2.4 * .5), s, s); }
}));
// Ventana con visillos: es el dibujo de noche encendida y también el de la ventana dormida
const lienzoVentana = () => una('ventana', () => lienzo(256, 300, (g, w, h) => {
  const r = azar(12), d = g.createRadialGradient(w * .5, h * .42, 8, w * .5, h * .45, h * .66); d.addColorStop(0, '#fff0c4'); d.addColorStop(.45, '#ffc877'); d.addColorStop(1, '#c86f2c'); g.fillStyle = d; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(96,44,16,.6)'; g.beginPath(); g.ellipse(w * .53, h * .99, 26, 26, 0, 0, 7); g.fill(); for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(w * .53 + r.entre(-34, 34), h * .84 + r.entre(-26, 12), 13, 9, r() * 3, 0, 7); g.fill(); }
  for (const l of [0, 1]) for (let i = 0; i < 15; i++) { const u = i / 15, x0 = l ? w - u * w * .5 : u * w * .5, x1 = l ? w - u * w * .24 : u * w * .24; g.strokeStyle = i % 2 ? 'rgba(255,238,206,.62)' : 'rgba(206,134,70,.55)'; g.lineWidth = 7; g.beginPath(); g.moveTo(x0, 0); g.bezierCurveTo(x0, h * .4, x1, h * .55, x1 + (l ? -1 : 1) * u * 12, h); g.stroke(); }
  for (let x = 0; x < w; x += 9) { g.fillStyle = x / 9 % 2 ? 'rgba(255,240,214,.8)' : 'rgba(214,150,86,.75)'; g.fillRect(x, 0, 9, 30 + sin(x * .35) * 4); } g.fillStyle = 'rgba(160,70,40,.5)'; g.fillRect(0, 24, w, 3);
}));
const lienzoHalo = () => una('halo', () => lienzo(128, 128, (g, w) => { const d = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); for (const [k, a] of [[0, 1], [.2, .72], [.45, .3], [.7, .09], [1, 0]]) d.addColorStop(k, `rgba(${255 * a | 0},${255 * a | 0},${255 * a | 0},1)`); g.fillStyle = d; g.fillRect(0, 0, w, w); }));

/* ---------- Terreno ---------- */
const CAMINO = [[0, 5], [-1.2, 8.5], [-4.2, 12.5], [-9.5, 16.5], [-17, 20], [-30, 23]], HUERTO = { x0: -15, x1: -8.6, z0: -6.5, z1: 5.5 };
function alCamino(x, z) { let d = 99; for (let i = 1; i < CAMINO.length; i++) { const [a, b] = CAMINO[i - 1], [c, e] = CAMINO[i], k = min(1, max(0, ((x - a) * (c - a) + (z - b) * (e - b)) / ((c - a) ** 2 + (e - b) ** 2))); d = min(d, hypot(x - a - (c - a) * k, z - b - (e - b) * k)); } return d; }
const patio = (x, z) => 1 - suave(.82, 1.1, hypot((x + .3) / 8.6, (z - 2.6) / 8.2) + (nube(x * .42, z * .42 + 50, 3) - .5) * .42);
const senda = (x, z) => 1 - suave(.8, 1.75, alCamino(x, z) + (nube(x * .6, z * .6, 2) - .5) * .7);
const enHuerto = (x, z) => suave(-.4, .3, min(x - HUERTO.x0, HUERTO.x1 - x, z - HUERTO.z0, HUERTO.z1 - z));
const SUELO = 72, cx = -3, cz = 3, SEA = -.15;
const lienzoSuelo = () => una('suelo', () => {
  const chico = document.createElement('canvas'), n = 512; chico.width = chico.height = n; const q = chico.getContext('2d'), I = q.createImageData(n, n), C = (h) => { const c = new T.Color(h); return [c.r, c.g, c.b].map((v) => 255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055)); };
  const pasto = C('#75794a'), pasto2 = C('#94905a'), tierra = C('#b59468'), tierra2 = C('#957550'), negra = C('#5d4530');
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i / n - .5) * SUELO + cx, z = (j / n - .5) * SUELO + cz, a = nube(x * .3, z * .3), b = nube(x * 1.3 + 40, z * 1.3), t = max(patio(x, z), senda(x, z) * .92), hu = enHuerto(x, z), borde = suave(.5, .4, max(abs(i / n - .5), abs(j / n - .5))), k = (j * n + i) * 4;
    for (let c = 0; c < 3; c++) { let v = mezcla(pasto[c], pasto2[c], suave(.3, .72, a) * borde); v = mezcla(v, mezcla(tierra2[c], tierra[c], suave(.25, .7, b * .5 + a * .5)), t); v = mezcla(v, negra[c] * (.85 + b * .35), hu); I.data[k + c] = v * mezcla(1, .88 + b * .24, borde); } I.data[k + 3] = 255; }
  q.putImageData(I, 0, 0);
  return lienzo(2048, 2048, (g, w) => {
    g.imageSmoothingQuality = 'high'; g.drawImage(chico, 0, 0, w, w); const m = w / SUELO, r = azar(33); g.setTransform(m, 0, 0, m, w / 2 - cx * m, w / 2 - cz * m);
    for (let i = 0; i < 900; i++) { const x = r.entre(-8, 8), z = r.entre(-4, 10.5); if (patio(x, z) < .8) continue; const R = r.entre(.5, 1.3), a = r.entre(-2.6, -.5); g.strokeStyle = r() > .5 ? `rgba(226,196,150,${r.entre(.08, .24)})` : `rgba(96,70,44,${r.entre(.06, .2)})`; g.lineWidth = r.entre(.025, .06); g.beginPath(); g.arc(x, z + R, R, a, a + r.entre(.6, 1.1)); g.stroke(); }   // escobazos
    for (let i = 0; i < 9000; i++) { const x = r.entre(-34, 28), z = r.entre(-28, 34), t = max(patio(x, z), senda(x, z)); if (t > .6) { g.fillStyle = r() > .5 ? 'rgba(214,190,154,.5)' : 'rgba(84,62,42,.42)'; const s = r.entre(.02, .06); g.fillRect(x, z, s, s); } else { g.strokeStyle = r() > .45 ? `rgba(168,164,98,${r.entre(.15, .5)})` : `rgba(62,72,38,${r.entre(.15, .5)})`; g.lineWidth = .035; g.beginPath(); g.moveTo(x, z); g.lineTo(x + r.entre(-.12, .12), z - r.entre(.1, .4)); g.stroke(); } }
    g.strokeStyle = 'rgba(84,62,40,.13)'; g.lineWidth = .2; g.lineJoin = 'round'; for (const s of [-.62, .62]) { g.beginPath(); CAMINO.slice(1).forEach(([x, z]) => g.lineTo(x + s * .7, z + s * .8)); g.stroke(); }   // huellas de carreta
    const d = g.createRadialGradient(0, 0, 2.4, 0, 0, 5.4); g.save(); g.scale(1.1, .9); d.addColorStop(0, 'rgba(58,40,24,.5)'); d.addColorStop(1, 'rgba(58,40,24,0)'); g.fillStyle = d; g.fillRect(-7, -6, 14, 12); g.restore();
  });
});
function terreno() {
  const radios = [0]; for (let i = 1; i < 12; i++) radios.push(i * 2.6); while (radios.at(-1) < 440) radios.push(radios.at(-1) * 1.16); const n = 84, pos = [], uv = [], col = [], idx = [], c = new T.Color();
  radios.forEach((R, i) => { for (let j = 0; j <= n; j++) { const a = j / n * PI * 2, x = cos(a) * R, z = sin(a) * R, y = SEA + (nube(x * .06 + 9, z * .06) - .42) * suave(17, 60, R) * 3.4; pos.push(x, y, z); uv.push((x - cx) / SUELO + .5, .5 - (z - cz) / SUELO); const k = suave(30, 60, R), f = ruido(x * .035 + 3, z * .05); c.set('#ffffff').lerp(new T.Color(f > .6 ? '#c9c07c' : f > .35 ? '#8fae72' : '#a98f66'), k * .8); col.push(c.r, c.g, c.b); if (i && j) { const A = (i - 1) * (n + 1) + j - 1, B = A + n + 1; idx.push(A, A + 1, B, B, A + 1, B + 1); } } });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const t = lienzoSuelo(); t.wrapS = t.wrapT = T.ClampToEdgeWrapping; const b = mat.muro('#ffffff').bumpMap.clone(); b.repeat.set(26, 26);
  const m = new T.Mesh(g, luna(new T.MeshStandardMaterial({ map: t, bumpMap: b, bumpScale: 2.2, vertexColors: true, roughness: 1 }), { fuerza: .7, canto: true })); m.receiveShadow = true; return m;
}

/* ---------- Precordillera y cordillera, con el volcán. La bruma de cada altura va en el alfa del color ---------- */
function cordillera() {
  const partes = [], monta = (r0, r1, alto, na, nr, f, tinte, volcan) => {
    const pos = [], col = [], idx = [], c = new T.Color(), nieve = new T.Color('#f4f7ff');
    for (let i = 0; i <= nr; i++) for (let j = 0; j <= na; j++) {
      const a = j / na * PI * 2, k = i / nr, R = mezcla(r0, r1, k), x = cos(a) * R, z = sin(a) * R, lomo = sin(min(1, k * 1.25) * PI / 2), atras = suave(.35, -.5, sin(a));
      let e = nube(x * f + 20, z * f + 5, 5), cresta = 1 - abs(2 * nube(x * f * 1.6 + 70, z * f * 1.6, 4) - 1); let y = alto * lomo * (e * .55 + cresta ** 2 * .75) * (.3 + .7 * atras);
      if (volcan) for (const [va, vr, vh, vw] of volcan) { const d = hypot(x - cos(va) * vr, z - sin(va) * vr) / vw; y = max(y, (vh * max(0, 1 - d) ** 1.7 * (.94 + cresta * .13) - max(0, .05 - d) * 90) * suave(0, .22, k)); }
      pos.push(x, y - 5, z); const h = y / (volcan ? 54 : alto), s = volcan ? suave(.4, .6, h + (cresta - .62) * .35 + (nube(a * 46, k * 2.4, 3) - .5) * 1.15) : 0;
      c.set(tinte[0]).lerp(new T.Color(tinte[1]), suave(.2, .8, e)).lerp(nieve, s); col.push(c.r, c.g, c.b, volcan ? mezcla(.3, .84, suave(.04, .36, h)) : mezcla(.36, .74, suave(0, .75, h)));
      if (i && j) { const A = (i - 1) * (na + 1) + j - 1, B = A + na + 1; idx.push(A, A + 1, B, B, A + 1, B + 1); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 4)); g.setIndex(idx); g.computeVertexNormals(); partes.push(g);
  };
  monta(215, 340, 44, 300, 17, .0125, ['#2c3350', '#4d4f66'], [[-1.83, 280, 57, 150], [-1.69, 292, 50, 105]]);
  monta(74, 128, 13, 150, 7, .034, ['#2f4336', '#5b6342']);
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: .6 });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', 'gl_FragColor.rgb = mix(fogColor, gl_FragColor.rgb, vColor.a);'); };
  return new T.Mesh(mergeGeometries(partes), m);
}

/* ---------- Hojas, pasto y viento ---------- */
function viento(m, fuerza, dePie) { m.onBeforeCompile = (s) => { s.uniforms.uT = VIDA.tiempo; s.uniforms.uV = { value: new T.Vector2(fuerza, dePie) }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT; uniform vec2 uV;').replace('#include <begin_vertex>', `#include <begin_vertex>
  #ifdef USE_INSTANCING
    vec3 wv = instanceMatrix[3].xyz;
  #else
    vec3 wv = position;
  #endif
  float ola = sin(uT * 1.1 + wv.x * .35 + wv.z * .22) * .6 + sin(uT * 2.7 + wv.x * 1.3 + wv.y) * .4; transformed.xz += vec2(ola, ola * .5) * uV.x * mix(1., max(0., position.y), uV.y);`); }; return m; }
const unir = (os) => mergeGeometries(os.map((o) => { o.updateMatrix(); const q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); q.applyMatrix4(o.matrix); return q; }));
const geoMata = () => una('mata', () => { const r = azar(4), hoja = new T.BufferGeometry(); hoja.setAttribute('position', new T.Float32BufferAttribute([0, -.5, 0, .3, 0, .06, 0, .5, 0, 0, -.5, 0, 0, .5, 0, -.3, 0, .06], 3)); hoja.computeVertexNormals();
  const g = unir(Array.from({ length: 8 }, () => { const v = new T.Vector3(r() - .5, r() - .5, r() - .5).normalize().multiplyScalar(r.entre(.35, .75)); return libre(hoja, null, v.toArray(), [r() * 6, r() * 6, r() * 6], r.entre(.7, 1.05)); })), p = g.attributes.position, n = g.attributes.normal, v = new T.Vector3(), w = new T.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); w.fromBufferAttribute(n, i); if (w.dot(v) < 0) w.negate(); w.lerp(v, .65).normalize(); n.setXYZ(i, w.x, w.y, w.z); } return g; });
const geoPasto = () => una('pasto', () => { const r = azar(8), p = [], n = []; for (let i = 0; i < 6; i++) { const a = r() * 6.28, d = r.entre(0, .1), x = cos(a) * d, z = sin(a) * d, h = r.entre(.55, 1), dx = cos(a) * r.entre(.1, .42), dz = sin(a) * r.entre(.1, .42), px = -sin(a) * .028, pz = cos(a) * .028, mx = x + dx * .35, mz = z + dz * .35, my = h * .6; p.push(x - px, 0, z - pz, x + px, 0, z + pz, mx + px * .8, my, mz + pz * .8, x - px, 0, z - pz, mx + px * .8, my, mz + pz * .8, mx - px * .8, my, mz - pz * .8, mx - px * .8, my, mz - pz * .8, mx + px * .8, my, mz + pz * .8, x + dx, h, z + dz); for (let k = 0; k < 9; k++) n.push(cos(a) * .3, .95, sin(a) * .3); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); return g; });
function sembrar(geo, m, copias) { const im = new T.InstancedMesh(geo, m, copias.length), o = new T.Object3D(), c = new T.Color(); copias.forEach((q, i) => { o.position.set(...q.p); o.rotation.set(...(q.r || [0, 0, 0])); Array.isArray(q.s) ? o.scale.set(...q.s) : o.scale.setScalar(q.s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.set(q.c).multiplyScalar(q.k ?? 1)); }); im.castShadow = im.receiveShadow = true; return im; }

/* ---------- Tejas ---------- */
const CUMBRE = 4.02, PEND = .464, QUIEBRE = 2.5, YQ = CUMBRE - PEND * QUIEBRE, PEND2 = .25, ALERO = 4.52;
const yTecho = (z) => z < QUIEBRE ? CUMBRE - PEND * abs(z) : YQ - PEND2 * (z - QUIEBRE);
const geoTeja = () => una('teja', () => { const p = [], n = 8, L = .43, g = .016, P2 = (k, z, R) => { const a = k / n * PI; return [cos(a) * R, sin(a) * R * .92, z]; }; for (let i = 0; i < n; i++) { const a = P2(i, L / 2, .107), b = P2(i + 1, L / 2, .107), c = P2(i, -L / 2, .088), d = P2(i + 1, -L / 2, .088), e = P2(i, L / 2, .107 - g), f = P2(i + 1, L / 2, .107 - g); p.push(...a, ...c, ...d, ...a, ...d, ...b, ...a, ...b, ...e, ...b, ...f, ...e); } const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(p, 3)); q.computeVertexNormals(); const N = q.attributes.normal, X = q.attributes.position; for (let i = 0; i < X.count; i++) if (floor(i / 6) % 2 === 0) { const v = new T.Vector3(X.getX(i), X.getY(i), 0).normalize(); N.setXYZ(i, v.x, v.y, 0); } return q; });
const GREDA = ['#b8683f', '#ab5a35', '#c47c50', '#974c2f', '#b97a55', '#c08a66', '#a4623f', '#9a7a50', '#7d4a36'];
// f(s) → { y, z, pend } sobre la caída; s crece hacia el alero
function tejas({ x0, x1, z0, z1, y, r, eje = [0, 0, 0] }) {
  const sale = [], paso = .205, lado = Math.sign(z1 - z0), cols = Math.round((x1 - x0) / paso), pts = []; let z = z1; while (lado * (z - z0) > .02) { const p = (y(z + .01) - y(z - .01)) / .02, a = Math.atan(p); pts.push([z, a]); z -= lado * .335 * cos(a); }
  for (let i = 0; i <= cols; i++) for (const canal of [1, 0]) { if (!canal && i === cols) continue; const x = x0 + (i + (canal ? 0 : .5)) * paso; pts.forEach(([zz, a]) => {
    const suelta = r() > .965 ? 3 : 1, hund = .05 * (.5 + .5 * cos(x * .87 + .5)) + .016 * sin(x * 2.3 + zz * 1.7), z2 = zz - lado * .17 * cos(a) + r.entre(-.014, .014) * suelta;
    sale.push({ p: [x + r.entre(-.008, .008) * suelta - eje[0], y(z2) + (canal ? .205 : .17) - hund + r.entre(-.004, .006) - eje[1], z2 - eje[2]], r: [(lado > 0 ? -a : -a) - lado * -.045 * 1, lado > 0 ? 0 : PI, 0], roll: (canal ? PI : 0) + r.entre(-.05, .05), yaw: r.entre(-.03, .03) * suelta, s: 1, c: r.uno(GREDA), k: r.entre(.78, 1.12) * (canal ? .72 : 1), a, lado });
  }); }
  return sale;
}
function mallaTejas(l) { const im = new T.InstancedMesh(geoTeja(), una('mteja', () => luna(new T.MeshStandardMaterial({ roughness: .84, side: T.DoubleSide }), { techo: true })), l.length), c = new T.Color(), M = new T.Matrix4(), q = new T.Quaternion(), e = new T.Vector3(1, 1, 1), X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1), t = new T.Quaternion();
  l.forEach((o, i) => { q.setFromAxisAngle(X, -o.a - o.lado * .035); q.multiply(t.setFromAxisAngle(Y, (o.lado > 0 ? 0 : PI) + o.yaw + (o.gira || 0))).multiply(t.setFromAxisAngle(Z, o.roll)); M.compose(new T.Vector3(...o.p), q, e); im.setMatrixAt(i, M); im.setColorAt(i, c.set(o.c).multiplyScalar(o.k)); }); im.castShadow = im.receiveShadow = true; return im; }

/* ---------- Cosas chicas ---------- */
function cardenal(g, [x, y, z], r, { alto = 1, tarro = null, flor = '#c8322b' } = {}) {
  const e = r.entre(.88, 1.1) * alto; let top;
  if (tarro) { const t = cilindro(.085, .08, .2, mate(tarro), [x, y + .1, z], 14); g.add(t, cilindro(.088, .088, .012, mate('#b9b2a6'), [x, y + .2, z], 14)); top = y + .19; }
  else { const o = libre(una('maceta', () => new T.LatheGeometry([[.075, 0], [.1, .06], [.12, .14], [.13, .205], [.147, .21], [.147, .25], [.12, .25], [.11, .2]].map((p) => new T.Vector2(...p)), 16)), mate(r.uno(['#b0623c', '#a45532', '#bd7449'])), [x, y, z]); o.scale.setScalar(e); o.userData.tono = (a, b) => .78 + .3 * suave(y, y + .22, b); g.add(o); top = y + .23 * e; g.add(libre(G.disco, mate('#3d2b1e'), [x, top - .005, z], [-PI / 2, 0, 0], .11 * e)); }
  const verdes = ['#5f8a45', '#4d7539', '#74994f', '#6b8c4d'];
  for (let i = 0; i < 38; i++) { const a = r() * 6.28, d = r() ** .6 * .2 * e, h = r.entre(.03, .3) * e * (1.15 - d * 2); g.add(libre(G.hojita, mate(r.uno(verdes)), [x + cos(a) * d, top + h, z + sin(a) * d], [-PI / 2 + r.entre(-.7, .7) + sin(a) * .5, r.entre(-.6, .6) + cos(a) * .5, r() * 6], r.entre(.035, .058) * e)); }
  for (let i = 0; i < 6; i++) { const a = r() * 6.28, d = r.entre(.02, .16) * e, h = r.entre(.24, .42) * e, X = x + cos(a) * d, Z = z + sin(a) * d; g.add(palo([x + cos(a) * d * .4, top, z + sin(a) * d * .4], [X, top + h, Z], .005, mate('#6b8c4d'))); for (let k = 0; k < 8; k++) g.add(libre(G.oct, mate(flor), [X + r.entre(-.032, .032), top + h + r.entre(-.018, .03), Z + r.entre(-.032, .032)], [r() * 3, r() * 3, 0], r.entre(.016, .025))); }
}
function lena(g, x0, x1, y0, z, filas, r, largo = .36) { const R = .058; for (let f = 0; f < filas; f++) { const n = floor((x1 - x0) / (R * 2.05)) - (f % 2) - floor(f / 5); for (let i = 0; i < n; i++) { const q = r.entre(.82, 1.08), x = x0 + R + (i + (f % 2) / 2) * R * 2.05, y = y0 + R + f * R * 1.78, l = largo * r.entre(.86, 1.05), dz = r.entre(-.02, .02); const t = libre(G.palo, madera(r.uno(['#6d5038', '#5b412d', '#7f6044'])), [x, y, z + dz], [PI / 2, r() * 3, 0], [R * 2 * q, l, R * 2 * q * r.entre(.85, 1)]); g.add(t, libre(G.disco, mate(r.uno(['#d2aa74', '#c4965f', '#dcba88'])), [x, y, z + dz + l / 2 + .001], [0, 0, r()], R * q * .86)); } } }

/* ---------- La casa ---------- */
const W = 3.3, ZF = 2.2, MAX_HOJA = 1.98, MAX_TAPA = 1.86;
function construir(casa, ficha) {
  const apaga = (h, c, k) => '#' + new T.Color(h).lerp(new T.Color(c), k).getHexString(), pared = apaga(color(casa.muro), '#d3e4dc', .14), zoc = apaga(color(ficha?.cocina?.zocalo || 'azul', 'azul'), '#5f7884', .2), verde = color(casa.puerta), crema = '#e6d9bb', gris = '#8b7a68', oscura = '#6a4a33';
  const pintura = (b) => luna(new T.MeshStandardMaterial({ vertexColors: true, ...b })), v0 = mat.madera('#ffffff'), rel = mat.muro('#ffffff').bumpMap.clone(); rel.repeat.set(4.4, 2.2);
  const mats = { fachada: luna(new T.MeshStandardMaterial({ map: lienzoMuro(pared, zoc), bumpMap: rel, bumpScale: 2.6, roughness: .95 }), { fuerza: .85 }), madera: pintura({ map: v0.map, bumpMap: v0.bumpMap, bumpScale: .7, roughness: .82 }), mate: pintura({ roughness: .86, side: T.DoubleSide }) };
  const F = P('fachada', '#ffffff');
  const ventana = () => { const m = mat.luz('#ffb25c', { dia: .22, noche: 1.9 }); m.map = m.emissiveMap = lienzoVentana(); m.color.set('#a9bdf2'); m.roughness = .12; m.envMapIntensity = 2.6; luna(m); m.side = T.DoubleSide; return m; };
  const derrame = (n) => { const m = mat.luz('#ff9440', { dia: 0, noche: n }); m.color.set('#000'); m.metalness = 1; m.roughness = 1; m.emissiveMap = lienzoHalo(); m.transparent = true; m.blending = T.AdditiveBlending; m.depthWrite = false; m.fog = false; m.side = T.DoubleSide; return m; };
  for (const [k, f] of [['Izq', ventana], ['Der', ventana], ['Alt', ventana]]) mats['luz' + k] = f(); mats.derrameIzq = derrame(.5); mats.derrameDer = derrame(.5); mats.derramePatioIzq = derrame(.13); mats.derramePatioDer = derrame(.15);
  const casaG = new T.Group();

  /* Una mitad del frente. lado -1 izquierda, 1 derecha. Se arma en su lugar y se corre al eje de la esquina */
  function hoja(lado) {
    const g = new T.Group(), X = (x) => x * lado, r = azar(lado > 0 ? 71 : 37), nombre = lado > 0 ? 'Der' : 'Izq';
    const s = new T.Shape([[.57, 0], [W, 0], [W, 2.8], [0, 2.8], [0, 2.14], [.57, 2.14]].map(([x, y]) => new T.Vector2(X(x), y))), vx = 1.95, vw = .47, y0 = .98, y1 = 2.06, hueco = new T.Path([[vx - vw, y0], [vx + vw, y0], [vx + vw, y1], [vx - vw, y1]].map(([x, y]) => new T.Vector2(X(x), y))); s.holes.push(hueco);
    const muro = new T.Mesh(new T.ExtrudeGeometry(s, { depth: .24, bevelEnabled: true, bevelSize: .035, bevelOffset: -.035, bevelThickness: .035, bevelSegments: 3 }), F); muro.position.z = ZF + .035; g.add(muro);
    // puerta: jamba y medio dintel de una sola viga vieja
    g.add(caja(.1, 2.14, .3, madera(verde), [X(.56), 1.07, ZF + .17], .012), caja(.82, .15, .34, madera(oscura), [X(.41), 2.2, ZF + .17], .02));
    // ventana
    const zf = ZF + .2; for (const a of [-1, 1]) g.add(caja(.07, y1 - y0 + .1, .26, madera(verde), [X(vx) + a * vw, (y0 + y1) / 2, zf], .01), caja(.05, y1 - y0, .05, madera(crema), [X(vx) + a * (vw - .06), (y0 + y1) / 2, zf], .008));
    g.add(caja(vw * 2 + .14, .08, .26, madera(verde), [X(vx), y1 + .02, zf], .01), caja(vw * 2 + .3, .055, .36, madera(gris), [X(vx), y0 - .02, zf + .06], .014), caja(.042, y1 - y0, .05, madera(crema), [X(vx), (y0 + y1) / 2, zf], .006)); for (const k of [.03, .35, .67, .97]) g.add(caja(vw * 2 - .06, .036, .045, madera(crema), [X(vx), mezcla(y0, y1, k), zf], .006));
    g.add(libre(G.cuadro, P('luz' + nombre, '#fff'), [X(vx), (y0 + y1) / 2, zf - .03], [0, 0, 0], [vw * 2, y1 - y0, 1]));
    // postigos de tabla, abiertos contra el muro
    for (const a of [-1, 1]) { const p = new T.Group(), n = 3, an = .47; for (let i = 0; i < n; i++) p.add(caja(an / n - .006, 1.12 + r.entre(-.008, .008), .026, madera(verde), [a * (i + .5) * an / n, 0, 0], .006)); for (const y of [-.4, .4]) p.add(caja(an - .06, .075, .024, madera(verde), [a * an / 2, y, .024], .006)); p.add(palo([a * .06, -.36, .026], [a * (an - .06), .36, .026], .016, madera(verde), true)); p.position.set(X(vx) + a * (vw + .045), (y0 + y1) / 2 + r.entre(-.008, .008), ZF + .375); p.rotation.set(0, -a * r.entre(.09, .3), r.entre(-.008, .008)); g.add(p); }
    // corredor: ladrillos asentados a mano
    const z0 = ZF + .33, z1 = 4.36; g.add(cubo(3.46, .1, z1 - z0 - .03, mate('#9b8a74'), [X(1.75), -.064, (z0 + z1) / 2])); let f = 0;
    for (let z = z0 + .065; z < z1; z += .127, f++) for (let i = -1; i < 14; i++) { const x = .125 + i * .254 + (f % 2) * .127, a = max(.004, x - .122), b = min(3.49, x + .122); if (b - a < .05) continue; const gasto = suave(1.3, .2, x) * suave(4.4, 3, z); const l = cubo(b - a, .1, .121, mate(r.uno(['#a9603f', '#b56e4a', '#98533a', '#bb7d58', '#a56a4c', '#8c5140'])), [X((a + b) / 2), -.05 + r.entre(-.005, .003) - gasto * .004, z], [r.entre(-.012, .012), r.entre(-.012, .012), r.entre(-.01, .01)]); l.userData.var = .3; g.add(l); }
    // pilares, basas y viga
    for (const x of [lado > 0 ? .84 : 1.24, 3.18]) { const p = caja(.15, 2.06, .15, madera('#7d5a3e'), [X(x), 1.18, 4.08], .022); p.rotation.set(r.entre(-.006, .006), r.entre(-.09, .09), r.entre(-.007, .007)); p.userData.tono = (a, b) => .7 + .36 * suave(.1, .9, b); g.add(p, caja(.27, .17, .27, mate('#958c7e'), [X(x), .07, 4.08], .035)); const z = extruir([[-.36, .13], [.36, .13], [.33, .05], [.2, .04], [.1, 0], [-.1, 0], [-.2, .04], [-.33, .05]], .13, madera('#74533a'), [X(x), 2.2, 4.015], .008); g.add(z); }
    g.add(caja(3.52, .15, .15, madera('#6f4e36'), [X(1.76), 2.405 - .005, 4.08], .018));
    // luz que se derrama: en el muro y en el piso
    const D = P('derrame' + nombre, '#fff'), piso = (x, z, w, d) => g.add(libre(G.cuadro, D, [X(x), .014, z], [-PI / 2, 0, 0], [w, d, 1])), pared2 = (x, y, w, h, z = ZF + .44) => g.add(libre(G.cuadro, D, [X(x), y, z], [0, 0, 0], [w, h, 1]));
    piso(1.95, 3.5, 2.2, 2.6); piso(1.95, 3.3, 1.3, 1.5); pared2(1.95, 1.5, 2.5, 2.5); 
    if (lado > 0) {
      lena(g, 2.42, 3.24, .0, 2.79, 9, r); cardenal(g, [.86, 0, 2.78], r, { alto: 1.25 }); cardenal(g, [1.32, 0, 2.74], r, { alto: .95, flor: '#e0627a' }); cardenal(g, [1.72, y0 + .01, 2.55], r, { tarro: '#3f6f92', alto: .8 }); cardenal(g, [2.17, y0 + .01, 2.55], r, { tarro: '#b5402c', alto: .75, flor: '#e98a94' }); cardenal(g, [2.72, 0, 3.98], r, { alto: 1.2 }); cardenal(g, [1.2, 0, 4.12], r, { alto: 1.1, flor: '#d9412f' });
      pared2(.98, 1.86, 1.9, 1.9, ZF + .5); piso(.95, 3.2, 1.9, 1.6);
      // brazo de fierro del farol
      g.add(palo([.98, 2.2, ZF + .33], [.98, 2.2, ZF + .66], .011, mate('#2b2725')), palo([.98, 2.02, ZF + .33], [.98, 2.2, ZF + .55], .008, mate('#2b2725')));
      // escoba de ramas
      g.add(palo([2.32, .3, 2.86], [2.26, 1.42, 2.6], .013, madera('#b08a5c'))); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28; g.add(palo([2.32 + cos(a) * .01, .34, 2.86], [2.335 + cos(a) * .085, .01, 2.88 + sin(a) * .035], .006, madera('#8f7a4a'))); }
    } else {
      // banca con su manta doblada
      g.add(caja(1.42, .05, .34, madera('#86613f'), [-1.98, .45, 2.84], .012), caja(1.36, .07, .03, madera('#7a5638'), [-1.98, .37, 2.98], .008)); for (const x of [-2.55, -1.41]) for (const z of [2.72, 2.96]) { const p = palo([x + (x < -2 ? -.05 : .05), 0, z + (z > 2.8 ? .02 : -.02)], [x, .43, z], .027, madera('#7a5638'), true); g.add(p); }
      const manta = ['#b5402c', '#e3cfa4', '#8f3324', '#e3cfa4', '#3f6f92', '#b5402c']; manta.forEach((c, i) => g.add(caja(.07, .075, .3, mate(c), [-2.42 + i * .068, .512, 2.84], .016))); g.add(caja(.41, .035, .29, mate('#a33a28'), [-2.25, .49, 2.84], .016));
      cardenal(g, [-.88, 0, 2.76], r, { alto: 1.3, flor: '#d9412f' }); cardenal(g, [-2.95, 0, 2.78], r, { alto: 1.35 }); cardenal(g, [-1.68, y0 + .01, 2.55], r, { tarro: '#d9b04a', alto: .85 }); cardenal(g, [-2.2, y0 + .01, 2.55], r, { tarro: '#e6dcc4', alto: .8, flor: '#e0627a' }); cardenal(g, [-2.78, 0, 4.08], r, { alto: 1.15, flor: '#e98a94' }); cardenal(g, [-1.6, 0, 4.1], r, { alto: .95 });
      // chupalla colgada junto a la puerta
      const ch = torno([[0, .1], [.07, .1], [.088, .07], [.092, .015], [.13, 0], [.2, .012], [.205, .006], [.13, -.008]], mate('#d9b877'), [-1.02, 1.72, ZF + .35], 24); ch.rotation.set(PI / 2 - .12, 0, .1); g.add(ch); const ci = cilindro(.094, .096, .03, mate('#3a2a22'), [-1.02, 1.722, ZF + .38], 24); ci.rotation.set(PI / 2 - .12, 0, .1); g.add(ci);
    }
    const eje = new T.Group(); eje.position.set(X(W), 0, ZF); eje.add(...fundir(g, mats, [X(W), 0, ZF], 3 + lado).children); casaG.add(eje);
    // media puerta, con su bisagra en la jamba
    const pg = new T.Group(); pg.add(caja(.5, 2.06, .04, madera(verde), [-.255, 1.05, 0], .008)); for (const [y, h] of [[.42, .6], [1.1, .5], [1.72, .5]]) for (const z of [-.024, .024]) pg.add(caja(.33, h, .016, madera(verde), [-.255, y, z], .014)); for (const y of [.08, 2.02]) pg.add(caja(.5, .1, .052, madera(verde), [-.255, y, 0], .008)); if (lado > 0) pg.add(bola(.024, mate('#b08d4c'), [-.46, 1.02, .05], 10), caja(.035, .11, .01, mate('#5a4a34'), [-.46, 1.0, .026], .004)); if (lado < 0) pg.scale.x = -1;
    const cuerpo = new T.Group(); cuerpo.add(pg); const bis = new T.Group(); bis.add(...fundir(cuerpo, { ...mats, mate: mats.mate, madera: mats.madera }, [0, 0, 0], 9).children); bis.position.set(X(.51) - X(W), 0, .2); eje.add(bis); if (lado < 0) bis.traverse((o) => { if (o.isMesh) voltear(o.geometry); });
    return { eje, bis };
  }
  const izq = hoja(-1), der = hoja(1);

  /* Lo que no se mueve */
  const q = new T.Group(), r = azar(19);
  for (const a of [-1, 1]) q.add(caja(.34, 2.86, 4.95, F, [a * 3.13, 1.28, -.275], .045));
  { const s = new T.Shape([[-W, -.15], [W, -.15], [W, 2.68], [-W, 2.68]].map((p) => new T.Vector2(...p))); s.holes.push(new T.Path([[-.37, .98], [.63, .98], [.63, 2.01], [-.37, 2.01]].map((p) => new T.Vector2(...p)))); const m = new T.Mesh(new T.ExtrudeGeometry(s, { depth: .22, bevelEnabled: true, bevelSize: .03, bevelOffset: -.03, bevelThickness: .03, bevelSegments: 2 }), F); m.position.set(0, 0, -2.72); q.add(m); for (const x of [-.375, .635]) q.add(caja(.08, 1.1, .3, madera(verde), [x, 1.5, -2.63], .01)); for (const y of [.975, 2.02]) q.add(caja(1.2, .08, .34, madera(verde), [.13, y, -2.63], .01)); }
  // canto cortado: se ven los adobes, como en una maqueta
  for (const a of [-1, 1]) for (let i = 0; i < 24; i++) { const par = i % 2; for (const [x, w] of par ? [[2.89, .22], [3.13, .24]] : [[3.0, .5]]) { const b = caja(w, .108, .092, mate(r.uno(['#a47d56', '#94704b', '#ae8a62', '#8c6845'])), [a * (x + .01), .03 + i * .117 - .05, ZF - .05 + r.entre(-.003, .002)], .014); b.userData.var = .22; q.add(b); } }
  q.add(caja(6.6, .355, .094, madera('#a57e58'), [0, 2.763, ZF - .05], .016), cubo(5.9, .03, 4.2, madera('#a07a52'), [0, 2.79, -.08]));
  q.add(cubo(6.5, .15, .05, mate('#7b6850'), [0, -.095, ZF - .072])); for (let x = -3.25; x < 3.2;) { const w = r.entre(.2, .46), b = caja(w - .022, r.entre(.1, .125), .08, mate(r.uno(['#6d675d', '#625b52', '#7a7062', '#6b5f52'])), [x + w / 2, -.082, ZF - .049 + r.entre(-.004, .004)], .042); b.rotation.set(0, r.entre(-.05, .05), r.entre(-.05, .05)); q.add(b); x += w; }
  // tímpanos de tabla y tijerales
  for (const a of [-1, 1]) for (let z = -2.6; z < 2.2; z += .212) { const h = CUMBRE - PEND * abs(z) - 2.66 - (abs(z) > .1 ? .07 : .02); if (h > .05) q.add(caja(.03, h, .2, madera(r.uno(['#94795a', '#84694c', '#a08663', '#7a6248'])), [a * 3.2, 2.66 + h / 2, z], .006)); }
  for (const x of [-3.02, -1.85, -.62, .62, 1.85, 3.02]) { q.add(palo([x, CUMBRE - .06, 0], [x, yTecho(2.12) - .075, 2.12], .045, madera('#805c3e'), true), palo([x, CUMBRE - .06, 0], [x, CUMBRE - PEND * 3.15 - .06, -3.15], .045, madera('#805c3e'), true)); if (abs(x) < 3) q.add(palo([x, 2.86, -2.2], [x, 2.86, 2.1], .05, madera('#74523a'), true), palo([x, 2.86, 0], [x, CUMBRE - .1, 0], .04, madera('#74523a'), true)); }
  q.add(caja(7.2, .13, .09, madera('#6a4a33'), [0, CUMBRE - .1, 0], .012));
  // lo que se guarda en el entretecho
  q.add(caja(.85, .42, .5, madera('#7f5134'), [1.2, 3.03, 1.25], .02), caja(.88, .1, .53, madera('#8a5a3a'), [1.2, 3.28, 1.25], .035), caja(.05, .5, .53, mate('#3a322c'), [.95, 3.05, 1.25], .01), caja(.05, .5, .53, mate('#3a322c'), [1.45, 3.05, 1.25], .01)); for (const [x, z, e] of [[-1.35, 1.2, 1], [-1.0, .85, .86]]) { const s = torno([[.02, 0], [.2, .02], [.23, .2], [.19, .4], [.07, .47], [.1, .54]], mate('#c7ab7c'), [x, 2.81, z], 14); s.scale.setScalar(e); q.add(s); }
  for (let i = 0; i < 9; i++) { const x = -.3 + i * .085, y = 3.5 - r.entre(0, .12); q.add(libre(G.cono, mate(r.uno(['#e2b045', '#d79a35', '#ecc665'])), [x, y, .62], [PI, 0, 0], [.03, .2, .03]), libre(G.cono, mate('#d8c591'), [x, y + .12, .62], [0, 0, 0], [.028, .12, .028])); } q.add(palo([-.45, 3.68, .62], [.55, 3.66, .62], .008, mate('#8f7a52')));
  // caída de atrás
  { for (let i = 0; i < 24; i++) q.add(cubo(.301, .026, hypot(3.3, 3.3 * PEND), madera(r.uno(['#b08d66', '#a17d57', '#bb9a72', '#967352'])), [-3.5 + i * .3042, CUMBRE - PEND * 1.65, -1.65], [-Math.atan(PEND), 0, 0])); }
  // cañón de la cocina a leña
  { const y0 = yTecho(1.6); q.add(cilindro(.075, .075, 1.55, mate('#5f5b57'), [-1.75, y0 + .62, -1.6], 16), cilindro(.082, .082, .05, mate('#48443f'), [-1.75, y0 + .75, -1.6], 16), cilindro(.13, .17, .06, mate('#726a60'), [-1.75, y0 + .1, -1.6], 16), libre(G.cono, mate('#55504a'), [-1.75, y0 + 1.56, -1.6], [0, .3, 0], [.17, .13, .17])); for (let i = 0; i < 3; i++) { const a = i * 2.09; q.add(palo([-1.75 + cos(a) * .07, y0 + 1.36, -1.6 + sin(a) * .07], [-1.75 + cos(a) * .1, y0 + 1.52, -1.6 + sin(a) * .1], .006, mate('#48443f'))); } }

  /* Media agua: el cuarto de las herramientas */
  const mx0 = -5.25, mx1 = -3.3, mz0 = -2.3, mz1 = .35, yMa = (x) => 2.02 + (x - mx0) * .3;
  for (let x = mx0 + .09; x < mx1; x += .182) { const h = yMa(x) - .02; if (x > -4.75 && x < -4.0) { q.add(caja(.17, h - 1.85, .035, madera('#8b6f52'), [x, 1.85 + (h - 1.85) / 2, mz1], .006)); continue; } q.add(caja(.174, h + .12, .035, madera(r.uno(['#8b6f52', '#7c6147', '#9a7d5c', '#6f573f'])), [x + r.entre(-.004, .004), h / 2 - .06, mz1 + r.entre(-.006, .006)], .006)); }
  for (let z = mz0 + .09; z < mz1; z += .182) q.add(caja(.035, 2.08 + .1, .174, madera(r.uno(['#8b6f52', '#7c6147', '#9a7d5c', '#6f573f'])), [mx0, .95, z], .006));
  for (let x = mx0 + .13; x < mx1; x += .26) q.add(caja(.25, yMa(x) + .1, .035, madera(r.uno(['#8b6f52', '#7c6147', '#9a7d5c', '#6f573f'])), [x, yMa(x) / 2 - .07, mz0], .006));
  for (let i = 0; i < 4; i++) q.add(caja(.184, 1.94, .03, madera(r.uno(['#6d7f74', '#64766c', '#76887a'])), [-4.66 + i * .19, .84, mz1 + .012], .006)); for (const y of [.3, 1.45]) q.add(caja(.72, .1, .03, madera('#5d6f65'), [-4.375, y, mz1 + .04], .006)); q.add(caja(.09, .035, .03, mate('#3a332d'), [-4.1, .95, mz1 + .05], .006));
  for (const x of [mx0, mx1 - .06]) q.add(caja(.1, yMa(x) + .1, .1, madera('#6d5038'), [x, yMa(x) / 2 - .07, mz1 + .02], .015)); { const l = hypot(2.35, 2.35 * .3); for (const z of [mz0, -1, mz1 + .1]) q.add(palo([mx0 - .3, yMa(mx0 - .3) + .02, z], [mx1, yMa(mx1) + .02, z], .04, madera('#6a4c36'), true)); q.add(cubo(l, .03, 3.05, madera('#86694b'), [(mx0 - .3 + mx1) / 2, yMa((mx0 - .3 + mx1) / 2) + .075, -.92], [0, 0, Math.atan(.3)])); }
  // herramientas apoyadas
  q.add(palo([-3.72, -.12, .56], [-3.62, 1.36, .4], .016, madera('#a5835a')), caja(.19, .25, .02, mate('#67625c'), [-3.725, .0, .565], .008), palo([-3.5, -.12, .6], [-3.48, 1.5, .4], .015, madera('#94734d')), caja(.34, .03, .03, mate('#5c5750'), [-3.5, -.06, .6], .006)); for (let i = 0; i < 8; i++) q.add(palo([-3.65 + i * .043, -.06, .6], [-3.65 + i * .043, -.13, .62], .005, mate('#5c5750')));
  // rueda de carreta apoyada en la esquina
  { const R = .52, c = [-5.42, R - .15, -.5], a = .12; const w = new T.Group(); w.add(libre(new T.TorusGeometry(R, .035, 7, 32), madera('#6b4d36')), libre(G.palo, madera('#5b412d'), [0, 0, 0], [PI / 2, 0, 0], [.15, .16, .15])); for (let i = 0; i < 10; i++) { const t = i / 10 * 6.28; w.add(palo([cos(t) * .06, sin(t) * .06, 0], [cos(t) * R, sin(t) * R, 0], .017, madera('#765540'))); } w.position.set(...c); w.rotation.set(0, PI / 2, 0); w.rotateX(-a); q.add(w); }

  /* Tapa del techo */
  const tg = new T.Group(), et = [0, CUMBRE, .02]; const tabla = (za, zb, x0, x1, c) => { const ya = yTecho(za), yb = yTecho(zb), l = hypot(zb - za, yb - ya); return cubo(x1 - x0, .026, l, madera(c), [(x0 + x1) / 2, (ya + yb) / 2, (za + zb) / 2], [Math.atan2(ya - yb, zb - za), 0, 0]); };
  for (let i = 0; i < 24; i++) { const x0 = -3.65 + i * .3042, c = r.uno(['#b08d66', '#a17d57', '#bb9a72', '#967352']); tg.add(tabla(.02, QUIEBRE, x0 + .003, x0 + .301, c), tabla(QUIEBRE, ALERO - .06, x0 + .003, x0 + .301, c)); }
  for (let x = -3.5; x < 3.6; x += .5) tg.add(palo([x, yTecho(QUIEBRE + .06) - .035, QUIEBRE + .06], [x, yTecho(ALERO - .02) - .035, ALERO - .02], .034, madera('#6f4f37'), true)); for (const z of [.6, 1.5, 2.36]) tg.add(caja(7.1, .05, .06, madera('#75543a'), [0, yTecho(z) - .02, z], .01));
  const tapa = new T.Group(); tapa.position.set(...et); tapa.add(...fundir(tg, mats, et, 23).children); const rt = azar(88); tapa.add(mallaTejas(tejas({ x0: -3.68, x1: 3.68, z0: .06, z1: ALERO + .05, y: yTecho, r: rt, eje: et }))); casaG.add(tapa);
  const fijas = tejas({ x0: -3.68, x1: 3.68, z0: -.06, z1: -3.4, y: (z) => CUMBRE - PEND * abs(z), r: rt }), ma = tejas({ x0: mz0 - .26, x1: mz1 + .46, z0: 0, z1: 2.36, y: (z) => yMa(mx1 - z) + .03, r: rt });
  for (let i = 0; i < 19; i++) fijas.push({ p: [-3.6 + i * .4, CUMBRE + .19 - .04 * (.5 + .5 * cos((-3.6 + i * .4) * .87 + .5)), 0], a: 0, lado: 1, gira: PI / 2, roll: rt.entre(-.05, .05), yaw: rt.entre(-.03, .03), c: rt.uno(GREDA), k: rt.entre(.8, 1.1) });
  casaG.add(mallaTejas(fijas)); const mam = mallaTejas(ma), giro = new T.Matrix4().makeRotationY(-PI / 2).setPosition(mx1, 0, 0), M = new T.Matrix4(); for (let i = 0; i < ma.length; i++) { mam.getMatrixAt(i, M); mam.setMatrixAt(i, M.premultiply(giro)); } casaG.add(mam);
  return { casaG, q, mats, izq, der, tapa };
}
function voltear(g) { for (const n of ['position', 'normal', 'uv', 'color']) { const a = g.attributes[n]; if (!a) continue; const s = a.itemSize, e = a.array; for (let i = 0; i < a.count; i += 3) for (let k = 0; k < s; k++) { const t = e[(i + 1) * s + k]; e[(i + 1) * s + k] = e[(i + 2) * s + k]; e[(i + 2) * s + k] = t; } } }

/* ---------- Gallinas: dos mallas para todas, cuerpo y cabeza ---------- */
function gallinas() {
  const cuerpo = new T.Group(), cabeza = new T.Group(), blanco = mate('#ffffff'), pata = mate('#e0a23a'), roja = mate('#ff3a24');
  cuerpo.add(libre(G.ico, blanco, [0, .25, -.01], [.18, 0, 0], [.105, .115, .165]), libre(G.ico, blanco, [0, .27, .1], [0, 0, 0], [.085, .1, .085])); for (const a of [-1, 1]) cuerpo.add(libre(G.ico, mate('#d8d2c8'), [a * .095, .265, -.03], [.25, a * .12, 0], [.026, .072, .125]), palo([a * .042, .16, 0], [a * .045, .0, .01], .008, pata), palo([a * .045, .006, .0], [a * .055, .004, .06], .006, pata), palo([a * .045, .006, .0], [a * .02, .004, .05], .005, pata));
  for (let i = -2; i <= 2; i++) cuerpo.add(libre(G.ico, mate(i % 2 ? '#c4bdb2' : '#e2dcd2'), [i * .018, .37 - abs(i) * .012, -.19 - abs(i) * -.008], [-.75, i * .2, 0], [.014, .045, .105]));
  cabeza.add(libre(new T.CylinderGeometry(.034, .072, .15, 9), blanco, [0, .055, .035], [.42, 0, 0]), libre(G.ico, blanco, [0, .145, .075], [0, 0, 0], [.04, .042, .048]), libre(G.cono, pata, [0, .138, .134], [PI / 2, 0, 0], [.015, .042, .015])); for (const [y, z, s] of [[.19, .095, .015], [.198, .072, .019], [.19, .048, .016]]) cabeza.add(libre(G.ico, roja, [0, y, z], [0, 0, 0], [.007, s, s])); for (const a of [-1, 1]) cabeza.add(libre(G.ico, roja, [a * .013, .1, .112], [0, 0, 0], [.009, .02, .011]), libre(G.oct, mate('#1a1210'), [a * .036, .152, .09], [0, 0, 0], .008));
  const m = { mate: luna(new T.MeshStandardMaterial({ vertexColors: true, roughness: .9 }), { fuerza: .6 }) }, gc = fundir(cuerpo, m).children[0].geometry, gh = fundir(cabeza, m).children[0].geometry;
  const casa = [[-4.6, 7.3, .7, '#f0e8da'], [-3.5, 8.0, -1.9, '#b5672f'], [1.2, 7.7, 2.6, '#b5672f'], [3.4, 8.3, -2.4, '#8d4a26'], [4.4, 7.0, 1.1, '#f0e8da'], [3.3, 9.6, 1.7, '#5b4238']], n = casa.length, C = new T.InstancedMesh(gc, m.mate, n), H = new T.InstancedMesh(gh, m.mate, n), r = azar(6), o = new T.Object3D(), h = new T.Object3D(), M = new T.Matrix4(); C.castShadow = H.castShadow = C.receiveShadow = true; C.frustumCulled = H.frustumCulled = false;
  const G2 = casa.map(([x, z, a, c], i) => { C.setColorAt(i, new T.Color(c)); H.setColorAt(i, new T.Color(c).multiplyScalar(1.12)); return { x, z, a, hx: x, hz: z, ha: a, t: r() * 6, pica: r() > .4, k: 0, susto: 0, e: i === 3 ? 1.18 : r.entre(.94, 1.06) }; });
  return { mallas: [C, H], asustar() { for (const g of G2) if (g.susto <= 0) g.susto = 1.3 + r() * .7; }, tick(t, dt) { G2.forEach((g, i) => {
    g.t -= dt; if (g.t < 0) { const d = r(); g.pica = d < .62; g.anda = !g.pica && d < .85; g.t = g.pica ? r.entre(1.4, 3.4) : r.entre(.8, 1.8); if (g.anda) g.va = Math.atan2(g.hx + r.entre(-.8, .8) - g.x, g.hz + r.entre(-.6, .6) - g.z); }
    let v = 0, salto = 0; if (g.susto > 0) { g.susto -= dt; const lejos = Math.atan2(g.hx * 1.5 - g.x, g.hz + 1.4 - g.z); g.va = lejos; g.anda = true; g.pica = false; v = hypot(g.hx * 1.5 - g.x, g.hz + 1.4 - g.z) > .15 ? 1.9 : 0; salto = abs(sin(g.susto * 13)) * .07; g.t = .6; } else if (g.anda) v = .26;
    if (v) { let d = g.va - g.a; d = Math.atan2(sin(d), cos(d)); g.a += d * min(1, dt * 7); g.x += sin(g.a) * v * dt; g.z += cos(g.a) * v * dt; }
    const meta = g.pica ? .5 + .5 * Math.sign(sin(t * 5.2 + i * 1.9)) * abs(sin(t * 5.2 + i * 1.9)) ** .4 : 0; g.k += (meta - g.k) * min(1, dt * 14); const paso = v ? sin(t * (v > 1 ? 26 : 11) + i) : 0;
    o.position.set(g.x, SEA + salto + .005, g.z); o.rotation.set(g.k * .3, g.a, paso * .05, 'YXZ'); o.scale.setScalar(g.e); o.updateMatrix(); C.setMatrixAt(i, o.matrix);
    h.position.set(0, .29, .115 + paso * .012); h.rotation.set(g.k * 1.75, g.pica ? 0 : sin(t * .9 + i * 2) * .5, 0); h.updateMatrix(); H.setMatrixAt(i, M.multiplyMatrices(o.matrix, h.matrix)); }); C.instanceMatrix.needsUpdate = H.instanceMatrix.needsUpdate = true; } };
}

/* ---------- Humo y polvo: puntos blandos movidos en la tarjeta ---------- */
function humo() {
  const n = 46, g = new T.BufferGeometry(), a = new Float32Array(n * 3), r = azar(3); for (let i = 0; i < n; i++) a.set([i / n, r(), r()], i * 3); g.setAttribute('position', new T.BufferAttribute(a, 3)); g.boundingSphere = new T.Sphere(new T.Vector3(-1, 7, -1), 7);
  const u = { uT: VIDA.tiempo, vida: VIDA.vida, noche: VIDA.noche, alto: { value: 900 }, boca: { value: new T.Vector3(-1.75, yTecho(1.6) + 1.5, -1.6) } };
  const m = new T.Points(g, new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, vertexShader: `uniform float uT, vida, alto; uniform vec3 boca; varying float al, gi; void main(){ float k = fract(position.x + uT * .075); vec3 p = boca; p.y += k * 4.6; float d = k * k * 2.6 + k * .5; p.x += d + sin(k * 7. + uT * .5 + position.y * 2.) * .28 * k + (position.y - .5) * .5 * k; p.z -= d * .35 + (position.z - .5) * .5 * k;
    vec4 v = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = (.16 + k * 1.5) * projectionMatrix[1][1] * alto / -v.z * .5; al = smoothstep(0., .08, k) * pow(1. - k, 1.6) * (.1 + .9 * vida); gi = position.z * 6.28; }`,
  fragmentShader: 'varying float al, gi; uniform float noche; void main(){ vec2 q = gl_PointCoord - .5; float a = atan(q.y, q.x) + gi, d = length(q) * (1. + .16 * sin(a * 3.) + .09 * sin(a * 7. + 2.)); gl_FragColor = vec4(mix(vec3(.86, .85, .84), vec3(.2, .24, .38), noche), smoothstep(.5, .05, d) * al * .3); }' })); m.onBeforeRender = (R) => { u.alto.value = R.getRenderTarget()?.height || R.domElement.height; }; m.renderOrder = 4; return m;
}

/* ---------- Todo junto ---------- */
export function crearCampo(casa, ficha) {
  const g = new T.Group(), { casaG, q, mats, izq, der, tapa } = construir(casa, ficha), r = azar(1234);
  g.add(terreno(), cordillera());

  // Cerco de palos partidos
  const estacas = [], cerco = (pts) => { for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i - 1], [c, d] = pts[i], l = hypot(c - a, d - b), n = floor(l / .2); for (let k = 0; k < n; k++) { const u = k / n, h = r.entre(.92, 1.24); estacas.push({ p: [mezcla(a, c, u) + r.entre(-.03, .03), SEA + h / 2 - .06, mezcla(b, d, u) + r.entre(-.03, .03)], r: [r.entre(-.07, .07), r() * 3, r.entre(-.08, .08)], s: [r.entre(.07, .115), h, r.entre(.045, .075)], c: r.uno(['#8f7a62', '#7d6850', '#a08c72', '#6c5945', '#99866c']), k: r.entre(.8, 1.1) }); } for (const y of [.28, .74]) q.add(palo([a, y, b], [c, y + .02, d], .024, madera('#75604a'))); } };
  cerco([[-7.9, 6.6], [-7.7, 1], [-7.9, -5.5], [-3, -7.4], [4, -7.6], [9.6, -6.4]]); cerco([[-7.9, 6.6], [-10.5, 7.4], [-15.5, 7.2]]); cerco([[9.6, -6.4], [9.9, 0], [9.2, 7.5], [6.4, 11.4]]);
  const punta = una('estaca', () => { const e = new T.CylinderGeometry(.5, .55, 1, 5, 2), p = e.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > .4) { p.setX(i, p.getX(i) * .55); p.setZ(i, p.getZ(i) * .5); } else if (abs(p.getY(i)) < .1) p.setY(i, .36); e.computeVertexNormals(); return e; });
  g.add(sembrar(punta, luna(new T.MeshStandardMaterial({ roughness: .95 })), estacas));

  // Huerto: camellones, repollos, porotos en vara y choclos
  const matas = [], pasto = [], { x0, x1, z0, z1 } = HUERTO; let fila = 0;
  for (let x = x0 + .55; x < x1 - .2; x += .86, fila++) { const o = libre(G.palo, mate('#6b5038'), [x, SEA - .02, (z0 + z1) / 2], [PI / 2, 0, 0], [.5, z1 - z0 - .5, .26]); q.add(o); for (let z = z0 + .5; z < z1 - .4; z += fila < 3 ? .42 : .5) { if (r() > .93) continue; if (fila < 3) pasto.push({ p: [x + r.entre(-.05, .05), SEA, z], r: [0, r() * 6, 0], s: [1.5, r.entre(1.5, 2.1), 1.5], c: r.uno(['#56753a', '#668541', '#4c6a34']) }); else matas.push({ p: [x + r.entre(-.04, .04), SEA + .2, z], r: [r() * .4, r() * 6, 0], s: [.29, .2, .29].map((v) => v * r.entre(.85, 1.2)), c: fila % 2 ? r.uno(['#8fb07a', '#7ea36c']) : r.uno(['#5f8748', '#547a40']) }); } }
  // Álamos en hilera, un nogal viejo atrás y la zarza del cerco
  const alamo = (x, z, h) => { q.add(palo([x, SEA - .2, z], [x + r.entre(-.1, .1), h * .8, z], .1 + h * .006, madera('#6e6152'))); const n = floor(h * 14); for (let i = 0; i < n; i++) { const u = (i + r()) / n, y = .9 + u * (h - .9), R = h * .062 * sin(min(1, u * 1.3 + .12) * PI * .62 + .25) * (1 - u ** 5), a = r() * 6.28, d = R * r() ** .4; matas.push({ p: [x + cos(a) * d, y, z + sin(a) * d], r: [r() * 6, r() * 6, r() * 6], s: h * r.entre(.04, .066), c: r.uno(['#5c7440', '#6d8449', '#4c6438', '#7f9150']) }); } };
  for (let i = 0; i < 8; i++) alamo(-34 + i * 2.5 + r.entre(-.4, .4), -17 - i * .9 + r.entre(-.6, .6), r.entre(8, 11.5)); for (const [x, z, h] of [[13.5, -20, 9.5], [16.3, -19.5, 11], [19.2, -19, 9.4]]) alamo(x, z, h);
  { const c = [6.6, SEA, -5.2], pts = [[6.6, SEA - .2, -5.2], [6.5, 1.3, -5.1], [6.7, 2.6, -5.3]]; q.add(tubo(pts, .2, madera('#5f5042'), 12)); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28 + .3, R = r.entre(1.1, 2), y = r.entre(3.5, 5.2); q.add(palo([6.6, r.entre(1.7, 2.6), -5.2], [6.6 + cos(a) * R, y, -5.2 + sin(a) * R], .055, madera('#5f5042'))); } for (let i = 0; i < 400; i++) { const v = new T.Vector3(r() - .5, r() - .42, r() - .5).normalize().multiplyScalar(r.entre(.68, 1)); matas.push({ p: [c[0] + v.x * 2.7, 4.35 + v.y * 1.75, c[2] + v.z * 2.5], r: [r() * 6, r() * 6, r() * 6], s: r.entre(.34, .56), c: r.uno(['#55703a', '#688246', '#4a6233', '#7a8f4e']), k: .8 + .25 * (v.y + 1) / 2 }); } }
  for (let i = 0; i < 150; i++) { const b = r() > .5, x = b ? r.entre(-8, 9.5) : r.entre(9.6, 10.4), z = b ? r.entre(-8.3, -7.6) : r.entre(-6, 7); matas.push({ p: [x, SEA + r.entre(.1, .75), z], r: [r() * 6, r() * 6, 0], s: r.entre(.3, .55), c: r.uno(['#4d6338', '#5d7341', '#6d7d48']) }); }

  // Durazneros en flor detrás de la casa: es lo que se ve por la ventana de la cocina
  for (const [x, z, h] of [[-.55, -10.2, 2.5], [1.5, -12.6, 2.9], [-3.4, -12.2, 2.8], [4.2, -11.4, 2.6]]) { q.add(palo([x, SEA - .1, z], [x + .06, h * .45, z], .07, madera('#54443a'))); for (let i = 0; i < 6; i++) { const a = i * 1.05 + x; q.add(palo([x + .05, h * r.entre(.3, .45), z], [x + cos(a) * .85, h * r.entre(.68, .95), z + sin(a) * .85], .028, madera('#54443a'))); } for (let i = 0; i < 74; i++) { const v = new T.Vector3(r() - .5, r() - .45, r() - .5).normalize().multiplyScalar(r() ** .4); matas.push({ p: [x + v.x * 1.25, h * .74 + v.y * .85, z + v.z * 1.15], r: [r() * 6, r() * 6, r() * 6], s: r.entre(.16, .3), c: r.uno(['#f3b6bd', '#eea0ad', '#f9d3d4', '#e88fa2', '#a9b46c']) }); } }

  // Parrón al costado, con sus racimos
  { const px = [3.75, 5.2, 6.6], pz = [-2.9, -1.1, .7]; for (const x of px) for (const z of pz) q.add(palo([x + r.entre(-.04, .04), SEA - .1, z], [x, 2.28, z], .05, madera('#79624b'))); for (const z of pz) q.add(palo([3.45, 2.31, z], [6.95, 2.29, z], .042, madera('#79624b'))); for (let x = 3.6; x < 6.9; x += .46) q.add(palo([x, 2.36, -3.2], [x + r.entre(-.06, .06), 2.36, 1.0], .02, madera('#8a7358')));
    q.add(tubo([[6.55, SEA, .62], [6.45, .7, .55], [6.62, 1.5, .66], [6.4, 2.3, .4], [5.4, 2.42, -.2], [4.4, 2.42, -.9]], .035, madera('#5d4a3a'), 30), tubo([[3.8, SEA, -2.8], [3.95, .9, -2.75], [3.8, 2.3, -2.6], [4.8, 2.42, -1.8], [6, 2.42, -1.4]], .032, madera('#5d4a3a'), 26));
    for (let i = 0; i < 280; i++) { const x = r.entre(3.45, 6.95), z = r.entre(-3.2, 1.05), cae = r() > .82 ? r.entre(.1, .4) : 0; matas.push({ p: [x, 2.45 - cae + r.entre(-.05, .12), z], r: [r() * 6, r() * 6, r() * 6], s: r.entre(.2, .34), c: r.uno(['#6f8f45', '#83a052', '#5b7a3a', '#97a955']) }); } for (let i = 0; i < 16; i++) { const x = r.entre(3.7, 6.8), z = r.entre(-2.6, .9); for (let k = 0; k < 11; k++) { const u = k / 11; q.add(libre(G.oct, mate(i % 3 ? '#54304f' : '#6a3c58'), [x + r.entre(-.05, .05) * (1 - u), 2.24 - u * .2, z + r.entre(-.05, .05) * (1 - u)], [0, r(), 0], .026)); } } }

  // Horno de barro
  { const h = new T.Group(); const d = torno([[.86, 0], [.86, .2], [.78, .5], [.56, .8], [.22, .96], [0, .99]], mate('#a8835c'), [0, .38, 0], 22); d.userData.tono = (x, y) => .78 + .3 * suave(.3, 1.3, y); h.add(d, cilindro(.98, 1.04, .5, mate('#8a7762'), [0, .13, 0], 18)); const b = extruir([[-.24, 0], [.24, 0], [.24, .2], [.17, .36], [0, .43], [-.17, .36], [-.24, .2]], .05, mate('#5a4230'), [0, .38, .84], .01); h.add(b, libre(new T.CircleGeometry(.19, 12, 0, PI), mate('#120b08'), [0, .4, .905], [0, 0, 0], [1, 1.75, 1])); h.position.set(-6.45, 0, -2.6); h.rotation.y = .5; q.add(h); }

  // Pasto: orilla del patio, camino, pie del cerco
  const verdes = ['#7f8b4c', '#97985a', '#6b7a42', '#aaa365', '#5f7040']; let intentos = 0; while (pasto.length < 2000 && intentos++ < 30000) { const zona = r(), cerca = zona > .3, x = zona > .62 ? r.entre(-11, 4) : cerca ? r.entre(-15, 12) : r.entre(-26, 20), z = zona > .62 ? r.entre(9.5, 15.5) : cerca ? r.entre(-6, 15) : r.entre(-14, 18), t = max(patio(x, z), senda(x, z) * (alCamino(x, z) < .3 ? .55 : 1), enHuerto(x, z)); if (t > .55 || r() < t * 1.4 || (abs(x) < 7 && z < 6 && z > -3.4)) continue; const e = r.entre(.13, .3) * (1 - t * .5) * (r() > .93 ? 1.7 : 1); pasto.push({ p: [x, SEA - .01, z], r: [0, r() * 6, 0], s: [e * 1.25, e, e * 1.25], c: r.uno(verdes), k: r.entre(.75, 1.1) }); }
  const mHoja = luna(viento(new T.MeshStandardMaterial({ roughness: .8, side: T.DoubleSide }), .05, 0), { hojas: true }), mPasto = luna(viento(new T.MeshStandardMaterial({ roughness: .95, side: T.DoubleSide }), .12, 1), { hojas: true });
  g.add(sembrar(geoMata(), mHoja, matas), Object.assign(sembrar(geoPasto(), mPasto, pasto), { castShadow: false }));

  // Piedras del borde del patio, laja de la entrada, balde y bebedero
  for (let i = 0; i < 30; i++) { const a = r() * 6.28, x = -.3 + cos(a) * 8.5 * r.entre(.9, 1.1), z = 2.6 + sin(a) * 8.1 * r.entre(.9, 1.1), s = r.entre(.04, .13); if (alCamino(x, z) < 1.4) continue; q.add(libre(G.ico, mate(r.uno(['#8d877c', '#7b766d', '#a09584'])), [x, SEA + s * .2, z], [r() * 3, r() * 3, r() * 3], [s, s * .42, s * .8])); }
  for (const [x, z, s] of [[0, 4.95, .5], [-.25, 5.75, .4], [-.75, 6.6, .44], [-1.05, 7.5, .38]]) q.add(libre(G.ico, mate('#958c7e'), [x, SEA + .002, z], [0, x * 3 + z, 0], [s * 1.2, .035, s * .72]));
  q.add(cilindro(.17, .13, .26, mate('#8b8f90'), [-5.7, SEA + .13, 1.25], 18), cilindro(.155, .155, .01, mate('#2b3442'), [-5.7, SEA + .24, 1.25], 18)); { const b = torno([[.02, 0], [.2, 0], [.27, .07], [.25, .07], [.18, .025]], mate('#a45532'), [4.9, SEA, 6.2], 20); q.add(b); }

  for (const [n, x, z, w, d] of [['Izq', -2.1, 5.3, 4.6, 5.2], ['Der', 1.2, 5.2, 5, 5]]) q.add(libre(G.cuadro, P('derramePatio' + n, '#fff'), [x, SEA + .012, z], [-PI / 2, 0, 0], [w, d, 1]));
  casaG.add(...fundir(q, mats, [0, 0, 0], 41).children); g.add(casaG);

  // Ropa tendida entre la media agua y el cerco
  const telas = [], tr = azar(15); [[-6.55, .62, .95, '#ddd3bd'], [-6.0, .34, .5, '#c5563f'], [-5.35, .74, 1.0, '#d6cfbf'], [-4.75, .3, .42, '#7fa3b8']].forEach(([x, w, h, c]) => { const p = new T.PlaneGeometry(w, h, 8, 8).toNonIndexed(), q2 = p.attributes.position, col = new Float32Array(q2.count * 3), k = new T.Color(c); for (let i = 0; i < q2.count; i++) { const y = q2.getY(i) - h / 2; q2.setXYZ(i, q2.getX(i) * (1 + y * .06) + x, y, sin(q2.getX(i) * 14 + x) * .025 * -y); col.set([k.r, k.g, k.b], i * 3); } telas.push(p); p.setAttribute('color', new T.BufferAttribute(col, 3)); }); const ropa = new T.Mesh(mergeGeometries(telas), viento(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: T.DoubleSide }), -.16, 0)); ropa.geometry.computeVertexNormals(); { const m = ropa.material, f = m.onBeforeCompile; m.onBeforeCompile = (s) => { f(s); s.vertexShader = s.vertexShader.replace('mix(1., max(0., position.y), uV.y)', 'position.y'); }; m.customProgramCacheKey = () => 'ropa'; } ropa.position.set(-2.0, 1.62, -6.1); ropa.rotation.y = -.12; ropa.castShadow = true;
  { const c = new T.Group(); c.add(tubo([[-7.4, 1.72, 0], [-5.7, 1.625, 0], [-4.1, 1.72, 0]].map(([x, y, z]) => [x, y - 1.62, z]), .006, madera('#cbbf9f'), 20), palo([-7.4, -1.8, 0], [-7.4, .14, 0], .035, madera('#75604a')), palo([-4.1, -1.8, 0], [-4.1, .14, 0], .035, madera('#75604a'))); const h = fundir(c, mats).children[0]; h.position.copy(ropa.position); h.rotation.copy(ropa.rotation); g.add(ropa, h); }

  // Farol del corredor: cuelga y se mece con el movimiento de la hoja
  const farol = new T.Group(), fm = mat.luz('#ffb050', { dia: .1, noche: 5 }); { const f = new T.Group(); const o = mate('#2b2725'); f.add(palo([0, 0, 0], [0, -.07, 0], .005, o), cilindro(.02, .062, .05, o, [0, -.09, 0], 12), cilindro(.055, .06, .025, o, [0, -.285, 0], 12)); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + .4; f.add(palo([cos(a) * .052, -.11, sin(a) * .052], [cos(a) * .054, -.28, sin(a) * .054], .004, o)); } farol.add(...fundir(f, mats).children); const l = cilindro(.026, .036, .125, fm, [0, -.2, 0], 12); l.castShadow = false; farol.add(l); farol.position.set(.98 - W, 2.195, .64); der.eje.add(farol); }

  // Vecinos: tres lucecitas en el valle, siempre prendidas
  const lejos = mat.luz('#ffb765', { dia: 0, noche: 4, conVida: false }); g.add(Object.assign(sembrar(new T.SphereGeometry(1, 6, 5), lejos, [[-31, 1.3, -52, .16], [-29.6, 1.25, -52.4, .12], [-12, 1.6, -66, .17], [27, 1.5, -60, .16]].map(([x, y, z, s]) => ({ p: [x, y, z], s, c: '#fff' }))), { castShadow: false }));
  const gs = gallinas(), hu = humo(); g.add(...gs.mallas, hu);

  // Polvo que cae cuando la tapa se despega
  const NP = 90, polvo = new T.Points(new T.BufferGeometry(), new T.PointsMaterial({ size: .045, alphaMap: lienzoHalo(), color: '#d8c19a', transparent: true, opacity: 0, depthWrite: false })), pv = Array.from({ length: NP }, () => [r.entre(-3.4, 3.4), r.entre(2.35, 2.9), r.entre(2.6, 4.5), r.entre(.25, .8)]); polvo.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(pv.flatMap(([x, y, z]) => [x, y, z])), 3)); polvo.visible = false; g.add(polvo);

  /* Abrir: la puerta cede, la tapa se despega y sube con peso, las hojas la siguen a destiempo y se asientan */
  const est = { u: 0, antes: 0, polvo: 0, a: 0, v: 0, wa: 0 };
  const lineal = (k) => .5 - sin(Math.asin(1 - 2 * min(1, max(0, k))) / 3);   // deshace el suavizado de quien llama: el ritmo lo pone la casa
  const pesado = (u, a, b, rebota) => { const x = min(1, max(0, (u - a) / (b - a))), c = min(1, x / .84), e = c < .55 ? .5 * (c / .55) ** 2.6 : 1 - .5 * ((1 - c) / .45) ** 2.1; return e + (x > .84 ? sin((x - .84) / .16 * PI) * rebota * (1 - (x - .84) / .16 * .4) : 0); };
  function abrir(k) {
    const u = lineal(k); est.u = u; const t = pesado(u, .05, .84, -.016), i = pesado(u, .17, .95, .02), d = pesado(u, .23, 1, .024), p = suave(0, .3, u);
    tapa.rotation.x = -MAX_TAPA * t; izq.eje.rotation.y = -MAX_HOJA * i; der.eje.rotation.y = MAX_HOJA * d; izq.bis.rotation.y = -1.25 * p; der.bis.rotation.y = 1.12 * suave(.03, .36, u);
    // recién despegadas, todo cruje un poco
    const cruje = sin(u * 210) * .0035 * suave(.03, .07, u) * (1 - suave(.1, .22, u)); tapa.rotation.x += cruje; izq.eje.rotation.y += cruje * .6;
  }
  abrir(0);
  return { g, abrir, vistas: { afuera: { cam: [-6.0, 2.2, 21], mira: [-3.75, 2.85, 0] }, angosta: { cam: [-5.6, 2.8, 33], mira: [-.3, -1.25, 0] } },
    tick(t, dt) {
      const v = VIDA.vida.value, prende = (a, b) => v > .001 ? suave(a, b, v) / v : 0, parpa = .94 + .04 * sin(t * 7.3) + .03 * sin(t * 17.1), cerrada = 1 - suave(.1, .55, est.u); mats.derramePatioIzq.userData.pulso = prende(.04, .4) * cerrada; mats.derramePatioDer.userData.pulso = prende(.02, .6) * cerrada;
      mats.luzIzq.userData.pulso = prende(.04, .4); mats.luzDer.userData.pulso = prende(.3, .72); mats.luzAlt.userData.pulso = prende(.6, 1); fm.userData.pulso = prende(.02, .22) * parpa; mats.derrameIzq.userData.pulso = prende(.04, .4) * (.35 + .65 * cerrada); mats.derrameDer.userData.pulso = prende(.02, .6) * parpa * (.35 + .65 * cerrada);
      gs.tick(t, dt); const vel = (est.u - est.antes) / max(dt, .001); est.antes = est.u; if (abs(vel) > .05 && abs(vel) < 3 && dt > 0) { if (est.u > .08 && est.u < .5) gs.asustar(); if (vel > 0 && est.u > .05 && est.u < .3 && !polvo.visible) { polvo.visible = true; est.polvo = 0; } }
      if (polvo.visible) { est.polvo += dt; const p = polvo.geometry.attributes.position, k = est.polvo; pv.forEach(([x, y, z, q2], i) => p.setXYZ(i, x + sin(k * 2 + i) * .08, max(SEA + .02, y - q2 * k * (1 + k * .5)), z + k * .1)); p.needsUpdate = true; polvo.material.opacity = .7 * suave(0, .2, k) * (1 - suave(1, 2.6, k)); if (k > 2.6) polvo.visible = false; }
      const w = der.eje.rotation.y, wv = dt > 0 ? (w - est.wa) / dt : 0, fuerza = abs(wv) < 6 ? (wv - (est.wv || 0)) * .5 : 0; est.wa = w; est.wv = abs(wv) < 6 ? wv : 0; est.v += -est.a * 34 * dt - est.v * 1.1 * dt - fuerza; est.a = max(-.7, min(.7, est.a + est.v * dt)); farol.rotation.set(sin(t * .9) * .025 + est.a * .5, 0, est.a + sin(t * 1.23) * .02);
    } };
}
