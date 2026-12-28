// Las cosas del fogón, la mesa y la repisa.
// Todo lo quieto de una pieza va en una sola malla con un solo material (UNO): cada parte lleva su acabado en los vértices
// (color, brillo, metal, esmalte, veta, desgaste), así una cocina de sesenta partes cuesta lo mismo que una caja.
import { T, VIDA, azar, lienzo, mat, suave } from '../base.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/* ---------- Material único ---------- */
const RUIDO = `
  float az3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float ru(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(
    mix(mix(az3(i), az3(i + vec3(1,0,0)), f.x), mix(az3(i + vec3(0,1,0)), az3(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(az3(i + vec3(0,0,1)), az3(i + vec3(1,0,1)), f.x), mix(az3(i + vec3(0,1,1)), az3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
// acab: aspereza, metal, esmalte, relieve (negativo = veta de madera) · pl: posición propia de la parte y cuánto se gasta
function crearUno(op = {}) {
  const m = new T.MeshStandardMaterial({ color: '#fff', vertexColors: true, roughness: 1, metalness: 1, ...op });
  m.onBeforeCompile = (s) => {
    s.uniforms.noche = VIDA.noche; s.uniforms.vida = VIDA.vida;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 acab, pl; varying vec4 vA, vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = acab; vL = pl;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vA, vL; uniform float noche, vida;${RUIDO}
      vec3 relieve(vec3 p, vec3 n, float h, float f){ p *= 1000.; h *= 1000.; vec3 dx = dFdx(p), dy = dFdy(p), a = cross(dy, n), b = cross(n, dx); float d = dot(dx, a) * f; vec3 v = abs(d) * n - sign(d) * (dFdx(h) * a + dFdy(h) * b); float l = dot(v, v); return l > 1e-9 ? v * inversesqrt(l) : n; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float huella = length(fwidth(vL.xyz)), fino = clamp(1.3 - huella * 170., 0., 1.), grande = ru(vL.xyz * 11.) * .6 + ru(vL.xyz * 27.) * .4, grano = ru(vec3(vL.x + vL.y * .73, vL.y - vL.x * .6, vL.z + vL.y * .4) * 110.) * .6 + ru(vec3(vL.x - vL.z * .8, vL.y + vL.z * .5, vL.z + vL.x * .7) * 210.) * .4, alto = 0.;
        if (vA.w < 0.) { vec3 q = vL.xyz * vec3(3.5, 46., 46.); q.yz += ru(vL.xyz * vec3(5., 8., 8.)) * 5.; float v = ru(q) * .65 + ru(q * vec3(3., 3.1, 3.1)) * .35; diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.5, .42, .36), vec3(1.22), smoothstep(.12, .8, v)), -vA.w); alto = v * .5; }
        else { diffuseColor.rgb *= 1. + (grande - .5) * mix(.34, .12, vA.z) + (grano - .5) * .2 * vA.w * fino; alto = grano; }
        float q0 = ru(vL.xyz * 42. + 5.) * .62 + ru(vL.xyz * 105.) * .38, borde = 1.02 - vL.w * .62, seco = step(vA.y, .3) * step(vA.z, .2) * step(0., vA.w), roto = smoothstep(borde, borde + mix(.035, .24, seco), q0), oxido = smoothstep(borde - .09, borde, q0) * step(.001, vL.w);
        vec3 crudo = vA.y > .3 ? diffuseColor.rgb * 1.7 + .05 : vA.w < 0. ? mix(diffuseColor.rgb, vec3(.52, .33, .19), .62) : vA.z > .5 ? vec3(.028, .02, .017) : mix(diffuseColor.rgb, vec3(.92, .85, .74), .6);
        if (vA.z > .5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.24, .09, .035), oxido * .55);
        diffuseColor.rgb = mix(diffuseColor.rgb, crudo, roto);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(vA.x + (grande - .5) * .22, vA.y > .3 ? vA.x * .7 : .85, roto), .06, 1.); roughnessFactor = mix(roughnessFactor, .25, vA.z * .8 * (1. - roto));')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vA.y * (1. - oxido * .5 * vA.z);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = relieve(-vViewPosition, normal, (alto * abs(vA.w) * .00042 - roto * .0006 * vA.z) * fino, faceDirection);')
      // Rebote tibio de la mesa y del piso en lo que mira hacia abajo
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nfloat abajo = .5 - .5 * inverseTransformDirection(normal, viewMatrix).y; reflectedLight.indirectDiffuse += diffuseColor.rgb * (1. - vA.y * .6) * abajo * abajo * mix(vec3(.2, .18, .15), vec3(.62, .36, .2) * vida, noche);')
      // Bajo la lámpara o junto al fuego lo claro se quemaba: se dobla solo la parte más brillante y el color se conserva
      .replace('#include <opaque_fragment>', 'outgoingLight = max(outgoingLight, vec3(0.)); float lu = dot(outgoingLight, vec3(.3, .55, .15)), so = max(lu - .42, 0.), tope = mix(.42, 2.6, vA.y); outgoingLight *= (min(lu, .42) + so / (1. + so / tope)) / max(lu, .0001);\n#include <opaque_fragment>');
  };
  return m;
}
const UNO = crearUno();

/* ---------- Acabados: no son materiales, son la receta que `fundir` escribe en los vértices ---------- */
const receta = (hex, r, m, c, w, gasta = .3, mapa = null) => ({ receta: true, hex, r, m, c, w, gasta, mapa, uuid: 'receta' });
const esm = (hex, gasta = .5) => receta(hex, .46, 0, 1, .08, gasta);
const hierro = (hex = '#34302d', gasta = .55) => receta(hex, .56, .45, 0, .9, gasta);
const bronce = (hex = '#c08a42') => receta(hex, .3, .8, 0, .12, .4);
const plata = (hex = '#cfcac0', r = .2) => receta(hex, r, .88, 0, .06, .2);
const palo = (hex = '#8a5a37', brillo = .2, gasta = .4) => receta(hex, .68 - brillo * .3, 0, brillo, -1, gasta);
const pintada = (hex, gasta = .75) => receta(hex, .5, 0, .3, -.28, gasta);
const mate = (hex, w = .5, gasta = 0) => receta(hex, .92, 0, 0, w, gasta);
const mezcla = (a, b, k) => '#' + new T.Color(a).lerp(new T.Color(b), k).getHexString();
const claridad = (hex) => { const c = {}; new T.Color(hex).getHSL(c, T.SRGBColorSpace); return c.l; };

/* ---------- Formas ---------- */
// op: en, giro, escala, gasta (número o función), tono (función que cambia el color en cada vértice)
function parte(geo, t, { en = [0, 0, 0], giro, escala, ...u } = {}) { const m = new T.Mesh(geo, t); m.position.set(...en); if (giro) m.rotation.set(...giro); if (escala) m.scale.set(...escala); Object.assign(m.userData, u); m.castShadow = m.receiveShadow = true; return m; }
// Caja con el canto en un chaflán de brillo redondo: 44 triángulos. `filo` marca dónde se gasta
function bloque(w, h, d, r) {
  const p = [], n = [], f = [], M = [w / 2, h / 2, d / 2], v = (s, e) => ({ p: M.map((m, i) => s[i] * (i === e ? m : m - r)), n: [0, 1, 2].map((i) => i === e ? s[i] : 0) }), S = [-1, 1];
  const tri = (a, b, c, k) => { const u = b.p.map((q, i) => q - a.p[i]), z = c.p.map((q, i) => q - a.p[i]), x = [u[1] * z[2] - u[2] * z[1], u[2] * z[0] - u[0] * z[2], u[0] * z[1] - u[1] * z[0]], fuera = x.reduce((o, q, i) => o + q * (a.n[i] + b.n[i] + c.n[i]), 0); for (const q of fuera > 0 ? [a, b, c] : [a, c, b]) { p.push(...q.p); n.push(...q.n); f.push(k); } }, cuad = (a, b, c, e, k) => { tri(a, b, c, k); tri(a, c, e, k); };
  for (let e = 0; e < 3; e++) { const a = (e + 1) % 3, b = (e + 2) % 3, s = (x, y, z) => { const q = [0, 0, 0]; q[e] = x; q[a] = y; q[b] = z; return q; }; for (const x of S) { cuad(v(s(x, -1, -1), e), v(s(x, 1, -1), e), v(s(x, 1, 1), e), v(s(x, -1, 1), e), 0); for (const y of S) if (r) cuad(v(s(x, y, -1), e), v(s(x, y, 1), e), v(s(x, y, 1), a), v(s(x, y, -1), a), .7); } }
  if (r) for (const x of S) for (const y of S) for (const z of S) tri(v([x, y, z], 0), v([x, y, z], 1), v([x, y, z], 2), .8);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(f.length * 2), 2)); g.setAttribute('filo', new T.Float32BufferAttribute(f, 1)); return g;
}
const cj = (w, h, d, t, en, op = {}) => { const r = Math.min(op.r ?? .008, w / 2.01, h / 2.01, d / 2.01); return parte(op.seg ? new RoundedBoxGeometry(w, h, d, op.seg, r) : bloque(w, h, d, r), t, { en, porFilo: true, ...op }); };
const cil = (a, b, h, t, en, op = {}) => parte(toCreasedNormals(new T.CylinderGeometry(a, b, h, op.seg || 20, 1, !!op.sinTapas), .9), t, { en, ...op });
const esf = (r, t, en, op = {}) => parte(new T.SphereGeometry(r, op.seg || 16, Math.round((op.seg || 16) * .7)), t, { en, ...op });
const aro = (R, r, t, en, op = {}) => parte(new T.TorusGeometry(R, r, op.lados || 7, op.seg || 32, op.arco || Math.PI * 2), t, { en, ...op });
// Perfil [radio, altura] de abajo hacia arriba. `recto` respeta las esquinas
// `peso` cuida además dónde cambia el desgaste. Bota los puntos que casi no doblan: la silueta queda igual con la mitad de las caras
function podar(l, tol, peso) { if (l.length < 3) return l; const a = l[0], b = l[l.length - 1], L = a.distanceTo(b) || 1; let m = 0, k = 0; for (let i = 1; i < l.length - 1; i++) { const p = l[i], d = Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / L + (peso ? Math.abs(peso(p.x, p.y, 0, 0) - peso(a.x, a.y, 0, 0) - (peso(b.x, b.y, 0, 0) - peso(a.x, a.y, 0, 0)) * a.distanceTo(p) / L) * .005 : 0); if (d > m) { m = d; k = i; } } return m < tol ? [a, b] : [...podar(l.slice(0, k + 1), tol, peso).slice(0, -1), ...podar(l.slice(k), tol, peso)]; }
function gira(pts, t, en, { seg = 32, paso = 3, recto = false, tol = .0007, celda, ...op } = {}) {
  const v = pts.map(([x, y]) => new T.Vector2(x, y)), l = (recto ? v : podar(new T.SplineCurve(v).getPoints(Math.round(pts.length * paso)), tol, typeof op.gasta === 'function' ? op.gasta : null)).map((p) => (p.x = Math.max(p.x, .0002), p)).filter((p, i, a) => !(p.x < .00021 && i > 0 && i < a.length - 1 && (a[i - 1].x < .00021 || a[i + 1].x < .00021)));
  const g = new T.LatheGeometry(l, seg); { // En los polos el punto va justo al eje y las caras sin área se botan: esas astillas daban destellos
    const N = g.attributes.normal, P = g.attributes.position, n = l.length, I = [], polo = (k) => l[k % n].x < .00021 && (k % n === 0 || k % n === n - 1); for (let i = 0; i < N.count; i++) if (polo(i)) { N.setXYZ(i, 0, Math.sign(N.getY(i)) || 1, 0); P.setX(i, 0); P.setZ(i, 0); }
    for (let k = 0; k < g.index.count; k += 3) { const t = [0, 1, 2].map((a) => g.index.getX(k + a)); if (t.filter(polo).length < 2) I.push(...t); } g.setIndex(I); }
  if (celda) { const n = l.length, U = g.attributes.uv, a = [0]; for (let i = 1; i < n; i++) a.push(a[i - 1] + l[i].distanceTo(l[i - 1])); for (let i = 0; i < U.count; i++) U.setY(i, a[i % n] / a[n - 1]); pegar(g, celda); op.giro ||= [0, Math.PI, 0]; } return parte(recto ? toCreasedNormals(g, .7) : g, t, { en, ...op });
}
// Tubo que puede adelgazar: r es número o función de 0..1
function cano(pts, r, t, { seg = 20, lados = 8, cerrado = false, ...op } = {}) {
  const c = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)), cerrado), f = typeof r === 'function', g = new T.TubeGeometry(c, seg, f ? 1 : r, lados, cerrado);
  if (f) { const P = g.attributes.position, v = new T.Vector3(); for (let i = 0; i <= seg; i++) { const o = c.getPointAt(i / seg), k = r(i / seg); for (let j = 0; j <= lados; j++) { const n = i * (lados + 1) + j; v.fromBufferAttribute(P, n).sub(o).multiplyScalar(k).add(o); P.setXYZ(n, v.x, v.y, v.z); } } }
  return parte(g, t, op);
}
const silueta = (pts) => new T.Shape(pts.map(([x, y]) => new T.Vector2(x, y)));
// La espalda no se hace: casi siempre va pegada a algo. `atras` la pide
function recorte(forma, fondo, t, { bisel = .003, curvas = 2, atras = false, ...op } = {}) {
  const g = new T.ExtrudeGeometry(forma, { depth: fondo - bisel * 2, bevelEnabled: bisel > 0, bevelSize: bisel, bevelThickness: bisel, bevelSegments: 1, curveSegments: curvas }), P = g.attributes.position, U = g.attributes.uv;
  if (!atras) { const p = [], u = []; for (let i = 0; i < P.count; i += 3) if (Math.max(P.getZ(i), P.getZ(i + 1), P.getZ(i + 2)) > 1e-5) for (let k = i; k < i + 3; k++) { p.push(P.getX(k), P.getY(k), P.getZ(k)); u.push(U.getX(k), U.getY(k)); } g.clearGroups(); g.deleteAttribute('normal'); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); }
  return parte(toCreasedNormals(g, .6), t, op);
}
// Rectángulo redondeado centrado; r puede ser [arriba, abajo]
function marco(w, h, r, x = 0, y = 0, C = T.Shape) { const [a, b] = Array.isArray(r) ? r : [r, r], s = new C(), l = x - w / 2, d = x + w / 2, u = y + h / 2, n = y - h / 2; s.moveTo(l + b, n); s.lineTo(d - b, n); s.absarc(d - b, n + b, b, -Math.PI / 2, 0); s.lineTo(d, u - a); s.absarc(d - a, u - a, a, 0, Math.PI / 2); s.lineTo(l + a, u); s.absarc(l + a, u - a, a, Math.PI / 2, Math.PI); s.lineTo(l, n + b); s.absarc(l + b, n + b, b, Math.PI, Math.PI * 1.5); return s; }
// Pedazo de un dibujo compartido: [u0, v0, u1, v1]
const pegar = (g, [a, b, c, d], m = .002) => { a += m; b += m; c -= m; d -= m; const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, a + U.getX(i) * (c - a), b + U.getY(i) * (d - b)); return g; };
const calco = (w, h, uv, t, op) => parte(pegar(new T.PlaneGeometry(w, h), uv), t, op);

// Une las partes con receta: una malla por dibujo (casi siempre una sola)
let cuenta = 0;
function fundir(g, { sombra = true } = {}) {
  g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), por = new Map(), M4 = new T.Matrix4(), c = new T.Color(), c2 = new T.Color();
  g.traverse((o) => { if (o.isMesh && o.material.receta && !o.userData.fundida) { const k = o.material.mapa || UNO; if (!por.has(k)) por.set(k, []); por.get(k).push(o); } });
  for (const [k, os] of por) {
    const gs = os.map((o) => {
      const q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(), t = o.material, P = q.attributes.position, N = q.attributes.normal, Q = q.attributes.filo, n = P.count, u = o.userData, s = o.scale, d = (cuenta++ * 1.713) % 40, eje = u.eje || 'x', ga = u.gasta ?? t.gasta;
      const col = new Float32Array(n * 3), ac = new Float32Array(n * 4), pl = new Float32Array(n * 4); c.set(t.hex);
      for (let i = 0; i < n; i++) {
        if (!(Math.hypot(N.getX(i), N.getY(i), N.getZ(i)) > .1)) N.setXYZ(i, 0, 0, 1);
        const x = P.getX(i) * s.x, y = P.getY(i) * s.y, z = P.getZ(i) * s.z, nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i), filo = Q ? Q.getX(i) : u.porFilo ? Math.min(1, (1 - Math.max(Math.abs(nx), Math.abs(ny), Math.abs(nz))) * 3.4) : .25;
        c2.copy(c); u.tono?.(c2, x, y, z, nx, ny, nz); c2.toArray(col, i * 3); ac.set([t.r, t.m, t.c, t.w], i * 4);
        pl.set([...(eje === 'x' ? [x, y, z] : eje === 'y' ? [y, x, z] : [z, y, x]).map((a) => a + d), typeof ga === 'function' ? ga(x, y, z, ny) : ga * filo], i * 4);
      }
      for (const a of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(a)) q.deleteAttribute(a);
      q.setAttribute('color', new T.BufferAttribute(col, 3)); q.setAttribute('acab', new T.BufferAttribute(ac, 4)); q.setAttribute('pl', new T.BufferAttribute(pl, 4));
      return q.applyMatrix4(M4.multiplyMatrices(inv, o.matrixWorld));
    });
    os.forEach((o) => o.removeFromParent()); const m = new T.Mesh(mergeGeometries(gs), k); m.castShadow = sombra; m.receiveShadow = true; m.userData.fundida = true; g.add(m);
  }
  return g;
}
const pieza = (...p) => { const g = new T.Group(); g.add(...p.flat(3).filter(Boolean)); return g; };
const dibujos = new Map(), guarda = (k, f) => { if (!dibujos.has(k)) dibujos.set(k, f()); return dibujos.get(k); };
// La esquina de abajo a la izquierda queda blanca: ahí mira todo lo que no lleva dibujo, y la pieza entera cabe en una malla
const blanquear = (c) => { const x = c.getContext('2d'); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.fillStyle = '#fff'; x.fillRect(0, c.height - 7, 7, 7); x.restore(); };
const conDibujo = (mapa, op = {}) => { blanquear(mapa.image); return crearUno({ map: mapa, ...op }); };
function vestir(dib, g) {
  const { width: w, height: h } = dib.map.image; g.traverse((o) => { if (!o.isMesh || !o.material.receta || o.material.mapa) return; const U = o.geometry.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, 3.5 / w, 3.5 / h); o.material = { ...o.material, mapa: dib }; }); return fundir(g);
}
// Dibuja en las medidas de siempre y guarda la mitad: de cerca se ve igual y pesa la cuarta parte
const medio = (w, h, pinta, op) => { const W = Math.min(512, w / 2), H = Math.min(512, h / 2); return lienzo(W, H, (x) => { x.scale(W / w, H / h); pinta(x, w, h); }, op); };
// Sombra con los agujeros del crochet
const calada = (g, dib) => g.children.forEach((m) => { if (m.material === dib) m.customDepthMaterial = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: dib.map, alphaTest: .5 }); });

/* ---------- Vapor, llamas, chispas. No reciben toques ni hacen sombra ---------- */
const efecto = (m) => { m.raycast = () => {}; m.castShadow = m.receiveShadow = false; m.userData.efecto = true; m.renderOrder = 3; return m; };
function vapor(ancho, alto, en, { fuerza = .4, veloz = .32 } = {}) {
  const u = { tiempo: VIDA.tiempo, noche: VIDA.noche, vida: VIDA.vida, fuerza: { value: fuerza }, veloz: { value: veloz }, ancho: { value: ancho }, semilla: { value: (cuenta++ * 3.71) % 50 } };
  const m = new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: T.DoubleSide,
    vertexShader: `varying vec2 q; uniform float tiempo, semilla, ancho; ${RUIDO}
      void main(){ q = uv; float y = uv.y; vec3 o = (modelMatrix * vec4(0., position.y, 0., 1.)).xyz, l = normalize(cross(vec3(0., 1., 0.), cameraPosition - o)); float s = length(modelMatrix[0].xyz);
        float w = position.x * mix(.5, 1., smoothstep(0., .8, y)) + (ru(vec3(y * 2.4 - tiempo * .35, tiempo * .22, semilla)) - .5) * ancho * 1.1 * y; gl_Position = projectionMatrix * viewMatrix * vec4(o + l * w * s, 1.); }`,
    fragmentShader: `varying vec2 q; uniform float tiempo, semilla, fuerza, veloz, noche, vida; ${RUIDO}
      void main(){ float t = tiempo * veloz, n = ru(vec3(q.x * 3.2, q.y * 3.4 - t * 3., t + semilla)) * .6 + ru(vec3(q.x * 7., q.y * 7. - t * 5., t * 1.4 + semilla)) * .4;
        float a = smoothstep(.3, .78, n) * smoothstep(0., .3, q.x) * smoothstep(1., .7, q.x) * smoothstep(0., .08, q.y) * pow(1. - q.y, 1.3) * fuerza;
        gl_FragColor = vec4(mix(vec3(1.), vec3(1., .8, .58) * mix(.16, .8, vida), noche), clamp(a, 0., 1.)); }` });
  const g = new T.PlaneGeometry(ancho, alto, 1, 14); g.translate(0, alto / 2, 0); const o = efecto(new T.Mesh(g, m)); o.position.set(...en); o.fuerza = u.fuerza; o.reposo = fuerza; return o;
}
// Llama: planos con uv, el dibujo del fuego sale del ruido. `fuerza` la hace crecer
function llama(frio, medio, luz, forma = 'fuego') {
  const m = mat.luz('#ffffff', luz), u = { tiempo: VIDA.tiempo, fuerza: { value: 1 }, c0: { value: new T.Color(frio) }, c1: { value: new T.Color(medio) } }; Object.assign(m, { transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide }); m.fuerza = u.fuerza; m.defines.LLAMA = forma === 'gas' ? 1 : 0;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vQ; uniform float tiempo, fuerza; uniform vec3 c0, c1;${RUIDO}`).replace('#include <opaque_fragment>', `
      float se = floor(vQ.x), x = fract(vQ.x) * 2. - 1., y = vQ.y / fuerza, v = tiempo * (LLAMA == 1 ? 3.2 : 1.5);
      float n = ru(vec3(x * (LLAMA == 1 ? 1.2 : 2.6) + se * 9., vQ.y * 3. - v, se * 5. + tiempo * .5)) * .65 + ru(vec3(x * 5.5 + se * 3., vQ.y * 6. - v * 1.7, se)) * .35;
      float f = LLAMA == 1 ? smoothstep(.0, .5, (1. - abs(x)) * 1.25 - y * 1.1 + (n - .5) * .35) : smoothstep(.02, .55, (1. - pow(abs(x), 2.2)) * .95 - y * 1.05 + (n - .55) * 1.9);
      f *= smoothstep(0., .06, vQ.y); vec3 k = LLAMA == 1 ? mix(c1, c0, smoothstep(.0, .55, y)) : mix(c0, c1, smoothstep(.3, 1.05, f * (1.2 - y) * (.45 + n))) * (.35 + n * .95);
      gl_FragColor = vec4(k * totalEmissiveRadiance, f);`);
  };
  return m;
}
// Chispas o motas que saltan una vez
function motas(n, hex, tam, lanza, { gravedad = -.5, dura = 1.2 } = {}) {
  const g = new T.BufferGeometry(), P = new Float32Array(n * 3).fill(-90); g.setAttribute('position', new T.BufferAttribute(P, 3));
  const m = new T.PointsMaterial({ size: tam, map: PUNTO(), color: new T.Color(hex).multiplyScalar(4), transparent: true, depthWrite: false, blending: T.AdditiveBlending }), o = new T.Points(g, m), v = Array.from({ length: n }, () => ({ k: 9 })); o.raycast = () => {}; o.frustumCulled = false; o.userData.efecto = true;
  o.salta = () => v.forEach((a, i) => { const q = lanza(i); a.p = q.p; a.d = q.d; a.k = -(q.espera || 0); });
  o.mueve = (dt) => { let vivo = false; v.forEach((a, i) => { if (a.k > dura) { P[i * 3 + 1] = -90; return; } vivo = true; a.k += dt; if (a.k < 0) return; a.d[1] += gravedad * dt; for (let j = 0; j < 3; j++) { a.p[j] += a.d[j] * dt; a.d[j] *= 1 - dt * .9; P[i * 3 + j] = a.p[j]; } }); if (vivo || o.antes) g.attributes.position.needsUpdate = true; o.antes = vivo; };
  return o;
}
let punto; const PUNTO = () => punto ||= lienzo(32, 32, (x) => { const d = x.createRadialGradient(16, 16, 0, 16, 16, 16); d.addColorStop(0, '#fff'); d.addColorStop(.35, 'rgba(255,255,255,.6)'); d.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = d; x.fillRect(0, 0, 32, 32); });
// Un gesto: corre de 0 a 1 una vez por toque
const gesto = (dura, f) => { let k = 1; return { tocar() { if (k >= 1) k = 0; }, tick(dt) { if (k < 1) { k = Math.min(1, k + dt / dura); f(k, dt); } } }; };
const lomo = (k) => Math.sin(Math.min(1, Math.max(0, k)) * Math.PI);
// Letra de imprenta gastada para placas y diales
const letra = (x, t, px, cx, cy, { f = 'Georgia, serif', peso = 600, gira = 0, ancho } = {}) => { x.save(); x.translate(cx, cy); x.rotate(gira); x.font = `${peso} ${px}px ${f}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 0, 0, ancho); x.restore(); };

/* ---------- Cocina a leña ---------- */
const dibujoLena = () => guarda('lena', () => medio(1024, 512, (x) => {
  // Termómetro del horno
  x.fillStyle = '#efe6d2'; x.fillRect(0, 0, 512, 512); x.strokeStyle = x.fillStyle = '#2a2320';
  for (let i = 0; i <= 24; i++) { const a = Math.PI * (.8 + i / 24 * 1.4), R = i % 4 ? 196 : 182; x.lineWidth = i % 4 ? 4 : 9; x.beginPath(); x.moveTo(256 + Math.cos(a) * R, 256 + Math.sin(a) * R); x.lineTo(256 + Math.cos(a) * 214, 256 + Math.sin(a) * 214); x.stroke(); if (!(i % 4)) letra(x, String(50 + i / 4 * 50), 44, 256 + Math.cos(a) * 142, 256 + Math.sin(a) * 142); }
  letra(x, 'HORNO', 40, 256, 374, { peso: 700 }); x.fillStyle = '#b5402c'; x.save(); x.translate(256, 256); x.rotate(.5); x.beginPath(); x.moveTo(-10, 22); x.lineTo(0, -170); x.lineTo(10, 22); x.fill(); x.restore(); x.beginPath(); x.arc(256, 256, 20, 0, 7); x.fill();
  // Placa de la fundición
  x.fillStyle = '#5d4524'; x.fillRect(512, 0, 512, 256); x.fillStyle = '#e8c27a'; letra(x, 'La Ñuble', 96, 768, 104, { peso: 'italic 700' }); letra(x, 'FUNDICIÓN · CHILLÁN', 38, 768, 200);
  // Paño de cocina
  x.fillStyle = '#f1e9da'; x.fillRect(512, 256, 512, 256); for (const [a, w] of [[26, 14], [50, 34], [94, 8], [404, 8], [428, 34], [472, 14]]) { x.fillStyle = '#b5402c'; x.fillRect(512 + a, 256, w, 256); } x.fillStyle = 'rgba(120,96,70,.16)'; for (let i = 0; i < 256; i += 5) x.fillRect(512, 256 + i, 512, 1.5); for (let i = 0; i < 512; i += 5) x.fillRect(512 + i, 256, 1.5, 256);
}));
// Tela colgada sobre una barra: camino [y, z] de atrás hacia adelante
function pano(ancho, camino, uv, t, en, pliegue = .006) {
  const g = new T.PlaneGeometry(ancho, 1, 8, 12), P = g.attributes.position, U = g.attributes.uv, c = new T.CatmullRomCurve3(camino.map(([y, z]) => new T.Vector3(0, y, z)));
  for (let i = 0; i < P.count; i++) { const k = U.getY(i), q = c.getPointAt(k), x = P.getX(i), f = Math.min(1, Math.abs(k - .42) * 3); P.setXYZ(i, x * (1 - f * .07), q.y + Math.sin(x * 40) * .002, q.z + Math.sin(x * 62 + 1) * pliegue * f); }
  pegar(g, uv); g.computeVertexNormals(); return parte(g, t, { en });
}
function cocina_lena({ color }) {
  const F = hierro(), Fo = hierro('#272321'), E = esm(color, .55), B = bronce(), r = azar(3), dib = conDibujo(dibujoLena(), { side: T.DoubleSide }), D = receta('#ffffff', .55, 0, 0, .1, 0, dib), Dt = receta('#ffffff', .95, 0, 0, .3, 0, dib);
  const quieto = pieza(
    [-.45, .45].map((x) => [-.3, .2].map((z) => gira([[.001, 0], [.034, .002], [.038, .014], [.021, .036], [.025, .085], [.046, .15], [.052, .178]], F, [x, 0, z], { seg: 7, paso: 2, tol: .0022 }))),
    cj(1.07, .045, .66, F, [0, .195, -.04], { r: .014 }),
    // Cuerpo, con el hogar hueco a la izquierda
    cj(.6, .65, .59, F, [.2, .535, -.045]), cj(.06, .65, .59, F, [-.47, .535, -.045]), cj(.06, .65, .59, F, [-.13, .535, -.045]), cj(.29, .32, .59, Fo, [-.3, .37, -.045], { r: 0 }), cj(.29, .125, .59, F, [-.3, .8, -.045]), cj(.29, .22, .2, Fo, [-.3, .635, -.24], { r: 0 }),
    recorte((() => { const s = marco(1.03, .635, .02, 0, .535); s.holes.push(marco(.27, .19, .02, -.3, .635, T.Path)); return s; })(), .018, F, { en: [0, 0, .252], curvas: 1 }),
    cj(1.04, .012, .012, B, [0, .845, .268], { r: .005 }), cj(1.04, .008, .01, B, [0, .232, .268], { r: .004 }),
    // Cubierta y hornillas
    recorte(marco(1.13, .7, .045), .042, F, { giro: [-Math.PI / 2, 0, 0], en: [0, .8565, -.015], bisel: .008, gasta: .2 }),
    [-.23, .23].map((x) => [gira([[.0005, .9], [.05, .9], [.053, .8965], [.057, .9], [.104, .9], [.108, .8965], [.112, .9], [.156, .9], [.16, .8975]], hierro('#3d3835', .3), [x, 0, .08], { seg: 18, recto: true, gasta: (a, b, c) => .22 + .3 * Math.max(0, 1 - Math.hypot(a, c) / .12) }), cj(.03, .002, .009, Fo, [x + .03, .8996, .085], { r: 0 })]),
    gira([[.0005, .8995], [.03, .9], [.034, .897], [.038, .9], [.072, .9], [.076, .8975]], hierro('#3d3835', .3), [.4, 0, -.2], { seg: 16, recto: true }),
    // Respaldo con repisa para mantener caliente
    recorte((() => { const s = new T.Shape(); s.moveTo(-.52, .89); s.lineTo(.52, .89); s.lineTo(.52, 1.27); s.quadraticCurveTo(.5, 1.33, .4, 1.335); s.quadraticCurveTo(.2, 1.34, 0, 1.4); s.quadraticCurveTo(-.2, 1.34, -.4, 1.335); s.quadraticCurveTo(-.5, 1.33, -.52, 1.27); return s; })(), .022, F, { en: [0, 0, -.365], curvas: 4 }),
    [-.27, .27].map((x) => recorte(marco(.4, .25, .02, x, 1.075), .012, esm('#eadfc6', .6), { en: [0, 0, -.348], curvas: 1 })),
    recorte(marco(1.0, .2, .03), .016, F, { giro: [-Math.PI / 2, 0, 0], en: [0, 1.262, -.25], curvas: 1 }), cano([[-.49, 1.3, -.17], [-.49, 1.3, -.155], [.49, 1.3, -.155], [.49, 1.3, -.17]], .005, B, { seg: 9, lados: 5 }), [-.49, 0, .49].map((x) => cil(.004, .004, .03, B, [x, 1.286, -.156], { seg: 8 })),
    [-.42, .42].map((x) => cano([[x, 1.15, -.35], [x, 1.2, -.25], [x, 1.255, -.17]], .009, F, { seg: 5, lados: 5 })),
    // Cañón
    [[.9, 1.31], [1.3, 1.74], [1.73, 2.17], [2.16, 2.598]].map(([a, b], i) => cil(.058 + i * .0006, .0606, b - a, receta(['#4a3c36', '#45403d', '#403d3b', '#3b3937'][i], .5, .6, 0, .5, .3), [i % 2 * .0015, (a + b) / 2, -.235], { seg: 16, sinTapas: true, giro: [0, i * 1.1, 0] })),
    [1.31, 1.735, 2.165].map((y) => gira([[.058, -.014], [.0655, -.01], [.0655, .01], [.058, .014]], F, [0, y, -.235], { seg: 16, recto: true })), gira([[.06, 0], [.085, .004], [.09, .014], [.075, .026], [.06, .04]], F, [0, .897, -.235], { seg: 16, paso: 1 }), gira([[.06, -.03], [.075, -.018], [.12, -.006], [.124, 0]], F, [0, 2.598, -.235], { seg: 16, paso: 1 }),
    cano([[.055, 1.53, -.235], [.1, 1.53, -.235]], .004, B, { seg: 2, lados: 6 }), aro(.015, .0035, B, [.114, 1.53, -.235], { seg: 10, lados: 4 }),
    // Horno
    recorte(marco(.52, .43, .03, .2, .505), .022, E, { en: [0, 0, .27], bisel: .006 }), recorte((() => { const s = marco(.44, .35, .03, .2, .505); s.holes.push(marco(.42, .33, .024, .2, .505, T.Path)); return s; })(), .01, B, { en: [0, 0, .287], bisel: .002, curvas: 1 }),
    [.36, .65].map((y) => cil(.011, .011, .06, B, [-.066, y, .288], { seg: 8 })), [.24, .4].map((x) => gira([[.012, .002], [.006, .012], [.006, .03]], B, [x - .12, .665, .29], { seg: 10, giro: [Math.PI / 2, 0, 0] })), cano([[.1, .665, .322], [.3, .665, .322]], (k) => .007 + lomo(k) * .004, palo('#6b4026', .5), { seg: 6, lados: 7 }),
    gira([[.0002, .002], [.055, .002], [.06, .008], [.068, 0]], B, [.2, .49, .29], { seg: 22, giro: [Math.PI / 2, 0, 0], recto: true }), parte(pegar(new T.CircleGeometry(.056, 28), [0, 0, .5, 1]), D, { en: [.2, .49, .2975] }),
    // Perillas del tiro y placa
    [.1, .2, .3].map((x, i) => pieza(gira([[.017, 0], [.017, .004], [.007, .008], [.007, .02], [.016, .025], [.019, .032], [.015, .04], [.0002, .042]], B, [0, 0, 0], { seg: 8, paso: 1, tol: .002, giro: [Math.PI / 2, 0, 0] }), cj(.004, .02, .004, Fo, [0, 0, .042], { r: 0 })).translateX(x).translateY(.772).translateZ(.268).rotateZ([.2, -.5, .9][i])), cj(.2, .072, .008, B, [-.3, .785, .272], { r: .003 }), calco(.186, .06, [.5, .5, 1, 1], receta('#ffffff', .4, .55, 0, .1, 0, dib), { en: [-.3, .785, .2768] }),
    // Cenicero con su rueda de aire
    recorte(marco(.32, .22, .025, -.3, .37), .02, E, { en: [0, 0, .27], bisel: .005, curvas: 1 }), gira([[.066, 0], [.066, .005], [.062, .009], [.0002, .009]], F, [-.3, .37, .288], { seg: 20, recto: true, giro: [Math.PI / 2, 0, 0] }), gira([[.006, 0], [.006, .012], [.013, .018], [.011, .027], [.0002, .029]], B, [-.3, .37, .296], { seg: 9, paso: 1, giro: [Math.PI / 2, 0, 0] }), [.31, .43].map((y) => cil(.009, .009, .04, B, [-.462, y, .286], { seg: 8 })),
    // Barra con su paño
    cano([[-.5, .838, .27], [-.5, .838, .35], [-.485, .838, .366], [0, .838, .368], [.485, .838, .366], [.5, .838, .35], [.5, .838, .27]], .0085, B, { seg: 14, lados: 5 }), pano(.18, [[.64, .353], [.78, .356], [.838, .357], [.8495, .368], [.838, .38], [.74, .384], [.56, .386]], [.5, 0, 1, .5], Dt, [.385, 0, 0], .005),
    // Leña guardada abajo
    [[-.33, .046, .04], [-.24, .04, .045], [-.15, .044, .02], [-.285, .115, .03], [-.195, .113, .05], [.2, .038, .02], [.285, .04, .05]].map(([x, y, z], i) => { const R = .037 + r() * .007, L = .42 + r() * .08; if (y < .1) y = R + .001; return [cil(R, R * .96, L, receta(r.uno(['#6b4a33', '#5a3f2e', '#7a583c']), .95, 0, 0, -.9, .5), [x, y, z], { seg: 7, sinTapas: true, eje: 'y', giro: [Math.PI / 2, 0, 0] }), parte(new T.CircleGeometry(R * .97, 7), mate('#b9875a', .8), { en: [x, y, z + L / 2 + .0015], tono: (c, a, b) => c.multiplyScalar(1.05 - .35 * Math.abs(Math.sin(Math.hypot(a, b) * 420))) })]; }),
    // Leños del hogar
    cil(.026, .024, .25, mate('#1d1512', 1), [-.31, .585, .03], { seg: 6, giro: [0, .3, 1.5] }), cil(.024, .026, .24, mate('#241813', 1), [-.29, .62, .06], { seg: 6, giro: [.2, -.5, 1.75] })
  );
  vestir(dib, quieto);
  // Brasas: también se asoman por la rueda del cenicero
  const luzB = mat.luz('#ff5418', { dia: 1.1, noche: 1.7 }), bg = []; luzB.onBeforeCompile = (s) => { s.uniforms.tiempo = VIDA.tiempo; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP; uniform float tiempo;${RUIDO}`).replace('#include <emissivemap_fragment>', 'float br = ru(vP * 95. + vec3(0., 0., tiempo * .35)); totalEmissiveRadiance *= mix(vec3(.12, .03, .01), vec3(1.15, 1., .8), smoothstep(.2, .75, br));'); }; for (let i = 0; i < 12; i++) { const q = new T.IcosahedronGeometry(r.entre(.017, .028), 0); q.scale(1, .7, 1); q.rotateY(r() * 6); q.translate(-.3 + r.entre(-.115, .115), .545 + r.entre(0, .018), r.entre(-.06, .17)); bg.push(q); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, q = new T.CircleGeometry(.0105, 6); q.scale(.75, 1.25, 1); q.rotateZ(a); q.translate(-.3 - Math.sin(a) * .04, .37 + Math.cos(a) * .04, .2985); bg.push(q.toNonIndexed()); }
  const brasas = efecto(new T.Mesh(mergeGeometries(bg.map((q) => q.index ? q.toNonIndexed() : q)), luzB)); brasas.renderOrder = 0;
  const luzF = llama('#ff3206', '#ff9c34', { dia: .85, noche: 1.05 }), lg = [[-.05, 0, .3], [.02, .06, .24], [.09, -.05, .22], [.14, .04, .2]].map(([z, x, w], i) => { const q = new T.PlaneGeometry(w, .19); q.translate(-.3 + x, .635, z); const U = q.attributes.uv; for (let j = 0; j < U.count; j++) U.setX(j, U.getX(j) * .998 + i); return q; }), fuego = efecto(new T.Mesh(mergeGeometries(lg), luzF));
  // Puerta del hogar: ranuras que dejan ver el fuego
  const pX = -.462, ran = marco(.24, .15, [.05, .012], .165, 0); for (let i = 0; i < 6; i++) { const x = .165 + (i - 2.5) * .035, h = .098 - Math.abs(i - 2.5) * .008; ran.holes.push(marco(.019, h, .009, x, 0, T.Path)); }
  const mp = marco(.32, .235, .025, .165, 0); mp.holes.push(marco(.232, .142, [.046, .01], .165, 0, T.Path));
  const puerta = vestir(dib, pieza(recorte(mp, .022, E, { bisel: .005, curvas: 1 }), recorte(ran, .012, F, { en: [0, 0, .003], bisel: 0, curvas: 1 }), [-.07, .07].map((y) => cil(.011, .011, .045, B, [0, y, .012], { seg: 8 })), gira([[.008, 0], [.006, .01], [.006, .022], [.015, .03], [.017, .039], [.0002, .048]], B, [.303, 0, .02], { seg: 12, paso: 1, giro: [Math.PI / 2, 0, 0] }))); puerta.position.set(pX, .635, .272);
  const ch = motas(34, '#ff8a2e', .016, () => ({ p: [-.3 + (Math.random() - .5) * .2, .56 + Math.random() * .12, .22], d: [(Math.random() - .5) * .5, .35 + Math.random() * .8, .25 + Math.random() * .55], espera: Math.random() * .7 }), { gravedad: -.75, dura: 1.1 });
  const ge = gesto(2.5, (k) => { const a = suave(0, .22, k) * (1 - suave(.68, .96, k)); puerta.rotation.y = -1.95 * a + Math.sin(k * 40) * .03 * a * (1 - k); luzF.fuerza.value = 1 + a * .5; luzF.userData.pulso = 1 - a * .25; });
  return { g: pieza(quieto, brasas, fuego, puerta, ch), tocar() { ge.tocar(); ch.salta(); }, tick(t, dt) { ge.tick(dt); ch.mueve(dt); luzB.userData.pulso = .8 + Math.sin(t * 2.3) * .12 + Math.sin(t * 7.1) * .07; } };
}

/* ---------- Cocina a gas ---------- */
const dibujoGas = () => guarda('gas', () => medio(1024, 512, (x) => {
  // Calcomanía de flores de los setenta para la tapa
  x.fillStyle = '#efe6d3'; x.fillRect(0, 0, 640, 512); const flor = (cx, cy, R, a, b, n = 8) => { x.fillStyle = a; for (let i = 0; i < n; i++) { x.save(); x.translate(cx, cy); x.rotate(i / n * Math.PI * 2 + cx); x.beginPath(); x.ellipse(0, -R * .62, R * .27, R * .42, 0, 0, 7); x.fill(); x.restore(); } x.fillStyle = b; x.beginPath(); x.arc(cx, cy, R * .3, 0, 7); x.fill(); };
  const tallo = (pts) => { x.strokeStyle = '#7b8a4c'; x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); x.moveTo(pts[0], pts[1]); x.quadraticCurveTo(...pts.slice(2)); x.stroke(); }, hoja = (cx, cy, g, R = 34) => { x.save(); x.translate(cx, cy); x.rotate(g); x.fillStyle = '#7b8a4c'; x.beginPath(); x.ellipse(0, 0, R, R * .36, 0, 0, 7); x.fill(); x.restore(); };
  tallo([320, 420, 300, 330, 210, 280]); tallo([320, 420, 330, 300, 320, 200]); tallo([320, 420, 350, 340, 440, 290]); hoja(262, 356, .7); hoja(384, 366, -.7); hoja(296, 282, 1.2, 28); hoja(348, 300, -1.1, 28); flor(208, 262, 70, '#d9773a', '#7a4f33'); flor(322, 180, 88, '#e8b94a', '#b5402c', 10); flor(440, 268, 66, '#c9604a', '#f0dfb4'); flor(268, 392, 34, '#e8b94a', '#7a4f33', 6); flor(392, 400, 30, '#d9773a', '#f0dfb4', 6);
  x.strokeStyle = '#c9a36a'; x.lineWidth = 5; x.strokeRect(34, 34, 572, 444);
  // Marca
  x.fillStyle = '#d6d0c4'; x.fillRect(640, 0, 384, 128); x.fillStyle = '#7d2f22'; letra(x, 'Austral', 92, 832, 66, { peso: 'italic 700' });
}));
const dibujoHorno = () => guarda('horno', () => lienzo(512, 256, (x, w, h) => {   // por el vidrio se ve un queque subiendo
  const d = x.createRadialGradient(256, 60, 10, 256, 110, 300); d.addColorStop(0, '#ffb45c'); d.addColorStop(.5, '#b1561c'); d.addColorStop(1, '#3a1408'); x.fillStyle = d; x.fillRect(0, 0, w, h); x.fillStyle = '#4a1f0c'; for (let i = 0; i < 9; i++) x.fillRect(0, 196 + i * 1.2, w, 1); x.fillRect(0, 192, w, 7);
  x.fillStyle = '#5b2c14'; x.beginPath(); x.moveTo(150, 128); x.lineTo(168, 194); x.lineTo(344, 194); x.lineTo(362, 128); x.fill(); x.fillStyle = '#e39a45'; x.beginPath(); x.moveTo(146, 132); x.bezierCurveTo(140, 74, 210, 66, 256, 62); x.bezierCurveTo(312, 64, 374, 76, 366, 132); x.fill(); x.strokeStyle = '#8a4515'; x.lineWidth = 6; x.beginPath(); x.moveTo(196, 96); x.quadraticCurveTo(256, 78, 318, 98); x.stroke();
}));
function cocina_gas({ color }) {
  const E = esm(color, .6), C = esm('#efe6d3', .5), Cr = plata(), N = hierro('#262322', .3), O = receta('#1f1b1a', .4, 0, .5, .1, .2), dib = conDibujo(dibujoGas()), D = receta('#ffffff', .5, 0, .8, .05, 0, dib);
  const quieto = pieza(
    [-.32, .32].map((x) => [-.3, .2].map((z) => cil(.02, .015, .07, O, [x, .035, z], { seg: 10 }))), cj(.7, .03, .56, O, [0, .075, -.045]),
    cj(.74, .755, .63, E, [0, .465, -.045], { r: .018 }),
    // Cajón, puerta con vidrio y manilla
    cj(.68, .15, .02, E, [0, .178, .272], { r: .012 }), cano([[-.1, .205, .28], [-.1, .205, .305], [.1, .205, .305], [.1, .205, .28]], .006, Cr, { seg: 16, lados: 6 }),
    cj(.68, .435, .028, E, [0, .485, .276], { r: .013 }), recorte((() => { const s = marco(.5, .25, .05, 0, .455); s.holes.push(marco(.468, .218, .04, 0, .455, T.Path)); return s; })(), .012, Cr, { en: [0, 0, .286], curvas: 4 }),
    cano([[-.27, .645, .335], [.27, .645, .335]], .0105, Cr, { seg: 1, lados: 10 }), [-.25, .25].map((x) => cj(.022, .026, .05, O, [x, .645, .312], { r: .006 })), [-.27, .27].map((x) => esf(.0105, Cr, [x, .645, .335], { seg: 8 })),
    // Tablero y perillas
    cj(.72, .115, .03, receta('#d6d0c4', .4, .35, .2, .05, .3), [0, .782, .272], { r: .01, giro: [-.1, 0, 0] }), [-.27, -.135, 0, .135, .27].map((x, i) => pieza(gira([[.027, 0], [.027, .006], [.021, .01], [.019, .03], [.0002, .032]], O, [0, 0, 0], { seg: 14, recto: true, giro: [Math.PI / 2, 0, 0] }), gira([[.0125, .0322], [.011, .0345], [.0002, .035]], Cr, [0, 0, 0], { seg: 12, recto: true, giro: [Math.PI / 2, 0, 0] }), cj(.004, .018, .006, mate('#f3ebdd', 0), [0, .017, .029], { r: .001 })).translateX(x).translateY(.776).translateZ(.289).rotateX(-.1).rotateZ([.9, -.02, 0, .8, .05][i])),
    cj(.128, .046, .006, Cr, [0, .299, .2915], { r: .003 }), calco(.12, .04, [.625, .75, 1, 1], D, { en: [0, .299, .2951] }),
    // Cubierta enlozada con quemadores
    recorte(marco(.76, .66, .03), .03, C, { giro: [-Math.PI / 2, 0, 0], en: [0, .833, -.04], bisel: .007 }), cj(.75, .008, .008, Cr, [0, .846, .29], { r: .003 }),
    [[-.23, .08], [.23, .08], [-.23, -.2], [.23, -.2]].map(([x, z]) => [gira([[.076, .8635], [.074, .866], [.05, .865], [.03, .8645]], Cr, [x, 0, z], { seg: 14, recto: true }), gira([[.034, .8645], [.036, .872], [.044, .875], [.045, .881], [.04, .884], [.0002, .885]], N, [x, 0, z], { seg: 13, recto: true })]),
    // Parrillas: su cara de arriba está a 0,9 justo
    [-.23, .23].map((x) => [[[x, .27], .28, 0], [[x, -.06], .28, 0], [[x, -.31], .28, 0], [[x - .14, -.02], .58, 1], [[x + .14, -.02], .58, 1]].map(([[a, b], L, v]) => cil(.0055, .0055, L, N, [a, .8945, b], { seg: 6, sinTapas: true, giro: v ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2] })).concat([.08, -.2].map((z) => [0, 1, 2, 3].map((i) => { const a = Math.PI / 4 + i * Math.PI / 2, u = i % 2 ? .1 : .1; return cil(.0048, .0048, u, N, [x + Math.cos(a) * .082, .8952, z + Math.sin(a) * .082], { seg: 6, giro: [0, -a, Math.PI / 2] }); })), [[-.14, .27], [.14, .27], [-.14, -.31], [.14, -.31]].map(([a, b]) => cil(.007, .008, .036, N, [x + a, .8805, b], { seg: 7 })))),
    // Tapa levantada
    recorte(marco(.74, .43, [.05, .006], 0, 1.082), .02, C, { en: [0, 0, -.372], bisel: .005, curvas: 4 }), calco(.44, .34, [.02, .02, .605, .98], D, { en: [0, 1.085, -.3515] }), [-.28, .28].map((x) => cil(.012, .012, .07, Cr, [x, .868, -.352], { seg: 10, giro: [0, 0, Math.PI / 2] })),
    // Balón chico y su manguera
    gira([[.07, .0], [.078, .004], [.08, .02], [.094, .034], [.098, .06], [.098, .27], [.092, .305], [.07, .333], [.03, .345], [.0002, .347]], receta('#d49a3c', .55, .1, .25, .3, .9), [.474, 0, .06], { seg: 20, paso: 2, tol: .0013, gasta: (x, y) => y < .05 ? .66 : y > .27 && y < .32 ? .5 : .3 }), aro(.0985, .0028, receta('#b98230', .5, .1, .2, .2), [.474, .165, .06], { seg: 24, lados: 5, giro: [Math.PI / 2, 0, 0] }),
    cano([[.42, .34, .075], [.415, .4, .08], [.44, .43, .1], [.508, .43, .1], [.533, .4, .08], [.528, .34, .075]], .0065, receta('#c48c34', .5, .1, .2, .2), { seg: 18, lados: 6 }), cil(.013, .016, .035, bronce(), [.474, .36, .06], { seg: 12 }), gira([[.0002, .372], [.026, .374], [.028, .384], [.02, .392], [.0002, .394]], receta('#5c6b74', .4, .3, .3, .1), [.474, 0, .06], { seg: 16, recto: true }),
    cano([[.474, .383, .04], [.474, .386, -.02], [.45, .34, -.12], [.4, .24, -.2], [.375, .22, -.25], [.36, .25, -.28]], .0075, mate('#c0582c', .2), { seg: 22, lados: 7 })
  );
  vestir(dib, quieto);
  const luzH = mat.luz('#ffffff', { dia: .22, noche: .75 }); luzH.emissiveMap = dibujoHorno(); luzH.roughness = .12; const vidrio = new T.Mesh(new T.ShapeGeometry(marco(.474, .224, .042), 5), luzH), P = vidrio.geometry.attributes.position, U = vidrio.geometry.attributes.uv; for (let i = 0; i < P.count; i++) U.setXY(i, P.getX(i) / .474 + .5, P.getY(i) / .224 + .5); vidrio.position.set(0, .455, .2906); vidrio.receiveShadow = true;
  // Corona de llamas azules bajo cada olla
  const luzG = llama('#2f6bff', '#7fd0ff', { dia: 1.5, noche: 1.7 }, 'gas'), L = []; luzG.fuerza.value = .42; let n = 0;
  for (const x of [-.23, .23]) for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; for (const k of [0, 1]) { const q = new T.PlaneGeometry(.021, .1); q.translate(0, .05, 0); q.rotateY(k * Math.PI / 2); q.rotateZ(-.98); q.translate(.042, .876, 0); q.rotateY(a); q.translate(x, 0, .08); const u = q.attributes.uv; for (let j = 0; j < 4; j++) u.setX(j, u.getX(j) * .998 + n % 23); n++; L.push(q); } }
  const llamas = efecto(new T.Mesh(mergeGeometries(L), luzG)), ge = gesto(2.2, (k) => { luzG.fuerza.value = .42 + .5 * suave(0, .16, k) * (1 - suave(.6, 1, k)) + Math.sin(k * 60) * .03 * lomo(k); });
  return { g: pieza(quieto, vidrio, llamas), tocar: ge.tocar, tick(t, dt) { ge.tick(dt); } };
}

/* ---------- Tetera ---------- */
const NEGRO = '#231f1e';
function tetera({ color }) {
  const E = esm(color), N = esm(NEGRO, .5), W = { giro: [0, 0, 0] }, gx = -.028;
  const cuerpo = fundir(pieza(
    gira([[.0002, .001], [.085, .001], [.098, .008], [.11, .032], [.1135, .062], [.106, .095], [.086, .122], [.064, .136], [.058, .141]], E, [gx, 0, 0], { seg: 36, gasta: (x, y) => y < .02 ? .82 : y > .118 ? .55 : .33 }), aro(.0965, .0036, N, [gx, .0068, 0], { giro: [Math.PI / 2, 0, 0], lados: 6 }), aro(.0585, .0036, N, [gx, .1415, 0], { giro: [Math.PI / 2, 0, 0], lados: 6 }),
    cano([[.062, .045, 0], [.1, .055, 0], [.124, .088, 0], [.135, .122, 0], [.153, .148, 0]], (k) => .026 - .0145 * suave(0, .8, k), E, { seg: 18, lados: 12, gasta: (x, y) => y > .13 ? .75 : .33 }), aro(.0118, .0028, N, [.1545, .149, 0], { giro: [Math.PI / 2, -.61, 0], seg: 14, lados: 5 }), parte(new T.CircleGeometry(.0105, 12), mate('#0d0a09', 0), { en: [.1525, .1465, 0], giro: [-Math.PI / 2, .68, 0] }),
    // Asa de alambre con mango de madera
    [-1, 1].map((q) => pieza(cj(.02, .024, .012, N, [q * .078 + gx, .132, 0], { r: .004 }), cano([[q * .08 + gx, .136, 0], [q * .1 + gx, .175, 0], [q * .096 + gx, .225, 0], [q * .068 + gx, .264, 0], [q * .036 + gx, .279, 0]], .0038, N, { seg: 12, lados: 6 }))), cano([[-.044 + gx, .278, 0], [-.02 + gx, .2835, 0], [.02 + gx, .2835, 0], [.044 + gx, .278, 0]], (k) => .0085 + lomo(k) * .0035, palo('#8a5230', .5), { seg: 10, lados: 9 }), [-.044, .044].map((x) => esf(.0088, palo('#7a4526', .5), [x + gx, .278, 0], { seg: 8 }))
  ));
  const tapa = fundir(pieza(gira([[.0565, 0], [.0575, .004], [.047, .012], [.026, .021], [.0002, .025]], E, [0, 0, 0], { seg: 30, gasta: (x, y) => y < .006 ? .85 : .4 }), gira([[.007, .022], [.006, .03], [.0135, .036], [.0145, .044], [.009, .05], [.0002, .0515]], N, [0, 0, 0], { seg: 16, paso: 2 }))); tapa.position.set(gx, .1425, 0);
  const v = vapor(.1, .26, [.156, .15, 0], { fuerza: .5 }), v2 = vapor(.1, .16, [gx, .165, 0], { fuerza: 0 }), todo = pieza(cuerpo, tapa), g = pieza(todo, v, v2); g.rotation.y = -.32;
  const ge = gesto(2.4, (k) => { const a = suave(0, .12, k) * (1 - suave(.7, 1, k)); todo.rotation.set(Math.sin(k * 190) * .012 * a, 0, Math.sin(k * 230) * .02 * a); todo.position.y = Math.abs(Math.sin(k * 115)) * .003 * a; tapa.position.y = .1425 + Math.abs(Math.sin(k * 88)) * .012 * a; tapa.rotation.z = Math.sin(k * 97) * .09 * a; v.fuerza.value = v.reposo + a * 1.1; v.scale.set(1 + a * .7, 1 + a * .75, 1); v2.fuerza.value = a * .55; });
  return { g: pieza(g), tocar: ge.tocar, tick(t, dt) { ge.tick(dt); } };
}

/* ---------- Olla ---------- */
function olla({ color }) {
  const E = esm(color), N = esm(NEGRO, .5), I = esm('#eee6d8', .35), r = azar(12);
  const cosas = [['papa', '#e9cf8d'], ['choclo', '#e9b63c'], ['zapallo', '#d9772e'], ['papa', '#e6c983'], ['zapallo', '#dd8436']].map(([q, hex], i) => { const a = i * 1.27 + .4, R = i ? .072 : .01, en = [Math.cos(a) * R, .134, Math.sin(a) * R], t = receta(hex, .5, 0, .5, .3, 0); return q === 'choclo' ? cil(.021, .021, .032, t, en, { seg: 12, giro: [1.2, r() * 3, .3] }) : q === 'papa' ? esf(.024, t, en, { seg: 10, escala: [1.2, .7, .95], giro: [0, r() * 3, 0] }) : cj(.036, .024, .028, t, en, { r: .008, giro: [.2, r() * 3, .2] }); });
  const hojas = Array.from({ length: 9 }, () => { const a = r() * 6.3, R = r() * .11; return parte(new T.CircleGeometry(.0055, 5), mate('#5d7f3a', 0), { en: [Math.cos(a) * R, .1378, Math.sin(a) * R], giro: [-Math.PI / 2, 0, r() * 6] }); });
  const cuerpo = fundir(pieza(
    gira([[.0002, .001], [.108, .001], [.121, .009], [.128, .035], [.1305, .08], [.1305, .13], [.132, .155]], E, [0, 0, 0], { seg: 38, gasta: (x, y) => y < .02 ? .8 : y > .145 ? .7 : .34 }), gira([[.128, .157], [.1265, .12], [.124, .1]], I, [0, 0, 0], { seg: 32, paso: 1 }), aro(.1315, .0042, N, [0, .1575, 0], { giro: [Math.PI / 2, 0, 0], seg: 38, lados: 6 }), aro(.119, .0034, N, [0, .0075, 0], { giro: [Math.PI / 2, 0, 0], seg: 32, lados: 5 }),
    parte(new T.CircleGeometry(.1265, 26), receta('#b9632a', .38, 0, .22, .4, 0), { en: [0, .132, 0], giro: [-Math.PI / 2, 0, 0], tono: (c, x, y) => c.multiplyScalar(.75 + .5 * Math.abs(Math.sin(x * 60) * Math.cos(y * 47))) }), cosas, hojas,
    [-1, 1].map((q) => pieza(cano([[.129, .122, -.036], [.15, .126, -.036], [.168, .129, -.02], [.172, .13, 0], [.168, .129, .02], [.15, .126, .036], [.129, .122, .036]], .0068, N, { seg: 20, lados: 8 }), [-.036, .036].map((z) => cj(.008, .024, .02, N, [.1305, .121, z], { r: .003 }))).rotateY(q > 0 ? 0 : Math.PI))
  ));
  const tapa = fundir(pieza(gira([[.1345, 0], [.136, .005], [.128, .012], [.1, .026], [.06, .039], [.025, .045], [.0002, .046]], E, [0, 0, 0], { seg: 38, gasta: (x, y) => y < .01 ? .8 : .38 }), aro(.1345, .0034, N, [0, .0025, 0], { giro: [Math.PI / 2, 0, 0], seg: 38, lados: 5 }), gira([[.01, .043], [.0085, .054], [.018, .061], [.02, .07], [.013, .077], [.0002, .079]], N, [0, 0, 0], { seg: 18, paso: 2 }), gira([[.134, 0], [.1, .02], [.0002, .04]], I, [0, 0, 0], { seg: 24, paso: 1, escala: [-1, 1, 1] }))); tapa.position.y = .1615;
  const v = vapor(.2, .24, [.05, .175, .06], { fuerza: .22 }), g = pieza(cuerpo, tapa, v); g.rotation.y = .28;
  const ge = gesto(2.3, (k) => { const b = k < .3 ? lomo(k / .3) * .085 : k < .5 ? lomo((k - .3) / .2) * .03 : k < .62 ? lomo((k - .5) / .12) * .01 : 0; tapa.position.y = .1615 + b; tapa.rotation.set(b * 2.6 * Math.cos(k * 9), k < .62 ? k * .6 : .372 * (1 - suave(.62, 1, k)), b * 3.4); const a = suave(.02, .15, k) * (1 - suave(.55, 1, k)); v.fuerza.value = v.reposo + a * .85; v.scale.set(1 + a * .5, 1 + a * .7, 1); });
  return { g: pieza(g), tocar: ge.tocar, tick(t, dt) { ge.tick(dt); } };
}

/* ---------- Lo que comparten las cosas de la mesa ---------- */
// Si el color pedido es casi blanco, las rayas y las flores se pintan con otro que combine
const acento = (hex) => claridad(hex) > .84 ? '#3f6f92' : claridad(hex) > .8 ? '#b5402c' : hex;
const florcita = (x, cx, cy, R, a, b, n = 5) => { x.fillStyle = a; for (let i = 0; i < n; i++) { const g = i / n * Math.PI * 2 + cx; x.beginPath(); x.arc(cx + Math.cos(g) * R * .55, cy + Math.sin(g) * R * .55, R * .42, 0, 7); x.fill(); } x.fillStyle = b; x.beginPath(); x.arc(cx, cy, R * .3, 0, 7); x.fill(); };
// Carpetita a crochet dibujada en un cuadrado; lo que no es hilo queda transparente
function crochet(x, X, Y, L) {
  x.save(); x.beginPath(); x.rect(X, Y, L, L); x.clip(); x.clearRect(X, Y, L, L); x.translate(X + L / 2, Y + L / 2); const R = L / 2 - 4; x.strokeStyle = x.fillStyle = '#f4ecdc'; x.lineCap = 'round';
  x.beginPath(); x.arc(0, 0, R * .2, 0, 7); x.fill(); const vuelta = (r0, n, l) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; x.lineWidth = l; x.beginPath(); x.arc(Math.cos(a) * r0, Math.sin(a) * r0, Math.PI * r0 / n * 1.05, 0, 7); x.stroke(); } };
  for (const [q, l] of [[.24, 9], [.4, 8], [.62, 10], [.82, 9]]) { x.lineWidth = l; x.beginPath(); x.arc(0, 0, R * q, 0, 7); x.stroke(); } vuelta(R * .315, 12, 7); for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; x.lineWidth = 9; x.beginPath(); x.moveTo(Math.cos(a) * R * .4, Math.sin(a) * R * .4); x.lineTo(Math.cos(a + .13) * R * .62, Math.sin(a + .13) * R * .62); x.moveTo(Math.cos(a) * R * .4, Math.sin(a) * R * .4); x.lineTo(Math.cos(a - .13) * R * .62, Math.sin(a - .13) * R * .62); x.stroke(); }
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; x.beginPath(); x.ellipse(Math.cos(a) * R * .72, Math.sin(a) * R * .72, R * .085, R * .05, a, 0, 7); x.fill(); } vuelta(R * .72, 24, 6); vuelta(R * .895, 22, 9);
  x.restore();
}
const cucharita = (t) => pieza(cano([[0, 0, 0], [.03, .004, 0], [.07, .005, 0], [.092, .002, 0]], (k) => .0021 + .0016 * suave(.6, 1, 1 - k) * suave(0, .1, k), t, { seg: 10, lados: 6 }), parte(new T.SphereGeometry(.0115, 12, 6), t, { en: [.102, .001, 0], escala: [1.25, .32, .85] }));

/* ---------- Mate ---------- */
const dibujoMate = (oscuro) => guarda('mate' + oscuro, () => medio(1024, 1024, (x) => {
  crochet(x, 0, 0, 512);
  // Calabaza pirograbada: la textura es clara y el color va en los vértices
  x.fillStyle = oscuro ? '#2b2624' : '#ffffff'; x.fillRect(512, 0, 512, 512); x.strokeStyle = x.fillStyle = oscuro ? '#e2cfa6' : '#3c2212';   // en calabaza oscura el dibujo va claro x.lineWidth = 7; for (const y of [96, 112, 372, 388]) { x.beginPath(); x.moveTo(512, y); x.lineTo(1024, y); x.stroke(); } for (let i = 0; i < 16; i++) { x.beginPath(); x.arc(528 + i * 32, 388, 13, 0, Math.PI); x.stroke(); }
  x.save(); x.beginPath(); x.rect(512, 0, 512, 512); x.clip(); for (let i = -1; i < 4; i++) { const cx = 576 + i * 128, cy = 244; for (let k = 0; k < 8; k++) { x.save(); x.translate(cx, cy); x.rotate(k / 8 * Math.PI * 2); x.lineWidth = 5; x.beginPath(); x.ellipse(0, -30, 10, 23, 0, 0, 7); x.stroke(); x.restore(); } x.beginPath(); x.arc(cx, cy, 9, 0, 7); x.fill(); x.lineWidth = 5; for (const q of [-1, 1]) { x.beginPath(); x.arc(cx + 64, cy + q * 44, 26, q > 0 ? Math.PI : 0, q > 0 ? 0 : Math.PI); x.stroke(); } } x.restore();
  // Paquete de yerba
  x.fillStyle = '#e6d3a6'; x.fillRect(0, 512, 512, 512); x.fillStyle = '#4f7046'; x.fillRect(0, 512, 512, 96); x.fillRect(0, 936, 512, 88); x.fillStyle = '#b5402c'; x.fillRect(0, 612, 512, 12); x.fillRect(0, 920, 512, 12); x.fillStyle = '#4f7046'; letra(x, 'YERBA', 118, 256, 700, { peso: 800 }); letra(x, 'MATE', 82, 256, 790, { peso: 800 }); x.fillStyle = '#b5402c'; letra(x, 'La Golondrina', 58, 256, 870, { peso: 'italic 700' }); x.fillStyle = '#f0e4c4'; letra(x, 'MEDIO KILO', 44, 256, 984, { peso: 700 });
  x.strokeStyle = 'rgba(90,60,30,.22)'; const r = azar(5); for (let i = 0; i < 26; i++) { x.lineWidth = 1 + r() * 3; x.beginPath(); const a = r() * 512, b = 512 + r() * 512; x.moveTo(a, b); x.lineTo(a + (r() - .5) * 180, b + (r() - .5) * 180); x.stroke(); }
}));
function mate_({ color, nombreColor }) {
  const oscuro = claridad(color) < .25, dib = conDibujo(dibujoMate(oscuro), { alphaTest: .5, side: T.DoubleSide }), D = (hex, a = .85, c = 0) => receta(hex, a, 0, c, .2, .3, dib), P = plata(), cal = oscuro ? '#ffffff' : nombreColor === 'cafe' ? '#b0713c' : color, banda = nombreColor === 'cafe' ? '#3f6f92' : acento(color), L = esm('#efe6d6', .35), r = azar(4);
  const quieto = pieza(
    parte(pegar(new T.CircleGeometry(.185, 44), [0, .5, .5, 1]), D('#ffffff', .95), { en: [0, .0025, 0], giro: [-Math.PI / 2, 0, 0] }),
    // Azucarero con su cucharita
    pieza(gira([[.0002, .001], [.026, .001], [.028, .006], [.043, .02], [.047, .038], [.043, .054], [.045, .058]], L, [0, 0, 0], { seg: 26, tono: (c, x, y) => { if (y > .03 && y < .046) c.set(banda); } , paso: 4 }), gira([[.043, .058], [.041, .048], [.04, .04]], L, [0, 0, 0], { seg: 22, paso: 1 }), aro(.044, .0022, esm(banda), [0, .058, 0], { giro: [Math.PI / 2, 0, 0], seg: 26, lados: 5 }), [-1, 1].map((q) => cano([[q * .044, .046, 0], [q * .06, .046, 0], [q * .062, .03, 0], [q * .045, .024, 0]], .0034, L, { seg: 10, lados: 6 })),
      gira([[.0415, .049], [.03, .058], [.014, .066], [.0002, .068]], mate('#fbf6ea', 1), [0, 0, 0], { seg: 18, paso: 2, tono: (c, x, y, z) => c.multiplyScalar(.93 + .1 * Math.sin(x * 900) * Math.sin(z * 870)) }), cucharita(P).translateX(.05).translateY(.108).rotateZ(-2.25).rotateY(.1)).translateX(-.088).translateZ(.062).rotateY(.5),
    // Paquete de yerba, medio doblado
    pieza((() => { const c = cj(.112, .13, .062, D('#ffffff'), [0, .066, 0], { r: .008, seg: 2 }); pegar(c.geometry, [0, 0, .5, .5]); return c; })(), cj(.112, .034, .03, mate('#d9c391', .8), [0, .142, -.004], { r: .008, giro: [.28, 0, 0] }), cj(.114, .02, .034, mate('#cdb680', .8), [0, .158, .002], { r: .007, giro: [.5, 0, .03] })).translateX(-.02).translateZ(-.115).rotateY(.16),
    // Yerba y terrones caídos
    Array.from({ length: 16 }, () => cj(.006, .0016, .0022, mate(r.uno(['#7d8a45', '#6a7a3a', '#93994f']), 0), [.02 + r() * .1, .0042, -.03 + (r() - .5) * .07], { r: .0005, giro: [0, r() * 6, 0] })), [[-.02, .1], [-.002, .118]].map(([a, b], i) => cj(.013, .011, .013, mate('#fbf6ea', .6), [a, .0092, b], { r: .002, giro: [0, i + .3, 0] }))
  );
  vestir(dib, quieto); calada(quieto, dib);
  const taza = pieza(
    gira([[.0002, .001], [.028, .002], [.047, .017], [.056, .043], [.0525, .072], [.042, .094], [.0385, .108], [.041, .118]], D(cal, .42, .55), [0, 0, 0], { seg: 34, paso: 3, celda: [.5, .5, 1, 1], tono: (c, x, y, z) => c.multiplyScalar(.86 + .22 * suave(0, .08, y) + .06 * Math.sin(x * 70 + z * 50)) }), gira([[.0395, .108], [.0425, .11], [.0445, .12], [.0425, .125], [.039, .122], [.037, .112]], P, [0, 0, 0], { seg: 30, paso: 2 }), gira([[.026, 0], [.034, .001], [.036, .006], [.03, .011]], P, [0, 0, 0], { seg: 24, paso: 2 }),
    gira([[.038, .114], [.026, .119], [.0002, .123]], mate('#7e8b42', 1), [0, 0, 0], { seg: 20, paso: 2, tono: (c, x, y, z) => c.multiplyScalar(.75 + .5 * Math.abs(Math.sin(x * 700 + z * 300) * Math.cos(z * 640))) }),
    cano([[-.006, .1, .004], [.006, .135, .002], [.022, .175, 0], [.043, .205, 0], [.066, .216, 0]], (k) => .0036 + .0012 * suave(.86, 1, k), P, { seg: 18, lados: 8 }), cano([[.05, .2095, 0], [.066, .216, 0]], .0052, receta('#d6a54a', .22, .85, 0, .05, .1), { seg: 2, lados: 8 }), aro(.0052, .0017, receta('#d6a54a', .22, .85, 0, .05, .1), [.0135, .154, .001], { seg: 12, lados: 5, giro: [1.2, .1, 0] })
  ); vestir(dib, taza); const alto = pieza(taza); alto.position.set(.078, .003, .045); alto.rotation.y = -.35;
  const v = vapor(.07, .16, [.078, .125, .045], { fuerza: .3 }), ge = gesto(2.4, (k) => { const a = suave(0, .25, k) * (1 - suave(.72, 1, k)); alto.position.y = .003 + a * .05; taza.rotation.z = a * .2; taza.rotation.x = a * .28; v.position.y = .125 + a * .05; v.fuerza.value = v.reposo + a * .8; });
  return { g: pieza(quieto, alto, v), tocar: ge.tocar, tick(t, dt) { ge.tick(dt); } };
}

/* ---------- Pan amasado ---------- */
const dibujoPano = (hex) => guarda('pano' + hex, () => lienzo(512, 512, (x, w) => {
  x.fillStyle = '#f3ead9'; x.fillRect(0, 0, w, w); x.fillStyle = hex; for (const f of [0, 1]) for (let i = 0; i < 9; i++) { x.globalAlpha = .5; const a = 12 + i * 57; f ? x.fillRect(a, 0, 30, w) : x.fillRect(0, a, w, 30); } x.globalAlpha = .9; x.fillRect(0, 0, w, 7); x.fillRect(0, w - 7, w, 7); x.fillRect(0, 0, 7, w); x.fillRect(w - 7, 0, 7, w); x.globalAlpha = 1;
  x.fillStyle = 'rgba(255,250,238,.13)'; for (let i = 0; i < w; i += 4) { x.fillRect(i, 0, 1.5, w); x.fillRect(0, i, w, 1.5); } const r = azar(8); for (let i = 0; i < 900; i++) { const a = r() * 6.3, R = (r() + r() + r()) / 3 * 330; x.fillStyle = `rgba(255,252,244,${r() * .7})`; x.beginPath(); x.arc(256 + Math.cos(a) * R, 256 + Math.sin(a) * R, r() * 5, 0, 7); x.fill(); }
}));
function amasado(R, H, r, hallulla = false, seg = 18) {
  const p = r() * 6, q = r() * 6, tono = (c, x, y, z, nx, ny) => { const h = y / H, m = .5 + .5 * Math.sin(x * 61 + p) * Math.sin(z * 53 + q) + .2 * Math.sin(x * 140 + z * 120); c.set('#d9a468').lerp(TOSTADO, suave(.42, .97, h) * (.6 + .36 * m)).lerp(HORNO, suave(.24, 0, h) * .75); if (hallulla) c.lerp(HORNO, .12 * m); };
  const perfil = hallulla ? [[.0002, 0], [.9 * R, 0], [.985 * R, .12 * H], [R, .5 * H], [.97 * R, .88 * H], [.88 * R, H], [.45 * R, 1.03 * H], [.0002, .98 * H]] : [[.0002, 0], [.74 * R, 0], [.94 * R, .16 * H], [R, .42 * H], [.9 * R, .74 * H], [.62 * R, .95 * H], [.3 * R, 1.01 * H], [.0002, .99 * H]];
  const masa = gira(perfil, mate('#ecd3a0', .7), [0, 0, 0], { seg, paso: 1.5, tol: .0011, tono, gasta: (x, y, z, ny) => ny > .55 ? .5 : .22 }), P = masa.geometry.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), a = Math.atan2(z, x), k = 1 + .035 * Math.sin(3 * a + p) + .018 * Math.sin(5 * a + q); P.setXYZ(i, x * k, P.getY(i) * (1 + .05 * Math.sin(2 * a + q)), z * k); }
  const hoyos = []; const n = hallulla ? 9 : 6; for (let i = 0; i < n; i++) { const a = i / n * 6.28 + p, k = i % 2 ? .5 : .22, x = Math.cos(a) * R * k, z = Math.sin(a) * R * k; hoyos.push(parte(new T.CircleGeometry(.0027, 5), mate('#7c4c22', 0), { en: [x, H * (hallulla ? 1.012 : 1.015 - k * k * .17) + .0008, z], giro: [-Math.PI / 2, 0, 0] })); }
  return pieza(masa, hoyos);
}
const TOSTADO = new T.Color('#a0541a'), HORNO = new T.Color('#8a4b1a');
function pan({ color }) {
  const r = azar(17), dib = conDibujo(dibujoPano(claridad(color) > .8 ? '#b5402c' : color), { side: T.DoubleSide }), M = receta('#c79a5c', .75, 0, .1, -.5, .2), M2 = receta('#b38447', .75, 0, .1, -.5, .2);
  // Canastita: cinco vueltas trenzadas y borde de dos hebras
  const vueltas = [0, 1, 2, 3].map((f) => cano(Array.from({ length: 56 }, (_, i) => { const a = i / 56 * Math.PI * 2, R = .134 + f * .0045 + .0055 * Math.cos(i / 56 * Math.PI * 22 + f * Math.PI); return [Math.cos(a) * R, .008 + f * .0135, Math.sin(a) * R]; }), .0066, f % 2 ? M : M2, { seg: 56, lados: 4, cerrado: true })), borde = [0, 1].map((f) => cano(Array.from({ length: 60 }, (_, i) => { const a = i / 60 * Math.PI * 2, b = i / 60 * Math.PI * 30 + f * Math.PI; return [Math.cos(a) * (.1545 + .0045 * Math.cos(b)), .064 + .0045 * Math.sin(b), Math.sin(a) * (.1545 + .0045 * Math.cos(b))]; }), .0052, f ? M : M2, { seg: 56, lados: 3, cerrado: true }));
  // Paño: cada punto recorre fondo, pared, borde y caída según qué tan lejos está del centro
  const g = new T.PlaneGeometry(.41, .41, 21, 21), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = -P.getY(i), s = Math.hypot(x, z), a = Math.atan2(z, x), o = Math.sin(a * 9 + 1) * .5 + Math.sin(a * 14) * .5; let R, y; if (s < .122) { R = s; y = .014 + .004 * Math.sin(x * 40) * Math.sin(z * 37); } else if (s < .182) { const k = (s - .122) / .06; R = .122 + .026 * k - o * .004 * Math.sin(k * Math.PI); y = .014 + .059 * suave(-.15, 1.1, k); } else if (s < .206) { const k = (s - .182) / .024; R = .148 + .021 * k; y = .0725 + .0035 * Math.sin(k * Math.PI); } else { const k = s - .206; R = .169 + k * .3 + o * .006 * Math.min(1, k * 25); y = Math.max(.0035, .0725 - k * .95); } P.setXYZ(i, Math.cos(a) * R, y, Math.sin(a) * R); } g.computeVertexNormals(); { const N = g.attributes.normal; let arriba = 0; for (let i = 0; i < N.count; i++) arriba += N.getY(i); if (arriba < 0) for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); }
  const quieto = pieza(gira([[.0002, .001], [.132, .001], [.134, .006]], M2, [0, 0, 0], { seg: 24, paso: 1 }), vueltas, borde, parte(g, receta('#ffffff', .96, 0, 0, .2, 0, dib)));
  [[0, .074], [1.22, .076], [2.5, .073], [3.75, .076], [5.0, .074]].forEach(([a, R]) => { const b = amasado(.05 + r() * .004, .037, r, false, 15); b.position.set(Math.cos(a) * R, .017 + r() * .003, Math.sin(a) * R); b.rotation.set(-Math.sin(a) * .2, 0, Math.cos(a) * .2); quieto.add(b); });
  const h = amasado(.056, .021, r, true); h.position.set(-.028, .068, -.052); h.rotation.set(.62, .3, .12); const h2 = amasado(.052, .036, r); h2.position.set(-.04, .05, .02); h2.rotation.set(.1, 0, .16); quieto.add(h, h2);
  vestir(dib, quieto); const de = fundir(pieza(amasado(.0535, .038, r))); de.position.set(.038, .054, .012); de.rotation.set(.1, .4, -.12);
  const v = vapor(.2, .24, [0, .085, 0], { fuerza: .1 }), ge = gesto(2.4, (k) => { const a = suave(0, .2, k) * (1 - suave(.5, 1, k)); v.fuerza.value = v.reposo + a * .5; v.scale.set(1.15, 1 + a * .3, 1); const b = k < .22 ? lomo(k / .22) : k < .36 ? lomo((k - .22) / .14) * .3 : 0; de.position.y = .054 + b * .035; de.rotation.z = -.12 + b * .22; });
  return { g: pieza(quieto, de, v), tocar: ge.tocar, tick(t, dt) { ge.tick(dt); } };
}

/* ---------- Loza de la once ---------- */
const dibujoLoza = (hex, a) => guarda('loza' + hex, () => medio(1024, 1024, (x) => {
  const B = '#f5eee0', cinta = (X, y, h, c) => { x.fillStyle = c; x.fillRect(X, y, 512, h); }, guirnalda = (X, y, R, n, c1, c2, asp) => { for (let i = 0; i < n; i++) { const cx = 0, dy = i % 2 ? R * .3 : -R * .3; x.save(); x.translate(X + (i + .5) * 512 / n, y); x.scale(asp, 1); x.fillStyle = '#6f8f5b'; for (const q of [-1, 1]) { x.save(); x.translate(q * R * 1.05, dy * .4 + q * 4); x.rotate(q * .5 + .3); x.beginPath(); x.ellipse(0, 0, R * .55, R * .22, 0, 0, 7); x.fill(); x.restore(); } florcita(x, cx, dy, R, c1, c2, 5); x.restore(); } };
  x.fillStyle = B; x.fillRect(0, 0, 1024, 1024);
  cinta(0, 0, 44, a); cinta(0, 62, 9, a); guirnalda(0, 236, 62, 6, a, '#e8b94a', .31); cinta(0, 440, 12, a);   // taza
  cinta(512, 462, 50, a); cinta(512, 436, 10, a); guirnalda(512, 336, 46, 8, a, '#e8b94a', .22);   // plato: arriba el borde, abajo el centro
  x.fillStyle = hex; x.fillRect(0, 512, 1024, 512); const pinta = claridad(hex) > .8 ? a : B; x.fillStyle = pinta; for (const y of [600, 616, 868]) x.fillRect(0, y, 1024, 7); for (const X of [0, 512]) guirnalda(X, 736, 58, 3, pinta, '#e8b94a', .76);   // tetera
}));
function loza({ color }) {
  const a = acento(color), dib = conDibujo(dibujoLoza(color, a)), D = receta('#ffffff', .4, 0, 1, .03, .22, dib), L = esm('#f5eee0', .15), Ld = esm(a, .3), Lc = esm(color, .3), P = plata(), te = receta('#8f430f', .3, 0, .12, 0, 0);
  const taza = (x, z, g, conte = true) => pieza(
    gira([[.0002, .0005], [.036, .0005], [.039, .004], [.058, .0115], [.0735, .0195]], L, [0, 0, 0], { seg: 30, paso: 1 }), gira([[.0735, .0195], [.067, .0175], [.05, .0105], [.036, .0065], [.0002, .0062]], D, [0, 0, 0], { seg: 34, paso: 2, celda: [.5, .5, 1, 1] }),
    gira([[.02, .0065], [.0215, .009], [.024, .012], [.037, .024], [.0425, .042], [.0445, .06]], D, [0, 0, 0], { seg: 30, paso: 2, celda: [0, .5, .5, 1] }), gira([[.0445, .06], [.0435, .0605], [.0415, .05], [.0405, .042]], L, [0, 0, 0], { seg: 28, paso: 1 }), parte(new T.CircleGeometry(.0415, 24), te, { en: [0, .0495, 0], giro: [-Math.PI / 2, 0, 0] }),
    cano([[.0415, .051, 0], [.058, .053, 0], [.0665, .04, 0], [.056, .026, 0], [.0385, .026, 0]], (k) => .0036 - lomo(k) * .0006, L, { seg: 14, lados: 7 })).translateX(x).translateZ(z).rotateY(g);
  const quieto = pieza(taza(.122, .015, -.5), taza(-.052, .13, .35),
    pieza(gira([[.0002, .001], [.038, .001], [.042, .006], [.06, .024], [.07, .05], [.064, .078], [.045, .097], [.034, .102]], D, [0, 0, 0], { seg: 36, paso: 3, celda: [0, 0, 1, .5] }), gira([[.036, .101], [.0365, .106], [.028, .113], [.013, .12], [.0002, .122]], Lc, [0, 0, 0], { seg: 26, paso: 2 }), aro(.036, .0022, Ld, [0, .103, 0], { giro: [Math.PI / 2, 0, 0], seg: 26, lados: 5 }), gira([[.006, .12], [.005, .125], [.0115, .131], [.0095, .139], [.0002, .142]], Ld, [0, 0, 0], { seg: 14, paso: 2 }),
      cano([[.054, .035, 0], [.082, .045, 0], [.09, .07, 0], [.099, .092, 0], [.112, .102, 0]], (k) => .0155 - .0085 * suave(0, .75, k), Lc, { seg: 14, lados: 10 }), parte(new T.CircleGeometry(.006, 10), mate('#1c1210', 0), { en: [.1118, .1022, 0], giro: [-Math.PI / 2, .9, 0] }), cano([[-.05, .083, 0], [-.082, .092, 0], [-.1, .07, 0], [-.09, .042, 0], [-.062, .034, 0]], (k) => .0062 - lomo(k) * .0012, Lc, { seg: 16, lados: 8 })).translateX(-.083).translateZ(-.09).rotateY(-.38),
    cucharita(P).translateX(-.1).translateY(.018).translateZ(.1935).rotateY(.35).rotateZ(-.03));
  quieto.position.z = -.014; vestir(dib, quieto); const cuch = fundir(cucharita(P)); const eje = pieza(cuch); cuch.position.set(.03, .1, 0); cuch.rotation.set(0, 0, -2.08); eje.position.set(.122, .003, .001); eje.rotation.y = 2.2;
  const v = vapor(.075, .17, [.122, .055, .001], { fuerza: .3 }), w = vapor(.075, .17, [-.052, .055, .116], { fuerza: .3 }), ge = gesto(2.5, (k) => { const a = suave(0, .15, k) * (1 - suave(.7, 1, k)); eje.rotation.y = 2.2 + suave(0, 1, k) * Math.PI * 4; for (const q of [v, w]) { q.fuerza.value = q.reposo + a * .7; q.scale.y = 1 + a * .4; } });
  return { g: pieza(quieto, eje, v, w), tocar: ge.tocar, tick(t, dt) { ge.tick(dt); } };
}

/* ---------- Radio a tubos ---------- */
const dibujoRadio = () => guarda('radio', () => medio(1024, 512, (x) => {
  // Tela del parlante: trama dorada en espiga
  x.fillStyle = '#8a6638'; x.fillRect(0, 0, 512, 512); for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) { const k = (i + (j % 16 < 8 ? j : -j) + 128) % 8; x.fillStyle = k < 3 ? '#d9b572' : k < 4 ? '#5d3f20' : k < 6 ? '#a37c45' : '#70502b'; x.fillRect(i * 4, j * 4, 4, 3.2); }
  crochet(x, 512, 0, 512);
}));
const dibujoDial = () => guarda('dial', () => medio(1024, 512, (x) => {
  const d = x.createLinearGradient(0, 0, 0, 256); d.addColorStop(0, '#d98a34'); d.addColorStop(.5, '#ffd58a'); d.addColorStop(1, '#d98a34'); x.fillStyle = d; x.fillRect(0, 0, 1024, 256); x.fillStyle = x.strokeStyle = '#3a1a08';
  ['LIMA', 'IQUIQUE', 'SANTIAGO', 'CHILLÁN', 'TEMUCO', 'B. AIRES'].forEach((t, i) => letra(x, t, 37, 98 + i * 166, i % 2 ? 92 : 46, { peso: 700, ancho: 158 })); x.lineWidth = 5; x.beginPath(); x.moveTo(50, 144); x.lineTo(974, 144); x.stroke(); for (let i = 0; i <= 44; i++) { x.lineWidth = i % 4 ? 3 : 6; x.beginPath(); x.moveTo(60 + i * 20.5, 144); x.lineTo(60 + i * 20.5, i % 4 ? 128 : 118); x.stroke(); } ['55', '60', '70', '80', '100', '120', '140', '160'].forEach((t, i) => letra(x, t, 48, 80 + i * 124, 196, { peso: 700 }));
  // Ojo mágico
  x.fillStyle = '#03140a'; x.fillRect(0, 256, 256, 256); const g = x.createRadialGradient(128, 384, 20, 128, 384, 120); g.addColorStop(0, '#0a3a1c'); g.addColorStop(.3, '#59ff9a'); g.addColorStop(1, '#1f9a55'); x.fillStyle = g; x.beginPath(); x.moveTo(128, 384); x.arc(128, 384, 118, -Math.PI / 2 + .34, Math.PI * 1.5 - .34); x.fill(); x.fillStyle = '#041208'; x.beginPath(); x.arc(128, 384, 34, 0, 7); x.fill();
}));
const dibujoNotas = () => guarda('notas', () => lienzo(256, 128, (x) => { x.fillStyle = x.strokeStyle = '#fff'; x.lineWidth = 9; x.lineCap = 'round'; const cab = (a, b) => { x.save(); x.translate(a, b); x.rotate(-.4); x.beginPath(); x.ellipse(0, 0, 18, 13, 0, 0, 7); x.fill(); x.restore(); }; cab(50, 98); x.beginPath(); x.moveTo(65, 92); x.lineTo(65, 24); x.bezierCurveTo(68, 44, 96, 44, 90, 70); x.stroke(); cab(158, 100); cab(216, 92); x.beginPath(); x.moveTo(173, 94); x.lineTo(173, 32); x.lineTo(231, 24); x.lineTo(231, 86); x.stroke(); x.lineWidth = 15; x.beginPath(); x.moveTo(173, 36); x.lineTo(231, 28); x.stroke(); }));
function radio({ color, nombreColor }) {
  const madera = nombreColor === 'cafe', clara = claridad(color) > .72, dib = conDibujo(dibujoRadio(), { alphaTest: .5, side: T.DoubleSide }), D = (a = .95) => receta('#ffffff', a, 0, 0, .1, 0, dib);
  const Caja = madera ? palo('#8a4f2a', .85, .5) : receta(color, .36, 0, .75, .06, .55), Marco = clara ? palo('#6b3f24', .7) : receta('#eadbb8', .4, 0, .6, .05, .3), Hueso = receta('#efe2c4', .35, 0, .7, .05, .15), B = bronce('#c99a4e'), y0 = .014, H = .272, cy = y0 + H / 2;
  const quieto = pieza(
    [-.17, .17].map((x) => [-.055, .055].map((z) => cil(.014, .011, .016, mate('#1d1715', .3), [x, .008, z], { seg: 10 }))), recorte(marco(.455, H, [.075, .016], 0, cy), .176, Caja, { en: [0, 0, -.088], bisel: .008, curvas: 5 }),
    recorte((() => { const s = marco(.412, .232, [.056, .01], 0, cy); s.holes.push(marco(.388, .208, [.045, .006], 0, cy, T.Path)); return s; })(), .014, Marco, { en: [0, 0, .083], curvas: 5, bisel: .004 }), recorte(marco(.392, .07, .004, 0, y0 + .056), .008, madera ? palo('#5f361d', .7, .2) : receta('#4a2f1e', .4, 0, .6, .1, .2), { en: [0, 0, .0815] }),
    parte((() => { const g = new T.ShapeGeometry(marco(.39, .142, [.045, .002], 0, y0 + .163), 5), P = g.attributes.position, U = g.attributes.uv; for (let i = 0; i < P.count; i++) U.setXY(i, (P.getX(i) / .39 + .5) * .49 + .004, (P.getY(i) - y0 - .09) / .39 + .01); return g; })(), D(), { en: [0, 0, .0885] }),
    // Varillas doradas y emblema
    [.112, .137, .162, .187].map((y, i) => cj(.384 - (i > 2 ? .03 : 0), .0042, .006, B, [0, y0 + y, .0905], { r: .002 })), cj(.388, .007, .009, B, [0, y0 + .0935, .0905], { r: .003 }), gira([[.0145, 0], [.017, .004], [.0165, .008], [.0125, .009]], B, [0, y0 + .208, .088], { seg: 22, recto: true, giro: [Math.PI / 2, 0, 0] }),
    // Marco del dial y perilla quieta
    recorte((() => { const s = marco(.262, .064, .012, 0, y0 + .055); s.holes.push(marco(.246, .048, .006, 0, y0 + .055, T.Path)); return s; })(), .009, B, { en: [0, 0, .087], bisel: .002 }),
    // Carpetita: descansa arriba y cae por el frente
    parte((() => { const g = new T.PlaneGeometry(.25, .25, 22, 22), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), v = -P.getY(i) + .008, z = Math.max(-.084, v), f = .091, sobra = Math.max(0, z - f); P.setXYZ(i, x * (1 - sobra * .5), .2956 - sobra * .97 - (Math.abs(x) > .11 ? (Math.abs(x) - .11) * .05 : 0), sobra > 0 ? f + .0035 + sobra * .08 + Math.sin(x * 70) * .003 * Math.min(1, sobra * 40) : z); } g.computeVertexNormals(); return pegar(g, [.5, 0, 1, 1]); })(), D(), {})
  );
  const mando = () => pieza(gira([[.0275, 0], [.0275, .004], [.024, .007], [.0225, .02], [.019, .0235], [.0002, .0235]], Hueso, [0, 0, 0], { seg: 24, recto: true, giro: [Math.PI / 2, 0, 0] }), gira([[.0135, .0235], [.012, .026], [.0002, .0265]], B, [0, 0, 0], { seg: 18, recto: true, giro: [Math.PI / 2, 0, 0] }), Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2; return cil(.0022, .0024, .014, Hueso, [Math.cos(a) * .0236, Math.sin(a) * .0236, .013], { seg: 5, giro: [Math.PI / 2, 0, 0] }); }), cj(.0025, .009, .002, mate('#6b3f24', 0), [0, .0185, .0238], { r: .0008 }));
  const m1 = mando(), m2 = mando(); m1.position.set(-.162, y0 + .057, .089); m1.rotation.z = .7; m1.scale.setScalar(.88); m2.position.set(.162, y0 + .057, .089); m2.scale.setScalar(.88); quieto.add(m1, m2); vestir(dib, quieto); calada(quieto, dib);
  const luzD = mat.luz('#ffffff', { dia: .42, noche: .5 }); luzD.emissiveMap = dibujoDial(); luzD.roughness = .15; const gd = mergeGeometries([pegar(new T.PlaneGeometry(.248, .05), [0, .5, 1, 1]).translate(0, y0 + .055, .0905), pegar(new T.CircleGeometry(.0138, 20), [.02, .02, .23, .48]).translate(0, y0 + .208, .0955)]), dial = new T.Mesh(gd, luzD);
  const aguja = fundir(pieza(cj(.0028, .046, .002, receta('#c22a16', .4, 0, .4, 0, 0), [0, 0, 0], { r: .0008 })), { sombra: false }); const X0 = -.018; aguja.position.set(X0, y0 + .055, .0925);
  // Notas que salen flotando
  const un = { k: { value: 1 }, map: { value: dibujoNotas() }, noche: VIDA.noche }, gn = mergeGeometries([0, 1, 2, 3, 4].map((i) => { const g = pegar(new T.PlaneGeometry(.07, .07), i % 2 ? [.5, 0, 1, 1] : [0, 0, .5, 1]); g.setAttribute('orden', new T.BufferAttribute(new Float32Array(4).fill(i), 1)); return g; }));
  const notas = efecto(new T.Mesh(gn, new T.ShaderMaterial({ uniforms: un, transparent: true, depthWrite: false, vertexShader: `attribute float orden; varying vec2 q; varying float a; uniform float k; void main(){ q = uv; float t = clamp((k - orden * .11) / .55, 0., 1.); a = smoothstep(0., .12, t) * smoothstep(1., .55, t); float l = orden - 2.;
      vec4 c = modelViewMatrix * vec4(l * .05 + sin(t * 7. + orden * 2.) * .03 + l * t * .05, .29 + t * .3, .06 + t * .06, 1.); float g = sin(t * 6. + orden) * .3; c.xy += mat2(cos(g), -sin(g), sin(g), cos(g)) * position.xy * (.55 + .45 * t); gl_Position = projectionMatrix * c; }`,
    fragmentShader: 'varying vec2 q; varying float a; uniform sampler2D map; uniform float noche; void main(){ gl_FragColor = vec4(mix(vec3(.42, .16, .05), vec3(1.35, .74, .24), noche), texture2D(map, q).a * a); }' }))); notas.visible = false; notas.frustumCulled = false;
  const todo = pieza(quieto, dial, aguja), ge = gesto(2.5, (k) => { const a = suave(0, .05, k) * (1 - suave(.9, 1, k)), v = Math.sin(k * Math.PI * 2) * .098; aguja.position.x = X0 * (1 - lomo(k)) + v; un.k.value = k; notas.visible = k < 1; todo.scale.set(1 - Math.abs(Math.sin(k * 25)) * .008 * a, 1 + Math.abs(Math.sin(k * 25)) * .014 * a, 1); todo.rotation.z = Math.sin(k * 25) * .008 * a; luzD.userData.gana = a; });
  return { g: pieza(todo, notas), tocar: ge.tocar, tick(t, dt) { ge.tick(dt); luzD.userData.pulso = .96 + Math.sin(t * 1.7) * .03 + (luzD.userData.gana || 0) * .35; } };
}

/* ---------- Chanchito de Quinchamalí ---------- */
const dibujoChancho = (base, raya) => guarda('chancho' + base, () => medio(2048, 1024, (x) => {
  // El dibujo envuelve el cuerpo como un globo: u = .25 es el costado que se ve, u = .5 la cara
  x.fillStyle = base; x.fillRect(0, 0, 2048, 1024); x.strokeStyle = x.fillStyle = raya; x.lineCap = 'round'; const L = (w, f) => { x.lineWidth = w; x.beginPath(); f(); x.stroke(); };
  const flor = (cx, cy, R) => { for (let i = 0; i < 8; i++) { x.save(); x.translate(cx, cy); x.rotate(i / 8 * Math.PI * 2); L(7, () => { x.moveTo(0, -R * .3); x.bezierCurveTo(-R * .34, -R * .6, -R * .2, -R, 0, -R); x.bezierCurveTo(R * .2, -R, R * .34, -R * .6, 0, -R * .3); }); L(4, () => { x.moveTo(0, -R * .4); x.lineTo(0, -R * .78); }); x.restore(); } L(7, () => x.arc(cx, cy, R * .24, 0, 7)); for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(cx + Math.cos(i * 1.05) * R * .12, cy + Math.sin(i * 1.05) * R * .12, 5, 0, 7); x.fill(); } };
  const rama = (cx, cy, s, g) => { x.save(); x.translate(cx, cy); x.rotate(g); x.scale(s, 1); L(7, () => { x.moveTo(0, 0); x.bezierCurveTo(60, -56, 130, -50, 176, 4); x.bezierCurveTo(190, 34, 150, 52, 138, 26); }); for (let i = 0; i < 4; i++) { const a = 34 + i * 34, b = -30 - Math.sin(i / 3 * Math.PI) * 16; for (const q of [-1, 1]) L(5, () => { x.moveTo(a, b + 4); x.quadraticCurveTo(a + 18, b + q * 30, a + 34, b + q * 20); x.quadraticCurveTo(a + 22, b + q * 6, a, b + 4); }); } x.restore(); };
  for (const cx of [488, 1560]) { flor(cx, 500, 122); rama(cx + 118, 474, .86, .12); rama(cx - 118, 474, -.86, -.12); rama(cx + 78, 610, .74, .75); rama(cx - 78, 610, -.74, -.75); for (let i = 0; i < 15; i++) { x.beginPath(); x.arc(cx - 238 + i * 34, 330 + Math.abs(i - 7) * 3, 7, 0, 7); x.fill(); } L(6, () => { for (let i = 0; i <= 26; i++) x.lineTo(cx - 247 + i * 19, 296 + (i % 2) * 24); }); L(6, () => { x.moveTo(cx - 255, 276); x.lineTo(cx + 255, 276); }); }
  // Collar en el cuello y rayas de la frente
  for (const u of [.4, .6]) for (const d of [0, 26]) L(6, () => { x.moveTo(u * 2048 + d - 13, 300); x.quadraticCurveTo(u * 2048 + d - 13 + (u < .5 ? 20 : -20), 520, u * 2048 + d - 13, 700); }); for (const q of [-1, 1]) for (let i = 0; i < 3; i++) L(5, () => { x.moveTo(1024 + q * (22 + i * 16), 330); x.quadraticCurveTo(1024 + q * (30 + i * 22), 372, 1024 + q * (22 + i * 16), 408); });
}));
// Cuerpo de una sola masa: desde el centro se busca la superficie en cada dirección
function modelar(dist, centro, a, b) {
  const g = new T.SphereGeometry(1, a, b), P = g.attributes.position, N = g.attributes.normal, d = new T.Vector3(), p = new T.Vector3(), e = .0012;
  for (let i = 0; i < P.count; i++) { d.fromBufferAttribute(P, i).normalize(); let l = 0, h = .3; for (let k = 0; k < 22; k++) { const m = (l + h) / 2; dist(p.copy(centro).addScaledVector(d, m)) < 0 ? l = m : h = m; } p.copy(centro).addScaledVector(d, l); const f = dist(p), v = p.clone(), n = ['x', 'y', 'z'].map((q) => { v.copy(p); v[q] += e; return dist(v) - f; }); d.fromArray(n).normalize(); if (p.y < .0025) { p.y = .0012; } P.setXYZ(i, p.x, p.y, p.z); N.setXYZ(i, d.x, d.y, d.z); }
  return g;
}
const fusion = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
const capsula = (p, [a, b, c], [d, e, f], r0, r1) => { const x = d - a, y = e - b, z = f - c, t = Math.min(1, Math.max(0, ((p.x - a) * x + (p.y - b) * y + (p.z - c) * z) / (x * x + y * y + z * z))); return Math.hypot(p.x - a - x * t, p.y - b - y * t, p.z - c - z * t) - (r0 + (r1 - r0) * t); };
let masaChancho; const PATAS = [[.066, -.004, .058], [.074, -.004, -.046], [-.088, -.004, .006]];
function chanchito({ color, nombreColor }) {
  const base = nombreColor === 'negro' ? '#1d1918' : nombreColor === 'cafe' ? '#8f4a2b' : color, raya = claridad(base) > .6 ? '#6b3a24' : '#efe3ca', dib = conDibujo(dibujoChancho(base, raya)), G = receta('#ffffff', .4, 0, .62, .12, .12, dib), S = receta(base, .4, 0, .62, .12, .12), R = mate(raya, 0), C = [0, .104, 0];
  masaChancho ||= modelar((p) => { let d = (Math.hypot(p.x / .122, (p.y - .106) / .078, p.z / .08) - 1) * .078; d = fusion(d, Math.hypot(p.x - .108, p.y - .13, p.z - .028) - .054, .035); d = fusion(d, capsula(p, [.12, .126, .035], [.172, .116, .06], .034, .027), .02); for (const q of PATAS) d = fusion(d, capsula(p, C, q, .034, .0215), .03); return d; }, new T.Vector3(...C), 60, 38);
  const ojo = (z, g) => pieza(aro(.0082, .0017, R, [0, 0, 0], { seg: 14, lados: 4 }), esf(.0042, R, [0, 0, 0], { seg: 6 })).translateX(.146).translateY(.1505).translateZ(z).rotateY(g);
  const hocico = pieza(gira([[.0002, .004], [.0215, .004], [.0255, .001], [.027, -.006], [.026, -.012]].reverse(), S, [0, 0, 0], { seg: 22, recto: true }), [-1, 1].map((q) => parte(new T.CircleGeometry(.0048, 10), R, { en: [q * .0095, .0046, 0], giro: [-Math.PI / 2, 0, 0], escala: [.8, 1.25, 1] })), aro(.0195, .0012, R, [0, .0042, 0], { giro: [Math.PI / 2, 0, 0], seg: 22, lados: 4 })); hocico.position.set(.192, .112, .0692); hocico.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(.9, -.16, .42).normalize()); hocico.rotateY(1.25);
  const oreja = (z, q) => { const o = recorte((() => { const s = new T.Shape(); s.moveTo(-.022, 0); s.quadraticCurveTo(-.026, .03, .002, .05); s.quadraticCurveTo(.025, .028, .02, 0); s.quadraticCurveTo(0, -.008, -.022, 0); return s; })(), .011, S, { bisel: .004, curvas: 4, atras: true }), m = pieza(o); m.position.set(.1, .168, z); m.rotation.set(q * .42, .75, -.42, 'YXZ'); return m; };
  const cuerpo = pieza(parte(masaChancho.clone(), G), hocico, ojo(.069, .3), ojo(-.0105, 1.95), oreja(.052, 1), oreja(-.022, -1), cano(Array.from({ length: 14 }, (_, i) => { const k = i / 13, a = k * 8.4; return [-.116 - k * .022, .122 + Math.sin(a) * .014 * Math.min(1, k * 3) + k * .012, Math.cos(a) * .014 * Math.min(1, k * 3)]; }), (k) => .0068 - k * .0035, S, { seg: 22, lados: 5 }), cj(.042, .004, .0062, mate('#050404', 0), [-.012, .1835, 0], { r: .002 }), cano([[-.037, .1822, .0062], [.013, .1822, .0062], [.0155, .1825, 0], [.013, .1822, -.0062], [-.037, .1822, -.0062], [-.0395, .1812, 0]], .0013, R, { seg: 18, lados: 3, cerrado: true }));
  vestir(dib, cuerpo); const moneda = fundir(pieza(cil(.0155, .0155, .003, receta('#e0ac3e', .28, .85, 0, .1, .2), [0, 0, 0], { seg: 22, giro: [Math.PI / 2, 0, 0] }), aro(.0148, .0014, receta('#c98f2a', .3, .85, 0, .1, .2), [0, 0, 0], { seg: 22, lados: 4 }))); moneda.position.set(-.012, .16, 0); moneda.visible = false;
  const todo = pieza(cuerpo, moneda); todo.rotation.y = -.3; todo.position.set(-.016, 0, -.029); const g = pieza(todo), br = motas(12, '#ffcf6a', .014, () => ({ p: [-.028, .26, -.01], d: [(Math.random() - .5) * .35, .15 + Math.random() * .3, (Math.random() - .5) * .3], espera: .5 }), { gravedad: -.5, dura: .8 }); g.add(br); g.scale.setScalar(1.12);
  const ge = gesto(2.4, (k) => { const a = (1 - k) ** 1.6 * suave(0, .06, k), w = Math.sin(k * 26) * .17 * a; todo.rotation.x = w; todo.rotation.z = Math.sin(k * 26 + 1.2) * .05 * a; todo.position.y = Math.abs(w) * .09; const m = suave(.06, .5, k) - suave(.5, .92, k); moneda.visible = k > .06 && k < .92; moneda.position.y = .162 + m * .115; moneda.rotation.y = k * 26; });
  return { g, tocar() { ge.tocar(); br.salta(); }, tick(t, dt) { ge.tick(dt); br.mueve(dt); } };
}

/* ---------- Un recuerdo: la cajita con su nombre ---------- */
function dibujoEtiqueta(dicho) {
  let t = (dicho || 'un recuerdo').trim().replace(/\s+/g, ' '); if (t.length > 44) t = t.slice(0, 44).replace(/\s\S*$/, '') + '…'; t = t[0].toUpperCase() + t.slice(1);
  const pinta = (x) => {
    x.clearRect(0, 0, 1024, 512); x.fillStyle = '#f2e6c9'; x.fillRect(0, 0, 640, 512); const r = azar(t.length + 3); for (let i = 0; i < 40; i++) { const a = r() * 640, b = r() * 280, R = 20 + r() * 70, d = x.createRadialGradient(a, b, 0, a, b, R); d.addColorStop(0, `rgba(176,132,72,${r() * .13})`); d.addColorStop(1, 'rgba(176,132,72,0)'); x.fillStyle = d; x.fillRect(a - R, b - R, R * 2, R * 2); }
    x.strokeStyle = '#b5402c'; x.lineWidth = 5; x.strokeRect(20, 20, 600, 236); x.lineWidth = 2; x.strokeRect(31, 31, 578, 214);
    // Escrita a mano: cada letra con su propio temblor
    const F = '"Bradley Hand","Segoe Print","Noteworthy","Comic Neue",Fraunces,cursive', ps = t.split(' '); let mejor = null; for (let px = 128; px > 34 && !mejor; px -= 4) { x.font = `700 ${px}px ${F}`; const ls = ['']; for (const p of ps) { const q = ls[ls.length - 1]; !q || x.measureText(q + ' ' + p).width <= 530 ? ls[ls.length - 1] = q ? q + ' ' + p : p : ls.push(p); } if (ls.length * px * 1.02 < 214 && ls.every((l) => x.measureText(l).width <= 536)) mejor = { px, ls }; }
    mejor ||= { px: 36, ls: [t.slice(0, 26)] }; x.fillStyle = '#28396f'; x.textBaseline = 'middle'; x.textAlign = 'left'; mejor.ls.forEach((l, i) => { let X = 320 - x.measureText(l).width / 2; const Y = 138 + (i - (mejor.ls.length - 1) / 2) * mejor.px * 1.02; for (const c of l) { x.save(); x.translate(X, Y + (r() - .5) * mejor.px * .07); x.rotate((r() - .5) * .07 - .02); x.fillText(c, 0, 0); x.restore(); X += x.measureText(c).width; } });
    // Carta y foto que aparecen al abrir
    x.fillStyle = '#efe2c2'; x.fillRect(0, 280, 400, 232); x.fillStyle = '#5a6796'; for (let i = 0; i < 7; i++) { let X = 26; while (X < 330 - (i % 3) * 40) { const w = 16 + r() * 44; x.fillRect(X, 308 + i * 28, w, 4); X += w + 11; } }
    x.fillStyle = '#efe6d2'; x.fillRect(660, 0, 364, 512); const d = x.createLinearGradient(0, 30, 0, 480); d.addColorStop(0, '#c9b08a'); d.addColorStop(1, '#8a6c4a'); x.fillStyle = d; x.fillRect(690, 30, 304, 440); x.fillStyle = '#4b3524'; x.beginPath(); x.ellipse(770, 350, 70, 130, 0, 0, 7); x.ellipse(912, 366, 62, 120, 0, 0, 7); x.fill(); x.fillRect(696, 400, 292, 70); x.fillStyle = '#e2c9a2'; for (const [a, b] of [[770, 190], [908, 214]]) { x.beginPath(); x.ellipse(a, b, 38, 47, 0, 0, 7); x.fill(); } x.fillStyle = '#33231a'; x.beginPath(); x.ellipse(770, 156, 43, 26, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(908, 186, 47, 34, 0, Math.PI * .95, Math.PI * 2.05); x.fill();
  };
  const m = medio(1024, 512, pinta); document.fonts?.ready?.then?.(() => { pinta(m.image.getContext('2d')); blanquear(m.image); m.needsUpdate = true; }); return m;
}
function recuerdo({ color, nombreColor, dicho }) {
  const dib = conDibujo(dibujoEtiqueta(dicho)), D = receta('#ffffff', .92, 0, 0, .15, 0, dib), Wd = nombreColor === 'cafe' ? palo('#94603a', .45, .7) : pintada(color, .8), In = mate(claridad(color) < .3 ? '#8f3a2a' : '#5e3a26', .4), B = bronce(), W = .35, H = .15, P = .2, e = .013;
  const quieto = pieza(
    cj(W, H, e, Wd, [0, H / 2, P / 2 - e / 2], { r: .004 }), cj(W, H, e, Wd, [0, H / 2, -P / 2 + e / 2], { r: .004 }), [-1, 1].map((q) => cj(P - e * 1.6, H - .001, e, Wd, [q * (W / 2 - e / 2), H / 2, 0], { r: .004, giro: [0, Math.PI / 2, 0] })), cj(W - .01, .012, P - .01, In, [0, .009, 0], { r: .002 }), cj(W + .012, .014, P + .008, Wd, [0, .0072, 0], { r: .005 }),
    // Esquinas de bronce y cierre
    [-1, 1].map((q) => [.03, H - .018].map((y) => [cj(.034, .03, .004, B, [q * (W / 2 - .0165), y, P / 2 + .0008], { r: .0018 }), cj(.004, .03, .034, B, [q * (W / 2 + .0008), y, P / 2 - .0165], { r: .0018 }), esf(.0026, B, [q * (W / 2 - .022), y, P / 2 + .003], { seg: 6 })])), cj(.03, .024, .005, B, [0, H - .013, P / 2 + .002], { r: .003 }),
    calco(.25, .1, [.012, .48, .613, .98], D, { en: [0, .069, P / 2 + .0016], giro: [0, 0, .018] }), [[-.116, .108], [.116, .112]].map(([a, b]) => esf(.0042, B, [a, b, P / 2 + .0015], { seg: 8, escala: [1, 1, .55] })),
    // Adentro: cartas con cinta, la foto y una flor seca
    [0, 1, 2].map((i) => cj(.15, .006, .1, mate(['#e6d6b0', '#efe2c4', '#e2cfa4'][i], .6), [-.075 + i * .003, .108 + i * .0065, .012], { r: .001, giro: [0, (i - 1) * .07 + .1, 0] })), calco(.142, .092, [0, .01, .39, .44], D, { en: [-.069, .1246, .012], giro: [-Math.PI / 2, 0, .17] }), cj(.012, .025, .104, mate('#b5402c', .2), [-.07, .1135, .012], { r: .002, giro: [0, .13, 0] })
  );
  vestir(dib, quieto); const tapa = fundir(pieza(cj(W + .008, .03, P + .006, Wd, [0, .0166, P / 2], { r: .009, seg: 2 }), cj(W - .02, .003, P - .02, In, [0, .003, P / 2], { r: .001 }), cj(.026, .03, .005, B, [0, .009, P + .0045], { r: .003 }), gira([[.0035, 0], [.003, .004], [.006, .007], [.0002, .011]], B, [0, .004, P + .006], { seg: 10, recto: true, giro: [Math.PI / 2, 0, 0] }), [-1, 1].map((q) => [cj(.034, .004, .034, B, [q * (W / 2 - .0135), .0312, P - .0135], { r: .0018 }), cj(.03, .006, .03, B, [q * .1, .002, .002], { r: .002 })]))); tapa.position.set(0, H + .0012, -P / 2);
  const foto = fundir(pieza(calco(.092, .13, [.645, 0, 1, 1], D, {}))); foto.position.set(.088, .072, -.045); foto.rotation.set(-.24, -.12, -.05);   // sube sola al abrirse la tapa
  // La luz vive adentro: con la tapa cerrada solo se asoma por la rendija
  const luzR = mat.luz('#ffb347', { dia: .9, noche: 1.5 }), luz = efecto(new T.Mesh(mergeGeometries([new T.PlaneGeometry(W - .03, P - .03).rotateX(-Math.PI / 2).translate(0, .1, 0), new T.BoxGeometry(W - .012, .004, P - .012).translate(0, H + .001, 0)].map((q, i) => { if (i) { const k = q.index.array; q.setIndex([...k].filter((_, j) => { const c = Math.floor(j / 6); return c !== 2 && c !== 3; })); } return q; })), luzR)); luz.renderOrder = 0;
  const uh = { a: { value: 0 }, tiempo: VIDA.tiempo }, cono = new T.CylinderGeometry(1, 1, 1, 4, 1, true); cono.rotateY(Math.PI / 4); { const p = cono.attributes.position; for (let i = 0; i < p.count; i++) { const s = p.getY(i) > 0 ? 1.5 : 1; p.setXYZ(i, Math.sign(p.getX(i)) * (W / 2 - .016) * s, p.getY(i) > 0 ? .4 : .12, Math.sign(p.getZ(i)) * (P / 2 - .016) * s); } }
  const haz = efecto(new T.Mesh(cono, new T.ShaderMaterial({ uniforms: uh, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 q; uniform float a, tiempo; ${RUIDO} void main(){ float r = .65 + .35 * ru(vec3(q.x * 26., tiempo * .5, 1.)); gl_FragColor = vec4(vec3(1., .68, .28), a * pow(clamp(1. - q.y, 0., 1.), 1.9) * smoothstep(0., .14, q.y) * r * .38); }` }))); haz.visible = foto.visible = false;
  const mo = motas(22, '#ffc65c', .013, () => ({ p: [(Math.random() - .5) * .26, .13, (Math.random() - .5) * .12], d: [(Math.random() - .5) * .12, .16 + Math.random() * .3, (Math.random() - .5) * .1], espera: .2 + Math.random() * .8 }), { gravedad: .06, dura: 1.3 });
  const ge = gesto(2.5, (k) => { const a = suave(0, .24, k) * (1 - suave(.76, 1, k)); foto.visible = k < 1; tapa.rotation.x = -1.42 * a - Math.sin(k * 34) * .02 * a * (1 - k); foto.position.y = .072 + .082 * suave(.08, .34, k) * (1 - suave(.6, .8, k)); uh.a.value = a; haz.visible = a > .001; });
  const g = pieza(quieto, tapa, foto, luz, haz, mo); g.scale.setScalar(1.08); return { g, tocar() { ge.tocar(); mo.salta(); }, tick(t, dt) { ge.tick(dt); mo.mueve(dt); luzR.userData.pulso = .75 + Math.sin(t * 1.6) * .25; } };
}

export const MESA = { cocina_lena, cocina_gas, tetera, olla, mate: mate_, pan, loza, radio, chanchito, recuerdo };
// Caja de herramientas: la usa sabor.js
export { RUIDO, receta, esm, hierro, bronce, plata, palo, pintada, mate, mezcla, claridad, acento, parte, cj, cil, esf, aro, gira, cano, recorte, marco, pegar, calco, fundir, vestir, guarda, conDibujo, pieza, efecto, vapor, motas, gesto, lomo, letra, cucharita, florcita };
