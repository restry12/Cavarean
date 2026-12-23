// El barrio: las casas donde vive lo que esta persona enseñó. Cada una prende su luz cuando le llega; después, algunas se lo enseñan a otras.
import { T, azar, lienzo, suave } from './base.js';
import { altura, conLuna } from './casona.js';
import { PARADO } from './catalogo.js';
const V3 = (...a) => new T.Vector3(...a), TOPE = 40, CX = -2.95, PUERTA = V3(CX, 6.6, 1.5);
function puestos(n, r) {
  const l = [], [rx, rz] = PARADO ? [19, 62] : [58, 40];
  for (let i = 0; l.length < n && i < 4000; i++) { const a = i * 2.39996 + r() * .5, k = Math.sqrt((i % 97 + 2) / 99), x = CX + Math.cos(a) * rx * k, z = -4 + Math.sin(a) * rz * k; if (Math.abs(x - CX) < (PARADO ? 9.5 : 13) && z > -13 && z < (PARADO ? 27 : 15)) continue; if (PARADO && Math.abs(x - CX) < 9 && z >= 27 && z < 46) continue; if (l.some((o) => Math.hypot(o.x - x, (o.z - z) * .8) < (PARADO ? 7 : 8))) continue; l.push(V3(x, altura(x, z), z)); }
  return l;
}
const pinta = (g, hex) => { const h = g.index ? g.toNonIndexed() : g, c = new T.Color(hex), n = h.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); h.setAttribute('color', new T.BufferAttribute(a, 3)); return h; };
const une = (l, atrs) => { const g = new T.BufferGeometry(); for (const [k, t] of atrs) { const a = l.map((x) => x.attributes[k].array), o = new Float32Array(a.reduce((s, x) => s + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } g.setAttribute(k, new T.BufferAttribute(o, t)); } return g; };
function casita() {
  const techo = new T.ExtrudeGeometry(new T.Shape([[-3.1, 0], [3.1, 0], [0, 1.75]].map((p) => new T.Vector2(...p))), { depth: 4.9, bevelEnabled: false }).translate(0, 2.6, -2.45);
  return une([pinta(new T.BoxGeometry(5.2, 2.7, 4.2).translate(0, 1.3, 0), '#ffffff'), pinta(techo, '#8a4a34'), pinta(new T.BoxGeometry(.6, 1.7, .6).translate(1.5, 4, -.6), '#8d6a58'), pinta(new T.BoxGeometry(.95, 1.8, .08).translate(0, .9, 2.12), '#5f3b27')], [['position', 3], ['normal', 3], ['color', 3]]);
}
const ventanas = () => une([-1.6, 1.6].map((x) => new T.PlaneGeometry(1.15, 1.05).translate(x, 1.5, 2.13).toNonIndexed()).concat(new T.CircleGeometry(.42, 12).translate(0, 3.25, 2.47).toNonIndexed()), [['position', 3], ['normal', 3]]);

// Las primeras luces son las que más importan: van donde se ven enteras, a los lados de la casa y repartidas, nunca detrás de ella ni bajo el texto
function porVista(l, ve) {
  const [izq, der] = [-1, 1].map((k) => ve(V3(CX + k * (PARADO ? 7.5 : 9.5), 3, 0)).x), techo = ve(V3(CX, 11, 0)).y, q = l.map((p) => { const v = ve(p.clone().add(V3(0, 2, 0))), tapada = v.x > izq - .1 && v.x < der + .1 && v.y < techo + .06, bien = !tapada && Math.abs(v.x) < .84 && v.y > -.42 && v.y < .62; return { p, x: v.x, y: v.y, pena: bien ? 0 : tapada ? 9 : 5 }; }), orden = [];
  while (q.length) { const nota = (o) => o.pena + Math.hypot(o.x, o.y) * .35 - Math.min(.9, ...orden.map((e) => Math.hypot(e.x - o.x, e.y - o.y))) * (orden.length < 8 ? 1 : 0); q.sort((a, b) => nota(a) - nota(b)); orden.push(q.shift()); }
  return orden.map((o) => o.p);
}

export function crearBarrio(S, ve) {
  const g = new T.Group(), r = azar(77), sitios = porVista(puestos(TOPE, r), ve), O = new T.Object3D(), C = new T.Color(), oscura = new T.Color('#141a2c'), prendida = new T.Color('#ffb45e').multiplyScalar(3.4);
  const casas = new T.InstancedMesh(casita(), conLuna(new T.MeshStandardMaterial({ vertexColors: true, roughness: .95 })), TOPE), vidrios = new T.InstancedMesh(ventanas(), new T.MeshBasicMaterial({ color: '#fff' }), TOPE);
  const brillo = lienzo(64, 64, (x) => { const d = x.createRadialGradient(32, 32, 0, 32, 32, 32); d.addColorStop(0, '#fff'); d.addColorStop(.45, '#555'); d.addColorStop(1, '#000'); x.fillStyle = d; x.fillRect(0, 0, 64, 64); }), charcos = new T.InstancedMesh(new T.PlaneGeometry(9, 7).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: brillo, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false }), TOPE);
  const giros = sitios.map((p) => (CX - p.x) * .008 + (r() - .5) * .3), tallas = sitios.map(() => .82 + r() * .3), muros = ['#efe3cc', '#c9dcd8', '#f0c9a4', '#dfe3c4', '#e8b9a2', '#cfd6e6'];
  sitios.forEach((p, i) => { O.position.copy(p); O.rotation.set(0, giros[i], 0); O.scale.setScalar(tallas[i]); O.updateMatrix(); casas.setMatrixAt(i, O.matrix); vidrios.setMatrixAt(i, O.matrix); casas.setColorAt(i, C.set(muros[i % muros.length]).multiplyScalar(.8)); vidrios.setColorAt(i, oscura); charcos.setColorAt(i, C.setScalar(0)); O.position.y += .25; O.translateZ(3.4 * tallas[i]); O.updateMatrix(); charcos.setMatrixAt(i, O.matrix); });
  for (const m of [casas, vidrios, charcos]) { m.count = sitios.length; m.frustumCulled = false; g.add(m); }
  g.visible = false; S.add(g);

  const u = { t: { value: 0 }, va: { value: new Float32Array(TOPE) } };
  const mHilo = new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: `attribute float k, quien, vez; uniform float va[${TOPE}]; varying float K, P, W; void main(){ K = k; P = va[int(quien + .5)]; W = vez; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: 'varying float K, P, W; uniform float t; void main(){ if (K > P) discard; float punta = smoothstep(P - .16, P, K) * step(P, .999), viaja = pow(.5 + .5 * sin((K * 3. - t * .55) * 6.283), 14.); vec3 c = mix(vec3(1., .62, .26), vec3(.72, .95, .5), W); gl_FragColor = vec4(c * (.42 + punta * 3.2 + viaja * 1.1), 1.); }' });
  let quieta = false, hilos = null, viajes = [], reloj = 0, avisa = null, fin = null;
  const hilo = (a, b, i, vez) => { const d = a.distanceTo(b), m = a.clone().lerp(b, .5); m.y += 3.5 + d * .24; const q = new T.TubeGeometry(new T.QuadraticBezierCurve3(a, m, b), 44, PARADO ? .11 : .085, 5).toNonIndexed(), n = q.attributes.position.count, uv = q.attributes.uv, K = new Float32Array(n); for (let j = 0; j < n; j++) K[j] = uv.getX(j); q.setAttribute('k', new T.BufferAttribute(K, 1)); q.setAttribute('quien', new T.BufferAttribute(new Float32Array(n).fill(i), 1)); q.setAttribute('vez', new T.BufferAttribute(new Float32Array(n).fill(vez), 1)); return q; };
  const alto = (i) => sitios[i].clone().add(V3(0, 3.6 * tallas[i], 0)), apaga = () => { for (let i = 0; i < TOPE; i++) { vidrios.setColorAt(i, oscura); charcos.setColorAt(i, C.setScalar(0)); } vidrios.instanceColor.needsUpdate = charcos.instanceColor.needsUpdate = true; u.va.value.fill(0); };
  return {
    g, u, sitios, get cuantas() { return viajes.filter((v) => v.luz >= 1).length; },
    // directas: a cuántas casas llegó de su mano · ramas: casas a las que llegó lo que ahora enseña una de ellas (de cuál sale cada una)
    partir(directas, ramas, aviso, termina, sereno = false) {
      const n = Math.min(directas, sitios.length - ramas.length); apaga(); reloj = 0; avisa = aviso; fin = termina; let t = .9; viajes = [];
      for (let i = 0; i < n; i++) { viajes.push({ i, de: -1, t, luz: 0, vez: 0 }); t += i < 5 ? 1.9 : Math.max(.16, .62 - i * .04); }
      t += 1.6; const libres = sitios.map((_, i) => i).slice(n); for (const de of ramas) { libres.sort((a, b) => sitios[a].distanceTo(sitios[de]) - sitios[b].distanceTo(sitios[de])); viajes.push({ i: libres.shift(), de, t, luz: 0, vez: 1 }); t += 1.5; }
      if (hilos) { g.remove(hilos); hilos.geometry.dispose(); } hilos = new T.Mesh(une(viajes.map((v) => hilo(v.de < 0 ? PUERTA : alto(v.de), alto(v.i), v.i, v.vez)), [['position', 3], ['k', 1], ['quien', 1], ['vez', 1]]), mHilo); hilos.frustumCulled = false; g.add(hilos); g.visible = true; quieta = sereno;
    },
    cerrar() { g.visible = false; avisa = fin = null; },
    tick(dt) {
      if (!g.visible) return; reloj += dt; if (!quieta) u.t.value += dt; let cambia = false;
      for (const v of viajes) { const p = quieta ? +(reloj > v.t + 1.15) : Math.min(1, Math.max(0, (reloj - v.t) / 1.15));   // sin movimiento: el hilo aparece ya puesto
        u.va.value[v.i] = suave(0, 1, p); if (p < 1 || v.luz >= 1) continue; const antes = v.luz; v.luz = Math.min(1, v.luz + dt * 2.6 + (reloj > v.t + 4 ? 1 : 0)); const k = v.luz + Math.sin(v.luz * Math.PI) * .9; vidrios.setColorAt(v.i, C.copy(oscura).lerp(prendida, k)); charcos.setColorAt(v.i, C.set(v.vez ? '#a9c46a' : '#ff9d4a').multiplyScalar(.42 * v.luz)); cambia = true; if (!antes) avisa?.(v, viajes.indexOf(v)); }
      if (cambia) vidrios.instanceColor.needsUpdate = charcos.instanceColor.needsUpdate = true; if (fin && viajes.every((v) => v.luz >= 1) && reloj > viajes.at(-1).t + 2.6) { const f = fin; fin = null; f(); }
    }
  };
}
