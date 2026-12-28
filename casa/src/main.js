// La casa por dentro: cada cosa que la persona enseña, aprende o cuenta en SABERES aparece en su habitación, con un circulito y su frase
import { T, LUCES, VIDA, color } from './base.js';
import { crearLuz, HORAS } from './luz.js';
import { crearCalidad } from './calidad.js';
import { DE_LA_CASA, HABITACIONES, PARADO, PIEZAS, PUESTOS, frase, gracias, habitacionDe } from './catalogo.js';
import { elegir } from './elegir.js';
import { completas, nombre, preparar, sumar, todas, totales, vista as yaVista } from './memoria.js';
import { LEJOS, crearCasona } from './casona.js';
import { crearBarrio } from './barrio.js'; import { EJEMPLO, relato } from './relato.js';
import { crearCocina } from './cocina.js';
import { crearLiving } from './habitaciones/living.js'; import { crearCostura } from './habitaciones/costura.js'; import { crearTaller } from './habitaciones/taller.js'; import { crearHuerto } from './habitaciones/huerto.js';
import { crearObjeto } from './objetos/index.js';
import { conSonido, fondo, prender, suena } from './sonido.js';
const Q = new URLSearchParams(location.search), $ = (s) => document.querySelector(s), quieto = Q.has('quieto') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const R = new T.WebGLRenderer({ canvas: $('#c'), antialias: false, powerPreference: 'high-performance' }), S = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .1, 900), luz = crearLuz(R, S, cam); VIDA.vida.value = 1;
const reloj = { t: 0 }, animaciones = new Set(); let modo = 'casa', sala = null, abierta = null, t0 = 0, tapada = false, medidaPendiente = false;
const anima = (dura, f, fin) => { const a = { k: 0, dura: quieto ? .001 : dura, f, fin }; animaciones.add(a); return a; };
const rebote = (k) => { const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
const nodo = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d.firstElementChild; }, limpio = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/* ---------- La casa ---------- */
const casa = new T.Group(), todo = [], puestas = new Map(), cosas = []; S.add(casa);
const conLuces = (h, f) => { const antes = new Set(LUCES), o = f(); for (const m of LUCES) if (!antes.has(m)) m.userData.sala = h; return o; };
const casona = conLuces('living', () => crearCasona()); casa.add(casona.g); todo.push(casona);
const HACER = { cocina: () => crearCocina({ muro: 'celeste', zocalo: 'azul', piso: 'tabla', mantel: 'rojo', cortina: 'blanco' }, { lugar: 'campo', donde: 'La casa de Rosa, 2026' }), living: crearLiving, costura: crearCostura, taller: crearTaller, huerto: crearHuerto };
const cuartos = {}; for (const [h, f] of Object.entries(HACER)) { const o = conLuces(h, () => f()), g = new T.Group(); g.position.set(...HABITACIONES[h].en); g.add(o.g); casa.add(g); cuartos[h] = g; todo.push(o); }

function poner(h, pieza, c, { ya = false, cosa = null, manda = false } = {}) {
  const libres = PIEZAS[pieza]?.va[h] || []; let puesto = libres.find((p) => !puestas.has(`${h}.${p}`));
  if (!puesto && pieza !== 'recuerdo') return poner(h, 'recuerdo', 'cafe', { ya, cosa, manda });
  if (!puesto) { puesto = libres.map((p) => [p, cosas.indexOf(puestas.get(`${h}.${p}`)?.cosa)]).sort((a, b) => a[1] - b[1]).find(([, k]) => k >= 0)?.[0] || libres[0]; quitar(puestas.get(`${h}.${puesto}`)); }   // habitación llena: se guarda la más antigua
  const P = PUESTOS[h][puesto], o = conLuces(h, () => crearObjeto(pieza, { color: color(c), nombreColor: c, dicho: cosa?.que || '' })), caja = new T.Group(), talla = new T.Group(); luz.parejo(o.g); talla.add(o.g); caja.add(talla); caja.position.set(...P.en); caja.rotation.y = P.gira || 0;
  const p = { h, pieza, puesto, caja, o, cosa }; caja.userData.p = talla.userData.p = p; cuartos[h].add(caja); puestas.set(`${h}.${puesto}`, p); todo.push(o);
  // Marco: lo que ocupa a la vista, sin pasarse de su puesto (el humo y las chispas no cuentan)
  caja.updateWorldMatrix(true, true); const b = new T.Box3(), medida = () => { b.makeEmpty(); o.g.traverse((m) => { if (m.isMesh && m.visible && !m.material.transparent) b.expandByObject(m); }); return b.getSize(new T.Vector3()); }, t = medida();
  if (P.tipo !== 'suelo' && P.tipo !== 'muro') { const k = Math.min(1, P.max[0] * 1.05 / t.x, P.max[2] * 1.05 / t.z); if (k < 1) { talla.scale.setScalar(Math.max(.68, k)); caja.updateWorldMatrix(true, true); medida(); } } const base = caja.getWorldPosition(new T.Vector3()), [w, alto] = P.max, y0 = P.tipo === 'suelo' ? base.y - .02 : P.tipo === 'muro' ? base.y - alto / 2 : base.y - alto, R2 = Math.max(w, P.max[2]) * .62;
  b.intersect(new T.Box3(new T.Vector3(base.x - R2, y0, base.z - R2), new T.Vector3(base.x + R2, y0 + alto * (P.tipo === 'suelo' ? 1.4 : 1) + .04, base.z + R2))); const s = b.getSize(new T.Vector3()); p.marco = { c: b.getCenter(new T.Vector3()), w: Math.max(s.x, s.z * .6), h: s.y, d: Math.max(s.x, s.y * .9, .24) };
  if (!ya) { caja.scale.setScalar(.001); anima(1.05, (k) => { caja.scale.setScalar(Math.max(.001, rebote(k))); caja.position.y = P.en[1] + (P.tipo === 'suelo' ? (1 - Math.min(1, k * 1.25)) ** 2 * .35 : 0); luz.sombras(h); }, () => luz.sombras()); chispas(p.marco.c); suena('aparece'); }
  if (cosa) { cosa.p = p; cosas.push(cosa); marcar(cosa, ya); luz.salas[h].meta = 1; if (ya && quieto) luz.salas[h].vida = 1; contarCosas(); } luz.sombras(); return p;
}
function quitar(p) { if (!p) return; puestas.delete(`${p.h}.${p.puesto}`); cuartos[p.h].remove(p.caja); todo.splice(todo.indexOf(p.o), 1); if (p.cosa) { p.cosa.el.remove(); p.cosa.borde?.remove(); cosas.splice(cosas.indexOf(p.cosa), 1); if (!cosas.some((c) => c.p.h === p.h)) luz.salas[p.h].meta = .3; contarCosas(); } luz.sombras(); }
const agregar = (c, op = {}) => poner(c.sala || habitacionDe(c.categoria), c.pieza, c.color, { ...op, cosa: { ...c } });
const celebrar = (p) => anima(.7, (k) => p.caja.scale.setScalar(1 + Math.sin(k * Math.PI) * .09));

/* ---------- Polvo de luz ---------- */
const N = 260, polvo = new T.Points(new T.BufferGeometry(), new T.PointsMaterial({ size: .04, map: (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), d = x.createRadialGradient(16, 16, 0, 16, 16, 16); d.addColorStop(0, '#fff'); d.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = d; x.fillRect(0, 0, 32, 32); return new T.CanvasTexture(c); })(), color: new T.Color('#ffcf7d').multiplyScalar(3), transparent: true, depthWrite: false, blending: T.AdditiveBlending })), motas = Array.from({ length: N }, () => ({ v: 0, p: new T.Vector3(0, -50, 0), d: new T.Vector3() })); let mota = 0;
polvo.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 3), 3)); polvo.frustumCulled = false; S.add(polvo);
function chispas({ x, y, z }) { for (let i = 0; i < 46; i++) { const m = motas[mota++ % N], a = Math.random() * 6.28, r = .12 + Math.random() * .35; m.v = 1; m.p.set(x + Math.cos(a) * r, y - .1 + Math.random() * .4, z + Math.sin(a) * r * .7); m.d.set(Math.cos(a) * .22, .35 + Math.random() * .6, Math.sin(a) * .2); } }
function moverPolvo(dt) { if (!motas.some((m) => m.v > 0)) return polvo.visible = false; polvo.visible = true; const a = polvo.geometry.attributes.position; motas.forEach((m, i) => { if (m.v > 0) { m.v -= dt * .8; m.p.addScaledVector(m.d, dt); m.d.multiplyScalar(1 - dt * 1.3); if (m.v <= 0) m.p.y = -50; } a.setXYZ(i, m.p.x, m.p.y, m.p.z); }); a.needsUpdate = true; }

/* ---------- Cámara ---------- */
const toma = { cam: new T.Vector3(), mira: new T.Vector3(), apertura: 0 }, raton = { x: 0, y: 0, sx: 0, sy: 0 }, paseo = { x: 0, sx: 0, tope: 0 }, angosto = () => PARADO, TAN = Math.tan(15 * Math.PI / 180);
function vista(m = modo) {
  if (m === 'barrio') { const d = angosto() ? 118 : 96, a = angosto() ? .47 : .36; return { cam: [-2.95, Math.sin(a) * d, Math.cos(a) * d], mira: [-2.95, angosto() ? 9 : 5, -4], apertura: 0, tope: 0 }; }
  const asp = innerWidth / innerHeight;
  if (m === 'casa') { if (angosto()) { const d = Math.max(12.5 / (2 * TAN * asp), 17 / (2 * TAN * (1 - 190 / innerHeight))), x = -2.95; return { cam: [x, 11, d + 1], mira: [x, 1.2, 2], apertura: .12, tope: 0 }; } const d = Math.max(21 / (2 * TAN * asp), 12.6 / (2 * TAN)); return { cam: [0, 4.5, d + 1], mira: [0, 2.9, 0], apertura: .25, tope: 0 }; }
  if (HABITACIONES[m]) { const [x, y, z] = HABITACIONES[m].en, d = angosto() ? 10.6 : Math.max(5.7 / (2 * TAN * asp), 3.5 / (2 * TAN)); return { cam: [x + .12, y + 1.75 + (z ? 1.6 : 0), z + d + .6], mira: [x, y + (angosto() ? .95 : 1.02), z - .6], apertura: .5, tope: angosto() ? 1.9 : .8 }; }
  const { c, d } = m.marco, [x, y, z] = HABITACIONES[m.h].en;
  if (angosto()) {   // la cosa va al centro de lo que deja libre la tarjeta, y cabe entera ahí
    const { top } = $('#ficha').getBoundingClientRect(), arriba = $('#arriba').getBoundingClientRect().bottom, libre = Math.max(120, top - arriba), lejos = Math.min(7.5, Math.max(1.9, m.marco.h * 1.7 / (2 * TAN * libre / innerHeight), m.marco.w * 1.5 / (2 * TAN * asp)) + m.marco.d * .5), sube = (.5 - (arriba + libre / 2) / innerHeight) * 2 * TAN * lejos;
    return { cam: [x + (c.x - x) * (c.z - z < -1 ? .55 : .7), Math.max(y + .5, c.y + .35), c.z + lejos], mira: [c.x, c.y - sube, c.z], apertura: 1, tope: 0 }; }
  const lejos = Math.max(1.9, d * 2.4 + .85); return { cam: [x + (c.x - x) * (c.z - z < -1 ? .4 : .62), Math.max(y + .5, c.y + .4), Math.min(c.z + lejos, z + 9)], mira: [c.x + lejos * .13, c.y + lejos * .025, c.z], apertura: 1, tope: 0 };
}
let viaje = null; const fijar = (v) => { toma.cam.set(...v.cam); toma.mira.set(...v.mira); toma.apertura = v.apertura; paseo.tope = v.tope || 0; paseo.x = 0; };
function volar(v, dura = 1.9) { paseo.x = 0; paseo.tope = v.tope || 0; if (viaje) animaciones.delete(viaje); const a = toma.cam.clone(), b = new T.Vector3(...v.cam), c = toma.mira.clone(), d = new T.Vector3(...v.mira), ap = toma.apertura; viaje = anima(dura, (k) => { const e = k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; toma.cam.lerpVectors(a, b, e); toma.mira.lerpVectors(c, d, e); toma.apertura = ap + (v.apertura - ap) * e; }, () => { viaje = null; }); }
function ir(m, dura) { const de = abierta, desde = sala || delBarrio(); cerrarFicha(); salirDelBarrio(); modo = m === 'casa' ? 'casa' : 'sala'; sala = m === 'casa' ? null : m; document.body.dataset.modo = modo; historia(m !== 'casa'); encabezar(); pintarPanel(); document.querySelectorAll('#salas button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.h === (sala || 'casa'))); volar(vista(m), dura); if (desde) setTimeout(() => enfoca(() => (modo === 'sala' ? (de?.el.hidden ? de.borde : de?.el) : modo === 'casa' && rotulos[desde])), 80); }
// Con teclado o lector de pantalla se sigue desde donde se estaba: al abrir, la ficha; al volver, la cosa o la habitación
const enfoca = (cual, veces = 14) => { const e = cual(); if (e && (veces === 14 || document.activeElement === document.body)) e.focus({ preventScroll: true }); if (veces) setTimeout(() => enfoca(cual, veces - 1), 150); };   // mientras la cámara viaja los círculos se esconden y sueltan el foco

/* ---------- Dónde estoy y cómo vuelvo ---------- */
const SONIDO = 'tu-hogar.sonido'; let suenan = true; try { suenan = localStorage.getItem(SONIDO) !== 'no'; } catch { /* sin memoria, con sonido */ }
function encabezar() { const H = sala && HABITACIONES[sala], n = cosas.filter((c) => c.p.h === sala).length; $('#titulo').textContent = H ? (PARADO && H.corto) || H.nombre : 'Tu hogar'; $('#cuenta').hidden = !!H; $('#donde').hidden = !H; $('#donde').textContent = !H ? '' : n ? `Aquí hay ${sonLas(n, 'cosa tuya', 'cosas tuyas')}` : H.vacia; }
function pintarPanel() { const n = porVer().length, casa = modo === 'casa'; $('#nuevo').hidden = !n || !!peli || modo === 'cosa' || modo === 'barrio'; $('#n-n').textContent = n; $('#toda').hidden = casa; $('#botones').hidden = !casa || (PARADO && !$('#nuevo').hidden); $('#ver').textContent = peli ? 'Saltar' : 'Ver cómo se llenó'; $('#pista').hidden = !casa || !!n || !!peli; const nada = !completas.length; $('#pista').textContent = nada ? 'Lo que enseñes, aprendas o cuentes va a aparecer aquí solo' : 'Toca una habitación para entrar'; $('#ver').hidden = nada; const l = $('#todas'); if (l) { l.hidden = !casa || !!peli || completas.length <= todas.length; l.textContent = `Ver las ${completas.length} en una lista`; } }
// El botón «atrás» del celular sale de la cosa, después de la habitación, y recién entonces vuelve a la conversación
let guarda = false, propio = false; function historia(adentro) { if (adentro && !guarda) { guarda = true; try { history.pushState({ adentro: 1 }, ''); } catch { guarda = false; } } else if (!adentro && guarda) { guarda = false; propio = true; history.back(); } }
addEventListener('popstate', () => { if (propio) { propio = false; return; } if (!guarda) return; guarda = false; if (modo === 'cosa') ir(sala); else if (modo === 'sala' || modo === 'barrio') ir('casa'); });

/* ---------- El circulito y su frase ---------- */
const TRAZO = ['M50 5C78 3 96 24 95 51 94 79 73 96 48 95 21 94 4 75 5 48 6 23 25 5 56 7', 'M44 6C72 1 97 22 96 50 95 77 76 97 50 96 23 95 3 77 4 50 5 25 22 8 50 4'];
function marcar(c, ya) {
  c.el = nodo(`<button class="marca" data-modo="${c.modo}"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="borde" d="${TRAZO[cosas.length % 2]}"/><path class="linea" d="${TRAZO[cosas.length % 2]}"/></svg><b class="punto" aria-hidden="true"></b><span>${limpio(frase(c))}</span></button>`); c.el.classList.toggle('pendiente', !!c.nuevo); if (!ya) { c.el.classList.add('nueva'); setTimeout(() => c.el.classList.remove('nueva'), 2600); }
  c.el.onclick = () => (modo === 'casa' && !c.nuevo ? ir(c.p.h) : abrirFicha(c)); c.el.onpointerenter = () => celebrar(c.p); $('#marcas').append(c.el);
}
const rotulos = {}; for (const [h, H] of Object.entries(HABITACIONES)) { const b = rotulos[h] = nodo(`<button class="rotulo"><b>${PARADO ? H.corto || H.nombre : H.nombre}</b><i></i></button>`); b.onclick = () => ir(h); $('#marcas').append(b); }
const v3 = new T.Vector3(), pantalla = (x, y, z) => { v3.set(x, y, z).project(cam); return [(v3.x + 1) / 2 * innerWidth, (1 - v3.y) / 2 * innerHeight, v3.z]; };
// El panel y el encabezado se miden solo cuando cambian de tamaño, y al DOM se le escribe solo lo que cambió: leer y escribir en cada cuadro obligaba a rehacer la página 60 veces por segundo
let techo = 0, suelo = innerHeight; const medirPagina = () => { techo = $('#arriba').getBoundingClientRect().bottom + 6; suelo = $('#panel').getBoundingClientRect().top - 6; despertar(); };
const pinta = (e, k, v) => { const g = e.puesto_ ||= {}; if (g[k] !== v) { g[k] = v; if (k === 'hidden') e.hidden = v; else e.style[k] = v; } }, en = (x, y) => `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`, topan = (r, o) => r[0] < o[2] && o[0] < r[2] && r[1] < o[3] && o[1] < r[3];
function ubicarMarcas() {
  const ocup = [], choca = (r) => r[0] < 8 || r[1] < techo || r[2] > innerWidth - 8 || r[3] > suelo || ocup.some((o) => topan(r, [o[0] - 6, o[1] - 4, o[2] + 6, o[3] + 4])), vis = [], bordes = [[], []], enCasa = modo === 'casa', chico = enCasa ? (angosto() ? 22 : 30) : 54;
  const van = {}, sobra = enCasa && angosto() ? new Set([...cosas].reverse().filter((c) => (van[c.p.h] = (van[c.p.h] || 0) + 1) > 3 && !c.nuevo && cosas.filter((x) => x.p.h === c.p.h).length > 4)) : null;   // en el celular, una habitación muy llena muestra sus 3 últimas; al entrar están todas
  for (const c of cosas) {
    const { c: m, w, h } = c.p.marco, [x, y, z] = pantalla(m.x, m.y, m.z), px = innerHeight / (2 * TAN * cam.position.distanceTo(m)), mia = enCasa || (modo === 'sala' ? c.p.h === sala : c === abierta), aire = enCasa ? (angosto() ? 2 : 6) : 14, grande = c.nuevo && enCasa ? 46 : chico, W = Math.round(Math.max(grande, w * px * 1.3 + aire)), H = Math.round(Math.max(grande, h * px * 1.25 + aire));
    const lado = modo === 'sala' && mia ? (x < 14 ? 0 : x > innerWidth - 14 ? 1 : -1) : -1; if (lado >= 0) bordes[lado].push([c, y]); else if (c.borde) pinta(c.borde, 'hidden', true);
    pinta(c.el, 'hidden', !mia || z > 1 || lado >= 0 || !!sobra?.has(c)); if (c.el.hidden) continue; pinta(c.el, 'transform', en(x - W / 2, y - H / 2)); pinta(c.el, 'width', W + 'px'); pinta(c.el, 'height', H + 'px'); vis.push({ c, x, y, W, H }); ocup.push(enCasa ? [x - W / 2, y - H / 2, x + W / 2, y + H / 2] : [x - W / 2 + 6, y - H / 2 + 6, x + W / 2 - 6, y + H / 2 - 6]);
  }
  // Lo que quedó fuera de cuadro en su habitación avisa en el borde: una pestaña de su color que desliza hasta ella
  bordes.forEach((l, lado) => { let y0 = techo + 8; for (const [c, y] of l.sort((a, b) => a[1] - b[1])) { if (!c.borde) { c.borde = nodo(`<button class="borde" data-modo="${c.modo}" aria-label="Ver: ${limpio(frase(c))}"><i></i></button>`); c.borde.onclick = () => { const { c: m } = c.p.marco, x = HABITACIONES[c.p.h].en[0]; paseo.x = Math.max(-paseo.tope, Math.min(paseo.tope, m.x - x)); celebrar(c.p); }; $('#marcas').append(c.borde); } const yy = Math.max(y0, Math.min(suelo - 60, y - 27)); y0 = yy + 60; c.borde.classList.toggle('derecha', !!lado); pinta(c.borde, 'hidden', false); pinta(c.borde, 'transform', en(lado ? innerWidth - 46 : 0, yy)); } });
  for (const { c, x, y, W, H } of vis) {
    const s = c.el.lastElementChild, ver = modo === 'sala'; pinta(s, 'visibility', ver ? '' : 'hidden'); if (!ver) continue; c.t ||= [s.offsetWidth, s.offsetHeight]; const [a, b] = c.t;
    const op = [[x - a / 2, y + H / 2 + 6], [x - a / 2, y - H / 2 - b - 6], [x + W / 2 + 6, y - b / 2], [x - W / 2 - a - 6, y - b / 2], [x - a * .15, y + H / 2 + 6], [x - a * .85, y + H / 2 + 6], [x - a * .15, y - H / 2 - b - 6], [x - a * .85, y - H / 2 - b - 6], [x - a / 2, y + H / 2 + b + 10], [x - a / 2, y - H / 2 - b * 2 - 12]]; if (angosto()) for (const o of op) if (o[1] > y + H / 2 || o[1] + b < y - H / 2) o[0] = Math.max(10, Math.min(innerWidth - a - 10, o[0]));   // arriba o abajo de su círculo, la frase se corre para no salirse
    const orden = c.lado == null ? op.map((_, i) => i) : [c.lado, ...op.map((_, i) => i).filter((i) => i !== c.lado)], i = orden.find((k) => !choca([op[k][0], op[k][1], op[k][0] + a, op[k][1] + b])); if (!viaje) c.lado = i ?? 0; if (i == null && angosto()) { pinta(s, 'visibility', 'hidden'); continue; } const [lx, ly] = op[i ?? c.lado ?? 0]; ocup.push([lx, ly, lx + a, ly + b]);
    pinta(s, 'transform', en(lx - (x - W / 2), ly - (y - H / 2))); pinta(s, 'opacity', viaje ? 0 : 1);
  }
  // El rótulo de cada habitación busca un lugar arriba, abajo o a un costado donde no tape un círculo, y se queda ahí
  for (const [h, b] of Object.entries(rotulos)) { pinta(b, 'hidden', !enCasa); if (!enCasa) continue; const [x, y, z] = HABITACIONES[h].en; b.t ||= [b.offsetWidth, b.offsetHeight]; const [w, a] = b.t, caja = (k) => { const [dx, dy] = LUGARES[k], [px, py] = pantalla(x + dx, y + dy, z + 2.1), l = px - w * (dx / 3.6 + .5); return [l, py - (dy ? 0 : a), l + w, py + (dy ? a : 0)]; };
    const tapa = (k) => { const r = caja(k); return ocup.reduce((n, o) => n + Math.max(0, Math.min(r[2], o[2]) - Math.max(r[0], o[0])) * Math.max(0, Math.min(r[3], o[3]) - Math.max(r[1], o[1])), 0); };
    if (b.k == null || (!viaje && tapa(b.k) > 20)) { const t = LUGARES.map((_, k) => tapa(k)), k = t.indexOf(Math.min(...t)); if (b.k == null || t[k] < t[b.k] - 20) b.k = k; } const r = caja(b.k); ocup.push(r); pinta(b, 'transform', en(r[0], r[1])); }
}
const LUGARES = [2.42, 2.75, 0, 2.95].flatMap((y) => [0, -1.8, 1.8, -.9, .9].map((x) => [x, y]));   // dónde puede ir el rótulo de una habitación: gana el primero que tape menos
function contarCosas() {
  despertar(); encabezar(); pintarPanel();
  const n = (m) => cosas.filter((c) => c.modo === m).length, dice = { 'enseñó': 'enseñaste', 'aprendió': 'aprendiste', 'contó': 'contaste' };
  $('#cuenta').innerHTML = Object.keys(dice).map((m) => `<li data-modo="${m}"><b>${totales?.[m] ?? n(m)}</b> ${dice[m]}</li>`).join('');
  for (const [h, b] of Object.entries(rotulos)) { const k = cosas.filter((c) => c.p.h === h).length; b.lastElementChild.textContent = k || ''; b.classList.toggle('sola', !k); b.t = b.k = null; b.setAttribute('aria-label', `Entrar a ${HABITACIONES[h].nombre}${k ? `, ${sonLas(k, 'cosa', 'cosas')}` : ''}`); }
  for (const c of cosas) c.el.setAttribute('aria-label', `${c.nuevo ? 'Nuevo: ' : ''}${gracias(c)}`);
}

/* ---------- La ficha de una cosa ---------- */
function abrirFicha(c) {
  abierta = c; modo = 'cosa'; sala = c.p.h; document.body.dataset.modo = modo; historia(true); encabezar(); celebrar(c.p); gesto(c.p); suena(c.pieza); const f = $('#ficha'); f.dataset.modo = c.modo; $('#f-t').textContent = gracias(c); $('#f-n').textContent = c.nota ? `«${c.nota}»` : ''; $('#f-n').hidden = !c.nota;
  $('#f-m').textContent = [c.cuando, c.con ? `Te lo enseñó ${c.con}` : c.gente ? (c.modo === 'contó' ? (c.gusta ? `A ${sonLas(c.gente, 'persona le', 'personas les')} gustó tu historia` : `${sonLas(c.gente, 'persona escuchó', 'personas escucharon')} tu historia`) : `${sonLas(c.gente, 'persona lo aprendió', 'personas lo aprendieron')} de ti`) : c.cuando === 'Hoy' ? 'Recién llegado a tu hogar' : ''].filter(Boolean).join(' · '); $('#f-a').textContent = c.modo === 'contó' ? 'Ver la historia' : c.modo === 'aprendió' ? 'Repasar' : 'Ver mi guía'; $('#f-d').hidden = true; $('#f-a').hidden = c.abre === null; $('#f-s').hidden = cosas.length < 2; $('#f-c').hidden = c.modo !== 'enseñó' || !c.gente; f.classList.remove('fuera'); if (!f.contains(document.activeElement)) enfoca(() => modo === 'cosa' && f); volar(vista(c.p), 1.5);
  if (c.nuevo) { c.nuevo = false; const x = todas.find((x) => x.id === c.id); if (x) yaVista(x); setTimeout(() => c.el.classList.remove('pendiente'), quieto ? 0 : 2600); contarCosas(); }
}
function cerrarFicha() { abierta = null; $('#ficha').classList.add('fuera'); if ('speechSynthesis' in window) speechSynthesis.cancel(); }
const leer = (t) => { if (!('speechSynthesis' in window)) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t), v = speechSynthesis.getVoices().filter((x) => x.lang.startsWith('es')); u.lang = 'es-CL'; u.rate = .9; u.voice = v.find((x) => /CL|MX|US|419/.test(x.lang)) || v[0] || null; speechSynthesis.speak(u); };

/* ---------- Lo que llega desde la conversación ---------- */
const sonLas = (n, una, varias) => `${n} ${n === 1 ? una : varias}`;
// Al entrar: lo que falta en la casa cae en su lugar, y lo que alguien aprendió vuelve a ponerse rojo
function llegar() {
  tapada = false; if (medidaPendiente) { medidaPendiente = false; if (volteado()) return location.reload(); medir(); } if (modo !== 'casa' && !Q.has('vista')) ir('casa', .01); pedir(); despertar(60);
  for (const c of cosas) pendiente(c); contarCosas(); const faltan = todas.filter((c) => !vistas.has(c.id)); faltan.forEach((c, i) => { vistas.add(c.id); anima(quieto ? .001 : 1.2 + i * 1.1, () => {}, () => { agregar(c); $('#aviso').textContent = `${HABITACIONES[c.sala || habitacionDe(c.categoria)].nombre}: ${gracias(c)}`; }); });
}
const vistas = new Set(), pendiente = (c) => { c.nuevo = todas.find((x) => x.id === c.id)?.nuevo || false; const x = todas.find((x) => x.id === c.id); if (x) { c.aviso = x.aviso; c.gente = x.gente; } c.el.classList.toggle('pendiente', c.nuevo); }, porVer = () => cosas.filter((c) => c.nuevo);

/* ---------- El barrio: en cuántas casas vive lo que enseñó ---------- */
let barrio = null, bruma = 0, salio = null; const casasQue = (n) => sonLas(n, 'casa', 'casas'), delBarrio = () => modo === 'barrio' && salio;
function irAlBarrio(c) {
  terminarPelicula();
  salio = c.p.h; cerrarFicha(); barrio ||= crearBarrio(S, enPantalla(vista('barrio'))); LEJOS.luces.visible = false; modo = 'barrio'; sala = null; document.body.dataset.modo = modo; historia(true); encabezar(); pintarPanel(); bruma ||= S.fog.density; anima(2.6, (k) => { if (modo === 'barrio') S.fog.density = bruma * (1 - .72 * k); }); for (const q of Object.values(luz.salas)) q.meta = 1; volar(vista('barrio'), 3.2);
  const { sujeto, vive, casas, ramas, final } = relato(c.que, c.gente, c.casas || EJEMPLO), van = (n) => `${sujeto} ${vive} en ${casasQue(n)}`; let ya = 0; const contadas = new Set();
  $('#titulo').textContent = 'Tu barrio'; $('#donde').hidden = false; $('#donde').textContent = `${sujeto} ${vive === 'viven' ? 'salen' : 'sale'} de tu casa…`; $('#cuenta').hidden = true; enfoca(() => modo === 'barrio' && $('#panel button'));
  barrio.partir(c.gente, ramas, (v, i) => {
    if (i < 5 || v.vez) suena('aparece');
    if (!v.vez) { $('#donde').textContent = van(++ya); const q = casas[i]; if (q) dicho(q.comuna ? `${q.nombre}, de ${q.comuna}` : q.nombre, q.nota); return; }
    const q = casas[v.de]; if (contadas.has(q)) return; contadas.add(q); dicho(`${q.nombre} aprendió de ti y ahora también enseña`, `${sonLas(q.ensena, 'persona aprendió', 'personas aprendieron')} de ${q.nombre}`);
  }, () => { $('#donde').textContent = van(c.gente); dicho(van(c.gente), final); }, quieto);
}
// Dónde queda en la pantalla (de -1 a 1) un punto visto desde esa toma
function enPantalla({ cam: c, mira }) { const k = cam.clone(); k.clearViewOffset(); k.position.set(...c); k.lookAt(...mira); k.updateMatrixWorld(); return (p) => p.clone().project(k); }
function dicho(t, x) { const d = $('#dicho'); d.innerHTML = `<b>${limpio(t)}</b>${x ? `<span>${limpio(x)}</span>` : ''}`; d.classList.remove('fuera'); d.style.animation = 'none'; void d.offsetWidth; d.style.animation = ''; }
function salirDelBarrio() { if (modo !== 'barrio') return; barrio.cerrar(); LEJOS.luces.visible = true; $('#dicho').classList.add('fuera'); S.fog.density = bruma; bruma = 0; for (const [h, q] of Object.entries(luz.salas)) q.meta = cosas.some((c) => c.p.h === h) ? 1 : .3; }
const siguiente = (c) => porVer().find((x) => x !== c) || cosas[(cosas.indexOf(c) + 1) % cosas.length];

/* ---------- La casa se llena sola, desde el principio ---------- */
let peli = null; const cartel = (t) => { $('#mes').textContent = t; $('#mes').classList.toggle('fuera', !t); };
function pelicula() { [...cosas].forEach((c) => quitar(c.p)); for (const q of Object.values(luz.salas)) q.meta = .3; ir('casa', 1.6); peli = { i: 0, t: -1.4 }; pintarPanel(); }
function terminarPelicula() { if (!peli) return; for (; peli.i < todas.length; peli.i++) agregar(todas[peli.i], { ya: true }); peli = null; cartel(''); pintarPanel(); }
function seguirPelicula(dt) { if (!peli) return; peli.t += dt; if (peli.t < 1.25) return; peli.t = 0; const c = todas[peli.i]; if (!c) return terminarPelicula(); cartel(c.cuando); agregar(c); peli.i++; }

/* ---------- Mandos ---------- */
for (const [h, n] of [['casa', 'Toda la casa'], ...Object.entries(HABITACIONES).map(([h, H]) => [h, H.nombre])]) { const b = nodo(`<button class="s" data-h="${h}"><span class="largo">${n}</span><span class="corto">${{ casa: 'Casa', costura: 'Costura' }[h] || n}</span></button>`); b.onclick = () => { terminarPelicula(); ir(h); }; $('#salas').append(b); }
for (const [h, n] of [['noche', 'Noche'], ['atardecer', 'Tarde'], ['dia', 'Día']]) { const b = nodo(`<button class="s" data-h="${h}">${n}</button>`); b.onclick = () => hora(h); $('#horas').append(b); }
function hora(h, ya) { document.body.dataset.hora = h; luz.ponerHora(h, ya); document.querySelectorAll('#horas .s').forEach((b) => b.setAttribute('aria-pressed', b.dataset.h === h)); }
$('#nuevo').onclick = () => { terminarPelicula(); const c = porVer()[0]; if (c) abrirFicha(c); }; $('#toda').onclick = () => ir('casa'); $('#f-s').onclick = () => abierta && abrirFicha(siguiente(abierta));
$('#ver').onclick = () => (peli ? terminarPelicula() : pelicula()); $('#f-v').onclick = () => ir(sala); $('#f-e').onclick = () => abierta && leer(`${gracias(abierta)}. ${abierta.nota || ''}`); $('#f-c').onclick = () => abierta && irAlBarrio(abierta); $('#f-a').onclick = () => { if (abierta?.abre) return location.assign(abierta.abre); $('#f-d').hidden = false; };
const decirSonido = () => { $('#sonido').setAttribute('aria-pressed', suenan); $('#sonido').lastElementChild.textContent = suenan ? 'Sonido' : 'Silencio'; }; decirSonido();
addEventListener('pointerdown', () => prender(suenan), { once: true }); $('#sonido').onclick = () => { suenan = !suenan; prender(suenan); decirSonido(); try { localStorage.setItem(SONIDO, suenan ? 'si' : 'no'); } catch { /* sigue igual */ } };
const rayo = new T.Raycaster(), punto = new T.Vector2(); let toque = null, apunta = null, apunto = 0;   // qué hay bajo el puntero se pregunta a lo más 12 veces por segundo
function bajo(e) { punto.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); rayo.setFromCamera(punto, cam); if (modo === 'casa') { const { origin: o, direction: d } = rayo.ray, cae = (z0) => { const t = (z0 - o.z) / d.z; return [o.x + d.x * t, o.y + d.y * t]; }; return ['huerto', 'cocina', 'living', 'costura', 'taller'].find((h) => { const [a, b, c] = HABITACIONES[h].en, [x, y] = cae(c + (c ? 2.1 : 1.6)); return Math.abs(x - a) < 2.9 && y > b - (c ? .6 : .1) && y < b + (c ? 2 : 2.9); }); } let o = rayo.intersectObjects([...puestas.values()].filter((p) => p.h === sala).map((p) => p.caja), true)[0]?.object; while (o && !o.userData.p) o = o.parent; return o?.userData.p; }
$('#c').addEventListener('pointerdown', (e) => { toque = [e.clientX, e.clientY, paseo.x]; $('#c').setPointerCapture(e.pointerId); }); $('#c').addEventListener('pointercancel', () => { toque = null; });
$('#c').addEventListener('pointermove', (e) => { raton.x = e.clientX / innerWidth - .5; raton.y = e.clientY / innerHeight - .5; if (toque && paseo.tope) paseo.x = Math.max(-paseo.tope, Math.min(paseo.tope, toque[2] - (e.clientX - toque[0]) / innerWidth * toma.cam.z * 2 * TAN * innerWidth / innerHeight)); else if (e.pointerType === 'mouse') apunta = { clientX: e.clientX, clientY: e.clientY }; });
$('#c').addEventListener('pointerup', (e) => { const de = toque; toque = null; if (!de || Math.hypot(e.clientX - de[0], e.clientY - de[1]) > 12) return; if (modo === 'cosa') return ir(sala); const p = bajo(e); if (!p) return; if (modo === 'casa') return ir(p); if (p.cosa) return abrirFicha(p.cosa); celebrar(p); gesto(p); suena(p.pieza); });
addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (modo === 'cosa') ir(sala); else if (modo === 'sala' || modo === 'barrio') ir('casa'); });

/* ---------- Cuadro a cuadro: 60 por segundo si algo se mueve, 20 si solo respiran el humo, el fuego y el gato, ninguno con la pestaña oculta ---------- */
const cuadros = [], medir = () => { cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); luz.tamano(innerWidth, innerHeight, calidad.densidad()); medirPagina(); }, calidad = crearCalidad(R, luz, { pr: Q.has('pr') ? Number(Q.get('pr')) : null, nivel: Q.get('nivel') });
const volteado = () => innerWidth / innerHeight < .9 !== PARADO; addEventListener('resize', () => { if (tapada) { medidaPendiente = true; return; } if (volteado() && !Q.has('quieto')) return location.reload(); medir(); cosas.forEach((c) => { c.t = null; c.lado = null; }); Object.values(rotulos).forEach((b) => { b.k = b.t = null; }); fijar(vista(modo === 'cosa' ? abierta.p : modo === 'barrio' ? modo : sala || 'casa')); });
new ResizeObserver(medirPagina).observe($('#panel')); new ResizeObserver(medirPagina).observe($('#arriba')); document.fonts?.ready.then(() => { cosas.forEach((c) => { c.t = null; }); Object.values(rotulos).forEach((b) => { b.t = b.k = null; }); medirPagina(); });
let pedido = 0, avisado = 0, despierto = 0, vivoAntes = true, vuelta = 0, perdido = false; const fallas = new Set(), pedir = () => { cancelAnimationFrame(pedido); pedido = requestAnimationFrame(cuadro); };
function despertar(n = 20) { despierto = Math.max(despierto, n); }   // cuántos cuadros seguidos van a 60 aunque la cámara no se mueva
const gesto = (p) => { aparte(`el gesto de ${p.pieza}`, () => p.o.tocar?.()); despertar(160); };
// Si una pieza falla, la casa sigue y el error queda en la consola una vez
const aparte = (quien, f) => { try { f(); } catch (e) { if (!fallas.has(quien)) { fallas.add(quien); console.error(`Falló ${quien.g ? [...puestas.values()].find((p) => p.o === quien)?.pieza || 'una habitación' : quien}; la casa sigue.`, e); } } };
function cuadro(ms) { if (tapada) return; pedir(); avisado = performance.now(); aparte('el cuadro', () => paso(ms)); }
function paso(ms) {
  if (Math.abs(raton.x - raton.sx) + Math.abs(raton.y - raton.sy) < .004) { raton.sx = raton.x; raton.sy = raton.y; } if (Math.abs(paseo.x - paseo.sx) < .002) paseo.sx = paseo.x;
  const vivo = despierto > 0 || animaciones.size > 0 || polvo.visible || toque || raton.sx !== raton.x || raton.sy !== raton.y || paseo.sx !== paseo.x || luz.cambia(); if (ms < t0) t0 = ms - 50; const pasaron = ms - t0; if (pasaron < (vivo ? 12 : 45)) return; if (despierto) despierto--;
  const real = Math.min(.25, pasaron / 1000 || .016), dt = Math.min(.05, real); t0 = ms; reloj.t += dt; VIDA.tiempo.value = reloj.t; if (vivo && vivoAntes) { cuadros.push(real * 1000); if (cuadros.length > 120) cuadros.shift(); }
  for (const a of [...animaciones]) { if (!animaciones.has(a)) continue; a.k = Math.min(1, a.k + dt / a.dura); aparte('una animación', () => a.f(a.k)); if (a.k >= 1) { animaciones.delete(a); if (a.fin) aparte('el final de una animación', a.fin); } }
  aparte('la película', () => seguirPelicula(dt)); if (modo === 'barrio') { despertar(2); aparte('el barrio', () => barrio.tick(dt)); } moverPolvo(dt); for (const o of todo) if (o.tick) aparte(o, () => o.tick(reloj.t, dt)); if (sala && ++vuelta % 8 === 0) luz.sombras(sala);
  aparte('el sonido', () => fondo(reloj.t, { noche: VIDA.noche.value, adentro: sala !== 'huerto' && modo !== 'casa', tiene: { has: (x) => [...puestas.values()].some((p) => p.pieza === x && (modo === 'casa' || p.h === sala)) } }));
  const f = Math.min(1, dt * 2.5); raton.sx += (raton.x - raton.sx) * f; raton.sy += (raton.y - raton.sy) * f; paseo.sx += (paseo.x - paseo.sx) * Math.min(1, dt * 9); const amp = quieto ? 0 : toma.cam.distanceTo(toma.mira) * .07;
  cam.position.copy(toma.cam); cam.position.x += paseo.sx + raton.sx * amp; cam.position.y -= raton.sy * amp * .5; cam.lookAt(toma.mira.x + paseo.sx, toma.mira.y, toma.mira.z); cam.updateMatrixWorld();
  luz.escena.foco.value = cam.position.distanceTo(toma.mira); luz.escena.apertura.value = toma.apertura; luz.cuadro(dt, reloj.t); if (!perdido) { calidad.antes(vivo, !!viaje) && medir(); luz.pinta(!vivo && !vivoAntes); calidad.despues(vivo); }
  if (vivo || vivoAntes) aparte('ubicar los círculos', ubicarMarcas); if (apunta && ms - apunto > 80) { const e = apunta; apunta = null; apunto = ms; $('#c').style.cursor = bajo(e) ? 'pointer' : ''; } vivoAntes = vivo;
}
$('#c').addEventListener('webglcontextlost', (e) => { e.preventDefault(); perdido = true; }); $('#c').addEventListener('webglcontextrestored', () => { perdido = false; luz.revivir(); medir(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && !tapada) { despertar(); pedir(); } });
if (!Q.has('medir')) setInterval(() => { if (!document.hidden && !tapada && avisado && performance.now() - avisado > 900) cuadro(performance.now()); }, 500);   // si la pantalla deja de avisar, la casa avanza igual y nada queda esperando
/* ---------- Arranque. Para fotos: ?quieto&vista=casa|living|cocina|huerto|costura|taller|<pieza>&hora=&vacia&limpio&cam=x,y,z,tx,ty,tz&foco · ?mesa=a,b muestra piezas sueltas (ncolor: &tinte=rojo) ---------- */
for (const [h, p, c] of DE_LA_CASA) poner(h, p, c, { ya: true }); luz.estado.fuego = 1; hora(HORAS[Q.get('hora')] ? Q.get('hora') : 'noche', true); medir(); contarCosas(); fijar(vista('casa')); document.body.dataset.modo = 'casa'; encabezar();
if (!Q.has('vacia')) { const caen = new Set(todas.filter((c) => c.nuevo).slice(-3)); for (const c of todas) if (!caen.has(c) || Q.has('quieto')) { vistas.add(c.id); agregar(c, { ya: true }); } }   // solo las 3 últimas nuevas caen a la vista; si hay más, ya están puestas
if (Q.has('vista') && Q.get('vista') !== 'casa') { const v = Q.get('vista'), p = [...puestas.values()].find((x) => x.pieza === v); if (p?.cosa) abrirFicha(p.cosa); else ir(p ? p.h : v); if (p && !p.cosa) fijar(vista(p)); }
if (Q.has('mesa')) { S.remove(casa); $('#marcas').style.display = 'none'; const l = Q.get('mesa').split(','), g = new T.Group(), n = Math.ceil(Math.sqrt(l.length * 1.6)), suelo = new T.Mesh(new T.PlaneGeometry(40, 40), new T.MeshStandardMaterial({ color: '#d9cbb4', roughness: 1 })); S.add(g); suelo.rotation.x = -Math.PI / 2; suelo.receiveShadow = true; g.add(suelo); todo.length = 0; l.forEach((id, i) => { const c = Q.get('tinte') || PIEZAS[id].color, o = crearObjeto(id, { color: color(c), nombreColor: c, dicho: 'la victrola' }), [h, ps] = Object.entries(PIEZAS[id].va)[0], tipo = PUESTOS[h][ps[0]].tipo; o.g.position.set((i % n - (n - 1) / 2) * 1.25, tipo === 'suelo' ? 0 : tipo === 'muro' ? .8 : 1.3, (Math.floor(i / n) - (Math.ceil(l.length / n) - 1) / 2) * 1.5); g.add(o.g); todo.push(o); }); const q = luz.salas.cocina; q.meta = q.vida = 1; const d = Number(Q.get('lejos')) || Math.max(2, n * 1.7); fijar({ cam: [0, d * .5, d * 1.15], mira: [0, .25, 0], apertura: 0 }); }
if (Q.has('cam')) { const c = Q.get('cam').split(',').map(Number); if (viaje) animaciones.delete(viaje); viaje = null; fijar({ cam: c.slice(0, 3), mira: c.slice(3), apertura: Q.has('foco') ? .7 : 0 }); }
if (Q.has('limpio') || Q.has('mesa')) document.body.classList.add('limpio');
window.__casa = { irAlBarrio, get barrio() { return barrio; }, cosas, puestas, luz, R, S, cam, cuadros, ir, abrirFicha, estrenar: (m, t) => { sumar(preparar(m, t)); llegar(); }, pelicula, terminarPelicula, agregar, elegir, frase, todas, get tapada() { return tapada; }, get modo() { return modo; }, get sala() { return sala; }, get peli() { return peli; }, get viaje() { return viaje; }, get pr() { return calidad.densidad(); }, get nivel() { return calidad.nombre; }, despertar };
// Los programas se compilan todos a la vez y sin trabar la página; recién entonces se muestra la casa, ya con su calidad elegida
// Si el celular se queda pegado dibujando, a los 25 segundos se muestra la lista (ver la entrada)
export const listo = Promise.race([luz.preparar(cam, quieto), new Promise((_, mal) => setTimeout(() => mal(new Error('la casa no alcanzó a prepararse')), 25e3))]).then(() => { luz.cuadro(.016, 0); calidad.elegir(cam, medir); t0 = performance.now(); cuadro(t0); performance.mark('primera'); requestAnimationFrame(() => { document.body.dataset.listo = '1'; }); const segun = () => { if (Q.has('quieto') || location.hash.startsWith('#hogar')) llegar(); else { terminarPelicula(); cerrarFicha(); tapada = true; } }; addEventListener('hashchange', segun); segun(); }, (e) => { tapada = true; throw e; });
