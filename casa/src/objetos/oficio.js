// El taller: con qué se hacen las cosas de la casa. Color y acabado por vértice, huesos, varas y modelado blando.
import { T, VIDA, azar, lienzo, mat, suave } from '../base.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), PI = Math.PI, C = (h) => new T.Color(h), mezcla = (a, b, k) => C(a).lerp(C(b), k);
const unaVez = (f) => { let v; return () => (v ??= f()); };
/* ---------- Un material para casi todo ---------- */
// Cada parte escribe su acabado en los vértices (aspereza, metal, dibujo, gasto): una pieza entera es una sola malla y todas comparten programa.
// dibujo: 0 liso · 1 veta · 2 pelo o tela · 3 grano de greda o fierro · 4 madera pintada · 5 lata pintada. Donde gasta, asoma lo de abajo.
const lamina = unaVez(() => {   // tres dibujos grises en una sola imagen: veta en R, pelo en G, grano en B
  const pelo = (g, w, h) => { const r = azar(33); g.fillStyle = '#dedede'; g.fillRect(0, 0, w, h); g.lineCap = 'round'; for (let i = 0; i < 5200; i++) { const k = Math.round(r.entre(120, 255)), x = r() * w, y = r() * h, l = r.entre(14, 46), d = r.entre(-5, 5); g.strokeStyle = `rgba(${k},${k},${k},${r.entre(.12, .42)})`; g.lineWidth = r.entre(.7, 2); for (const e of [0, -h]) { g.beginPath(); g.moveTo(x, y + e); g.quadraticCurveTo(x + d, y + e + l / 2, x + d * .4, y + e + l); g.stroke(); } } };
  const sueltos = [[mat.madera('#ffffff').map.image, '#f00'], [lienzo(512, 512, pelo).image, '#0f0'], [mat.fierro().bumpMap.image, '#00f']];
  const t = lienzo(512, 512, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); for (const [img, canal] of sueltos) { const c = lienzo(w, h, (q) => { q.drawImage(img, 0, 0, w, h); q.globalCompositeOperation = 'multiply'; q.fillStyle = canal; q.fillRect(0, 0, w, h); }).image; g.globalCompositeOperation = 'lighter'; g.drawImage(c, 0, 0); } }, { color: false }); t.anisotropy = 4; return t;
});
const crearUno = (doble) => { const m = new T.MeshStandardMaterial({ vertexColors: true, side: doble ? T.DoubleSide : T.FrontSide }); m.onBeforeCompile = (s) => {
  s.uniforms.lam = { value: lamina() }; s.uniforms.noche = VIDA.noche;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 acab; varying vec4 vA; varying vec2 vU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = acab; vU = uv;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D lam; uniform float noche; varying vec4 vA; varying vec2 vU;`)
    .replace('#include <map_fragment>', `vec3 L = texture2D(lam, vU).rgb, Lx = texture2D(lam, vU + dFdx(vU)).rgb, Ly = texture2D(lam, vU + dFdy(vU)).rgb; float ca = floor(vA.z + .5);
      vec3 kL = ca < .5 ? vec3(0.) : ca < 1.5 ? vec3(1., 0., 0.) : ca < 2.5 ? vec3(0., 1., 0.) : ca < 3.5 ? vec3(0., 0., 1.) : ca < 4.5 ? vec3(.3, 0., .1) : vec3(0., 0., .3);`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= mix(vec3(1.), pow(L.r, 2.2) * vec3(1., .95, .87), kL.r) * mix(1., pow(L.g, 2.2), kL.g) * (1. + (L.b - .5) * .5 * kL.b);
      float roto = vA.w <= 0. ? 0. : smoothstep(0., .14, clamp((L.b - .5) * 2.6 + .5, 0., 1.) - 1. + vA.w);
      diffuseColor.rgb = mix(diffuseColor.rgb, ca > 4.5 ? vec3(.1, .085, .075) : ca > 3.5 ? vec3(.4, .25, .14) * (.5 + L.r * .7) : diffuseColor.rgb * 1.5 + .03, roto);`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vA.x, .75, roto * .8);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vA.y;')
    .replace('#include <normal_fragment_maps>', `vec3 kB = kL * vec3(.7, 1.3, .7); vec2 dH = vec2(dot(Lx - L, kB), dot(Ly - L, kB)); vec3 sx = normalize(dFdx(-vViewPosition)), sy = normalize(dFdy(-vViewPosition)), r1 = cross(sy, normal), r2 = cross(normal, sx); float de = dot(sx, r1) * faceDirection;
      normal = normalize(abs(de) * normal - sign(de) * (dH.x * r1 + dH.y * r2)); float orilla = 1. - abs(dot(normalize(vViewPosition), normal)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.12 + vec3(.2, .165, .13) * orilla * orilla, kL.g);`)
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nfloat abajo = .5 - .5 * inverseTransformDirection(normal, viewMatrix).y; reflectedLight.indirectDiffuse += diffuseColor.rgb * abajo * abajo * mix(vec3(.1, .09, .075), vec3(.3, .18, .1), noche);'); }; return m; };
const UNO = unaVez(() => crearUno(false)), DOBLE = unaVez(() => crearUno(true));
const acabado = (aspero, metal = 0, dibujo = 0, doble = false) => unaVez(() => ({ acab: [aspero, metal, dibujo], doble }));
const F = { mate: acabado(.9), madera: acabado(.58, 0, 1), laca: acabado(.3, 0, 1), brillo: acabado(.28), metal: acabado(.36, .88), fierro: acabado(.58, .45, 3), greda: acabado(.82, 0, 3), pintada: acabado(.5, 0, 4), lata: acabado(.36, .1, 5), pelo: acabado(1, 0, 2, true), hoja: acabado(.7, 0, 0, true) };
const az = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function ruido(x, y, z) { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), s = (t) => t * t * (3 - 2 * t), a = s(x - X), b = s(y - Y), c = s(z - Z), m = (p, q, k) => p + (q - p) * k; return m(m(m(az(X, Y, Z), az(X + 1, Y, Z), a), m(az(X, Y + 1, Z), az(X + 1, Y + 1, Z), a), b), m(m(az(X, Y, Z + 1), az(X + 1, Y, Z + 1), a), m(az(X, Y + 1, Z + 1), az(X + 1, Y + 1, Z + 1), a), b), c) * 2 - 1; }

// tinte: color fijo o función (punto, normal) → color
const pinta = (m, tinte) => { m.userData.tinte = tinte; return m; };
const malla = (geo, m, tinte, en) => { const o = pinta(new T.Mesh(geo, m), tinte); if (en) o.position.set(...en); return o; };
const hueso = (padre, x = 0, y = 0, z = 0) => { const h = new T.Bone(); h.position.set(x, y, z); h.userData.p0 = h.position.clone(); padre.add(h); return h; };

// Junta todo por material. Las mallas siguen al hueso que tengan más cerca hacia arriba
function fundir(g, { uso = .07, vara: tiembla = .0012, toque = .94 } = {}) {
  g.updateMatrixWorld(true); const raiz = new T.Bone(), huesos = [raiz], por = new Map(), quitar = [], q = V(), n = V(), d = V(), c = C('#fff'), N = new T.Matrix3(), total = new T.Box3();
  g.traverse((o) => { if (o.isBone) huesos.push(o); if (o.isMesh) { quitar.push(o); const k = o.material.acab ? (o.material.doble ? DOBLE() : UNO()) : o.material; if (!por.has(k)) por.set(k, []); por.get(k).push(o); } }); g.add(raiz);
  const mallas = [], conHuesos = huesos.length > 1;
  for (const [m, os] of por) {
    const gs = os.map((o, io) => {
      const G = o.geometry.clone(), P = G.attributes.position, U = G.attributes.uv, S = G.attributes.normal, cnt = P.count, col = new Float32Array(cnt * 3), si = new Uint16Array(cnt * 4), sw = new Float32Array(cnt * 4), tinte = o.userData.tinte ?? '#ffffff', fijo = typeof tinte !== 'function' && C(tinte), ac = o.material.acab, acab = ac && new Float32Array(cnt * 4), gasta = o.userData.gasta ?? 0;
      if (ac && ac[2] && ac[2] !== 2 && !o.userData.suyo) { G.computeBoundingBox(); const t = G.boundingBox.getSize(V()).toArray(), l = t.indexOf(Math.max(...t)), [a, b] = [0, 1, 2].filter((i) => i !== l), at = G.attributes.position.array; for (let i = 0; i < cnt; i++) U.setXY(i, at[i * 3 + l] * 1.1 + io * .37, (at[i * 3 + a] + at[i * 3 + b]) * 1.7 + io * .61); }
      let h = o.parent; while (h && !h.isBone && h !== g) h = h.parent; const ih = h?.isBone ? huesos.indexOf(h) : 0, propios = o.userData.huesos?.map((x) => huesos.indexOf(x));
      N.getNormalMatrix(o.matrixWorld);
      for (let i = 0; i < cnt; i++) {
        q.fromBufferAttribute(P, i); n.fromBufferAttribute(S, i); if (fijo) c.copy(fijo); else c.set(tinte(q, n, i));
        if (ac) { acab.set(ac, i * 4); acab[i * 4 + 3] = typeof gasta === 'function' ? gasta(q, n) : gasta; }
        q.applyMatrix4(o.matrixWorld); n.applyMatrix3(N).normalize(); if (o.userData.bola) n.lerp(d.copy(q).sub(o.userData.bola).normalize(), .65).normalize(); const r = ruido(q.x * 23, q.y * 23, q.z * 23) + ruido(q.x * 71, q.y * 71, q.z * 71) * .5;
        c.multiplyScalar(1 + r * uso); c.toArray(col, i * 3); if (tiembla) q.addScaledVector(n, ruido(q.x * 14 + 5, q.y * 14, q.z * 14) * tiembla);
        P.setXYZ(i, q.x, q.y, q.z); S.setXYZ(i, n.x, n.y, n.z); if (!o.userData.oculto) total.expandByPoint(q);
        if (propios) for (let j = 0; j < 4; j++) { si[i * 4 + j] = propios[G.attributes.skinIndex.array[i * 4 + j]]; sw[i * 4 + j] = G.attributes.skinWeight.array[i * 4 + j]; } else { si[i * 4] = ih; sw[i * 4] = 1; }
      }
      const s = new T.BufferGeometry(); s.setAttribute('position', P); s.setAttribute('normal', S); s.setAttribute('uv', U || new T.BufferAttribute(new Float32Array(cnt * 2), 2)); s.setAttribute('color', new T.BufferAttribute(col, 3)); if (ac) s.setAttribute('acab', new T.BufferAttribute(acab, 4));
      if (conHuesos) { s.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); s.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); }
      s.setIndex(G.index ? G.index : [...Array(cnt).keys()]); return s;
    });
    const M = conHuesos ? new T.SkinnedMesh(mergeGeometries(gs), m) : new T.Mesh(mergeGeometries(gs), m); M.castShadow = !m.transparent; M.receiveShadow = true; mallas.push(M);
  }
  quitar.forEach((o) => o.removeFromParent()); const esqueleto = conHuesos && new T.Skeleton(huesos);
  for (const M of mallas) { g.add(M); if (conHuesos) { M.bind(esqueleto, new T.Matrix4()); M.boundingBox = total.clone(); M.boundingSphere = total.clone().expandByScalar(.15).getBoundingSphere(new T.Sphere()); } }
  // Se toca una caja y no los triángulos: más fácil de acertar en una jaula o una red, y más liviano
  const zona = total.clone(), t = total.getSize(V()).multiplyScalar((toque - 1) / 2); zona.expandByVector(t); const inv = new T.Matrix4(), rl = new T.Ray();
  mallas.forEach((M, i) => { M.raycast = i ? () => {} : function (rayo, dio) { rl.copy(rayo.ray).applyMatrix4(inv.copy(this.matrixWorld).invert()); const p = rl.intersectBox(zona, V()); if (!p) return; p.applyMatrix4(this.matrixWorld); const distance = rayo.ray.origin.distanceTo(p); if (distance > rayo.near && distance < rayo.far) dio.push({ distance, point: p, object: this }); }; });
  g.userData.zona = total; return mallas;
}

// Tubo con grosor variable: r número o función de 0..1. Puntas cerradas
function vara(puntos, r, seg = 16, rad = 6, { cerrado = false, plano: ap = 1 } = {}) {
  const curva = new T.CatmullRomCurve3(puntos.map((p) => p.isVector3 ? p : V(...p)), cerrado, 'centripetal'), { normals: A, binormals: B } = curva.computeFrenetFrames(seg, cerrado), p = [], n = [], u = [], ix = [], R = typeof r === 'function' ? r : () => r, q = V(), d = V();
  const aro = (i, k) => { const t = i / seg; curva.getPointAt(Math.min(1, t), q); for (let j = 0; j <= rad; j++) { const a = j / rad * PI * 2; d.copy(A[i]).multiplyScalar(Math.cos(a)).addScaledVector(B[i], Math.sin(a) * ap); const l = R(t) * k; p.push(q.x + d.x * l, q.y + d.y * l, q.z + d.z * l); d.normalize(); n.push(d.x, d.y, d.z); u.push(t, j / rad); } };
  if (!cerrado) aro(0, .001); for (let i = 0; i <= seg; i++) aro(i, 1); if (!cerrado) aro(seg, .001);
  const filas = p.length / 3 / (rad + 1); for (let i = 0; i < filas - 1; i++) for (let j = 0; j < rad; j++) { const a = i * (rad + 1) + j, b = a + rad + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.userData.curva = curva; return g;
}
// Bloque de canto matado con 44 triángulos: las normales van de cara a cara y se ve redondeado
function bloque(w, h, d, m, tinte, en, r = .005) {
  const H = [w / 2, h / 2, d / 2], R = Math.min(r, ...H.map((x) => x * .98)), p = [], n = [], ix = [], id = (a, s) => a * 8 + (s[0] > 0 ? 1 : 0) + (s[1] > 0 ? 2 : 0) + (s[2] > 0 ? 4 : 0), S = [-1, 1];
  for (let a = 0; a < 3; a++) for (let b = 0; b < 8; b++) { const s = [b & 1 ? 1 : -1, b & 2 ? 1 : -1, b & 4 ? 1 : -1]; for (let k = 0; k < 3; k++) { p.push(s[k] * (H[k] - (k === a ? 0 : R))); n.push(k === a ? s[k] : 0); } }
  const tri = (a, b, c) => { const A = V(...p.slice(a * 3, a * 3 + 3)), B = V(...p.slice(b * 3, b * 3 + 3)), D = V(...p.slice(c * 3, c * 3 + 3)); B.sub(A).cross(D.clone().sub(A)).dot(A) > 0 ? ix.push(a, b, c) : ix.push(a, c, b); }, cuatro = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, c = (a + 2) % 3, q = (x, y, z) => { const s = []; s[a] = x; s[b] = y; s[c] = z; return s; }; for (const s of S) { cuatro(id(a, q(s, -1, -1)), id(a, q(s, 1, -1)), id(a, q(s, 1, 1)), id(a, q(s, -1, 1))); for (const t of S) cuatro(id(a, q(s, t, -1)), id(a, q(s, t, 1)), id(b, q(s, t, 1)), id(b, q(s, t, -1))); } }
  for (const x of S) for (const y of S) for (const z of S) tri(id(0, [x, y, z]), id(1, [x, y, z]), id(2, [x, y, z]));
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(48), 2)); g.setIndex(ix); return malla(g, m, tinte, en);
}
// Pintura saltada en los filos (para `cajon`, que tiene vértices en el canto)
const gastar = (m, k = .45) => { m.userData.gasta = k; return m; }, filo = (k = .8) => (q, n) => (1 - Math.max(Math.abs(n.x), Math.abs(n.y), Math.abs(n.z))) * 2 * k;
// Grupo dentro de un hueso donde se trabaja con las medidas de la pieza entera
const dentro = (h) => { const q = new T.Group(); for (let p = h; p?.isBone; p = p.parent) q.position.sub(p.userData.p0); h.add(q); return q; };

/* ---------- Hojas: cuatro dibujos recortados. 0 tomatera · 1 lechuga · 2 acelga · 3 brote ---------- */
const HOJAS = unaVez(() => {
  const mapa = lienzo(512, 512, (g, w, h) => {
    const r = azar(77); g.clearRect(0, 0, w, h); g.lineCap = g.lineJoin = 'round';
    const en = (x, y, f) => { g.save(); g.beginPath(); g.rect(x + 2, y + 2, 252, 252); g.clip(); g.translate(x + 128, y + 252); f(); g.restore(); };
    const nervio = (x0, y0, x1, y1, x2, y2, a, c = '238,244,206') => { g.strokeStyle = `rgba(${c},${a[1]})`; g.lineWidth = a[0]; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x1, y1, x2, y2); g.stroke(); };
    // Foliolo dentado, desde (x, y) hacia el ángulo dado
    const foliolo = (x, y, l, a, ang, c0 = '#a9b994', c1 = '#d2dcb4') => { g.save(); g.translate(x, y); g.rotate(ang); const d = g.createLinearGradient(-a, 0, a, 0); d.addColorStop(0, c0); d.addColorStop(.5, c1); d.addColorStop(1, c0); g.fillStyle = d; g.beginPath(); g.moveTo(0, 4); for (const s of [1, -1]) for (let i = 0; i <= 14; i++) { const k = s > 0 ? i / 14 : 1 - i / 14, an = Math.sin(Math.pow(k, .72) * PI) * a * (1 + (i % 2 ? .16 : -.1)); g.lineTo(s * an, -k * l); } g.fill(); nervio(0, 0, 1, -l / 2, 0, -l * .94, [2.4, .8]); for (let i = 1; i < 5; i++) for (const s of [-1, 1]) nervio(0, -l * i * .17, s * a * .4, -l * (i * .17 + .08), s * a * .75, -l * (i * .17 + .16), [1.3, .5]); g.restore(); };
    en(0, 0, () => { nervio(0, 0, 5, -90, 0, -170, [6, 1], '176,190,140'); for (const [y, l, a, an] of [[-52, 66, 23, 1.2], [-100, 84, 30, 1.05], [-146, 78, 27, .8]]) for (const s of [-1, 1]) foliolo(s * 3, y + s * 5, l * r.entre(.92, 1.08), a, s * an); for (const [y, s] of [[-76, 1], [-80, -1], [-124, 1], [-127, -1]]) foliolo(0, y, 30, 12, s * 1.3); foliolo(0, -152, 98, 36, .04); });
    en(256, 0, () => { const p = []; for (let i = 0; i <= 90; i++) { const k = i / 90 * 2 - 1, a = k * 1.62, R = 124 + Math.sin(k * 31) * 6 + Math.sin(k * 57 + 1) * 5 + Math.sin(k * 13) * 5; p.push([Math.sin(a) * R * .94, -118 - Math.cos(a) * R * .98]); } g.beginPath(); g.moveTo(-15, 0); g.quadraticCurveTo(-28, -60, p[0][0], p[0][1]); p.forEach((q) => g.lineTo(...q)); g.quadraticCurveTo(28, -60, 15, 0); g.closePath(); const d = g.createRadialGradient(0, -40, 10, 0, -90, 170); d.addColorStop(0, '#fdfde8'); d.addColorStop(.4, '#dfe8bd'); d.addColorStop(.8, '#b9c795'); d.addColorStop(1, '#e6eec6'); g.fillStyle = d; g.fill(); g.save(); g.clip(); for (let i = 0; i < 90; i++) { const x = r.entre(-115, 115), y = r.entre(-235, -50), q = r.entre(7, 20), e = g.createRadialGradient(x - 2, y - 3, 0, x, y, q), k = r() > .5; e.addColorStop(0, k ? 'rgba(250,255,225,.3)' : 'rgba(70,95,40,.26)'); e.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = e; g.fillRect(x - q, y - q, q * 2, q * 2); } g.restore(); nervio(0, 0, 2, -100, 0, -205, [11, .75], '253,253,236'); nervio(0, 0, 0, -20, 0, -90, [20, .6], '253,253,236'); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) nervio(0, -34 - i * 27, s * 40, -62 - i * 30, s * (96 - i * 9), -88 - i * 26, [4 - i * .4, .6], '250,252,226'); });
    en(0, 256, () => { g.beginPath(); g.moveTo(0, -62); for (const s of [-1, 1]) for (let i = 0; i <= 26; i++) { const k = s < 0 ? i / 26 : 1 - i / 26, a = Math.pow(Math.sin(Math.pow(k, .82) * PI), .62) * 74 + Math.sin(k * 41 + s) * 5 * Math.sin(k * PI); g.lineTo(s * a, -62 - k * 186); } g.closePath(); g.fillStyle = '#aebc94'; g.fill(); g.save(); g.clip(); for (let i = 0; i < 150; i++) { const x = r.entre(-75, 75), y = r.entre(-250, -62), q = r.entre(6, 17), e = g.createRadialGradient(x - 2, y - 3, 0, x, y, q), k = r() > .45; e.addColorStop(0, k ? 'rgba(240,250,205,.5)' : 'rgba(40,62,24,.42)'); e.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = e; g.fillRect(x - q, y - q, q * 2, q * 2); } for (let i = 0; i < 7; i++) for (const s of [-1, 1]) nervio(0, -70 - i * 24, s * 26, -76 - i * 25, s * 66, -112 - i * 22, [2.6, .38]); g.restore(); });
    en(256, 256, () => { nervio(0, 0, 4, -90, 0, -180, [9, 1], '206,218,160'); for (const [y, l, a, an] of [[-92, 92, 27, 1.18], [-168, 74, 24, .72]]) for (const s of [-1, 1]) { g.save(); g.translate(0, y); g.rotate(s * an); const d = g.createLinearGradient(-a, 0, a, 0); d.addColorStop(0, '#b3c492'); d.addColorStop(.5, '#e3ecc4'); d.addColorStop(1, '#b3c492'); g.fillStyle = d; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-a * 1.3, -l * .35, -a * 1.1, -l * .95, 0, -l); g.bezierCurveTo(a * 1.1, -l * .95, a * 1.3, -l * .35, 0, 0); g.fill(); nervio(0, 0, 0, -l / 2, 0, -l * .9, [3, .8]); g.restore(); } });
  }); mapa.wrapS = mapa.wrapT = T.ClampToEdgeWrapping; mapa.anisotropy = 4;
  const m = new T.MeshStandardMaterial({ map: mapa, vertexColors: true, roughness: .72, side: T.DoubleSide, alphaTest: .38, alphaToCoverage: true });
  // Luz pareja por los dos lados y color limpio en el borde recortado
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb /= max(diffuseColor.a, .2);').replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;'); }; return m;
});
const arquear = (L, arco, v) => { const a = arco * v; return arco ? [L * Math.sin(a) / arco, L * (1 - Math.cos(a)) / arco, a] : [L * v, 0, 0]; };   // [sube, sale, ángulo]
// Hoja que nace en el origen, sube y se inclina hacia +z. quilla: cuánto se dobla por el nervio; onda: borde crespo
function hoja(dibujo, L, W, tinte, { arco = 1, quilla = .22, onda = 0, nu = 2, nv = 3, bola = null } = {}) {
  const g = pano((u, v) => { const [y, z, a] = arquear(L, arco, v), x = u - .5, k = Math.abs(x) * 2, e = k * W * quilla + Math.sin(v * 9 + x * 14) * onda * k; return [x * W, y + Math.sin(a) * e, z - Math.cos(a) * e]; }, nu, nv), U = g.attributes.uv, u0 = dibujo % 2 / 2, v0 = dibujo < 2 ? .5 : 0;
  for (let i = 0; i < U.count; i++) U.setXY(i, u0 + .004 + U.getX(i) * .492, v0 + .004 + U.getY(i) * .492); const m = malla(g, HOJAS(), typeof tinte === 'function' ? (q, n, i) => tinte(Math.floor(i / (nu + 1)) / nv, q) : tinte); m.userData.bola = bola; return m;
}
// Luz propia con color por vértice
const lucir = (hex, op, mapa) => { const m = mat.luz(hex, op); m.vertexColors = true; if (mapa) m.emissiveMap = mapa; m.onBeforeCompile = (h) => { h.fragmentShader = h.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb;'); }; return m; };

// Caja de canto suave con un tercio de los triángulos de `caja`
const cajon = (w, h, d, m, en, r = .005) => malla(new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), m, undefined, en);
// Pieza de torno liviana: `sub` tramos entre punto y punto
const torno = (puntos, m, en, seg = 24, sub = 2) => malla(new T.LatheGeometry(new T.SplineCurve(puntos.map(([x, y]) => new T.Vector2(x, y))).getPoints((puntos.length - 1) * sub), seg), m, undefined, en);
// Reparte una vara entre una fila de huesos, para que se doble suave
function doblar(m, huesos) { const U = m.geometry.attributes.uv, n = U.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), k = huesos.length - 1; for (let i = 0; i < n; i++) { const x = U.getX(i) * k, a = Math.min(k, Math.floor(x)), b = Math.min(k, a + 1); si[i * 4] = a; si[i * 4 + 1] = b; sw[i * 4] = 1 - (x - a); sw[i * 4 + 1] = x - a; } m.geometry.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); m.geometry.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); m.userData.huesos = huesos; return m; }
// Superficie f(u, v) → [x, y, z]
function pano(f, nu, nv, { uv = 1, cierra = false } = {}) {
  const p = [], u = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { p.push(...f(i / nu, j / nv)); u.push(i / nu * uv, j / nv * uv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals();
  if (cierra) { const n = g.attributes.normal; for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu; const x = V(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, x.x, x.y, x.z); n.setXYZ(b, x.x, x.y, x.z); } }
  return g;
}

// Asiento de paja: cuatro triángulos de vueltas cuadradas, cada vuelta en su propio surco
const asiento = (m, ax, az, y, n = 20) => malla(pano((u, v) => { const a = u * 4 % 4, k = Math.floor(a) % 4, t = (a - Math.floor(a)) * 2 - 1, [x, z] = [[t, -1], [1, t], [-t, 1], [-1, -t]][k], b = suave(.86, 1, v); return [x * v * ax * (1 + b * .02), y + (Math.round(v * n) % 2 ? -.0024 : .0024) - b * .02 - (1 - v) * .006, z * v * az * (1 + b * .03)]; }, 8, n), m, (q) => { const X = Math.abs(q.x) / ax, Z = Math.abs(q.z) / az, d = Math.max(X, Z); return mezcla(X > Z ? '#cda662' : '#b98f4c', '#7d5c2b', (Math.round(d * n) % 2) * .42 + suave(.03, 0, Math.abs(X - Z)) * .35); });

// Modelado blando, como plasticina: formas que se funden unas con otras y se convierten en malla
const elip = (c, r, h, o = {}) => { const giro = o.giro && new T.Quaternion().setFromEuler(new T.Euler(...o.giro)).invert(), q = V(), R = Math.max(...r); return { ...o, h, min: c.map((v) => v - R), max: c.map((v) => v + R), t: () => .5, d(x, y, z) { q.set(x - c[0], y - c[1], z - c[2]); if (giro) q.applyQuaternion(giro); const a = q.x / r[0], b = q.y / r[1], e = q.z / r[2], k0 = Math.sqrt(a * a + b * b + e * e), k1 = Math.hypot(a / r[0], b / r[1], e / r[2]); return k1 < 1e-6 ? -Math.min(...r) : k0 * (k0 - 1) / k1; } }; };
const caps = (a, b, ra, rb, h, o = {}) => { const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = e[0] ** 2 + e[1] ** 2 + e[2] ** 2, R = Math.max(ra, rb), pz = o.pz || 1, t = (x, y, z) => Math.min(1, Math.max(0, ((x - a[0]) * e[0] + (y - a[1]) * e[1] + (z - a[2]) * e[2]) / l)); return { ...o, h, min: a.map((v, i) => Math.min(v, b[i]) - R), max: a.map((v, i) => Math.max(v, b[i]) + R), t, d(x, y, z) { const k = t(x, y, z), dz = (z - a[2] - e[2] * k) / pz; return (Math.hypot(x - a[0] - e[0] * k, y - a[1] - e[1] * k, dz) - ra - (rb - ra) * k) * (pz < 1 ? .6 : 1); } }; };
function modelar(formas, paso, { k = .03, tinte, uv }) {
  const f = (x, y, z) => { let d = 1e3; for (const s of formas) { const e = s.d(x, y, z), K = s.k ?? k; if (s.resta) { const h = Math.max(K - Math.abs(-e - d), 0) / K; d = Math.max(d, -e) + h * h * K / 4; } else { const h = Math.max(K - Math.abs(e - d), 0) / K; d = Math.min(d, e) - h * h * K / 4; } } return d; };
  const pos = formas.filter((s) => !s.resta), mn = [0, 1, 2].map((i) => Math.min(...pos.map((s) => s.min[i])) - paso * 3), mx = [0, 1, 2].map((i) => Math.max(...pos.map((s) => s.max[i])) + paso * 3), [nx, ny, nz] = mn.map((v, i) => Math.ceil((mx[i] - v) / paso) + 1), D = new Float32Array(nx * ny * nz).fill(1), B = 5, I = (i, j, l) => i + nx * (j + ny * l);
  for (let l = 0; l < nz; l += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {   // por bloques: lejos de la superficie no se calcula
    const c = (B - 1) / 2, d = f(mn[0] + (i + c) * paso, mn[1] + (j + c) * paso, mn[2] + (l + c) * paso), lejos = Math.abs(d) > paso * B * 1.7;
    for (let w = l; w < Math.min(nz, l + B); w++) for (let y = j; y < Math.min(ny, j + B); y++) for (let x = i; x < Math.min(nx, i + B); x++) D[I(x, y, w)] = lejos ? d : f(mn[0] + x * paso, mn[1] + y * paso, mn[2] + w * paso);
  }
  const id = new Int32Array(D.length).fill(-1), p = [], ix = [];
  for (let l = 0; l < nz - 1; l++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let sx = 0, sy = 0, sz = 0, c = 0; const v = (a, b, e) => D[I(i + a, j + b, l + e)], cruza = (a, b, e, A, BB, E) => { const u = v(a, b, e), w = v(A, BB, E); if (u < 0 === w < 0) return; const t = u / (u - w); sx += a + (A - a) * t; sy += b + (BB - b) * t; sz += e + (E - e) * t; c++; };
    for (const a of [0, 1]) for (const b of [0, 1]) { cruza(0, a, b, 1, a, b); cruza(a, 0, b, a, 1, b); cruza(a, b, 0, a, b, 1); }
    if (c) { id[I(i, j, l)] = p.length / 3; p.push(mn[0] + (i + sx / c) * paso, mn[1] + (j + sy / c) * paso, mn[2] + (l + sz / c) * paso); }
  }
  const cara = (a, b, c, d, al) => al ? ix.push(a, b, c, a, c, d) : ix.push(a, c, b, a, d, c);
  for (let l = 1; l < nz - 1; l++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = D[I(i, j, l)] < 0;
    if (o !== D[I(i + 1, j, l)] < 0) cara(id[I(i, j - 1, l - 1)], id[I(i, j, l - 1)], id[I(i, j, l)], id[I(i, j - 1, l)], o);
    if (o !== D[I(i, j + 1, l)] < 0) cara(id[I(i - 1, j, l - 1)], id[I(i - 1, j, l)], id[I(i, j, l)], id[I(i, j, l - 1)], o);
    if (o !== D[I(i, j, l + 1)] < 0) cara(id[I(i - 1, j - 1, l)], id[I(i, j - 1, l)], id[I(i, j, l)], id[I(i - 1, j, l)], o);
  }
  const hs = [...new Set(pos.flatMap((s) => s.h || []))], cnt = p.length / 3, nor = [], cual = [], si = new Uint16Array(cnt * 4), sw = new Float32Array(cnt * 4), e = paso * .3, w = new Float32Array(hs.length);
  for (let i = 0; i < cnt; i++) {
    let [x, y, z] = p.slice(i * 3, i * 3 + 3); const n = V(); for (let r = 0; r < 2; r++) { n.set(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize(); if (!r) { const d = Math.max(-paso, Math.min(paso, f(x, y, z))); x -= n.x * d; y -= n.y * d; z -= n.z * d; } }
    p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z; nor.push(n.x, n.y, n.z); let cerca = null, dm = 1e3; const ds = pos.map((s) => { const d = s.d(x, y, z); if (d < dm) { dm = d; cerca = s; } return d; }); cual.push([cerca, cerca.t(x, y, z)]);
    if (hs.length) { w.fill(0); pos.forEach((s, j) => { if (!s.h) return; const v = Math.exp(-(ds[j] - dm) * 75), t = s.t(x, y, z); if (Array.isArray(s.h)) { w[hs.indexOf(s.h[0])] += v * (1 - t); w[hs.indexOf(s.h[1])] += v * t; } else w[hs.indexOf(s.h)] += v; }); const top = [...w.keys()].sort((a, b) => w[b] - w[a]).slice(0, 4), s = top.reduce((a, b) => a + w[b], 0) || 1; top.forEach((b, j) => { si[i * 4 + j] = b; sw[i * 4 + j] = w[b] / s; }); }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(cnt * 2), 2)); g.setIndex(ix);
  if (hs.length) { g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); }
  if (uv) for (let i = 0; i < cnt; i++) g.attributes.uv.setXY(i, ...uv(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]));
  const m = new T.Mesh(g, F.pelo()); m.userData = { huesos: hs.length ? hs : undefined, tinte: (q, n, i) => tinte(q, n, cual[i] || cual[0]), f }; return m;
}
// Punto de la superficie que se encuentra al avanzar desde `de` en la dirección `hacia`
function posar(f, de, hacia) { const p = V(...de), d = V(...hacia).normalize(); for (let i = 0; i < 60; i++) p.addScaledVector(d, Math.max(-.01, Math.min(.02, f(p.x, p.y, p.z) * .8))); return p; }

// Chispas, vapor y halo: puntos de luz que se suman. Cada uno: { x, y, z, r: radio en metros, c: color, a: intensidad }
function puntos(n) {
  const G = new T.BufferGeometry(), p = new Float32Array(n * 3), c = new Float32Array(n * 3), r = new Float32Array(n), alto = { value: 900 }; for (const [k, a, t] of [['position', p, 3], ['tono', c, 3], ['radio', r, 1]]) G.setAttribute(k, new T.BufferAttribute(a, t));
  const P = new T.Points(G, new T.ShaderMaterial({ uniforms: { alto }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: 'attribute vec3 tono; attribute float radio; varying vec3 c; uniform float alto; void main(){ c = tono; vec4 q = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * q; gl_PointSize = radio * projectionMatrix[1][1] * alto / -q.z; }', fragmentShader: 'varying vec3 c; void main(){ float d = max(0., 1. - length(gl_PointCoord - .5) * 2.); gl_FragColor = vec4(c * d * d, 1.); }' }));
  P.frustumCulled = false; P.raycast = () => {}; P.onBeforeRender = (R) => { alto.value = R.getRenderTarget()?.height || R.domElement.height; };
  P.pon = (i, x, y, z, radio, tono, a) => { p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z; r[i] = radio; c[i * 3] = tono.r * a; c[i * 3 + 1] = tono.g * a; c[i * 3 + 2] = tono.b * a; }; P.listo = () => { for (const k in G.attributes) G.attributes[k].needsUpdate = true; }; return P;
}
// Gesto de `d` segundos: devuelve 0 en reposo y avanza de 0 a 1 al llamarlo con .ya()
const gesto = (d) => { let t = d; const f = (dt) => { t = Math.min(d, t + dt); return t >= d ? 0 : t / d; }; f.ya = () => { if (t >= d) t = 0; }; return f; };
const ida = (k, a = .3, b = .7) => suave(0, a, k) * (1 - suave(b, 1, k));   // sube, se queda y vuelve

export { V, PI, C, mezcla, unaVez, F, ruido, pinta, malla, hueso, fundir, vara, bloque, gastar, filo, dentro, HOJAS, arquear, hoja, lucir, cajon, torno, doblar, pano, asiento, elip, caps, modelar, posar, puntos, gesto, ida };
