// La casona: lo que convierte cuatro habitaciones y un patio en UNA casa abierta como casa de muñecas, y el campo que la rodea.
// Todo lo quieto se arma a mano en pocas mallas, con el color en los vértices. `horno` es luz de lámpara ya calculada: no cuesta nada y se apaga con la casa
import { T, VIDA, VIVA, azar, lienzo, mat, muchos, suave } from './base.js';
import { HABITACIONES, PARADO } from './catalogo.js';
const { sin, cos, abs, max, min, PI, hypot, floor } = Math, mezcla = (a, b, k) => a + (b - a) * k, V3 = (...a) => new T.Vector3(...a);

/* ---------- Medidas ---------- */
const X0 = -8.92, X1 = 3.05, XC = -2.95, ZF = 2.1, ZA = -2.5, SUELO = -.3;          // por fuera; ZF: donde terminan las habitaciones
const MUROS = [[X0, -8.6], [-3.2, -2.7], [2.7, X1]];                               // cantos cortados: tapan el espesor de cada habitación
const PEND = .265, CUMBRE = 5.99 + PEND * (X1 - XC), techo = (x) => CUMBRE - PEND * abs(x - XC), INCL = Math.atan(PEND), ALERO = .36, ZT0 = -2.86, ZT1 = 2.28;
const FAROL = V3(XC + .62, 6.72, 1.35);

/* ---------- Ruido ---------- */
const az2 = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function ruido(x, y) { const i = floor(x), j = floor(y), u = suave(0, 1, x - i), v = suave(0, 1, y - j); return mezcla(mezcla(az2(i, j), az2(i + 1, j), u), mezcla(az2(i, j + 1), az2(i + 1, j + 1), u), v); }
const nube = (x, y, n = 4) => { let s = 0, a = .5; for (let i = 0; i < n; i++) { s += ruido(x, y) * a; x = x * 2.03 + 11; y = y * 2.03 + 7; a *= .5; } return s / (1 - .5 ** n); };

/* ---------- Mallas a mano ---------- */
// Una masa junta muchas formas en una sola malla. La textura se reparte en metros, a lo largo de cada pieza
function masa(semilla = 1) {
  const P = [], N = [], U = [], C = [], H = [], r = azar(semilla), c = new T.Color(), v = V3(), n = V3(), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), NM = new T.Matrix3();
  const yo = {
    // op: r (giro), s (escala), var (cuánto varía el tono), rep (textura por metro), horno (x, y, z, normal) → luz, tono (x, y, z) → oscurece
    pon(geo, hex, p = [0, 0, 0], { r: giro = [0, 0, 0], s = 1, var: va = .16, rep = 1, horno = null, tono = null } = {}) {
      const g = geo.index ? geo.toNonIndexed() : geo, A = g.attributes.position, B = g.attributes.normal, k0 = 1 + (r() - .5) * va, u0 = r() * 3, v0 = r() * 3, S = Array.isArray(s) ? s : [s, s, s];
      if (!geo.boundingBox) geo.computeBoundingBox(); const t = geo.boundingBox.getSize(v).toArray().map((x, i) => x * S[i]), L = t.indexOf(max(...t));
      M.compose(V3(...p), giro.isQuaternion ? giro : Q.setFromEuler(E.set(...giro)), V3(...S)); NM.getNormalMatrix(M);
      for (let i = 0; i < A.count; i++) {
        const l = [A.getX(i) * S[0], A.getY(i) * S[1], A.getZ(i) * S[2]], ln = [abs(B.getX(i)), abs(B.getY(i)), abs(B.getZ(i))], d = ln.indexOf(max(...ln)), [e, f] = [0, 1, 2].filter((q) => q !== d).sort((a, b) => (b === L) - (a === L));
        U.push(l[e] * rep + u0, l[f] * rep + v0); v.fromBufferAttribute(A, i).applyMatrix4(M); n.fromBufferAttribute(B, i).applyMatrix3(NM).normalize(); P.push(v.x, v.y, v.z); N.push(n.x, n.y, n.z);
        const k = k0 * (tono ? tono(v.x, v.y, v.z) : 1); c.set(hex); C.push(c.r * k, c.g * k, c.b * k); H.push(horno ? horno(v, n) : 0);
      }
      return yo;
    },
    // Madero de a hasta b, con los cuatro cantos rebajados
    viga(a, b, w, h, hex, op = {}) { const A = V3(...a), B = V3(...b), l = A.distanceTo(B), z = B.clone().sub(A).normalize(), x = V3().crossVectors(abs(z.y) > .99 ? V3(0, 0, 1) : V3(0, 1, 0), z).normalize(), y = V3().crossVectors(z, x); return yo.pon(madero(w, h, l), hex, A.add(B).multiplyScalar(.5).toArray(), { ...op, r: new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z)) }); },
    malla(m, { sombra = true } = {}) { const g = new T.BufferGeometry(); for (const [k, a, t] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', C, 3], ['horno', H, 1]]) g.setAttribute(k, new T.Float32BufferAttribute(a, t)); const o = new T.Mesh(g, m); o.castShadow = sombra; o.receiveShadow = true; return o; }
  };
  return yo;
}
const guardadas = new Map(), una = (k, f) => { if (!guardadas.has(k)) guardadas.set(k, f()); return guardadas.get(k); };
const caras = (t) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(t.flat(2), 3)); g.computeVertexNormals(); return g; };
const cuadro = (a, b, c, d) => [a, b, c, a, c, d];
// Bloque que solo se ve de frente: cara, chaflán y costados, sin espalda
const bloque = (w, h, d = .06, b = .009) => una(`b${w.toFixed(3)},${h.toFixed(3)},${d},${b}`, () => { const x = w / 2, y = h / 2, q = (i, z) => [[-i[0], -i[1], z], [i[0], -i[1], z], [i[0], i[1], z], [-i[0], i[1], z]], F = q([x - b, y - b], d / 2), M = q([x, y], d / 2 - b), A = q([x, y], -d / 2), t = [cuadro(...F)]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; t.push(cuadro(M[i], M[j], F[j], F[i]), cuadro(A[i], A[j], M[j], M[i])); } return caras(t); });
const madero = (w, h, l) => una(`m${w},${h},${l.toFixed(3)}`, () => { const b = min(w, h) * .13, x = w / 2, y = h / 2, o = [[x - b, -y], [x, -y + b], [x, y - b], [x - b, y], [-x + b, y], [-x, y - b], [-x, -y + b], [-x + b, -y]], t = []; for (let i = 0; i < 8; i++) { const [a, c] = [o[i], o[(i + 1) % 8]]; t.push(cuadro([...c, l / 2], [...a, l / 2], [...a, -l / 2], [...c, -l / 2])); if (i > 0 && i < 7) t.push([[...o[0], l / 2], [...a, l / 2], [...c, l / 2]], [[...o[0], -l / 2], [...c, -l / 2], [...a, -l / 2]]); } return caras(t); });
const cubo = new T.BoxGeometry(1, 1, 1), bolita = new T.SphereGeometry(1, 9, 7), bolilla = new T.SphereGeometry(1, 7, 5), chispa = new T.OctahedronGeometry(1), cono = new T.ConeGeometry(1, 1, 8), tarro = (a, b, h, n = 10) => una(`t${a},${b},${h},${n}`, () => new T.CylinderGeometry(a, b, h, n));

/* ---------- Materiales ---------- */
// Cálido donde llega la lámpara del entretecho o el resplandor de las piezas
function conHorno(m) {
  m.color.set('#fff'); m.vertexColors = true; m.onBeforeCompile = (s) => { s.uniforms.uN = VIDA.noche;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float horno; varying float vH;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = horno;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH; uniform float uN;').replace('#include <color_fragment>', `#include <color_fragment>\n${LUNA}`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vH * diffuseColor.rgb;'); }; return m;
}
// De noche el ojo se acostumbra: se levantan los tonos oscuros
const LUNA = '{ diffuseColor.rgb = max(diffuseColor.rgb, vec3(0.)); vec3 q = pow(diffuseColor.rgb, vec3(.72)) * 1.08; diffuseColor.rgb = mix(diffuseColor.rgb, q, uN); }';
export const conLuna = (m) => { m.onBeforeCompile = (s) => { s.uniforms.uN = VIDA.noche; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uN;').replace('#include <color_fragment>', `#include <color_fragment>\n${LUNA}`); }; return m; };
const texBarro = () => lienzo(512, 512, (g, w, h) => {
  const r = azar(5); g.fillStyle = '#e6ded2'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) { const x = r() * w, y = r() * h, R = r.entre(8, 60), k = r() > .5 ? 255 : 130; for (const [a, b] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) { const d = g.createRadialGradient(x + a, y + b, 0, x + a, y + b, R); d.addColorStop(0, `rgba(${k},${k - 12},${k - 26},.13)`); d.addColorStop(1, `rgba(${k},${k - 12},${k - 26},0)`); g.fillStyle = d; g.fillRect(x + a - R, y + b - R, R * 2, R * 2); } }
  for (let i = 0; i < 900; i++) { const a = r() * PI, l = r.entre(3, 15), x = r() * w, y = r() * h; g.strokeStyle = r() > .4 ? `rgba(255,238,190,${r.entre(.2, .6)})` : `rgba(70,46,28,${r.entre(.15, .4)})`; g.lineWidth = r.entre(.8, 1.9); g.beginPath(); g.moveTo(x, y); g.lineTo(x + cos(a) * l, y + sin(a) * l); g.stroke(); }   // paja del adobe
});

/* ---------- La casa ---------- */
const ADOBE = ['#b08a60', '#a88159', '#b79168', '#a27b55', '#b28658'], LADRILLO = ['#b5613f', '#a65438', '#c17350', '#974a33', '#b96a4a'], PIEDRA = ['#8b8478', '#7a7368', '#989083', '#857a6a', '#6f6a62'], TABLON = ['#a57c54', '#96704a', '#b0885f', '#8b6643'];
// Resplandor de la pieza que alcanza el canto: solo cerca del borde interior
function canto(barro, madera) {
  const r = azar(41), borde = (x, y) => { let d = 9; for (const [a, b] of MUROS) if (x > a - .02 && x < b + .02) d = min(a > X0 ? x - a : 9, b < X1 ? b - x : 9); return d; }, tibio = (v, n) => .085 + .17 * max(0, 1 - max(0, borde(v.x, v.y)) / .15) * (.6 + .4 * abs(n.x)), base = () => .085;
  MUROS.forEach(([a, b], m) => {
    const w = b - a, cx = (a + b) / 2, REV = .026;
    for (const [y0, y1, adobe] of [[-.02, 2.6, true], [3, 5.6, false]]) {
      barro.pon(bloque(w, y1 - y0, .03, .002), adobe ? '#8a6846' : '#c4b69e', [cx, (y0 + y1) / 2, ZF + .015], { rep: 1.4, horno: base });
      for (const [x, s] of [[a, 1], [b, -1]]) for (let y = y0; y < y1 - .01;) { const h = min(r.entre(.5, .9), y1 - y); barro.pon(bloque(REV, h + .002, .064, .005), '#e6dcc6', [x + s * REV / 2, y + h / 2, ZF + .032 + r.entre(-.002, .002)], { var: .07, horno: tibio }); y += h; }   // revoque
      const paso = adobe ? .13 : .0745, alto = paso - (adobe ? .012 : .011), n = Math.round((y1 - y0) / paso), util = w - REV * 2 - .012, largo = adobe ? .36 : .2;
      for (let i = 0; i < n; i++) {
        const y = y0 + (i + .5) * (y1 - y0) / n; let x = a + REV + .006; const fin = x + util; let l = i % 2 ? largo * .5 : largo; if (util < largo * 1.15) l = i % 2 ? util * .36 : util * .64;
        while (x < fin - .02) { let q = min(l, fin - x); if (fin - x - q < .05) q = fin - x; barro.pon(bloque(+(q - .011).toFixed(3), +alto.toFixed(4), .056, adobe ? .011 : .006), r.uno(adobe ? ADOBE : LADRILLO), [x + q / 2, y + r.entre(-.0015, .0015), ZF + .03 + r.entre(-.004, .003)], { r: [0, r.entre(-.02, .02), r.entre(-.007, .007)], var: adobe ? .13 : .22, rep: 2, horno: tibio }); x += q; l = largo; }
      }
    }
  });
  // Entrepisos: tablas del piso de arriba, cabezas de viga con barro entremedio, tabla del cielo de abajo
  for (const [y0, y1, sobre] of [[2.6, 3, false], [5.6, 5.86, true]]) {
    const c0 = y0 + .034, c1 = y1 - .04, yc = (c0 + c1) / 2;
    barro.pon(bloque(X1 - X0, c1 - c0, .02, .002), '#7a5b40', [(X0 + X1) / 2, yc, ZF + .012], { rep: 1.2, var: 0, horno: base });
    for (let x = X0; x < X1 - .02;) { const w = min(r.entre(.9, 2.1), X1 - x); madera.pon(bloque(w - .004, .034, .07, .006), r.uno(TABLON), [x + w / 2, y0 + .017, ZF + .034], { horno: base, rep: .6 }); x += w; }
    for (let x = X0; x < X1 - .01;) { const w = min(r.entre(.12, .15), X1 - x); madera.pon(bloque(w - .003, .036, .076, .006), r.uno(['#b98f62', '#a87f55', '#c39b6d', '#9a7248']), [x + w / 2, y1 - .019, ZF + .04 + r.entre(-.003, .003)], { rep: .6, var: .22, horno: base }); x += w; }
    const n = 19, h = c1 - c0, alto = sobre ? h - .012 : h * .74; for (let i = 0; i <= n; i++) { const x = mezcla(X0 + .11, X1 - .11, i / n), w = (X1 - X0 - .22) / n - .16; madera.pon(bloque(.155, alto, .1, .016), r.uno(['#a87a4c', '#9a6c40', '#b18455']), [x, c0 + alto / 2, ZF + .045 + r.entre(-.004, .004)], { r: [0, 0, r.entre(-.02, .02)], rep: .9, var: .16, horno: base }); if (i < n) barro.pon(bloque(+w.toFixed(3), +(alto - .004).toFixed(3), .04, .02), r.uno(ADOBE), [x + .08 + w / 2, c0 + alto / 2, ZF + .018], { rep: 1.6, var: .16, horno: base, tono: (vx, vy) => .72 + .28 * suave(c0 + alto, c0, vy) }); }
    if (!sobre) for (let x = X0; x < X1 - .02;) { const w = min(r.entre(.5, 1.1), X1 - x); barro.pon(bloque(w + .001, h * .26, .066, .012), '#b8946a', [x + w / 2, c1 - h * .13, ZF + .03], { rep: 1.6, var: .08, horno: base }); x += w; }
  }
  // Solera de abajo y cimiento de piedra
  for (let x = X0; x < X1 - .05;) { const w = min(r.entre(2.4, 3.6), X1 - x); madera.pon(bloque(w - .006, .1, .085, .014), r.uno(['#7a5434', '#6c4a2e', '#845c3a']), [x + w / 2, -.055, ZF + .038], { rep: .7, horno: base }); x += w; }
  for (let f = 0; f < 2; f++) for (let x = X0 - .09 + f * .08; x < X1;) { const w = r.entre(.22, .44); barro.pon(bolilla, r.uno(PIEDRA), [min(x + w / 2, X1 - .1), f ? -.155 : -.29, ZF - .03 + (f ? 0 : .05) + r.entre(-.01, .02)], { s: [w * .53, r.entre(.075, .1), .13], r: [r.entre(-.2, .2), r.entre(-.2, .2), r.entre(-.12, .12)], var: .2, rep: 1.6, horno: () => .02 }); x += w * .93; }
  barro.pon(cubo, '#4d4034', [(X0 + X1) / 2, -.26, -.24], { s: [X1 - X0 - .06, .3, 4.5] });
}
function murosDeAfuera() {
  const f = masa(9), L = 4.62, A = 6.3, ZOC = .92, uv = (g) => { const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, (abs(n.getX(i)) > .5 ? p.getZ(i) + 2.5 : p.getX(i) * .7) / L, (p.getY(i) + .32) / A); };
  const puesto = (x0, x1, y0, y1, z0, z1) => f.pon(cubo, '#ffffff', [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], { s: [x1 - x0, y1 - y0, z1 - z0], var: 0 });
  puesto(X0, -8.735, SUELO, 5.9, ZA, ZF - .02); puesto(2.835, X1, SUELO, 5.9, ZA, ZF - .02);
  // Atrás: la cocina cerrada con su ventana; lo demás, pilares y fajas que dejan libres las ventanas de las otras piezas
  const z0 = ZA, z1 = -2.468; puesto(-3.2, -.3, SUELO, 2.98, z0, z1); puesto(.56, 2.84, SUELO, 2.98, z0, z1); puesto(-.3, .56, SUELO, 1.045, z0, z1); puesto(-.3, .56, 1.945, 2.98, z0, z1);
  puesto(-8.74, -8.5, SUELO, 5.9, z0, z1); puesto(-3.2, -2.7, 2.98, 5.9, z0, z1); puesto(2.6, 2.84, 2.98, 5.9, z0, z1); puesto(-8.5, -3.2, 2.62, 2.98, z0, z1); puesto(-8.5, 2.84, 5.55, 5.9, z0, z1); puesto(-8.5, -3.2, SUELO, .05, z0, z1);
  const r = azar(61), pinta = lienzo(512, 512, (g, w, h) => {
    g.setTransform(w / L, 0, 0, -h / A, 0, h); g.fillStyle = '#86bccd'; g.fillRect(0, 0, L, A);
    const mancha = (x, y, R, tono, a) => { const d = g.createRadialGradient(x, y, 0, x, y, R); d.addColorStop(0, `rgba(${tono},${a})`); d.addColorStop(1, `rgba(${tono},0)`); g.fillStyle = d; g.fillRect(x - R, y - R, R * 2, R * 2); };
    for (let i = 0; i < 150; i++) mancha(r() * L, r() * A, r.entre(.15, .8), r() > .5 ? '226,240,236' : '70,110,130', r.entre(.05, .2));
    const y = (x) => ZOC + .32 + sin(x * 2.7) * .008 + sin(x * 7) * .004; g.fillStyle = '#2f618c'; g.beginPath(); g.moveTo(0, 0); for (let x = 0; x <= L + .1; x += .1) g.lineTo(x, y(x)); g.lineTo(L, 0); g.fill(); g.strokeStyle = '#efe4cf'; g.lineWidth = .028; g.beginPath(); for (let x = 0; x <= L + .1; x += .1) g.lineTo(x, y(x) + .02); g.stroke();
    for (let i = 0; i < 50; i++) mancha(r() * L, r() * 1.1, r.entre(.1, .4), r() > .5 ? '110,150,180' : '20,34,48', r.entre(.06, .2)); for (let i = 0; i < 26; i++) mancha(r() * L, r.entre(.2, .5), r.entre(.2, .5), '96,72,50', .22);   // barro que salpica
    for (let i = 0; i < 11; i++) { const x = r() * L, q = i < 8 ? .3 + r() ** 2 * .7 : r.entre(1.4, 5.8), R = r.entre(.03, i < 8 ? .12 : .06); for (const [k, tono] of [[1.12, '#c9cbbf'], [1, '#ac8a66']]) { g.fillStyle = tono; g.beginPath(); for (let j = 0; j < 30; j++) { const a = j / 30 * PI * 2, d = R * k * (.1 + 1.7 * nube(cos(a) * 3 + i * 9, sin(a) * 3, 4)); g.lineTo(x + cos(a) * d * 1.6, q + sin(a) * d); } g.fill(); } }
    const d = g.createLinearGradient(0, A, 0, A - .8); d.addColorStop(0, 'rgba(30,40,56,.5)'); d.addColorStop(1, 'rgba(30,40,56,0)'); g.fillStyle = d; g.fillRect(0, A - .8, L, .8);
  });
  const b = mat.muro('#ffffff').bumpMap.clone(); b.repeat.set(3, 4); const m = f.malla(conLuna(new T.MeshStandardMaterial({ map: pinta, bumpMap: b, bumpScale: 2.4, roughness: .94, vertexColors: true }))); uv(m.geometry); return m;
}

/* ---------- Techo ---------- */
const enFarol = (fuerza = 1) => (v, n) => { const dx = FAROL.x - v.x, dy = FAROL.y - v.y, dz = FAROL.z - v.z, d = hypot(dx, dy, dz); return fuerza * (.25 + .75 * max(0, (n.x * dx + n.y * dy + n.z * dz) / d)) / (.62 + d * d * .5); };
function techumbre(barro, madera) {
  const r = azar(23), luz = enFarol(), OSC = ['#7c5636', '#6d4a2e', '#886040'];
  for (const s of [-1, 1]) {
    const xf = XC + s * (X1 - XC + ALERO), largo = hypot(xf - XC, PEND * (xf - XC)), nx = s * sin(INCL), ny = cos(INCL), medio = (XC + xf) / 2;
    const capa = (d) => [medio + nx * d, techo(medio) + ny * d];
    // Pares, tabla, torta de barro: en ese orden se ven en el corte
    for (const z of [ZF + .03, 1.1, .1, -.9, -1.9, -2.6]) { const f = z > 2, h = .135, o = -.03 - h / 2; madera.viga([XC + nx * o, CUMBRE + ny * o, z], [xf - s * .06 + nx * o, techo(xf - s * .06) + ny * o, z], .1, h, r.uno(OSC), { horno: luz, rep: .7 }); }
    { const [x, y] = capa(-.015), n = 11, m = 7; for (let i = 0; i < m; i++) { const z0 = mezcla(ZT0, ZT1 - .02, i / m), z1 = mezcla(ZT0, ZT1 - .02, (i + 1) / m); for (let j = 0; j < n; j++) { const t = (j + .5) / n - .5; madera.pon(cubo, i === m - 1 ? '#b98f62' : r.uno(TABLON), [x + t * largo * cos(INCL), y - s * t * largo * sin(INCL), (z0 + z1) / 2], { s: [largo / n + .002, .03, z1 - z0 - .012], r: [0, 0, -s * INCL], horno: luz, rep: .7, var: i === m - 1 ? .05 : .2 }); } } }
    { const [x, y] = capa(.024); barro.pon(cubo, '#8a6546', [x, y, (ZT0 + ZT1) / 2 - .02], { s: [largo - .05, .05, ZT1 - ZT0 - .05], r: [0, 0, -s * INCL], rep: 1.3 }); }
    // Tapacán del alero y solera sobre el muro
    madera.viga([xf + s * .005, techo(xf) - .045, ZT0], [xf + s * .005, techo(xf) - .045, ZT1 - .02], .026, .12, '#6d4a2e', { rep: .6 });
    const xm = s < 0 ? X0 + .15 : X1 - .16; madera.viga([xm, 5.875, -2.45], [xm, 5.875, ZF + .06], .19, .07, '#7f5936', { rep: .7 });
  }
  // Tijeral del corte y los de atrás
  for (const z of [ZF + .02, .1, -1.9]) { madera.viga([XC, 5.86, z], [XC, CUMBRE - .1, z], .11, .11, r.uno(OSC), { horno: luz }); for (const s of [-1, 1]) { madera.viga([XC + s * .06, 6.02, z], [XC + s * 1.95, techo(XC + 1.95) - .17, z], .08, .1, r.uno(OSC), { horno: luz }); madera.viga([XC + s * 3.35, 5.86, z], [XC + s * 3.35, techo(XC + 3.35) - .15, z], .085, .085, r.uno(OSC), { horno: luz }); } }
  madera.viga([XC, CUMBRE - .12, ZT0 + .1], [XC, CUMBRE - .12, ZF + .1], .09, .14, '#5f4029', { horno: luz });
  // Piso y tímpano de atrás, de tabla
  for (let x = X0 + .2; x < X1 - .2; x += .24) { const h = techo(x) - .05 - 5.86; madera.pon(cubo, r.uno(TABLON), [x + .12, 5.86 + h / 2, -2.42], { s: [.233, h, .03], horno: luz, rep: .8, var: .26 }); }
  for (let i = 0; i < 9; i++) madera.pon(cubo, '#b27f4a', [(X0 + X1) / 2, 5.845, mezcla(-2.3, 1.95, i / 8)], { s: [X1 - X0 - .3, .025, .5], horno: luz, rep: .5 });
  // Tejas: solo se ven las cubiertas; las canales van en el corte y en el alero
  const tejado = una('teja', () => { const t = [], n = 4, L = .43, e = .017, q = (k, z, R) => { const a = k / n * PI; return [cos(a) * R, sin(a) * R * .95, z]; }; for (let i = 0; i < n; i++) { t.push(cuadro(q(i, L / 2, .108), q(i + 1, L / 2, .108), q(i + 1, -L / 2, .088), q(i, -L / 2, .088)).reverse(), cuadro(q(i, L / 2, .108), q(i, L / 2, .108 - e), q(i + 1, L / 2, .108 - e), q(i + 1, L / 2, .108)).reverse()); } const g = caras(t); const p = g.attributes.position, N = g.attributes.normal; for (let i = 0; i < p.count; i++) if (abs(N.getZ(i)) < .3 && abs(N.getY(i)) > .05) { const l = hypot(p.getX(i), p.getY(i)) || 1; N.setXYZ(i, p.getX(i) / l, p.getY(i) / l, .04); } return g; });
  const G = ['#b8683f', '#ab5a35', '#c47c50', '#9c5133', '#b97a55', '#c08a66', '#a4623f', '#8d5638'], copias = [], c = new T.Color(), Q = new T.Quaternion(), q2 = new T.Quaternion();
  const echar = (x, y, z, s, canal, k, esc = 1, roll = 0) => { Q.setFromAxisAngle(V3(0, 0, 1), -s * INCL).multiply(q2.setFromAxisAngle(V3(0, 1, 0), s * PI / 2 + r.entre(-.03, .03))).multiply(q2.setFromAxisAngle(V3(1, 0, 0), .035)).multiply(q2.setFromAxisAngle(V3(0, 0, 1), (canal ? PI : 0) + roll + r.entre(-.05, .05))); const e = new T.Euler().setFromQuaternion(Q); c.set(r.uno(G)).multiplyScalar(k * r.entre(.82, 1.12)); copias.push({ p: [x, y, z], r: [e.x, e.y, e.z], s: esc, c: c.clone() }); };
  for (const s of [-1, 1]) { const nx = s * sin(INCL), ny = cos(INCL), total = hypot(1, PEND) * (X1 - XC + ALERO + .05), filas = Math.ceil((total - .3) / .335) + 1, paso = (total - .3) / (filas - 1), cols = floor((ZT1 - ZT0 - .1) / .212);
    for (let i = 0; i < filas; i++) for (let j = 0; j <= cols; j++) for (const canal of [0, 1]) { if (canal && !(j < 1 || i === 0)) continue; const u = total - .19 - i * paso + r.entre(-.012, .012); const d = canal ? .148 : .078, z = ZT1 - .1 - (j + (canal ? .5 : 0)) * .212 + r.entre(-.006, .006); echar(XC + s * u * cos(INCL) + nx * d, CUMBRE - u * sin(INCL) + ny * d, z, s, canal, canal ? .75 : 1); } }
  // Cumbrera, montada en barro
  for (let i = 0; i < 15; i++) { c.set(r.uno(G)).multiplyScalar(r.entre(.9, 1.15)); copias.push({ p: [XC + r.entre(-.008, .008), CUMBRE + .085 + r.entre(-.004, .004), ZT1 - .2 - i * .335], r: [.03, 0, r.entre(-.05, .05)], s: [1.75, 1.25, 1], c: c.clone() }); }
  barro.pon(tarro(.15, .16, ZT1 - ZT0 - .12, 10), '#b0906c', [XC, CUMBRE + .035, (ZT0 + ZT1) / 2 - .01], { r: [PI / 2, 0, 0], horno: () => .05 });
  const im = muchos(tejado, conLuna(new T.MeshStandardMaterial({ roughness: .84, side: T.DoubleSide })), copias); im.castShadow = false; return im;   // la sombra ya la da la tabla
}

/* ---------- Entretecho: lo que se guarda ---------- */
function guardado(barro, madera) {
  const r = azar(77), h = enFarol(1.15), op = { horno: h }, y = 5.86, caja = (x, z, w, a, d, hex, g = 0, yy = y) => madera.pon(cubo, hex, [x, yy + a / 2, z], { s: [w, a, d], r: [0, g, 0], ...op });
  // Baúl con zunchos y manta doblada
  caja(-1.35, 1.35, .82, .36, .46, '#7d4f30', .06); madera.pon(tarro(.23, .23, .82, 12), '#8a5936', [-1.35, y + .36, 1.35], { r: [PI / 2, .06, PI / 2], s: [1, 1, .62], ...op }); for (const a of [-.27, .27]) barro.pon(cubo, '#3b332d', [-1.35 + a, y + .19, 1.35 - a * .06], { s: [.05, .4, .475], r: [0, .06, 0], ...op });
  for (const [i, c] of ['#a8413a', '#e3d4b4', '#4e7a86'].entries()) barro.pon(cubo, c, [-.42, y + .035 + i * .062, 1.5], { s: [.5 - i * .03, .058, .36], r: [0, r.entre(-.08, .08), 0], ...op });
  // Chuicos, zapallos y un canasto de lana
  for (const [x, z, e] of [[-4.3, 1.55, 1], [-4.72, 1.3, .86]]) { barro.pon(bolita, '#c6a878', [x, y + .2 * e, z], { s: [.2 * e, .21 * e, .2 * e], ...op }); barro.pon(tarro(.035, .06, .14), '#4e6b4a', [x, y + .45 * e, z], op); barro.pon(tarro(.03, .03, .05), '#b48a5c', [x, y + .54 * e, z], op); }
  for (const [x, z, e, c] of [[-5.35, 1.6, .17, '#d78a3c'], [-5.68, 1.5, .14, '#8fa06a'], [-5.5, 1.25, .15, '#c97a33'], [.42, 1.6, .15, '#d78a3c'], [.75, 1.62, .115, '#c9a052']]) { barro.pon(bolita, c, [x, y + e * .68, z], { s: [e, e * .7, e], ...op }); barro.pon(tarro(.012, .02, .06, 6), '#6f6a45', [x, y + e * 1.42, z], op); }
  barro.pon(tarro(.19, .15, .2, 12), '#b78d57', [-3.55, y + .1, 1.65], op); for (const [x, z, c] of [[-3.62, 1.7, '#b5402c'], [-3.47, 1.68, '#e8dcc2'], [-3.56, 1.56, '#4fa39b']]) barro.pon(bolita, c, [x, y + .22, z], { s: .085, ...op });
  // Choclos y ajíes colgados a secar
  for (const [x0, x1, z, c] of [[-5.6, -4.35, 1.75, ['#e2b045', '#d79a35', '#ecc665']], [-1.9, -.75, 1.8, ['#b5342a', '#9a2a22', '#c8452f']]]) { const yy = (x) => techo(x) - .24; madera.viga([x0, min(yy(x0), yy(x1)), z], [x1, min(yy(x0), yy(x1)), z], .022, .022, '#8f7a52', op); for (let x = x0 + .07; x < x1 - .03; x += .085) barro.pon(cono, r.uno(c), [x, min(yy(x0), yy(x1)) - .1 - r() * .03, z], { r: [PI, 0, r.entre(-.1, .1)], s: [.03, .17, .03], ...op }); }
  // Farol
  barro.pon(tarro(.055, .075, .03, 8), '#3b332d', [FAROL.x, FAROL.y + .13, FAROL.z]).pon(tarro(.07, .07, .03, 8), '#3b332d', [FAROL.x, FAROL.y - .1, FAROL.z]); madera.viga([FAROL.x, FAROL.y + .14, FAROL.z], [FAROL.x, techo(FAROL.x) - .1, FAROL.z], .012, .012, '#3b332d');
}
// Cañón de la cocina a leña: sale por el muro de atrás, sube por fuera y pasa el techo
const CANON = V3(-1.75, 8.6, -2.68);
function canon(barro) {
  const { x, y, z } = CANON; barro.pon(tarro(.072, .072, y - 2.4, 12), '#6a645e', [x, (y + 2.4) / 2, z], { var: 0 }).pon(tarro(.072, .072, .3, 10), '#5b554f', [x, 2.44, z + .13], { r: [PI / 2, 0, 0] }); for (const q of [3.3, 4.4, 5.5, 6.9, 7.9]) barro.pon(tarro(.081, .081, .045, 12), '#4a4540', [x, q, z]);
  barro.pon(cono, '#534d47', [x, y + .14, z], { s: [.17, .11, .17] }); for (let i = 0; i < 3; i++) { const a = i * 2.09; barro.pon(tarro(.007, .007, .13, 4), '#4a4540', [x + cos(a) * .068, y + .05, z + sin(a) * .068]); }
}
// Escala de mano apoyada en el tabique: por ahí se sube
function escala(madera) {
  const a = [ZF + .52, SUELO - .02], b = [ZF + .11, 3.42]; for (const s of [-1, 1]) madera.viga([XC + s * .19, a[1], a[0]], [XC + s * .165, b[1], b[0]], .05, .06, s > 0 ? '#b48b5c' : '#a97f52', { rep: .8, horno: () => .06 });
  for (let i = 0; i < 11; i++) { const k = (i + .7) / 11.4; madera.viga([XC - .2, mezcla(a[1], b[1], k) + (i % 3 - 1) * .006, mezcla(a[0], b[0], k)], [XC + .2, mezcla(a[1], b[1], k), mezcla(a[0], b[0], k)], .036, .036, i % 2 ? '#c49b6a' : '#b88e5e', { rep: 1, horno: () => .06 }); }
}

/* ---------- Terreno: una máscara dice dónde hay tierra pisada y dónde pasto ---------- */
const CAMINO = [[-2.6, 2.6], [-1.9, 5.5], [.6, 9.5], [1.2, 14], [-2.2, 20], [-7.5, 27], [-9, 40]], ANCHO = 72, CX = 0, CZ = 12;
const alCamino = (x, z) => { let d = 99; for (let i = 1; i < CAMINO.length; i++) { const [a, b] = CAMINO[i - 1], [c, e] = CAMINO[i], k = min(1, max(0, ((x - a) * (c - a) + (z - b) * (e - b)) / ((c - a) ** 2 + (e - b) ** 2))); d = min(d, hypot(x - a - (c - a) * k, z - b - (e - b) * k)); } return d; };
const pisada = (x, z) => max(PARADO ? .95 * (1 - suave(.1, 1.3, delPatio(x, z) + (nube(x * .7, z * .7, 2) - .5) * .9)) : 0, 1 - suave(.86, 1.16, hypot((x + 1) / 11.2, (z - .6) / 5.6) + (nube(x * .4, z * .4 + 50, 3) - .5) * .5), (1 - suave(.7, 1.5, alCamino(x, z) + (nube(x * .6, z * .6, 2) - .5) * .8)) * .95);
const [PX, , PZ] = HABITACIONES.huerto.en, delPatio = (x, z) => hypot(max(0, abs(x - PX) - 2.75), max(0, abs(z - PZ) - 2.1));
const cerca = (x, z) => min(hypot(max(0, X0 - x, x - (PARADO ? X1 : 8.8)), max(0, ZA - z, z - 2.2)), delPatio(x, z));   // distancia a la casa con patio
export function altura(x, z) { const R = hypot(x, z - 8), pat = PARADO ? 1 - suave(.2, 1.8, delPatio(x, z)) : suave(2.4, 3.4, x) * (1 - suave(9, 11, x)) * (1 - suave(2.6, 4.6, z)) * suave(-6, -3, z); return mezcla(SUELO, -.1, pat) + (nube(x * .5, z * .5, 2) - .5) * .05 * suave(.2, 1.6, cerca(x, z)) + (nube(x * .05 + 9, z * .05) - .45) * suave(16, 60, R) * 3; }
function terreno() {
  const n = 512, D = new Uint8Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i / n - .5) * ANCHO + CX, z = (j / n - .5) * ANCHO + CZ, k = (j * n + i) * 4, b = suave(.5, .42, max(abs(i / n - .5), abs(j / n - .5))); D[k] = 255 * pisada(x, z) * b; D[k + 1] = 255 * mezcla(.5, nube(x * .16 + 4, z * .16), b); D[k + 2] = 255 * mezcla(1, .42 + .58 * suave(-.1, 1.5, cerca(x, z)), b); D[k + 3] = 255; }
  const mascara = new T.DataTexture(D, n, n); mascara.magFilter = T.LinearFilter; mascara.minFilter = T.LinearMipmapLinearFilter; mascara.generateMipmaps = true; mascara.needsUpdate = true;
  const fino = lienzo(512, 512, (g, w, h) => {   // rojo: pasto · verde: tierra · azul: borde irregular
    const r = azar(33); g.fillStyle = 'rgb(118,150,128)'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over'; const c = document.createElement('canvas'), q = c.getContext('2d'); c.width = c.height = w;
    const canal = (tono, f) => { q.globalCompositeOperation = 'source-over'; q.fillStyle = '#808080'; q.fillRect(0, 0, w, h); f(q); q.globalCompositeOperation = 'multiply'; q.fillStyle = tono; q.fillRect(0, 0, w, h); g.globalCompositeOperation = 'lighter'; g.drawImage(c, 0, 0); };
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h); const gira = (x, y, R, f) => { for (const [a, b] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) if (x + a > -R && x + a < w + R && y + b > -R && y + b < h + R) f(x + a, y + b); };
    canal('#ff0000', (q) => { for (let i = 0; i < 5200; i++) { const x = r() * w, y = r() * h, l = r.entre(6, 24), dx = r.entre(-6, 6), k = r() > .5 ? r.entre(150, 240) : r.entre(20, 90); q.strokeStyle = `rgba(${k},${k},${k},${r.entre(.25, .7)})`; q.lineWidth = r.entre(1, 2.4); gira(x, y, 30, (x, y) => { q.beginPath(); q.moveTo(x, y); q.lineTo(x + dx, y - l); q.stroke(); }); } });
    canal('#00ff00', (q) => { for (let i = 0; i < 90; i++) { const x = r() * w, y = r() * h, R = r.entre(20, 90), k = r() > .5 ? 190 : 70; gira(x, y, R, (x, y) => { const d = q.createRadialGradient(x, y, 0, x, y, R); d.addColorStop(0, `rgba(${k},${k},${k},.22)`); d.addColorStop(1, `rgba(${k},${k},${k},0)`); q.fillStyle = d; q.fillRect(x - R, y - R, R * 2, R * 2); }); } for (let i = 0; i < 1500; i++) { const k = r() > .45 ? r.entre(150, 235) : r.entre(30, 90), s = r.entre(1, r() > .94 ? 8 : 3); q.fillStyle = `rgba(${k},${k},${k},${r.entre(.3, .8)})`; q.beginPath(); q.ellipse(r() * w, r() * h, s, s * .7, r() * 3, 0, 7); q.fill(); } for (let i = 0; i < 130; i++) { const k = r() > .5 ? 200 : 60; q.strokeStyle = `rgba(${k},${k},${k},.16)`; q.lineWidth = r.entre(1, 3); const x = r() * w, y = r() * h, R = r.entre(50, 130), a = r.entre(-2.6, -.5); q.beginPath(); q.arc(x, y + R, R, a, a + r.entre(.5, 1)); q.stroke(); } });
    canal('#0000ff', (q) => { for (let i = 0; i < 420; i++) { const x = r() * w, y = r() * h, R = r.entre(6, 44), k = r() > .5 ? 255 : 0; gira(x, y, R, (x, y) => { const d = q.createRadialGradient(x, y, 0, x, y, R); d.addColorStop(0, `rgba(${k},${k},${k},.4)`); d.addColorStop(1, `rgba(${k},${k},${k},0)`); q.fillStyle = d; q.fillRect(x - R, y - R, R * 2, R * 2); }); } });
  }, { color: false });
  const radios = [0]; while (radios.at(-1) < 24) radios.push(radios.at(-1) + .8); while (radios.at(-1) < 430) radios.push(radios.at(-1) * 1.2); const na = 88, P = [], U = [], C = [], I = [], c = new T.Color(), c2 = new T.Color();
  radios.forEach((R, i) => { for (let j = 0; j <= na; j++) { const a = j / na * PI * 2, x = cos(a) * R, z = 4 + sin(a) * R; P.push(x, altura(x, z), z); U.push((x - CX) / ANCHO + .5, (z - CZ) / ANCHO + .5); const f = ruido(x * .035 + 3, z * .05); c.set('#ffffff').lerp(c2.set(f > .6 ? '#ffe9a0' : f > .35 ? '#a8d08c' : '#c4a87c'), suave(26, 60, R) * .75); C.push(c.r, c.g, c.b); if (i && j) { const A = (i - 1) * (na + 1) + j - 1, B = A + na + 1; I.push(A, A + 1, B, B, A + 1, B + 1); } } });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
  const m = new T.MeshStandardMaterial({ map: mascara, vertexColors: true, roughness: 1 }); m.onBeforeCompile = (s) => { s.uniforms.fino = { value: fino }; s.uniforms.uN = VIDA.noche; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D fino; uniform float uN;').replace('#include <map_fragment>', `vec3 M = texture2D(map, vMapUv).rgb, F = texture2D(fino, vMapUv * 17.).rgb, G = texture2D(fino, vMapUv * 5.3 + .37).rgb;
    float t = smoothstep(.36, .64, M.r + (F.b - .5) * .5 + (G.b - .5) * .35);
    vec3 pasto = mix(vec3(.105, .135, .045), vec3(.31, .29, .12), smoothstep(.3, .75, M.g + (G.b - .5) * .4)) * (.35 + F.r * 1.3), tierra = mix(vec3(.30, .19, .105), vec3(.50, .35, .21), M.g * .6 + G.g * .5) * (.5 + F.g);
    diffuseColor.rgb = mix(pasto, tierra, t) * M.b;`).replace('#include <color_fragment>', `#include <color_fragment>\n${LUNA}`); };
  const o = new T.Mesh(g, m); o.receiveShadow = true; return o;
}

/* ---------- Cerros y cordillera. La bruma de cada altura va en el alfa del color ---------- */
function cordillera() {
  const P = [], C = [], I = [], c = new T.Color(), c2 = new T.Color(), nieve = new T.Color('#ccd6e8');
  // [x, z, alto, ancho]: el volcán va sobre el patio; el otro asoma detrás del techo en el celular
  const VOLCANES = [[92, -276, 47, 118], [148, -262, 33, 90], [-14, -288, 41, 105], [-120, -262, 40, 110]];
  const monta = (r0, r1, alto, na, nr, f, fino, tinte, volcan) => { const base = P.length / 3; for (let i = 0; i <= nr; i++) for (let j = 0; j <= na; j++) {
    const t = j / na * 2 - 1, a = -PI / 2 + PI * (fino ? .3 * t + .7 * t ** 3 : t), k = i / nr, R = mezcla(r0, r1, k), x = cos(a) * R, z = sin(a) * R, lomo = sin(min(1, k * 1.2) * PI / 2), e = nube(x * f + 20, z * f + 5, 5), cresta = 1 - abs(2 * nube(x * f * 1.7 + 70, z * f * 1.7, 5) - 1);
    let y = alto * lomo * (e * .5 + cresta ** 2 * .7), costilla = nube(x * .09 + 3, z * .03, 3); if (volcan) for (const [vx, vz, vh, vw] of VOLCANES) { const q = hypot(x - vx, z - vz) / vw, an = Math.atan2(z - vz, x - vx), co = nube(an * 5 + vx, q * 1.6, 4), yv = vh * max(0, 1 - q) ** 1.45 * (1 - .3 * suave(.04, .5, q) * (1 - abs(2 * co - 1)) * 1.1) * suave(0, .16, k); if (yv > y) { y = yv; costilla = nube(an * 9 + vx, q * 2.2, 3); } }
    P.push(x, y - 5, z); const h = y / alto, s = volcan ? suave(.3, .5, h * .52 + (costilla - .5) * 1.25) : 0; c.set(tinte[0]).lerp(c2.set(tinte[1]), suave(.25, .75, volcan ? cresta : nube(x * .09, z * .09, 2))).lerp(nieve, s); C.push(c.r, c.g, c.b, volcan ? mezcla(.25, .86, suave(.05, .6, h)) : mezcla(.42, .78, suave(0, .8, h)));
    if (i && j) { const A = base + (i - 1) * (na + 1) + j - 1, B = A + na + 1; I.push(A, A + 1, B, B, A + 1, B + 1); } } };
  monta(200, 296, 27, 200, 21, .014, true, ['#39415c', '#6a6a7c'], true); monta(84, 134, 9, 96, 5, .03, true, ['#33472f', '#6b7046'], false);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 4)); g.setIndex(I); g.computeVertexNormals();
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: .6 }); m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', 'gl_FragColor.rgb = mix(fogColor, gl_FragColor.rgb, vColor.a);'); };
  return new T.Mesh(g, m);
}

/* ---------- Árboles, pasto, cerco y vecinos ---------- */
export const LEJOS = { luces: null };   // las ventanas del paisaje: en el barrio se apagan, ahí cada luz es una persona
const viento = (m, fuerza) => { m.onBeforeCompile = (s) => { s.uniforms.uT = VIDA.tiempo; s.uniforms.uN = VIDA.noche; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>
  vec3 wv = instanceMatrix[3].xyz; float ola = sin(uT * 1.1 + wv.x * .35 + wv.z * .22) * .6 + sin(uT * 2.7 + wv.x * 1.3 + wv.y) * .4; transformed.xz += vec2(ola, ola * .5) * ${fuerza.toFixed(3)} * max(.0, position.y + .2);`); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uN;').replace('#include <color_fragment>', `#include <color_fragment>\n${LUNA}`).replace('#include <normal_fragment_begin>', T.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); }; return m; };
function campo(lejos) {
  const r = azar(1234), matas = [], hoja = (x, y, z, s, c, k = 1) => matas.push({ p: [x, y, z], r: [r() * 6, r() * 6, r() * 6], s, c: new T.Color(r.uno(c)).multiplyScalar(k) });
  const alamo = (x, z, h) => { const y0 = altura(x, z); lejos.viga([x, y0 - .2, z], [x, y0 + h * .5, z], .16, .16, '#6e6152'); const cuerpo = una('alamo', () => { const g = new T.LatheGeometry([[.02, 0], [.62, .07], [.95, .17], [1, .3], [.92, .44], [.8, .58], [.58, .74], [.34, .87], [0, 1]].flatMap((p, i, l) => i ? [[(p[0] + l[i - 1][0]) / 2 + .05, (p[1] + l[i - 1][1]) / 2], p] : [p]).map((p) => new T.Vector2(...p)), 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = .55 + .85 * nube(Math.atan2(p.getZ(i), p.getX(i)) ** 2 * .9, p.getY(i) * 24, 2); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } const q = g.toNonIndexed(); q.computeVertexNormals(); return q; }); lejos.pon(cuerpo, '#4b5f33', [x, y0 + h * .1, z], { s: [h * .062, h * .9, h * .062], r: [0, r() * 6, r.entre(-.012, .012)], var: .2, tono: (a, b, c) => .35 + 1.35 * nube(a * 3.1 + c * 2, b * 2.6, 3) });
    const nh = z < -28 ? 50 : 118; for (let i = 0; i < nh; i++) { const u = (i + r()) / nh, R = h * .066 * sin(min(1, u * 1.3 + .12) * PI * .62 + .25) * (1 - u ** 5), a = r() * 6.28, d = R * (.62 + .4 * r()); hoja(x + cos(a) * d, y0 + h * (.1 + u * .92), z + sin(a) * d, h * r.entre(.042, .062), ['#5c7440', '#6d8449', '#4c6438', '#8a9a55'], .8 + u * .35); } };
  for (let i = 0; i < 7; i++) alamo(-13.5 - i * 1.9 + r.entre(-.4, .4), -11 - i * 2.4 + r.entre(-.5, .5), r.entre(7.6, 9.6)); for (const [x, z, h] of [[12.4, -15, 8.2], [14.6, -16.5, 9.8], [17.2, -17.5, 8.8], [20.3, -19, 9.6], [-7, -31, 11], [-3.2, -33, 12.4], [.4, -35, 11.2]]) alamo(x, z, h);
  // Durazneros en flor: es lo que se ve por las ventanas de atrás
  for (const [x, z, h] of [[-.7, -9.4, 2.5], [2.6, -11.5, 2.9], [-5.8, -10, 2.7], [7.4, -10.5, 2.8]]) { const y0 = altura(x, z); lejos.viga([x, y0 - .1, z], [x + .06, y0 + h * .5, z], .13, .13, '#54443a'); for (let i = 0; i < 5; i++) { const a = i * 1.26 + x; lejos.viga([x + .04, y0 + h * .42, z], [x + cos(a) * .8, y0 + h * .82, z + sin(a) * .8], .05, .05, '#54443a'); } for (let i = 0; i < 52; i++) { const v = V3(r() - .5, r() - .45, r() - .5).normalize().multiplyScalar(r() ** .4); hoja(x + v.x * 1.25, y0 + h * .82 + v.y * .85, z + v.z * 1.1, r.entre(.24, .4), ['#f3b6bd', '#eea0ad', '#f9d3d4', '#e88fa2', '#a9b46c']); } }
  // Cerco de varas y zarza
  const cerco = (pts) => { for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i - 1], [c, d] = pts[i], n = floor(hypot(c - a, d - b) / .42); for (let k = 0; k < n; k++) { const x = mezcla(a, c, k / n), z = mezcla(b, d, k / n), h = r.entre(.85, 1.1); lejos.pon(cubo, r.uno(['#8f7a62', '#7d6850', '#a08c72', '#6c5945']), [x, altura(x, z) + h / 2 - .05, z], { s: [.075, h, .06], r: [r.entre(-.07, .07), r() * 3, r.entre(-.08, .08)] }); if (r() > .74) hoja(x, altura(x, z) + r.entre(.1, .6), z, r.entre(.3, .6), ['#4d6338', '#5d7341', '#6d7d48']); } for (const y of [.3, .74]) lejos.viga([a, altura(a, b) + y, b], [c, altura(c, d) + y, d], .04, .04, '#75604a'); } };
  cerco([[-24, 4], [-15, -4], [-10.5, -7.2], [0, -7.6], [10, -7], [17, -3.5], [26, 3]]);
  // Casas de vecinos, con su luz
  const luces = masa(4), CASAS = [[-26, -46, .7], [38, -62, .8], [21, -78, .75], [-58, -66, 1.2], [58, -84, 1.3], [13, -96, .8], [-14, -92, 1.2]];
  for (const [x, z, e] of CASAS) { const y = altura(x, z), g = r.entre(-.35, .35), aqui = (a, b, c) => [x + (cos(g) * a + sin(g) * c) * e, y + b * e, z + (cos(g) * c - sin(g) * a) * e]; lejos.pon(cubo, r.uno(['#c9c0ac', '#a9b8b4', '#cdb494']), aqui(0, 1.2, 0), { s: [6 * e, 2.6 * e, 4 * e], r: [0, g, 0] }); lejos.pon(tarro(.01, 2.9, 1.5, 4), '#8a4f38', aqui(0, 3.2, 0), { s: [1.7 * e, e, 1.1 * e], r: [0, g + PI / 4, 0] }); for (const a of [-1.6, 1.3]) luces.pon(cubo, '#fff', aqui(a, 1.35, 2.02), { s: [.85 * e, .95 * e, .04], r: [0, g, 0] }); }
  for (let i = 0; i < 34; i++) { const a = -PI / 2 + r.entre(-.62, .62), R = r.entre(92, 122); luces.pon(chispa, '#fff', [cos(a) * R, r.entre(-1.5, 2.6), sin(a) * R], { s: r.entre(.09, .2) }); }
  const mata = una('mata', () => { const q = azar(4), t = [], v = V3(), e = new T.Euler(); for (let i = 0; i < 8; i++) { const o = V3(q() - .5, q() - .5, q() - .5).normalize().multiplyScalar(q.entre(.2, .55)), k = q.entre(.8, 1.15); e.set(q() * 6, q() * 6, q() * 6); const p = [[-.2, -.4, 0], [.24, -.3, .07], [0, .5, 0]].map((a) => v.set(...a).multiplyScalar(k).applyEuler(e).add(o).toArray()); t.push(p); } const g = caras(t), P = g.attributes.position, N = g.attributes.normal, w = V3(); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).normalize(); w.fromBufferAttribute(N, i); if (w.dot(v) < 0) w.negate(); w.lerp(v, .65).normalize(); N.setXYZ(i, w.x, w.y, w.z); } return g; });
  // Pasto suelto y dedales de oro
  const pastos = []; for (let i = 0; pastos.length < 1150 && i < 9000; i++) { const lej = r() ** 1.5, z = mezcla(3, 36, lej), x = r.entre(-1, 1) * mezcla(12, 17, lej) - 1, p = pisada(x, z); if (p > .5 && r() > .035) continue; if (cerca(x, z) < .5) continue; pastos.push({ p: [x, altura(x, z) - .02, z], r: [0, r() * 6, 0], s: [1, r.entre(.7, 1.5), 1].map((v) => v * r.entre(.17, .3)), c: r.uno(['#7d8248', '#94924f', '#66753c', '#a9a05c']) }); }
  for (let i = 0; i < 260; i++) { const x = r.entre(-13, 12), z = r() > .5 ? r.entre(5, 20) : r.entre(-6.5, -3.4); if (cerca(x, z) < .5 || (nube(x * .35 + 8, z * .35, 2) < .5)) continue; if (pisada(x, z) > .45) continue; hoja(x, altura(x, z) + r.entre(.12, .24), z, r.entre(.05, .085), ['#f0982c', '#f5b13c', '#e8801f']); }
  const brizna = una('brizna', () => { const q = azar(8), t = []; for (let i = 0; i < 5; i++) { const a = q() * 6.28, d = q.entre(0, .3), x = cos(a) * d, z = sin(a) * d, b = q() * 6.28, w = .055, l = q.entre(.25, .7); t.push([[x - sin(b) * w, 0, z + cos(b) * w], [x + sin(b) * w, 0, z - cos(b) * w], [x + cos(b) * l, q.entre(.6, 1), z + sin(b) * l]]); } const g = caras(t), N = g.attributes.normal; for (let i = 0; i < N.count; i++) N.setXYZ(i, 0, 1, .25); return g; });
  const hojas = muchos(mata, viento(new T.MeshStandardMaterial({ roughness: .9, side: T.DoubleSide }), .05), matas), pasto = muchos(brizna, viento(new T.MeshStandardMaterial({ roughness: 1, side: T.DoubleSide }), .16), pastos); hojas.castShadow = pasto.castShadow = false; pasto.frustumCulled = false;
  const mLuz = mat.luz('#ffbe6e', { dia: 0, noche: 2.6, conVida: false }), l = luces.malla(mLuz, { sombra: false }); LEJOS.luces = l; return [hojas, pasto, l];
}

/* ---------- Gallinas: de día picotean, de noche duermen echadas ---------- */
function gallinas() {
  const cu = masa(2), ca = masa(3), B = '#ffffff', PA = '#d99a3a', RO = '#ff4a30', o0 = { var: .06 };
  cu.pon(bolilla, B, [0, .24, -.01], { s: [.1, .11, .165], r: [.16, 0, 0], ...o0 }).pon(bolilla, B, [0, .265, .1], { s: [.078, .1, .08], ...o0 }); for (const a of [-1, 1]) { cu.pon(bolilla, '#d6cfc4', [a * .088, .255, -.03], { s: [.024, .07, .125], r: [.25, a * .12, 0] }); cu.viga([a * .042, .16, 0], [a * .046, .0, .01], .014, .014, PA).viga([a * .046, .008, -.02], [a * .055, .006, .06], .016, .01, PA); }
  for (let i = -1; i <= 1; i++) cu.pon(bolilla, i ? '#cbc4b8' : '#e2dcd2', [i * .024, .35 - abs(i) * .014, -.185], { s: [.016, .05, .11], r: [-.75, i * .24, 0] });
  ca.pon(tarro(.034, .072, .15, 8), B, [0, .055, .035], { r: [.42, 0, 0], ...o0 }).pon(bolilla, B, [0, .145, .075], { s: [.039, .042, .048], ...o0 }).pon(cono, PA, [0, .138, .134], { s: [.015, .042, .015], r: [PI / 2, 0, 0] }); for (const [y, z, s] of [[.19, .095, .015], [.198, .072, .019], [.19, .048, .016]]) ca.pon(cubo, RO, [0, y, z], { s: [.012, s * 1.8, s * 1.7], r: [.5, 0, 0] }); for (const a of [-1, 1]) ca.pon(bolilla, RO, [a * .013, .1, .112], { s: [.009, .02, .011] }).pon(cubo, '#1a1210', [a * .037, .152, .09], { s: .011 });
  const CASA = [[-6.6, 4.5, .7, '#f0e8da'], [-5.7, 5.2, -1.9, '#b5672f'], [1.7, 4.4, 2.4, '#b5672f'], [3.6, 5.6, -2.2, '#8d4a26'], [-4.4, 7.2, 1.3, '#5b4238']], n = CASA.length, m = conLuna(new T.MeshStandardMaterial({ vertexColors: true, roughness: .9 })), r = azar(6), o = new T.Object3D(), h = new T.Object3D(), M = new T.Matrix4();
  const im = (q) => { const t = q.malla(m), i = new T.InstancedMesh(t.geometry, m, n); i.castShadow = i.receiveShadow = true; i.frustumCulled = false; CASA.forEach((c, k) => i.setColorAt(k, new T.Color(c[3]))); return i; }, C = im(cu), H = im(ca), G = CASA.map(([x, z, a]) => ({ x, z, a, va: a, hx: x, hz: z, t: r() * 5, pica: r() > .4, anda: false, k: 0, e: r.entre(.95, 1.12) }));
  return { mallas: [C, H], tick(t, dt) { const duerme = VIDA.noche.value > .8; for (let i = 0; i < n; i++) { const g = G[i]; g.t -= dt; if (g.t < 0) { const d = r(); g.pica = d < .62; g.anda = d >= .62 && d < .85; g.t = g.pica ? r.entre(1.4, 3.4) : r.entre(.8, 1.8); if (g.anda) g.va = Math.atan2(g.hx + r.entre(-.8, .8) - g.x, g.hz + r.entre(-.5, .5) - g.z); }
    const v = g.anda && !duerme ? .26 : 0; if (v) { let d = g.va - g.a; d = Math.atan2(sin(d), cos(d)); g.a += d * min(1, dt * 7); g.x += sin(g.a) * v * dt; g.z += cos(g.a) * v * dt; }
    const pico = sin(t * 5.2 + i * 1.9), meta = duerme ? .28 : g.pica ? .5 + .5 * Math.sign(pico) * abs(pico) ** .4 : 0; g.k += (meta - g.k) * min(1, dt * (duerme ? 2 : 14));
    o.position.set(g.x, altura(g.x, g.z) + (duerme ? -.125 : .004) + (duerme ? sin(t * 1.3 + i) * .003 : 0), g.z); o.rotation.set(duerme ? 0 : g.k * .3, g.a, v ? sin(t * 11 + i) * .05 : 0, 'YXZ'); o.scale.setScalar(g.e); o.updateMatrix(); C.setMatrixAt(i, o.matrix); h.position.set(0, duerme ? .25 : .29, duerme ? .08 : .115); h.rotation.set(g.k * 1.75, duerme ? 1.2 : g.pica ? 0 : sin(t * .9 + i * 2) * .5, 0); h.updateMatrix(); H.setMatrixAt(i, M.multiplyMatrices(o.matrix, h.matrix)); } C.instanceMatrix.needsUpdate = H.instanceMatrix.needsUpdate = true; } };
}

/* ---------- Humo: pocos puntos blandos movidos en la tarjeta ---------- */
function humo() {
  const n = 26, g = new T.BufferGeometry(), a = new Float32Array(n * 3), r = azar(3); for (let i = 0; i < n; i++) a.set([i / n, r(), r()], i * 3); g.setAttribute('position', new T.BufferAttribute(a, 3)); g.boundingSphere = new T.Sphere(V3(CANON.x + 1, CANON.y + 2, CANON.z), 6);
  const u = { uT: VIDA.tiempo, vivo: { value: 0 }, noche: VIDA.noche, alto: { value: 900 }, boca: { value: CANON.clone().add(V3(0, .1, 0)) } };
  const m = new T.Points(g, new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, vertexShader: `uniform float uT, vivo, alto; uniform vec3 boca; varying float al, gi; void main(){ float k = fract(position.x + uT * .06); vec3 p = boca; p.y += .9 * (1. - exp(-k * 3.)) + k * .9; float d = k * k * 4.2 + k * 1.3; p.x += d + sin(k * 7. + uT * .5 + position.y * 2.) * .22 * k + (position.y - .5) * .4 * k; p.z -= (position.z - .5) * .5 * k;
    vec4 v = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = (.2 + k * 1.7) * projectionMatrix[1][1] * alto / -v.z * .5; al = smoothstep(0., .06, k) * pow(1. - k, 1.5) * vivo; gi = position.z * 6.28; }`,
  fragmentShader: 'varying float al, gi; uniform float noche; void main(){ vec2 q = gl_PointCoord - .5; float a = atan(q.y, q.x) + gi, d = length(q) * (1. + .16 * sin(a * 3.) + .09 * sin(a * 7. + 2.)); gl_FragColor = vec4(mix(vec3(.86, .85, .84), vec3(.3, .35, .52), noche), smoothstep(.5, .05, d) * al * .42); }' })); m.onBeforeRender = (R) => { u.alto.value = R.getRenderTarget()?.height || R.domElement.height; }; m.renderOrder = 4; return { m, u };
}

export function crearCasona() {
  const g = new T.Group(), barro = masa(11), madera = masa(12), lejos = masa(13), calor = () => conHorno(mat.luz('#ffa552', { dia: .35, noche: 5 })), mBarro = calor(), mMadera = calor();
  mBarro.map = texBarro(); mBarro.bumpMap = mBarro.map; mBarro.bumpScale = 1.6; mBarro.roughness = .95; mMadera.map = mat.madera('#ffffff').map; mMadera.bumpMap = mMadera.map; mMadera.bumpScale = .6; mMadera.roughness = .82;
  canto(barro, madera); const tejas = techumbre(barro, madera); guardado(barro, madera); canon(barro); escala(madera); const verdes = campo(lejos), gs = gallinas(), hu = humo();
  const vidrio = new T.Mesh(tarro(.05, .055, .17, 8), mat.luz('#ffc478', { dia: .4, noche: 4.5 })); vidrio.position.copy(FAROL); vidrio.position.y += .015;
  g.add(terreno(), cordillera(), murosDeAfuera(), tejas, barro.malla(mBarro), madera.malla(mMadera), lejos.malla(conLuna(new T.MeshStandardMaterial({ vertexColors: true, roughness: .95 })), { sombra: false }), ...verdes, ...gs.mallas, vidrio, hu.m);
  const mios = [mBarro, mMadera, vidrio.material], piezas = ['living', 'cocina', 'costura', 'taller'];
  return { g, tick(t, dt) { let v = 0; for (const h of piezas) v += VIVA[h] ?? 1; VIVA.casona = .04 + .96 * suave(.3, 1, v / 4); for (const m of mios) m.userData.sala = 'casona'; hu.u.vivo.value = suave(.32, .9, VIVA.cocina ?? 1); gs.tick(t, dt); } };
}
