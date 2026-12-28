// Lo que se cocina, se teje y se guarda. Usa la caja de herramientas de mesa.js: un solo material por pieza, con su acabado en los vértices.
// Cada pieza tiene un dibujo de 512 con una esquina blanca: lo que no lleva dibujo mira esa esquina y así todo cabe en una malla.
import { T, VIDA, azar, lienzo, mat, suave } from '../base.js';
import { RUIDO, receta, esm, bronce, plata, palo, mate, mezcla, claridad, acento, parte, cj, cil, esf, aro, gira, cano, recorte, marco, pegar, calco, fundir, vestir as cubrir, guarda, conDibujo, pieza, efecto, vapor, gesto, lomo, letra, cucharita } from './mesa.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const PI = Math.PI, { sin, cos, abs, min, max, hypot } = Math;

/* ---------- Herramientas de aquí ---------- */
const hoja = (clave, pinta, op = {}) => guarda('sabor' + clave, () => conDibujo(lienzo(512, 512, (x) => { x.fillStyle = '#fff'; x.fillRect(0, 0, 512, 512); pinta(x); }), op));
const celda = (x, y, w, h) => [x / 512, 1 - (y + h) / 512, (x + w) / 512, 1 - y / 512];
const vestir = (dib, ...partes) => cubrir(dib, pieza(...partes));
// Rejilla de (n+1)×(k+1) puntos, f(i/n, j/k) → [x, y, z, u, v]. Mira hacia (avance de i) × (avance de j)
function rejilla(n, k, f, { cierra = false } = {}) {
  const p = [], uv = [], ix = [], a = (i, j) => j * (n + 1) + i; for (let j = 0; j <= k; j++) for (let i = 0; i <= n; i++) { const q = f(i / n, j / k, i, j); p.push(q[0], q[1], q[2]); uv.push(q[3] ?? i / n, q[4] ?? j / k); }
  for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) ix.push(a(i, j), a(i + 1, j), a(i, j + 1), a(i + 1, j), a(i + 1, j + 1), a(i, j + 1));
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  if (cierra) { const N = g.attributes.normal, v = new T.Vector3(), w = new T.Vector3(); for (let j = 0; j <= k; j++) { v.fromBufferAttribute(N, a(0, j)).add(w.fromBufferAttribute(N, a(n, j))).normalize(); N.setXYZ(a(0, j), v.x, v.y, v.z); N.setXYZ(a(n, j), v.x, v.y, v.z); } }
  return g;
}
// Cordón que sigue un contorno con sus esquinas
const ribete = (pts, y, r, t) => { const n = pts.length - 1; return parte(rejilla(n, 5, (u, v, i) => { const p = pts[i % n], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], dx = b.x - a.x, dy = b.y - a.y, l = hypot(dx, dy) || 1, g = v * PI * 2; return [p.x + dy / l * r * cos(g), y + r * sin(g), p.y - dx / l * r * cos(g)]; }), t); };
// Papel que se dobla: nace plano en xy y f(x, y, q) llena q = [x, y, z, nx, ny, nz]
function papel(g) {
  const m = g.children[0], P = m.geometry.attributes.position, N = m.geometry.attributes.normal, base = P.array.slice(), q = [0, 0, 0, 0, 0, 1]; m.frustumCulled = false;
  return (f) => { for (let i = 0; i < P.count; i++) { const z = base[i * 3 + 2], s = z < 0 ? -1 : 1; f(base[i * 3], base[i * 3 + 1], q); P.setXYZ(i, q[0] + q[3] * z, q[1] + q[4] * z, q[2] + q[5] * z); N.setXYZ(i, q[3] * s, q[4] * s, q[5] * s); } P.needsUpdate = N.needsUpdate = true; };
}
const dosCaras = (w, h, n, k, uvA, uvB, t, e = .0007) => [parte(pegar(new T.PlaneGeometry(w, h, n, k), uvA), t, { en: [w / 2, h / 2, e] }), parte(pegar(new T.PlaneGeometry(w, h, n, k), [uvB[2], uvB[1], uvB[0], uvB[3]], 0), t, { en: [w / 2, h / 2, -e] })];
const MANO = '"Bradley Hand","Segoe Print","Noteworthy","Comic Neue",Fraunces,cursive';
// Letra corrida que no dice nada: solo el gesto de la mano
function garabato(x, X, Y, ancho, alto, r, tinta, grueso = 1.6) {
  const a = 'nnmuuvnrelwie'; let t = ''; x.save(); x.fillStyle = x.strokeStyle = tinta; x.lineWidth = grueso * .22; x.textBaseline = 'alphabetic'; x.textAlign = 'left'; x.font = `italic ${alto * 2.05}px "Snell Roundhand","Savoye LET","Dancing Script","Segoe Script",cursive`;
  while (x.measureText(t).width < ancho * .86 && t.length < 90) { if (t) t += ' '; for (let n = 2 + Math.floor(r() * 6); n > 0; n--) t += a[Math.floor(r() * a.length)]; }
  x.translate(X, Y); x.rotate((r() - .5) * .02); x.fillText(t, 0, 0, ancho); x.strokeText(t, 0, 0, ancho); x.restore();
}
const cuadros = (x, X, Y, L, n, hex) => { x.save(); x.beginPath(); x.rect(X, Y, L, L); x.clip(); x.fillStyle = '#f6eedd'; x.fillRect(X, Y, L, L); x.fillStyle = hex; const q = L / n; for (const f of [0, 1]) for (let i = 0; i < n; i += 2) { x.globalAlpha = .68; f ? x.fillRect(X + i * q, Y, q, L) : x.fillRect(X, Y + i * q, L, q); } x.globalAlpha = .1; x.fillStyle = '#fff'; for (let i = 0; i < L; i += 3) { x.fillRect(X + i, Y, 1, L); x.fillRect(X, Y + i, L, 1); } x.globalAlpha = 1; x.strokeStyle = '#fbf6ea'; x.lineWidth = 7; x.strokeRect(X + 2, Y + 2, L - 4, L - 4); x.restore(); };

/* ---------- Mermelada ---------- */
// Vidrio barato: casi invisible de frente, claro en el canto y con la ventana reflejada
const vidrio = () => guarda('vidrio', () => {
  const m = new T.MeshStandardMaterial({ color: '#e9f3f0', roughness: .09, transparent: true, depthWrite: false });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ = uv;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;').replace('#include <opaque_fragment>', `
    vec3 esp = reflectedLight.directSpecular + reflectedLight.indirectSpecular, dif = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse; float fr = pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.6), x = normal.x + .5, y = vQ.y;
    float ventana = smoothstep(.115, .09, abs(x)) * smoothstep(.012, .02, abs(x)) * smoothstep(.36, .38, y) * smoothstep(.72, .69, y) * smoothstep(.006, .012, abs(y - .56)) + smoothstep(.05, .0, abs(normal.x - .72)) * .45 * smoothstep(.3, .45, y) * smoothstep(.75, .6, y);
    float claro = dot(dif, vec3(.33)), cuerpo = .035 + fr * .34, brillo = max(esp.r, max(esp.g, esp.b)), a = clamp(cuerpo + brillo * .8 + ventana * .5 * min(1., claro * 1.6), 0., 1.);
    gl_FragColor = vec4((dif * cuerpo + esp + vec3(1., .97, .9) * ventana * .6 * claro) / max(a, .001), a);`); };
  return m;
});
// Fruta: la luz entra por atrás, los trozos quedan oscuros y la jalea se enciende
function jalea(hex) {
  const h = {}, c = new T.Color(hex); c.getHSL(h, T.SRGBColorSpace); if (h.l < .22 && h.s < .3) Object.assign(h, { h: .9, s: .5, l: .3 });   // negro o gris: es de mora
  c.setHSL(h.h, min(1, h.s * 1.35), min(.5, h.l * .86), T.SRGBColorSpace); const m = mat.luz('#' + c.getHexString(), { dia: .5, noche: .62 }), u = { paso: { value: -1 } }; m.color.copy(c).multiplyScalar(.42); m.roughness = .2; m.paso = u.paso;
  m.onBeforeCompile = (s) => { s.uniforms.paso = u.paso; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP, vNo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vNo = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP, vNo; uniform float paso;${RUIDO}`).replace('#include <emissivemap_fragment>', `
      float trozo = smoothstep(.3, .75, ru(vP * vec3(62., 48., 62.)) * .7 + ru(vP * 135.) * .3), pepa = smoothstep(.8, .87, ru(vP * 300.));
      float contra = smoothstep(-.9, 1., vNo.x * .8 + vNo.z * .35 - vNo.y * .2), alto = clamp(vP.y / .19, 0., 1.), ola = exp(-pow((alto - paso) * 2.6, 2.));
      float pasa = mix(1.2, .55, trozo) * mix(.25, 1.3, contra) * mix(1.25, .6, alto) * (1. - pepa * .45) + ola * mix(1.9, .9, trozo);
      totalEmissiveRadiance = totalEmissiveRadiance * pasa + totalEmissiveRadiance * vec3(.5, .5, .2) * max(pasa - 1.1, 0.);`); };
  return m;
}
function rotulo(dicho) { const t = (dicho || '').toLowerCase(), m = /(mermelada|jalea|conserva|dulce|manjar|escabeche)(?:\s+(de\s+[a-zñáéíóú]+|artesanal?|casera))?/.exec(t); return m ? [m[1][0].toUpperCase() + m[1].slice(1), m[2] && m[2].length < 15 ? m[2] : 'de la casa'] : ['Mermelada', 'de la casa']; }
// Género cuadrado sobre la tapa: plano arriba, apretado en el cuello y con vuelo abajo
const genero = (R, medio, tira, uv, t, n = 40) => parte(rejilla(n, 8, (u, v, i, j) => {
  const a = u * PI * 2, L = min(medio / max(abs(cos(a)), abs(sin(a))), medio * 1.24), l = j < 5 ? [0, R * .6, R * .95, R + tira * .3, R + tira][j] : R + tira + (L - R - tira) * (j - 4) / 4, s = max(0, l - R - tira), o = sin(a * 9 + .6) * .6 + sin(a * 14 + 2) * .4;
  const r = l < R ? l : R + .0015 - suave(R, R + tira, l) * .004 + s * (.78 + o * .16), y = l < R ? .003 * (1 - (l / R) ** 2) : -min(l - R, tira) - s * (.66 - o * .13);
  return [cos(a) * r, y, sin(a) * r, uv[0] + (uv[2] - uv[0]) * (.5 + cos(a) * l / medio / 2), uv[1] + (uv[3] - uv[1]) * (.5 + sin(a) * l / medio / 2)];
}, { cierra: true }), t);
const pita = (R, y, t) => [aro(R, .0027, t, [0, y, 0], { giro: [PI / 2, 0, 0], seg: 20, lados: 4 }), aro(R + .001, .0024, t, [0, y - .0045, 0], { giro: [PI / 2 + .03, 0, 0], seg: 20, lados: 4 }),
  [-1, 1].map((q) => [cano([[0, y, R + .003], [q * .017, y + .009, R + .008], [q * .031, y + .002, R + .011], [q * .019, y - .007, R + .009], [0, y - .001, R + .004]], .0019, t, { seg: 10, lados: 4 }), cano([[0, y, R + .003], [q * .009, y - .016, R + .012], [q * .017, y - .037, R + .017]], .0018, t, { seg: 5, lados: 4 })]), esf(.0048, t, [0, y - .001, R + .004], { seg: 7 })];
const LUMA = (hex) => claridad(hex) > .72;
function mermelada({ color, dicho }) {
  const [l1, l2] = rotulo(dicho), tinta = LUMA(color) ? '#8a5a1e' : mezcla(color, '#2a0f0a', .25), dib = hoja('merm' + color + l1 + l2, (x) => {
    cuadros(x, 0, 0, 248, 13, acento(color)); x.fillStyle = '#f7edd4'; x.fillRect(256, 0, 256, 192); const r = azar(6); for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(178,130,70,${r() * .09})`; x.beginPath(); x.arc(256 + r() * 256, r() * 192, 6 + r() * 30, 0, 7); x.fill(); }
    x.strokeStyle = tinta; x.lineWidth = 4; x.strokeRect(266, 10, 236, 172); x.lineWidth = 1.5; x.strokeRect(273, 17, 222, 158); x.fillStyle = '#33406e'; letra(x, l1, 44, 384, 58, { f: MANO, peso: 700, gira: -.03, ancho: 204 }); letra(x, l2, 33, 384, 98, { f: MANO, peso: 700, gira: -.02, ancho: 190 });
    // Un racimo pintado a pincel
    for (const [a, b] of [[362, 142], [382, 136], [402, 143], [373, 157], [393, 158]]) { x.fillStyle = color; x.beginPath(); x.arc(a, b, 11.5, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.45)'; x.beginPath(); x.arc(a - 3, b - 4, 3, 0, 7); x.fill(); } x.fillStyle = '#6f8f5b'; for (const [a, b, g] of [[350, 128, .5], [414, 127, -.5]]) { x.beginPath(); x.ellipse(a, b, 15, 6, g, 0, 7); x.fill(); }
  }, { side: T.DoubleSide }), D = receta('#ffffff', .86, 0, 0, .3, 0, dib), P = plata('#d8d3c8', .24), hilo = mate('#c9a873', .9), Tapa = receta('#d8c39a', .35, .75, 0, .1, .4);
  const X = -.082, Zg = -.022, x2 = .118, z2 = -.03, Lz = mezcla(color, '#1c0503', .3), fruta = receta(Lz, .24, 0, .8, .2, 0);
  const etiqueta = (R, ang, y0, y1) => parte(rejilla(8, 1, (u, v) => { const a = (u - .5) * ang; return [sin(a) * R, y0 + (y1 - y0) * v, cos(a) * R, .502 + u * .494, .628 + v * .368]; }), D);
  const quieto = vestir(dib,
    etiqueta(.0797, 1.42, .048, .127).translateX(X).translateZ(Zg).rotateY(.14), etiqueta(.0517, 1.3, .026, .074).translateX(x2).translateZ(z2).rotateY(-.2),
    pieza(genero(.0405, .073, .011, celda(0, 0, 248, 248), D, 32), pita(.0405, -.0125, hilo), cil(.0395, .0395, .012, Tapa, [0, -.007, 0], { seg: 18 })).translateX(x2).translateY(.1325).translateZ(z2).rotateY(-.35).rotateZ(-.03),
    // Cuchara con su resto, y fruta suelta
    pieza(pieza(cucharita(P).translateX(-.102), parte(new T.SphereGeometry(.0098, 10, 6), fruta, { en: [0, .0028, 0], escala: [1.3, .45, .85] }))).translateX(.028).translateY(.0052).translateZ(.092).rotateY(PI - .3),
    [[.088, .062, .0145], [.118, .083, .013], [.142, .055, .0135]].map(([a, b, R], i) => pieza(esf(R, receta(mezcla(color, i % 2 ? '#1c0503' : '#ff9a5a', i % 2 ? .28 : .08), .3, 0, .75, .3, 0), [0, R * .96, 0], { seg: 10 }), Array.from({ length: 5 }, (_, k) => parte(new T.CircleGeometry(.0065, 3), mate('#6b8a48', .2), { en: [cos(k * 1.256) * .005, R * 1.93, sin(k * 1.256) * .005], giro: [-PI / 2 + .3 * sin(k * 1.256), .3 * cos(k * 1.256), k * 1.256] })), cil(.0011, .0013, .012, mate('#5d6b35', .2), [0, R * 2.15, 0], { seg: 5, giro: [.3, 0, .35] })).translateX(a).translateZ(b).rotateY(i * 2).rotateZ(i * .3 - .3).rotateX(i * .2))
  );
  const jz = jalea(color), lathe = (pts, seg, x, z) => new T.LatheGeometry(new T.SplineCurve(pts.map(([a, b]) => new T.Vector2(a, b))).getPoints(Math.round(pts.length * 1.3)), seg).translate(x, 0, z);
  const relleno = new T.Mesh(mergeGeometries([lathe([[.0002, .006], [.062, .006], [.0725, .014], [.0745, .04], [.0745, .14], [.069, .168], [.058, .186], [.0545, .194], [.03, .1935], [.0002, .195]], 24, X, Zg), lathe([[.0002, .005], [.038, .005], [.046, .012], [.0475, .04], [.0465, .085], [.038, .104], [.0002, .107]], 18, x2, z2)]), jz); relleno.receiveShadow = true; relleno.castShadow = true;
  const cristal = efecto(new T.Mesh(mergeGeometries([lathe([[.0002, .001], [.066, .001], [.0765, .008], [.079, .024], [.079, .145], [.0735, .174], [.0605, .194], [.058, .202], [.0605, .206], [.0585, .211], [.0605, .216], [.058, .221]], 28, X, Zg), lathe([[.0002, .001], [.042, .001], [.0495, .008], [.051, .02], [.05, .09], [.041, .11], [.04, .116], [.041, .122]], 20, x2, z2)]), vidrio())); cristal.renderOrder = 2; delete cristal.userData.efecto;
  const tapa = vestir(dib, genero(.0605, .107, .016, celda(0, 0, 248, 248), D), pita(.0605, -.018, hilo), gira([[.0585, -.017], [.0595, -.012], [.0595, -.002], [.0565, -.0005], [.0002, -.0005]], Tapa, [0, 0, 0], { seg: 24, recto: true })); const eje = pieza(tapa); eje.position.set(X, .2235, Zg); tapa.rotation.y = .3;
  const ge = gesto(2.5, (k) => { const a = suave(0, .22, k) * (1 - suave(.74, .97, k)); eje.position.y = .2235 + a * .085; eje.position.x = X - a * .03; eje.rotation.z = a * .42 + sin(k * 30) * .02 * a * (1 - k); eje.rotation.y = a * .5; jz.paso.value = -1 + 3.2 * suave(.1, .85, k); jz.userData.gana = a; });
  return { g: pieza(quieto, relleno, cristal, eje), tocar: ge.tocar, tick(t, dt) { ge.tick(dt); jz.userData.pulso = .97 + sin(t * 1.3) * .03 + (jz.userData.gana || 0) * .35; } };
}

/* ---------- Queque con hoyo, marmoleado ---------- */
const PERFIL = [[.086, 0], [.098, .012], [.103, .036], [.0955, .062], [.076, .08], [.056, .081], [.038, .068], [.029, .04], [.026, 0]], PASOS = 14;
const corte = (() => { const c = new T.SplineCurve(PERFIL.map(([a, b]) => new T.Vector2(a, b))); return Array.from({ length: PASOS + 1 }, (_, i) => c.getPoint(i / PASOS)); })();
const gajo = (a, y) => 1 + .075 * (abs(cos(a * 5.5)) - .5) * suave(.0, .02, y) * suave(.075, .05, y), CORTEZA = celda(0, 0, 512, 150), MIGA = celda(0, 160, 210, 176);
const trozo = (a0, a1, n, t) => [parte(rejilla(PASOS, n, (u, v, i) => { const a = a1 + (a0 - a1) * v, p = corte[i], k = i < PASOS * .55 ? gajo(a, p.y) : 1; return [cos(a) * p.x * k, p.y, sin(a) * p.x * k, CORTEZA[0] + .002 + (CORTEZA[2] - .004) * (a / 6.7 + .02), CORTEZA[1] + .004 + (CORTEZA[3] - CORTEZA[1] - .008) * u]; }), t),
  [a0, a1].map((a) => { const g = new T.ShapeGeometry(new T.Shape(corte.map((p, i) => new T.Vector2(p.x * (i < PASOS * .55 ? gajo(a, p.y) : 1), p.y)))), P = g.attributes.position, U = g.attributes.uv; for (let i = 0; i < P.count; i++) U.setXY(i, MIGA[0] + (MIGA[2] - MIGA[0]) * (P.getX(i) - .02) / .092, MIGA[1] + (MIGA[3] - MIGA[1]) * (P.getY(i) + .002) / .088); return parte(g, t, { giro: [0, -a, 0] }); })];
function queque({ color, nombreColor }) {
  const dib = hoja('queque', (x) => {
    const r = azar(14), d = x.createLinearGradient(0, 150, 0, 0); for (const [k, c] of [[0, '#7a3f17'], [.14, '#a25a24'], [.36, '#b86c2e'], [.55, '#c98240'], [.8, '#b0662b'], [1, '#7e451c']]) d.addColorStop(k, c); x.fillStyle = d; x.fillRect(0, 0, 512, 150);
    for (let i = 0; i < 420; i++) { x.fillStyle = r() > .5 ? `rgba(92,44,14,${r() * .3})` : `rgba(235,176,98,${r() * .28})`; x.beginPath(); x.ellipse(r() * 512, r() * 150, r.entre(1, 7), r.entre(1, 3.5), r() * 3, 0, 7); x.fill(); }
    // Azúcar flor: tupida arriba, se escurre por los gajos
    for (let i = 0; i < 15000; i++) { const y = 66 + (r() + r() + r() - 1.5) * 62, X = r() * 512, gota = .72 + .28 * sin(X / 512 * 6.7 * 11 + 1.5); if (y > 76 + 26 * gota + r() * 14 || y < 6) continue; x.fillStyle = `rgba(255,250,240,${r.entre(.3, .95)})`; const q = r.entre(.7, 1.9); x.fillRect(X, y, q, q); }
    // Miga amarilla con su veta de chocolate
    x.fillStyle = '#efc877'; x.fillRect(0, 158, 214, 182); for (let i = 0; i < 700; i++) { const q = r.entre(.6, 2.8); x.fillStyle = r() > .45 ? `rgba(176,112,40,${r.entre(.15, .5)})` : `rgba(255,236,178,${r.entre(.2, .7)})`; x.beginPath(); x.ellipse(r() * 214, 158 + r() * 182, q * 1.3, q, r() * 3, 0, 7); x.fill(); }
    const veta = new T.CatmullRomCurve3([[52, 318], [44, 240], [88, 204], [130, 232], [116, 284], [150, 306], [178, 250], [158, 200]].map(([a, b]) => new T.Vector3(a, b, 0))), w = new T.Vector3(); for (let i = 0; i < 1500; i++) { const k = r(), g = 21 * (.6 + .4 * sin(k * 15)), a = r() * 6.3, R = Math.sqrt(r()) * g; veta.getPoint(k, w); x.fillStyle = `rgba(${r.uno(['96,46,18', '116,60,26', '80,38,16'])},${r.entre(.2, .5) * (1.15 - R / 24)})`; x.beginPath(); x.ellipse(w.x + cos(a) * R, w.y + sin(a) * R, r.entre(2, 8), r.entre(2, 6), r() * 3, 0, 7); x.fill(); }
    for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(244,208,130,${r() * .6})`; x.fillRect(r() * 214, 158 + r() * 182, 2, 1.6); }
  }, { side: T.DoubleSide }), D = receta('#ffffff', .82, 0, 0, .7, 0, dib), base = nombreColor === 'cafe' ? '#efe4cf' : color, orla = nombreColor === 'cafe' ? '#b5402c' : LUMA(color) ? '#b5402c' : '#f3ebdd', L = esm(base, .22), O = esm(orla, .25), H = .088, X = -.074, P = plata();
  const plato = vestir(dib, pieza(
    gira([[.0002, .0005], [.062, .0005], [.064, .006], [.05, .013], [.024, .024], [.0135, .042], [.0165, .054], [.0135, .062], [.03, .078], [.07, .0835], [.112, .0865], [.123, .0925]], L, [0, 0, 0], { seg: 32, paso: 2 }), gira([[.123, .0925], [.1225, .0955], [.112, .0895], [.0002, .0885]], L, [0, 0, 0], { seg: 32, recto: true }), aro(.1232, .0024, O, [0, .094, 0], { giro: [PI / 2, 0, 0], seg: 32, lados: 5 }), aro(.0165, .0032, O, [0, .054, 0], { giro: [PI / 2, 0, 0], seg: 16, lados: 5 }), aro(.063, .0018, O, [0, .0065, 0], { giro: [PI / 2, 0, 0], seg: 26, lados: 4 })).translateX(X),
    // Platito con el trozo servido
    pieza(gira([[.0002, .0005], [.04, .0005], [.044, .004], [.066, .0125]], L, [0, 0, 0], { seg: 24, recto: true }), gira([[.066, .0125], [.0655, .0142], [.043, .0062], [.0002, .0056]], L, [0, 0, 0], { seg: 24, recto: true }), aro(.0662, .0017, O, [0, .0134, 0], { giro: [PI / 2, 0, 0], seg: 26, lados: 4 })).translateX(.139).translateZ(.022),
    pieza(pieza(trozo(-.31, .31, 5, D)).translateX(-.066)).translateX(.139).translateY(.0066).translateZ(.012).rotateY(-.5),
    cucharita(P).translateX(.155).translateY(.0165).translateZ(.082).rotateY(PI * .92).rotateZ(-.06)
  );
  const pastel = vestir(dib, trozo(1.62, 1.62 + PI * 2 - .86, 46, D), Array.from({ length: 8 }, (_, i) => { const r = azar(i + 3), a = r.entre(.8, 1.7), R = r.entre(.05, .108); return cj(.004, .003, .0035, mate(i % 3 ? '#e3b566' : '#7a4320', .6), [cos(a) * R, .0018, sin(a) * R], { r: .001, giro: [0, r() * 3, 0] }); })); pastel.position.set(X, H + .0014, 0);
  const v = vapor(.17, .22, [X, H + .06, 0], { fuerza: 0 }), ge = gesto(2.5, (k) => { const a = suave(0, .16, k) * (1 - suave(.6, 1, k)), b = sin(k * 34) * .022 * (1 - suave(0, .4, k)) * suave(0, .03, k); v.visible = k < 1; v.fuerza.value = a * .75; v.scale.set(1 + a * .3, 1 + a * .55, 1); pastel.scale.set(1 - b * .5, 1 + b + a * .025, 1 - b * .5); });
  v.visible = false;   // el humo no existe en reposo: el círculo abraza la pieza y no el aire
  return { g: pieza(plato, pastel, v), tocar: ge.tocar, tick(t, dt) { ge.tick(dt); } };
}

/* ---------- Empanadas de horno ---------- */
function empanada(r, L = .098, F = .092, H = .052) {
  const p = r() * 6, q = r() * 6, tono = (c, x, y, z, nx, ny) => { const m = .5 + .5 * sin(x * 58 + p) * sin(z * 64 + q) + .3 * sin(x * 131 + z * 97 + p); c.set('#cf8f3f').lerp(new T.Color('#8c4312'), min(.8, suave(.5, 1, y / H) * (.3 + .45 * m) + .34 * suave(.74, 1.15, m))).lerp(new T.Color('#eac88a'), suave(.36, .02, y / H) * .5); };
  // Media luna: el doblez va atrás (z = 0) y el repulgue sigue la curva de adelante
  const alto = (x, z) => H * max(0, 1 - (x / L) ** 2 - (z / F) ** 2) ** .58 * (.7 + .3 * suave(0, .42, z / F)) + .005, G = receta('#ffffff', .5, 0, .42, .55, 0);
  const masa = parte(rejilla(22, 8, (u, v) => { const a = PI * u, s = 1 - v, x = cos(a) * L * s, z = sin(a) * F * s; return [x, alto(x, z), z]; }), G, { tono });
  const doblez = parte(rejilla(14, 5, (u, v) => { const x = (1 - u * 2) * L * .995, h = alto(x, 0), a = PI * (.5 - v); return [x, h * .5 + sin(a) * h * .5, -cos(a) * h * .5]; }), G, { tono }), fondo = parte(new T.CircleGeometry(1, 14, 0, PI), mate('#a86a30', .7), { giro: [PI / 2, 0, 0], escala: [L * .98, F * .98, 1], en: [0, .003, 0] });
  const N = 14, pliegues = Array.from({ length: N }, (_, i) => { const a = PI * (.035 + .93 * i / (N - 1)), k = .97; return parte(new T.SphereGeometry(1, 6, 5), receta(i % 3 ? '#d39445' : '#bd7a30', .5, 0, .42, .5, 0), { en: [cos(a) * L * k, .0072, sin(a) * F * k], giro: [0, -a - .72, .12], escala: [.0158, .0068, .0082], tono: (c, x, y) => c.lerp(new T.Color('#8a4414'), suave(.001, .0065, y) * .4) }); });
  const hoyo = [[-.03, .034], [.026, .04]].map(([x, z]) => cil(.0024, .0024, .003, mate('#5f3010', 0), [x, alto(x, z) - .0004, z], { seg: 5 }));
  return pieza(masa, doblez, fondo, pliegues, hoyo);
}
function empanadas({ color }) {
  const r = azar(23), dib = hoja('empa', (x) => {
    cuadros(x, 0, 0, 250, 11, '#b5402c'); const q = azar(3); x.fillStyle = '#7f9a4a'; x.beginPath(); x.arc(330, 80, 70, 0, 7); x.fill(); for (let i = 0; i < 300; i++) { const a = q() * 6.3, R = q() * 66; x.fillStyle = q.uno(['#c23a22', '#d9552f', '#e8dcb0', '#4f7a34', '#89a850', '#3e6a2c', '#b5301c']); x.save(); x.translate(330 + cos(a) * R, 80 + sin(a) * R); x.rotate(q() * 6); x.fillRect(-4, -3, 5 + q() * 6, 4 + q() * 4); x.restore(); }
  }, { side: T.DoubleSide }), D = receta('#ffffff', .95, 0, 0, .35, 0, dib), E = esm(color, .62), N = esm('#231f1e', .5), G = receta('#a65a35', .78, 0, .06, .6, .2), W = .4, F = .245;
  const pano = parte(rejilla(18, 12, (u, v) => { const x = (u - .5) * .3, z = (.5 - v) * .205, b = max(0, abs(x) - .1) * .12; return [x + sin(z * 40) * .002, .0085 + .0028 * (1 + sin(x * 44 + z * 21) * sin(z * 52)) * .5 + b, z, .004 + u * .48, .996 - (1 - v) * .48]; }), D);
  const quieto = vestir(dib,
    // Lata enlozada con saltaduras
    recorte(marco(W - .03, F - .03, .025), .006, E, { giro: [-PI / 2, 0, 0], en: [0, .003, 0], bisel: .002, curvas: 4, gasta: .3 }), parte((() => { const c = marco(W - .012, F - .012, .03).getPoints(5), n = c.length; return rejilla(n, 3, (u, v, i, j) => { const p = c[(n - i) % n], k = [1, .955, .955, 1.0][j] ?? 1, y = [.0245, .004, .0062, .0262][j], s = j === 1 || j === 2 ? .955 : 1; return [p.x * s, y, p.y * s * (k === 1 ? 1 : .985)]; }, { cierra: true }); })(), E, { gasta: (x, y) => y > .018 ? .62 : .3 }), ribete(marco(W - .012, F - .012, .03).getPoints(5), .0256, .0024, N),
    pano.translateX(-.035).translateZ(-.002).rotateY(.06),
    pieza(empanada(r, .087, .088, .05)).translateX(-.1).translateY(.022).translateZ(-.086).rotateY(.12).rotateX(.16), pieza(empanada(r, .087, .088, .05)).translateX(.085).translateY(.022).translateZ(-.088).rotateY(-.1).rotateX(.16), pieza(empanada(r, .092, .088, .05)).translateX(-.016).translateY(.048).translateZ(.008).rotateY(-.05).rotateX(.42),
    // Pebre en su pocillo de greda
    pieza(gira([[.0002, .0005], [.02, .0005], [.032, .012], [.036, .028], [.0345, .037], [.0325, .0365], [.0325, .029]], G, [0, 0, 0], { seg: 20, paso: 2 }), parte(pegar(new T.CircleGeometry(.0327, 16), celda(262, 12, 136, 136)), receta('#ffffff', .35, 0, .5, .6, 0, dib), { en: [0, .031, 0], giro: [-PI / 2, 0, 0] })).translateX(.146).translateY(.007).translateZ(.066)
  );
  const v = vapor(.26, .22, [-.03, .075, 0], { fuerza: 0 }), ge = gesto(2.5, (k) => { const a = suave(0, .16, k) * (1 - suave(.6, 1, k)); v.visible = k < 1; v.fuerza.value = a * .85; v.scale.set(1 + a * .15, 1 + a * .6, 1); quieto.position.y = lomo(min(1, k * 5)) * .008; });
  v.visible = false;   // el humo no existe en reposo: el círculo abraza la pieza y no el aire
  return { g: pieza(quieto, v), tocar: ge.tocar, tick(t, dt) { ge.tick(dt); } };
}

/* ---------- Bufanda a medio tejer ---------- */
// Hebras en gris claro, por manojos cruzados: el color va en los vértices
const lana = (x, X, Y, w, h) => { const r = azar(77); x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip(); x.fillStyle = '#8f8f8f'; x.fillRect(X, Y, w, h); for (let n = 0; n < 46; n++) { const a = r.entre(-1.3, 1.3), L = r.entre(50, 120), k = 5 + Math.floor(r() * 4); x.save(); x.translate(X + r() * w, Y + r() * h); x.rotate(a); x.lineCap = 'round'; for (let i = 0; i < k; i++) { const c = 205 + Math.floor(r() * 50); x.strokeStyle = 'rgba(60,60,60,.75)'; x.lineWidth = 6.4; x.beginPath(); x.moveTo(-L / 2, i * 5.2); x.quadraticCurveTo(0, i * 5.2 - 7, L / 2, i * 5.2); x.stroke(); x.strokeStyle = `rgb(${c},${c},${c})`; x.lineWidth = 4; x.stroke(); } x.restore(); } x.restore(); };
function ovillo(R, hex, dib, vueltas, semilla) {
  const r = azar(semilla), W = receta(hex, .95, 0, 0, .5, 0, dib), g = pieza(parte(pegar(new T.SphereGeometry(R * .965, 16, 11), celda(300, 0, 200, 120)), W));
  for (let i = 0; i < vueltas; i++) { const e = r() * 3, f = r() * 3; for (const d of [-1, 0, 1]) { const o = aro(R * Math.sqrt(1 - (d * .085) ** 2) * .985, R * .052, receta(mezcla(hex, i % 2 ? '#1a0f0a' : '#ffffff', .03), .95, 0, 0, .7, 0), [0, 0, d * R * .085], { seg: 22, lados: 3 }); g.add(pieza(o).rotateX(e).rotateY(f)); } } return g;
}
function bufanda({ color }) {
  const clara = LUMA(color), raya = clara ? mezcla(color, '#7a3a22', .55) : '#f0e3c8', dib = hoja('bufa' + color, (x) => {
    // Punto derecho: cada punto es una V; las rayas de otro color cada tantas corridas
    const r = azar(28), cols = 18, filas = 62, w = 288 / cols, h = 504 / filas; for (let f = 0; f < filas; f++) { const banda = f % 20, c = banda > 12 && banda !== 16 ? raya : color; x.fillStyle = mezcla(c, '#1a0f0a', .5); x.fillRect(0, f * h, 288, h + 1); for (let i = 0; i < cols; i++) for (const q of [-1, 1]) { x.save(); x.translate((i + .5) * w + q * w * .235, (f + .5) * h); x.rotate(q * -.5); const k = r() * 5; x.fillStyle = mezcla(c, k > 2 ? '#ffffff' : '#1a0f0a', k > 2 ? (k - 2) * .02 : (3 - k) * .035); x.beginPath(); x.ellipse(0, 0, w * .2, h * .74, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.11)'; x.beginPath(); x.ellipse(-w * .05, -h * .12, w * .07, h * .42, 0, 0, 7); x.fill(); x.restore(); } }
    lana(x, 296, 0, 216, 128);
  }), D = receta('#ffffff', .96, 0, 0, .25, 0, dib), H = receta(color, .95, 0, 0, .6, 0), M = palo('#c08a4e', .55, .2), An = .188, X = -.075, e = .0062;
  // La tira va y vuelve doblada en el asiento y sube apoyada en el ovillo de atrás
  const via = new T.CatmullRomCurve3([[.168, .0095], [.06, .009], [-.1, .009], [-.125, .0165], [-.1, .025], [.05, .0245], [.106, .029], [.119, .039], [.104, .051], [.05, .098], [.0, .152], [-.038, .206]].map(([z, y]) => new T.Vector3(0, y, z)), false, 'centripetal'), P = new T.Vector3(), Ta = new T.Vector3(), LADO = [[-1, .1], [-.94, 1], [-.33, 1], [.33, 1], [.94, 1], [1, .1], [.94, -1], [-.94, -1], [-1, .1]];
  const tira = parte(rejilla(8, 54, (u, v, i) => { via.getPointAt(v, P); via.getTangentAt(v, Ta); const [a, b] = LADO[i], x = a * An / 2 * (1 + .035 * sin(v * 21) - .04 * v) + sin(v * 9) * .004, c = b * e + .0016 * sin(a * 5 + v * 40) * (v > .1 ? 1 : 0); return [x, P.y - Ta.z * c, P.z + Ta.y * c, (.012 + .976 * (a + 1) / 2) * 288 / 512, .02 + v * .975]; }), D);
  const R1 = .069, Pa = [.127, .0725, .075], punta = [X + An / 2 - .012, .212, -.036];
  const quieto = vestir(dib, pieza(tira, Array.from({ length: 11 }, (_, i) => { const x = -An / 2 + .008 + i * (An - .016) / 10, q = sin(i * 2.7) * .006; return cano([[x, .009, .163], [x + q * .5, .0085, .176], [x + q, .0055, .19 + (i % 3) * .004]], (k) => .0034 + .0012 * k, i % 2 ? H : receta(raya, .95, 0, 0, .6, 0), { seg: 3, lados: 4 }); })).translateX(X),
    pieza(ovillo(.082, raya, dib, 2, 5)).translateX(X - .022).translateY(.0855).translateZ(-.108),
    // Hebra que va del ovillo al tejido
    cano([[Pa[0] - .045, Pa[1] + .048, Pa[2] + .022], [Pa[0] - .078, .06, Pa[2] + .034], [.034, .012, Pa[2] + .03], [.027, .02, Pa[2] - .01], [.036, .11, .02], [.028, .19, -.03], punta], .0023, H, { seg: 22, lados: 4 }));
  const aguja = (L) => [cil(.0042, .0042, L - .03, M, [0, 0, 0], { seg: 7, giro: [0, 0, PI / 2], eje: 'y' }), cil(.0042, .0004, .03, M, [L / 2, 0, 0], { seg: 7, giro: [0, 0, PI / 2] }), esf(.0098, receta(clara ? '#b5402c' : '#e8b94a', .35, 0, .7, .1, .2), [-L / 2 + .014, 0, 0], { seg: 9 })];
  // Los puntos vivos van montados en el palillo
  const con = vestir(dib, aguja(.25), Array.from({ length: 15 }, (_, i) => aro(.0068, .0026, H, [-.088 + i * (An - .02) / 14, -.0025, 0], { seg: 7, lados: 4, giro: [0, PI / 2 + .25, 0] }))); con.position.set(X, .2135, -.041); con.rotation.z = .06;
  const otra = vestir(dib, aguja(.23)); const eje = pieza(otra); otra.position.x = -.085; eje.position.set(punta[0] + .006, .2185, -.031); eje.rotation.set(0, .3, -2.36);
  const bola = vestir(dib, ovillo(R1, color, dib, 5, 9)); bola.position.set(...Pa);
  const ge = gesto(2.5, (k) => { const a = suave(0, .08, k) * (1 - suave(.88, 1, k)), t = k * PI * 10; con.rotation.z = .06 + sin(t) * .045 * a; con.position.y = .2135 + max(0, sin(t)) * .003 * a; eje.rotation.z = -2.36 + sin(t + 1.4) * .17 * a; eje.rotation.y = .3 + cos(t) * .16 * a; eje.position.x = punta[0] + .006 + cos(t) * .007 * a; bola.rotation.set(suave(0, 1, k) * PI * 4, 0, 0); });
  return { g: pieza(quieto, con, eje, bola), tocar: ge.tocar, tick(t, dt) { ge.tick(dt); } };
}

/* ---------- Manta a crochet ---------- */
// Cuadros de la abuela: 16 distintos que se repiten. El color pedido manda; los demás lo acompañan
const dibujoManta = (hex) => lienzo(512, 512, (x) => {
  const r = azar(31), claro = LUMA(hex), borde = claro ? '#7a4a3a' : '#f3e8d0', T4 = [hex, mezcla(hex, '#ffffff', .4), mezcla(hex, '#1c1a24', .35), '#e8b94a', '#c9553c', '#e0a096', '#6f8f5b', '#d9773a'], L = 128;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const X = i * L, Y = j * L, cx = X + L / 2, cy = Y + L / 2, n = i + j * 4, vs = [T4[3 + (n * 3 + j) % 5], n % 3 ? T4[3 + (n * 2 + 1 + i) % 5] : T4[2], n % 2 ? borde : T4[1]]; x.fillStyle = mezcla(borde, '#3a2a20', .3); x.fillRect(X, Y, L, L);
    // De afuera hacia adentro: vueltas de abanicos de tres varas
    const vuelta = (R, c, por) => { x.fillStyle = mezcla(c, '#1a120c', .36); x.fillRect(cx - R, cy - R, R * 2, R * 2); const paso = R * 2 / por; for (let l = 0; l < 4; l++) for (let k = 0; k < por; k++) for (const q of [-1, 0, 1]) { x.save(); x.translate(cx, cy); x.rotate(l * PI / 2); x.translate(-R + (k + .5) * paso + q * paso * .27, -R + 6.4); x.rotate(q * -.16); x.fillStyle = mezcla(c, r() > .5 ? '#ffffff' : '#20140c', r() * .16); x.beginPath(); x.ellipse(0, 0, paso * .135, 6.6, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.22)'; x.fillRect(-1, -4.5, 1.6, 7); x.restore(); } };
    vuelta(62, hex, 7); vuelta(48.5, borde, 5); vuelta(35.5, vs[1], 4); vuelta(22.5, vs[2], 2); x.fillStyle = vs[0]; for (let k = 0; k < 8; k++) { x.beginPath(); x.ellipse(cx + cos(k * PI / 4) * 6.5, cy + sin(k * PI / 4) * 6.5, 5.6, 3, k * PI / 4, 0, 7); x.fill(); } x.fillStyle = mezcla(vs[0], '#1a120c', .55); x.beginPath(); x.arc(cx, cy, 2.6, 0, 7); x.fill();
  }
});
function materialManta(hex) {
  const m = conDibujo(dibujoManta(hex)), antes = m.onBeforeCompile, u = m.userData.ola = { ola: { value: -2 }, fuerza: { value: 0 } };
  m.onBeforeCompile = (s, r) => { antes(s, r); Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float ola, fuerza;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nfloat lx = (position.x + position.z * .25 - ola) * 5.2, alza = exp(-lx * lx) * fuerza; objectNormal = normalize(objectNormal + vec3(10.4 * lx * alza, 0., 2.6 * lx * alza));').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += alza;'); }; m.customProgramCacheKey = () => 'manta'; return m;
}
function manta({ color }) {
  const mt = guarda('manta' + color, () => materialManta(color)), A = 1.476, F = 1.07, nx = 50, nz = 32, u = mt.userData.ola;
  // Bultos: dos almohadas atrás, el cuerpo mullido y los bordes que bajan hasta la cama
  const alto = (x, z) => { const cae = suave(0, .12, A / 2 - abs(x)) * suave(0, .16, F / 2 - z) * suave(0, .045, z + F / 2), cojin = .125 * suave(-.02, -.24, z) * suave(.73, .52, abs(x)) * (1 - .4 * Math.exp(-((x / .07) ** 2)));
    return .0015 + cae * (.07 + .011 * sin(x * 7.3 + z * 4) * cos(z * 6.1 - x * 2) + .005 * sin(x * 19 - z * 13) + cojin) + (1 - cae) * .004 * (1 + sin(x * 34 + z * 30)); };
  const g = rejilla(nx, nz, (a, b, i, j) => { let x = (a - .5) * A, z = (.5 - b) * F; const y = alto(x, z), pico = (k) => (k % 2 ? .006 : -.004); if (j === 0 || j === nz) z += pico(i) * (j ? -1 : 1); if (i === 0 || i === nx) x += pico(j) * (i ? 1 : -1); return [x, y, z, a * 2.5, b * 1.75]; });
  const ge = gesto(2.2, (k) => { u.ola.value = -1.15 + 2.3 * k; u.fuerza.value = .06 * suave(0, .12, k) * suave(1, .88, k); });
  return { g: fundir(pieza(parte(g, receta('#ffffff', .97, 0, 0, .3, 0, mt)))), tocar: ge.tocar, tick(t, dt) { ge.tick(dt); } };
}

/* ---------- Álbum de fotos ---------- */
const PAG = [celda(0, 0, 200, 246), celda(204, 0, 200, 246), celda(0, 250, 200, 246), celda(204, 250, 200, 246)];
const figura = (x, X, Y, e, { falda = false, sombrero = false, tono = '#3d2b1e' } = {}) => { x.fillStyle = tono; x.beginPath(); x.ellipse(X, Y - 47 * e, 7.5 * e, 9 * e, 0, 0, 7); x.fill(); x.fillRect(X - 3 * e, Y - 40 * e, 6 * e, 7 * e); x.beginPath(); x.moveTo(X - 11 * e, Y - 33 * e); x.quadraticCurveTo(X, Y - 39 * e, X + 11 * e, Y - 33 * e); falda ? (x.lineTo(X + 7 * e, Y - 19 * e), x.lineTo(X + 14 * e, Y), x.lineTo(X - 14 * e, Y), x.lineTo(X - 7 * e, Y - 19 * e)) : (x.lineTo(X + 9 * e, Y), x.lineTo(X - 9 * e, Y)); x.fill(); if (sombrero) { x.beginPath(); x.ellipse(X, Y - 53 * e, 13 * e, 2.6 * e, 0, 0, 7); x.fill(); x.fillRect(X - 6.5 * e, Y - 60 * e, 13 * e, 7 * e); } };
const CUADROS = {
  novios: (x, w, h) => { figura(x, w * .37, h, h / 70, { sombrero: true }); figura(x, w * .63, h, h / 74, { falda: true, tono: '#f4ead2' }); x.fillStyle = '#f4ead2'; x.globalAlpha = .5; x.beginPath(); x.moveTo(w * .63, h * .2); x.lineTo(w * .92, h); x.lineTo(w * .6, h); x.fill(); x.globalAlpha = 1; },
  cerros: (x, w, h) => { x.fillStyle = '#a58a66'; x.beginPath(); x.moveTo(0, h * .62); x.lineTo(w * .28, h * .26); x.lineTo(w * .46, h * .5); x.lineTo(w * .7, h * .2); x.lineTo(w, h * .56); x.lineTo(w, h); x.lineTo(0, h); x.fill(); x.fillStyle = '#6b5238'; x.fillRect(0, h * .74, w, h); x.fillStyle = '#efe0bf'; x.fillRect(w * .52, h * .6, w * .26, h * .2); x.fillStyle = '#4a3422'; x.beginPath(); x.moveTo(w * .48, h * .61); x.lineTo(w * .65, h * .45); x.lineTo(w * .82, h * .61); x.fill(); figura(x, w * .26, h * .93, h / 170, { falda: true }); },
  familia: (x, w, h) => { [[.16, 70, 0, 1], [.36, 62, 1, 0], [.54, 105, 0, 0], [.7, 66, 1, 0], [.87, 92, 1, 0]].forEach(([a, k, f, s]) => figura(x, w * a, h, h / k, { falda: !!f, sombrero: !!s, tono: f ? '#5b4330' : '#33241a' })); },
  tren: (x, w, h) => { x.fillStyle = '#3a2a1e'; x.fillRect(w * .12, h * .42, w * .5, h * .3); x.fillRect(w * .56, h * .26, w * .26, h * .46); x.fillRect(w * .2, h * .2, w * .07, h * .24); for (const a of [.2, .36, .52, .72]) { x.beginPath(); x.arc(w * a, h * .76, h * .1, 0, 7); x.fill(); } x.fillRect(0, h * .87, w, 3); x.fillStyle = 'rgba(248,238,214,.7)'; for (const [a, b, R] of [[.26, .13, .08], [.38, .09, .1], [.54, .1, .12]]) { x.beginPath(); x.arc(w * a, h * b, h * R, 0, 7); x.fill(); } },
  nino: (x, w, h) => { x.fillStyle = '#8a6f4e'; x.fillRect(0, h * .8, w, h); figura(x, w * .3, h * .95, h / 105); x.fillStyle = '#4a3422'; x.beginPath(); x.moveTo(w * .76, h * .1); x.lineTo(w * .9, h * .27); x.lineTo(w * .76, h * .44); x.lineTo(w * .62, h * .27); x.fill(); x.strokeStyle = '#4a3422'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(w * .4, h * .66); x.quadraticCurveTo(w * .6, h * .66, w * .76, h * .44); x.stroke(); }
};
function pegarFoto(x, X, Y, w, h, g, que, carton) {
  x.save(); x.translate(X, Y); x.rotate(g); x.fillStyle = 'rgba(40,24,12,.35)'; x.fillRect(-w / 2 + 2, -h / 2 + 3, w, h); x.fillStyle = '#f7efdc'; x.fillRect(-w / 2, -h / 2, w, h); const m = 5, W = w - m * 2, H = h - m * 2; x.save(); x.beginPath(); x.rect(-W / 2, -H / 2, W, H); x.clip(); x.translate(-W / 2, -H / 2); const d = x.createLinearGradient(0, 0, 0, H); d.addColorStop(0, '#e3cb9f'); d.addColorStop(1, '#b8946a'); x.fillStyle = d; x.fillRect(0, 0, W, H); CUADROS[que](x, W, H); x.restore();
  // Esquineros
  x.fillStyle = carton; for (const a of [-1, 1]) for (const b of [-1, 1]) { x.beginPath(); x.moveTo(a * (w / 2 + 2), b * (h / 2 + 2)); x.lineTo(a * (w / 2 - 12), b * (h / 2 + 2)); x.lineTo(a * (w / 2 + 2), b * (h / 2 - 12)); x.fill(); } x.restore();
}
function album({ color }) {
  const dib = hoja('album' + color, (x) => {
    const r = azar(15), oscuro = '#2c2622'; PAG.forEach((_, i) => { const X = (i % 2) * 204, Y = i > 1 ? 250 : 0; x.fillStyle = '#e3d2ab'; x.fillRect(X, Y, 200, 246); for (let k = 0; k < 30; k++) { x.fillStyle = `rgba(150,108,60,${r() * .08})`; x.beginPath(); x.arc(X + r() * 200, Y + r() * 246, 5 + r() * 26, 0, 7); x.fill(); } });
    pegarFoto(x, 100, 74, 158, 112, -.03, 'familia', oscuro); pegarFoto(x, 62, 188, 84, 90, .05, 'nino', oscuro); garabato(x, 118, 178, 66, 8, r, '#4a3a5a'); garabato(x, 118, 196, 52, 8, r, '#4a3a5a');
    pegarFoto(x, 304, 98, 122, 160, .035, 'novios', oscuro); garabato(x, 258, 206, 96, 9, r, '#4a3a5a'); garabato(x, 270, 225, 60, 8, r, '#4a3a5a');
    pegarFoto(x, 100, 326, 160, 108, .025, 'cerros', oscuro); garabato(x, 46, 402, 110, 8, r, '#4a3a5a'); pegarFoto(x, 100, 450, 118, 62, -.03, 'tren', oscuro);
    pegarFoto(x, 304, 336, 156, 122, -.035, 'tren', oscuro); pegarFoto(x, 262, 448, 78, 78, .06, 'nino', oscuro); garabato(x, 316, 444, 70, 8, r, '#4a3a5a'); garabato(x, 316, 462, 48, 8, r, '#4a3a5a');
    // Canto de las hojas
    x.fillStyle = '#d8c698'; x.fillRect(410, 0, 102, 60); for (let i = 0; i < 20; i++) { x.fillStyle = i % 2 ? '#a88f63' : '#efe0ba'; x.fillRect(410, i * 3, 102, 1.4); }
  }, { side: T.DoubleSide }), D = receta('#ffffff', .88, 0, 0, .25, 0, dib), C = receta(color, .55, 0, .28, .8, .75), Or = bronce('#d0a04e'), M = palo('#7d4d2e', .4), W = .183, H = .226, CANTO = celda(412, 1, 98, 57);
  // Cada lado sube desde el lomo y se aplana, como un libro gordo abierto
  const lomada = (s) => .006 + .0165 * (1 - Math.exp(-s / .016)) * (1 - .3 * (s / W) ** 2) * min(1, .3 + s / .012);
  const lado = (q, uv) => [parte(rejilla(14, 1, (u, v) => { const s = (q > 0 ? u : 1 - u) * W; return [q * s, v * H, lomada(s), uv[0] + (uv[2] - uv[0]) * u, uv[1] + (uv[3] - uv[1]) * v]; }), D), [0, 1].map((b) => parte(rejilla(14, 1, (u, v) => { const s = (q * (b ? -1 : 1) > 0 ? u : 1 - u) * W; return [q * s, b * H, .004 + (lomada(s) - .004) * (b ? v : 1 - v) , CANTO[0] + u * .15, CANTO[1] + v * .1]; }), D)), parte(rejilla(1, 1, (u, v) => [q * W, v * H, .004 + (lomada(W) - .004) * (q > 0 ? 1 - u : u), CANTO[0] + .02, CANTO[1] + u * .1]), D)];
  const libro = pieza([-1, 1].map((q) => [cj(W + .013, H + .024, .005, C, [q * (W / 2 + .0095), H / 2, .0015], { r: .0024 }), [0, 1].map((b) => recorte(new T.Shape([[0, 0], [-.034 * q, 0], [0, b ? -.034 : .034]].map(([a, c]) => new T.Vector2(a, c))), .0072, Or, { bisel: .0008, en: [q * (W + .0172), b ? H + .0125 : -.0125, -.002] }))]), cj(.016, H + .024, .007, C, [0, H / 2, -.0005], { r: .003 }), lado(-1, PAG[0]), lado(1, PAG[3]),
    // Cinta que marca la página
    cano([[.0, H + .004, .004], [.004, H * .6, .0105], [.001, .02, .01], [.006, -.02, .012]], .0017, mate('#b5402c', .2), { seg: 8, lados: 4, escala: [1.6, 1, .6] }));
  const inc = (g) => { g.position.set(0, .0355, .058); g.rotation.x = -.56; return g; };
  const quieto = vestir(dib, inc(libro),
    // Atril de mesa
    cj(.33, .012, .034, M, [0, .012, .067], { r: .003, giro: [-.12, 0, 0] }), cj(.33, .018, .006, M, [0, .021, .0865], { r: .0025, giro: [-.12, 0, 0] }), [-.11, .11].map((x) => [cj(.02, .235, .01, M, [x, .115, .008], { r: .003, eje: 'y', giro: [-.56, 0, 0] }), cj(.018, .2, .009, M, [x, .099, -.084], { r: .003, eje: 'y', giro: [.21, 0, 0] })]), cj(.24, .014, .008, M, [0, .07, -.09], { r: .003, giro: [.21, 0, 0] }), [-.13, .13].map((x) => cil(.007, .008, .008, M, [x, .004, .067], { seg: 8 })));
  const suelta = vestir(dib, dosCaras(W - .002, H - .004, 12, 1, PAG[1], PAG[2], D)), dobla = papel(suelta), g = inc(pieza(suelta)), pas = (W - .002) / 12;
  const pose = (fi) => { const X = [0], Z = [0], A = []; let a = fi; for (let i = 0; i <= 12; i++) { const s = i / 12; a = fi - sin(fi) * (.95 * s - .2) * (fi > PI / 2 ? .8 : 1); A.push(a); X.push(X[i] + cos(a) * pas); Z.push(Z[i] + sin(a) * pas); } dobla((x, y, q) => { const i = min(12, Math.round(x / pas)), c = abs(cos(fi)) ** 2, pend = (lomada(x + .001) - lomada(max(0, x - .001))) / .002 * c, n = hypot(1, pend), sg = cos(A[i]); q[0] = X[i]; q[1] = y + .002; q[2] = Z[i] + lomada(x) * c + .0022 + .004 * (1 - c); q[3] = (-sin(A[i]) - pend) / n; q[4] = 0; q[5] = sg / n; }); }; pose(0);
  const ge = gesto(2.5, (k) => pose(k >= 1 ? 0 : PI * (suave(.03, .42, k) - suave(.6, .98, k))));
  return { g: pieza(quieto, g), tocar: ge.tocar, tick(t, dt) { ge.tick(dt); } };
}

/* ---------- Carta sobre su sobre ---------- */
function carta({ color, nombreColor }) {
  const papelC = LUMA(color) ? mezcla(color, '#fff6e2', .55) : '#f2e6c8', cinta = nombreColor === 'crema' || nombreColor === 'blanco' ? '#b5402c' : color;
  const dib = hoja('carta' + color, (x) => {
    const r = azar(41), vejez = (X, Y, w, h) => { for (let k = 0; k < 40; k++) { x.fillStyle = `rgba(160,112,56,${r() * .07})`; x.beginPath(); x.arc(X + r() * w, Y + r() * h, 5 + r() * 34, 0, 7); x.fill(); } };
    // Carta por delante y por detrás
    x.fillStyle = papelC; x.fillRect(0, 0, 200, 320); vejez(0, 0, 200, 320); garabato(x, 112, 24, 72, 8, r, '#2d3a6b'); garabato(x, 16, 48, 84, 11, r, '#2d3a6b', 2); for (let i = 0; i < 13; i++) garabato(x, i ? 14 : 30, 72 + i * 15.6, i === 12 ? 96 : r.entre(150, 172), 8.6, r, '#2d3a6b', 1.7); garabato(x, 96, 296, 82, 15, r, '#2d3a6b', 2.2); x.fillStyle = 'rgba(120,84,44,.2)'; for (const y of [106, 213]) x.fillRect(0, y, 200, 2);
    x.fillStyle = mezcla(papelC, '#a9875a', .12); x.fillRect(204, 0, 60, 320);
    // Sobre aéreo con estampilla y timbre
    x.fillStyle = '#f5ecd6'; x.fillRect(268, 0, 244, 160); vejez(268, 0, 244, 160); x.save(); x.beginPath(); x.rect(268, 0, 244, 160); x.rect(277, 9, 226, 142); x.clip('evenodd'); for (let i = -10; i < 30; i++) { x.fillStyle = ['#b5402c', '#f5ecd6', '#33548a', '#f5ecd6'][(i + 12) % 4]; x.beginPath(); x.moveTo(268 + i * 12, 0); x.lineTo(280 + i * 12, 0); x.lineTo(280 + i * 12 - 60, 160); x.lineTo(268 + i * 12 - 60, 160); x.fill(); } x.restore();
    garabato(x, 300, 82, 104, 12, r, '#2b2b45', 2.2); garabato(x, 318, 106, 110, 10, r, '#2b2b45', 1.9); garabato(x, 336, 128, 84, 10, r, '#2b2b45', 1.9);
    x.fillStyle = '#fbf6e8'; x.fillRect(440, 18, 52, 62); x.fillStyle = '#f5ecd6'; for (let i = 0; i < 9; i++) for (const y of [18, 80]) { x.beginPath(); x.arc(442 + i * 6, y, 2, 0, 7); x.fill(); } for (let i = 0; i < 11; i++) for (const X of [440, 492]) { x.beginPath(); x.arc(X, 20 + i * 6, 2, 0, 7); x.fill(); } x.fillStyle = '#3f7f86'; x.fillRect(445, 23, 42, 52); x.fillStyle = '#e9d9a8'; x.beginPath(); x.moveTo(445, 66); x.lineTo(458, 46); x.lineTo(466, 56); x.lineTo(476, 40); x.lineTo(487, 60); x.lineTo(487, 75); x.lineTo(445, 75); x.fill(); x.fillStyle = '#b5402c'; x.fillRect(445, 69, 42, 6); x.fillStyle = '#fbf6e8'; letra(x, 'CHILE', 9, 466, 31, { peso: 700 });
    x.strokeStyle = 'rgba(40,34,44,.72)'; x.lineWidth = 2.2; x.beginPath(); x.arc(424, 46, 23, 0, 7); x.stroke(); x.lineWidth = 1.2; x.beginPath(); x.arc(424, 46, 15, 0, 7); x.stroke(); x.fillStyle = 'rgba(40,34,44,.72)'; letra(x, '12 MAY', 8, 424, 43, { peso: 700, gira: -.15 }); letra(x, '1958', 8, 425, 52, { peso: 700, gira: -.15 }); x.lineWidth = 2; for (let i = 0; i < 4; i++) { x.beginPath(); for (let a = 0; a < 48; a += 4) x.lineTo(446 + a, 32 + i * 9 + sin(a * .35) * 3); x.stroke(); }
    // Cantos del atado de cartas
    x.fillStyle = '#e6d6b0'; x.fillRect(268, 164, 244, 60); for (let i = 0; i < 14; i++) { x.fillStyle = r.uno(['#b9a075', '#f3e8cc', '#cdb68a', '#9f845a']); x.fillRect(268, 166 + i * 4.2, 244, 1.8); }
  }, { side: T.DoubleSide }), D = receta('#ffffff', .92, 0, 0, .3, 0, dib), S = receta('#ffffff', .92, 0, 0, .3, 0, dib), Ci = receta(cinta, .5, 0, .25, .1, .1), SOBRE = celda(268, 0, 244, 160), CANT = celda(270, 165, 240, 58), Ti = receta('#2e4a5a', .2, 0, .9, .05, .1);
  const cinco = [0, 1, 2, 3, 4].map((i) => { const g = cj(.2 - (i * 7 % 3) * .006, .124 - (i * 5 % 4) * .004, .0085, mate(['#e6d4aa', '#efe3c6', '#dcc698', '#ecdcb6', '#e2cfa0'][i], .5), [(i % 2) * .004 - .002, .062 - (i * 5 % 4) * .002, -.058 - i * .0092], { r: .0015 }); return g; });
  const quieto = vestir(dib,
    pieza(cinco, cj(.0125, .1275, .05, Ci, [.05, .0636, -.0762], { r: .002 }), cj(.204, .0125, .05, Ci, [0, .078, -.0762], { r: .002 }), [-1, 1].map((q) => cano([[.05, .1285, -.074], [.05 + q * .017, .147, -.07], [.05 + q * .033, .141, -.066], [.05 + q * .02, .128, -.07], [.05, .1285, -.073]], .0033, Ci, { seg: 9, lados: 4, escala: [1, 1, 1] })), esf(.0055, Ci, [.05, .13, -.0735], { seg: 7 })).translateX(-.035).rotateY(.05),
    // Sobre apoyado en el atado
    pieza(parte(pegar(new T.PlaneGeometry(.224, .147), SOBRE), S, { en: [0, .0735, .0016] }), cj(.224, .147, .0028, mate('#eadcba', .4), [0, .0735, 0], { r: .001 })).translateX(-.012).translateY(.0012).translateZ(-.0115).rotateY(-.03).rotateX(-.27),
    // Tintero con su pluma
    pieza(gira([[.0002, .0005], [.026, .0005], [.029, .005], [.028, .026], [.02, .034], [.0135, .037], [.0135, .044], [.0165, .046], [.0155, .05], [.011, .05], [.0105, .042]], Ti, [0, 0, 0], { seg: 18, paso: 1 }), parte(new T.CircleGeometry(.0112, 10), receta('#141728', .1, 0, 1, 0, 0), { en: [0, .043, 0], giro: [-PI / 2, 0, 0] }),
      pieza(cano([[0, .012, 0], [.002, .09, 0], [.012, .17, 0], [.036, .245, 0]], (k) => .0024 - .0015 * k, mate('#efe2c0', .1), { seg: 8, lados: 4 }), parte(rejilla(8, 12, (u, v) => { const y = .085 + v * .17, c = .0015 + .034 * ((y - .085) / .17) ** 2.1 * 1.05, w = .021 * suave(0, .22, v) * (1 - .92 * suave(.55, 1, v)), a = u * 2 - 1, muesca = (Math.round(v * 12) % 3 === 1 && abs(a) > .6) ? .82 : 1; return [c + a * w * muesca * (a > 0 ? .8 : 1), y + abs(a) * .012 - .006 * a, -abs(a) * .006]; }), receta(cinta, .8, 0, 0, -.35, 0), { tono: (c, x, y) => c.lerp(new T.Color('#fff4de'), .55 * suave(.15, .085, y)) })).rotateZ(.06).rotateY(-.25)).translateX(.16).translateZ(-.01));
  const AL = .232, AN = .145, hojaC = vestir(dib, dosCaras(AN, AL, 1, 12, celda(0, 0, 200, 320), celda(206, 4, 54, 312), D, .0005)), dobla = papel(hojaC), g = pieza(hojaC); g.rotation.y = .1;
  // Tres paños: el de abajo casi acostado, el del medio sube y el de arriba se apoya en el sobre. `a` la abre
  const paso = AL / 12, QUIETA = [.13, .86, 1.22], pose = (a) => { const Y = [0], Zz = [0], G = []; for (let i = 0; i <= 12; i++) { const k = i / 12 * 3, n = min(2, Math.floor(k)), f = QUIETA[n] + (1.3 - QUIETA[n]) * a, sig = QUIETA[min(2, n + 1)] + (1.3 - QUIETA[min(2, n + 1)]) * a, mz = suave(.8, 1, k - n) * .5, an = suave(.2, 0, k - n) * .5, ant = QUIETA[max(0, n - 1)] + (1.3 - QUIETA[max(0, n - 1)]) * a; const ang = f + (sig - f) * mz + (ant - f) * an; G.push(ang); Y.push(Y[i] + sin(ang) * paso); Zz.push(Zz[i] - cos(ang) * paso); } dobla((x, y, q) => { const i = Math.round(y / paso), cur = ((x / AN - .5) ** 2 - .25) * .012 * (1 - a); q[0] = x - AN / 2; q[1] = Y[i]; q[2] = Zz[i] + cur; q[3] = 0; q[4] = cos(G[i]); q[5] = sin(G[i]); }); };
  const pon = (a, k = 0) => { pose(a); g.position.set(-.07 + a * .02, .0016 + a * .085, .112 - a * .035); g.rotation.set(sin(k * 14) * .05 * a, .1 - a * .1, sin(k * 10) * .03 * a); }; pon(0);
  const ge = gesto(2.5, (k) => pon(suave(.02, .3, k) * (1 - suave(.72, .98, k)), k));
  return { g: pieza(quieto, g), tocar: ge.tocar, tick(t, dt) { ge.tick(dt); } };
}

/* ---------- Maleta de los años 50 ---------- */
const RELOJ = [celda(0, 0, 250, 150), celda(254, 0, 150, 150), celda(0, 154, 200, 116), celda(204, 154, 150, 150)];
const dibujoMaleta = (x) => {
  const r = azar(19), gasta = (X, Y, w, h) => { for (let i = 0; i < 26; i++) { x.strokeStyle = `rgba(70,44,24,${r() * .3})`; x.lineWidth = .6 + r() * 2; const a = X + r() * w, b = Y + r() * h; x.beginPath(); x.moveTo(a, b); x.lineTo(a + (r() - .5) * 70, b + (r() - .5) * 60); x.stroke(); } };
  x.clearRect(0, 0, 512, 310);
  x.fillStyle = '#f0e2bd'; x.fillRect(0, 0, 250, 150); x.fillStyle = '#2f5d6b'; x.fillRect(8, 8, 234, 134); x.fillStyle = '#e8b94a'; x.beginPath(); x.arc(196, 52, 27, 0, 7); x.fill(); x.fillStyle = '#1d3a45'; x.beginPath(); x.moveTo(8, 98); x.lineTo(58, 48); x.lineTo(92, 80); x.lineTo(140, 38); x.lineTo(242, 100); x.lineTo(242, 142); x.lineTo(8, 142); x.fill(); x.fillStyle = '#f0e2bd'; x.beginPath(); x.moveTo(140, 38); x.lineTo(122, 54); x.lineTo(136, 52); x.lineTo(144, 60); x.lineTo(158, 49); x.fill(); letra(x, 'TEMUCO', 44, 125, 118, { peso: 800, f: 'Georgia, serif' }); gasta(0, 0, 250, 150);
  x.fillStyle = '#b5402c'; x.beginPath(); x.arc(329, 75, 74, 0, 7); x.fill(); x.fillStyle = '#f3e6c6'; x.beginPath(); x.arc(329, 75, 65, 0, 7); x.fill(); x.fillStyle = '#b5402c'; x.fillRect(262, 54, 134, 42); x.fillStyle = '#f3e6c6'; letra(x, 'CHILLÁN', 31, 329, 76, { peso: 800 }); x.fillStyle = '#7a2a1c'; letra(x, 'FF. CC.', 22, 329, 36, { peso: 700 }); letra(x, 'DEL SUR', 17, 329, 115, { peso: 700 });
  x.fillStyle = '#e6c98a'; x.fillRect(0, 154, 200, 116); x.strokeStyle = x.fillStyle = '#4a2f1c'; x.lineWidth = 4; x.strokeRect(9, 163, 182, 98); letra(x, 'ESTACIÓN', 26, 100, 186, { peso: 700 }); letra(x, 'CENTRAL', 33, 100, 216, { peso: 800 }); x.fillStyle = '#b5402c'; letra(x, '3ª CLASE', 21, 100, 245, { peso: 700 }); gasta(0, 154, 200, 116);
  x.fillStyle = '#3f6a48'; x.beginPath(); for (let i = 0; i < 24; i++) { const a = i / 24 * PI * 2, R = i % 2 ? 74 : 66; x.lineTo(279 + cos(a) * R, 229 + sin(a) * R); } x.fill(); x.fillStyle = '#f0e2bd'; x.beginPath(); x.arc(279, 229, 54, 0, 7); x.fill(); x.fillStyle = '#26432d'; x.fillRect(243, 218, 50, 20); x.fillRect(286, 204, 26, 34); x.fillRect(250, 203, 8, 16); for (const a of [252, 270, 288, 304]) { x.beginPath(); x.arc(a, 241, 7.5, 0, 7); x.fill(); } x.beginPath(); x.arc(262, 194, 7, 0, 7); x.arc(274, 189, 9, 0, 7); x.fill();
};
function maleta({ color }) {
  const dib = hoja('maleta', dibujoMaleta, { alphaTest: .5 }), W = .64, H = .425, Pt = .118, Pl = .08, Rr = .05, Cu = receta(color, .58, 0, .22, 1, .3), Co = receta(mezcla(color, '#1a0d06', .45), .5, 0, .35, .8, .6), Fo = receta('#c9a878', .95, 0, 0, .5, 0), B = bronce('#c99a4e'), D = receta('#ffffff', .8, 0, 0, .3, 0, dib), y0 = .008, cy = y0 + H / 2, zc = .02;
  const caja = (z, f, t) => recorte(marco(W, H, Rr, 0, cy), f, t, { en: [0, 0, z], bisel: .007, curvas: 5, gasta: (x, y, zz) => abs(x) > W / 2 - .03 || abs(y - cy) > H / 2 - .03 ? .22 : 0 });
  const filete = (z, f = .009) => recorte((() => { const s = marco(W + .008, H + .008, Rr + .004, 0, cy); s.holes.push(marco(W - .02, H - .02, Rr - .01, 0, cy, T.Path)); return s; })(), f, Co, { en: [0, 0, z], bisel: .002, curvas: 4, gasta: .5 });
  const esquinas = (z, f, abajo = true) => [-1, 1].map((q) => { const s = new T.Shape(), a = W / 2 + .003, b = H / 2 + .003, l = .088; s.moveTo(q * (a - l), b); s.lineTo(q * (a - Rr), b); s.absarc(q * (a - Rr), b - Rr, Rr, PI / 2, q > 0 ? 0 : PI, q > 0); s.lineTo(q * a, b - l); s.quadraticCurveTo(q * (a - .034), b - .034, q * (a - l), b); return (abajo ? [0, PI] : [0]).map((g) => pieza(recorte(s, f, Co, { bisel: .002, curvas: 4, gasta: .55 })).translateY(cy).translateZ(z).rotateZ(g)); });
  const correa = (x, z0, z1) => [cj(.038, .006, z1 - z0, Co, [x, y0 + H + .003, (z0 + z1) / 2], { r: .002, gasta: .5 })];
  const paja = (c, x, y, z) => { const R = hypot(x, z); c.multiplyScalar(.86 + .16 * sin(R * 900) + .06 * sin(Math.atan2(z, x) * 40)); };
  const cuerpo = vestir(dib, caja(zc - Pt, Pt - .004, Cu), filete(zc - .011), esquinas(zc - Pt - .002, .02, false), [-.19, .19].map((x) => correa(x, zc - Pt - .004, zc - .002)),
    // Asa de cuero con sus argollas
    [-.062, .062].map((x) => [cj(.03, .007, .03, B, [x, y0 + H + .003, zc - .06], { r: .002 }), aro(.0105, .0028, B, [x, y0 + H + .013, zc - .06], { seg: 12, lados: 4 })]), cano([[-.063, y0 + H + .018, zc - .06], [-.052, y0 + H + .043, zc - .06], [0, y0 + H + .052, zc - .06], [.052, y0 + H + .043, zc - .06], [.063, y0 + H + .018, zc - .06]], (k) => .0065 + .005 * lomo(k), Co, { seg: 14, lados: 7, gasta: .6 }),
    [-.25, .25].map((x) => [-.075, 0].map((z) => cil(.011, .009, .009, B, [x, .0045, zc + z - .012], { seg: 8 }))),
    // La chupalla, sobre la maleta
    pieza(gira([[.128, .003], [.1285, .006], [.124, .0075], [.078, .0065], [.0735, .012], [.071, .056], [.064, .066], [.03, .07], [.0002, .0705]], receta('#dcb873', .9, 0, 0, .8, .15), [0, 0, 0], { seg: 28, paso: 1.3, tono: paja }), gira([[.0002, .002], [.128, .003]], mate('#b8935a', .8), [0, 0, 0], { seg: 24, recto: true, escala: [1, -1, 1] }), gira([[.0752, .0095], [.0745, .024], [.0738, .03]], mate('#2b1d18', .2), [0, 0, 0], { seg: 26, recto: true })).translateX(.206).translateY(y0 + H + .008).translateZ(zc - .052).rotateY(.4).rotateZ(-.03));
  const frente = Pl, tapa = vestir(dib, pieza(caja(zc + .004, Pl - .004, Cu), filete(zc + .002), esquinas(zc + Pl - .018, .02), [-.19, .19].map((x) => [correa(x, zc + .002, zc + frente + .002), cj(.038, H + .004, .005, Co, [x, cy, zc + frente + .0065], { r: .002, gasta: .55 }), recorte((() => { const s = marco(.056, .042, .006); s.holes.push(marco(.04, .027, .003, 0, 0, T.Path)); return s; })(), .006, B, { en: [x, cy + .085, zc + frente + .009], bisel: .0012, curvas: 2 }), cj(.004, .034, .004, B, [x, cy + .083, zc + frente + .0135], { r: .001 }), cj(.043, .012, .004, Co, [x, cy + .045, zc + frente + .0095], { r: .0015 }), [0, 1, 2].map((i) => cil(.0026, .0026, .002, mate('#120a06', 0), [x, cy + .02 - i * .026, zc + frente + .0092], { seg: 6, giro: [PI / 2, 0, 0] }))]),
    [-.1, .1].map((x) => [cj(.05, .034, .005, B, [x, y0 + H - .022, zc + frente + .005], { r: .003 }), cj(.018, .026, .008, B, [x, y0 + H - .016, zc + frente + .008], { r: .003 })]),
    [[0, .19, .11, 0, .03, .064], [1, .118, .118, -.012, .128, -.2], [2, .124, .072, -.262, .118, .12], [3, .1, .1, .258, .05, .16], [2, .11, .064, .265, .29, -.09]].map(([i, w, h, x, y, g]) => calco(w, h, RELOJ[i], D, { en: [x, y0 + y + h / 2, zc + frente + .0078], giro: [0, 0, g] }))).translateY(-y0).translateZ(-zc - Pl));
  const eje = pieza(tapa); eje.position.set(0, y0, zc + Pl);
  // Luz guardada: el forro encendido y el haz que se escapa por la rendija
  const luzM = mat.luz('#ffb85a', { dia: .12, noche: .2 }), dentro = new T.Mesh(new T.ShapeGeometry(marco(W - .03, H - .03, Rr - .012, 0, cy), 5).translate(0, 0, zc + .0045), luzM); dentro.receiveShadow = false; dentro.visible = false;
  const uh = { a: { value: 0 }, tiempo: VIDA.tiempo }, haz = efecto(new T.Mesh(mergeGeometries([0, 1, 2, 3].map((i) => { const g = new T.PlaneGeometry(W - .06 + i * .03, .3, 1, 1); g.translate(0, .15, 0); g.rotateX(.05 + i * .13); g.translate(0, y0 + H - .012, zc + .012 + i * .016); return g; })), new T.ShaderMaterial({ uniforms: uh, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 q; uniform float a, tiempo; ${RUIDO} void main(){ float x = (q.x - .5) * (1. - q.y * .25), r = .55 + .45 * ru(vec3(x * 22., tiempo * .5, 2.)); gl_FragColor = vec4(vec3(1., .66, .26), a * pow(clamp(1. - q.y, 0., 1.), 1.5) * smoothstep(0., .1, q.x) * smoothstep(1., .9, q.x) * r * .42); }` }))); haz.visible = false;
  const ge = gesto(2.5, (k) => { const a = suave(0, .28, k) * (1 - suave(.74, .97, k)); eje.rotation.x = a * .24 + sin(k * 34) * .012 * a * (1 - k); dentro.visible = haz.visible = a > .002; uh.a.value = a; luzM.userData.pulso = .4 + a * 9; });
  return { g: pieza(cuerpo, eje, dentro, haz), tocar: ge.tocar, tick(t, dt) { ge.tick(dt); } };
}

export const SABOR = { mermelada, queque, empanadas, bufanda, manta, album, carta, maleta };
