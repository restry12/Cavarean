// Lo que comparten todas las piezas: medidas, colores, materiales y formas. Todo en metros.
// Estilo: maqueta hecha a mano. Bordes redondeados, pintura mate con algo de desgaste, luz cálida.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
export { T };

// La cocina ocupa siempre el mismo lugar, en las tres casas. Se mira desde +z.
export const SALA = { x: 2.7, z: 2.1, alto: 2.6 };

// Colores cerrados: los únicos que puede elegir la IA. Ya probados entre sí.
export const COLORES = {
  celeste: '#8fc1cf', azul: '#3f6f92', turquesa: '#4fa39b', verde: '#6f8f5b', verde_agua: '#a9cdb8', amarillo: '#e8b94a',
  naranjo: '#d9773a', rojo: '#b5402c', rosado: '#e0a096', blanco: '#f3ebdd', crema: '#ead9b8', cafe: '#7a4f33', negro: '#2b2624', vino: '#6d2a33', gris: '#97938c'
};
export const color = (c, porDefecto = 'crema') => COLORES[c] || COLORES[porDefecto] || c;

// Valores que cambian con la hora y con cuántas historias hay. Los leen los materiales y las luces
export const VIDA = { noche: { value: 0 }, vida: { value: 1 }, tiempo: { value: 0 } };

export function azar(semilla = 1) {
  let s = semilla >>> 0 || 1;
  const f = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.entre = (a, b) => a + (b - a) * f(); f.uno = (l) => l[Math.floor(f() * l.length)];
  return f;
}

/* ---------- Texturas dibujadas, sin archivos ---------- */
const guardadas = new Map();
const una = (k, f) => { if (!guardadas.has(k)) guardadas.set(k, f()); return guardadas.get(k); };
export function lienzo(w, h, pinta, { repetir = [1, 1], color: esColor = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; pinta(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repetir); t.anisotropy = 8; if (esColor) t.colorSpace = T.SRGBColorSpace;
  return t;
}
// Manchas suaves en gris: sirven de relieve y de desgaste
function manchas(g, w, h, r, { n = 260, claro = 128, var: v = 60, min = 4, max = 46 } = {}) {
  g.fillStyle = `rgb(${claro},${claro},${claro})`; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, R = r.entre(min, max), k = Math.round(claro + (r() - .5) * 2 * v);
    for (const [dx, dy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) {   // calza al repetirse
      const d = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, R); d.addColorStop(0, `rgba(${k},${k},${k},.5)`); d.addColorStop(1, `rgba(${k},${k},${k},0)`);
      g.fillStyle = d; g.fillRect(x + dx - R, y + dy - R, R * 2, R * 2);
    }
  }
}
const relieveMuro = () => una('muro', () => lienzo(512, 512, (g, w, h) => { const r = azar(7); manchas(g, w, h, r, { n: 420, var: 70 }); manchasFinas(g, w, h, r, 2600, .16); }, { color: false }));
const tonoMuro = () => una('tono', () => lienzo(512, 512, (g, w, h) => manchas(g, w, h, azar(9), { n: 160, claro: 238, var: 22, min: 30, max: 120 })));
function manchasFinas(g, w, h, r, n, a) { for (let i = 0; i < n; i++) { const k = r() > .5 ? 255 : 0; g.fillStyle = `rgba(${k},${k},${k},${a * r()})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); } }
const veta = () => una('veta', () => lienzo(512, 512, (g, w, h) => {
  const r = azar(21); g.fillStyle = '#e9e3da'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 240; i++) { const y = r() * h, k = Math.round(r.entre(120, 215)); g.strokeStyle = `rgba(${k},${k - 14},${k - 30},${r.entre(.08, .4)})`; g.lineWidth = r.entre(.6, 3); g.beginPath(); const f = r.entre(.4, 1.4), a = r.entre(1, 7), p = r() * 6; for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x / w * Math.PI * 2 * Math.round(f + 1) + p) * a); g.stroke(); }
}));

/* ---------- Materiales ---------- */
// Todos MeshStandardMaterial: cada barniz o pelusa de MeshPhysicalMaterial es otro programa que compilar y casi el doble de cálculo por luz
const M = (clave, f) => una('m:' + clave, f);
const teñir = (hex, k) => new T.Color(hex).lerp(new T.Color(k > 0 ? '#fff6e6' : '#20130c'), Math.abs(k));
export const mat = {
  // Muro de barro o estuco pintado
  muro: (hex, { rep = 1.5, relieve = 1.6 } = {}) => M(`muro${hex}${rep}${relieve}`, () => { const a = tonoMuro().clone(), b = relieveMuro().clone(); a.repeat.set(rep, rep); b.repeat.set(rep, rep); return new T.MeshStandardMaterial({ color: hex, map: a, bumpMap: b, bumpScale: relieve, roughness: .94 }); }),
  // Madera a la vista (brillo = barnizada) o pintada
  madera: (hex = '#8a5a37', { rep = [1, 1], brillo = .25 } = {}) => M(`mad${hex}${rep}${brillo}`, () => { const a = veta().clone(); a.repeat.set(...rep); return new T.MeshStandardMaterial({ color: hex, map: a, bumpMap: a, bumpScale: .5, roughness: .85 - brillo * .5 }); }),
  // Fierro enlozado: tetera, olla, jarro
  esmalte: (hex) => M('esm' + hex, () => new T.MeshStandardMaterial({ color: hex, roughness: .24 })),
  metal: (hex = '#b9b2a6', { aspero = .38 } = {}) => M(`met${hex}${aspero}`, () => new T.MeshStandardMaterial({ color: hex, metalness: .9, roughness: aspero })),
  fierro: (hex = '#2c2927') => M('fie' + hex, () => { const b = relieveMuro().clone(); b.repeat.set(3, 3); return new T.MeshStandardMaterial({ color: hex, metalness: .45, roughness: .58, bumpMap: b, bumpScale: .6 }); }),
  greda: (hex = '#a65a35') => M('gre' + hex, () => { const b = relieveMuro().clone(); b.repeat.set(2, 2); return new T.MeshStandardMaterial({ color: hex, roughness: .8, bumpMap: b, bumpScale: .5 }); }),
  tela: (hex, mapa = null) => M(`tel${hex}${mapa ? mapa.uuid : ''}`, () => new T.MeshStandardMaterial({ color: hex, map: mapa, roughness: 1, side: T.DoubleSide })),
  mate: (hex, aspero = .85) => M(`mat${hex}${aspero}`, () => new T.MeshStandardMaterial({ color: hex, roughness: aspero })),
  dibujo: (mapa, aspero = .8) => new T.MeshStandardMaterial({ map: mapa, roughness: aspero }),
  vidrio: () => M('vid', () => new T.MeshStandardMaterial({ color: '#dfeef0', roughness: .06, metalness: 0, transparent: true, opacity: .2, envMapIntensity: 1.4, depthWrite: false })),
  // Luz propia: de día vale `dia` y de noche `noche`, siempre multiplicado por la vida de la casa. No se comparte
  luz: (hex, { dia = .3, noche = 3, conVida = true } = {}) => { const m = new T.MeshStandardMaterial({ color: '#120a05', emissive: hex, emissiveIntensity: dia, roughness: .6 }); m.userData.luz = { dia, noche, conVida }; LUCES.add(m); return m; }
};
export const LUCES = new Set(), VIVA = {};   // VIVA: cuánta luz tiene cada habitación, de 0 a 1
export function actualizarLuces() { for (const m of LUCES) { const { dia, noche, conVida } = m.userData.luz; m.emissiveIntensity = (dia + (noche - dia) * VIDA.noche.value) * (conVida ? VIVA[m.userData.sala] ?? 1 : 1) * (m.userData.pulso ?? 1); } }

/* ---------- Formas ---------- */
const listo = (m, [x, y, z] = [0, 0, 0]) => { m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };
const geo = (k, f) => una('g:' + k, f);
// Caja de bordes redondeados. `en` es el centro
export const caja = (w, h, d, m, en, r = .012) => listo(new T.Mesh(geo(`c${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01))), m), en);
export const cilindro = (rArriba, rAbajo, h, m, en, seg = 28) => listo(new T.Mesh(geo(`y${rArriba},${rAbajo},${h},${seg}`, () => new T.CylinderGeometry(rArriba, rAbajo, h, seg)), m), en);
export const bola = (r, m, en, seg = 24) => listo(new T.Mesh(geo(`b${r},${seg}`, () => new T.SphereGeometry(r, seg, Math.round(seg * .7))), m), en);
// Pieza de torno: puntos [radio, altura] de abajo hacia arriba
export const torno = (puntos, m, en, seg = 40) => listo(new T.Mesh(new T.LatheGeometry(new T.SplineCurve(puntos.map(([x, y]) => new T.Vector2(x, y))).getPoints(puntos.length * 6), seg), m), en);
export const tubo = (puntos, r, m, seg = 40, cerrado = false) => listo(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(puntos.map((p) => new T.Vector3(...p)), cerrado), seg, r, 10, cerrado), m));
export const plano = (w, h, m, en) => listo(new T.Mesh(new T.PlaneGeometry(w, h), m), en);
// Contorno en el plano xy, con espesor hacia +z
export const extruir = (puntos, fondo, m, en, bisel = .006) => { const s = new T.Shape(puntos.map(([x, y]) => new T.Vector2(x, y))); return listo(new T.Mesh(new T.ExtrudeGeometry(s, { depth: fondo, bevelEnabled: bisel > 0, bevelSize: bisel, bevelThickness: bisel, bevelSegments: 2, curveSegments: 20 }), m), en); };
export const grupo = (...hijos) => { const g = new T.Group(); g.add(...hijos.flat()); return g; };
export const girar = (o, x = 0, y = 0, z = 0) => { o.rotation.set(x, y, z); return o; };

// Une todo lo quieto de un grupo: una malla por material. Lo que se mueve se agrega DESPUÉS de juntar
export function juntar(g) {
  g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), por = new Map(), quitar = [];
  g.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || o.userData.suelto || Array.isArray(o.material)) return; const k = o.material.uuid + o.castShadow + o.receiveShadow; if (!por.has(k)) por.set(k, []); por.get(k).push(o); quitar.push(o); });
  const nuevas = [];
  for (const os of por.values()) {
    const gs = os.map((o) => { let q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const a of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(a)) q.deleteAttribute(a); q.morphAttributes = {}; q.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld)); return q; });
    const m = new T.Mesh(mergeGeometries(gs), os[0].material); m.castShadow = os[0].castShadow; m.receiveShadow = os[0].receiveShadow; nuevas.push(m);
  }
  quitar.forEach((o) => o.removeFromParent()); g.add(...nuevas); return g;
}
// Muchas copias iguales: lista de { p:[x,y,z], r:[x,y,z], s:número o [x,y,z], c:color }
export function muchos(geometria, m, copias) {
  const im = new T.InstancedMesh(geometria, m, copias.length), o = new T.Object3D(), c = new T.Color();
  copias.forEach((q, i) => { o.position.set(...q.p); o.rotation.set(...(q.r || [0, 0, 0])); Array.isArray(q.s) ? o.scale.set(...q.s) : o.scale.setScalar(q.s ?? 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); if (q.c) im.setColorAt(i, c.set(q.c)); });
  im.castShadow = im.receiveShadow = true; return im;
}
export const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
