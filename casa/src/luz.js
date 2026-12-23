// Cielo, sol, sombras, rincones oscuros, foco de maqueta y brillo. Tres horas: noche, atardecer, dia
import { T, VIDA, VIVA, actualizarLuces } from './base.js';
import { HABITACIONES, PARADO } from './catalogo.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { NIVELES } from './calidad.js';

export const HORAS = {
  noche:     { noche: 1,  sol: [-6, 8, 7],   luzSol: '#8fa9e6', fuerza: 1.5, alto: '#0a1230', medio: '#1d2f63', bajo: '#56649a', suelo: '#1c1c2c', hemi: 1.0,  entorno: .5, bruma: '#1b2547', densidad: .012, expo: 1.12 },
  atardecer: { noche: .55, sol: [-8, 3.6, 7], luzSol: '#ffb070', fuerza: 3.1, alto: '#3c5590', medio: '#c98f8a', bajo: '#ffc58a', suelo: '#6b4a38', hemi: .75, entorno: .5, bruma: '#e2a583', densidad: .009, expo: 1.0 },
  dia:       { noche: 0,  sol: [-6, 9, 8],   luzSol: '#fff0d8', fuerza: 3.6, alto: '#3f86c6', medio: '#8dc0e4', bajo: '#e4eef0', suelo: '#8d8468', hemi: 1.0, entorno: .75, bruma: '#cfe0e6', densidad: .006, expo: .95 }
};

const VERT = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const paso = (uniforms, fragmentShader) => new T.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false });
const { HalfFloatType: MEDIO, RGFormat: RG } = T;

// Todo lo que pasa después de dibujar la casa. A tamaño completo solo hay una pasada, la última; rincones, foco y brillo se calculan a la mitad o menos
class Revelado {
  constructor(S, cam) {
    this.S = S; this.cam = cam; this.lleno = new FullScreenQuad(); this.foco = { value: 6 }; this.apertura = { value: 0 }; this.nivel = null; this.quieta = false;
    const blanco = (op) => new T.WebGLRenderTarget(4, 4, { type: MEDIO, depthBuffer: false, ...op });
    this.principal = new T.WebGLRenderTarget(4, 4, { type: MEDIO, samples: 4 }); this.principal.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType);
    this.mitad = blanco(); this.foto = blanco(); this.osc = [blanco({ format: RG }), blanco({ format: RG })]; this.halo = Array.from({ length: 5 }, () => blanco()); this.halo2 = this.halo.slice(0, 4).map((h) => h.clone());
    const lente = { value: new T.Vector4() }, px = { value: new T.Vector2() }, aspecto = { value: 1 }; Object.assign(this, { lente, aspecto });   // lente: tangentes, cerca, lejos
    // rgb: imagen a la mitad · a: distancia a la cámara
    this.mMitad = paso({ t: { value: this.principal.texture }, prof: { value: this.principal.depthTexture }, lente }, `uniform sampler2D t, prof; uniform vec4 lente; varying vec2 u;
      void main(){ gl_FragColor = vec4(min(texture2D(t, u).rgb, vec3(24.)), lente.z * lente.w / (lente.w - texture2D(prof, u).x * (lente.w - lente.z))); }`);
    this.mOscuro = paso({ t: { value: this.mitad.texture }, lente, aspecto, escala: { value: 1 }, lecturas: { value: 14 } }, `uniform sampler2D t; uniform vec4 lente; uniform int lecturas; uniform float aspecto, escala; varying vec2 u;
      vec3 punto(vec2 q){ float z = texture2D(t, q).a; return vec3((q * 2. - 1.) * lente.xy * z, -z); }
      void main(){ vec3 p = punto(u); if (-p.z > 90.) { gl_FragColor = vec4(1., -p.z, 0., 1.); return; }
        vec3 n = normalize(cross(dFdx(p), dFdy(p))); float radio = clamp(-p.z * .07, .28, 1.6), r2 = min(radio * escala / -p.z, .16), suma = 0.;
        float giro = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.28318;
        for (int i = 0; i < lecturas; i++) { float k = (float(i) + .5) / float(lecturas), a = giro + k * 6.28318 * 4.; vec2 q = u + vec2(cos(a) / aspecto, sin(a)) * r2 * k; vec3 v = punto(q) - p; float d = length(v) + 1e-4; suma += max(0., dot(n, v / d) - .12) * (1. - smoothstep(radio * .5, radio, d)); }
        gl_FragColor = vec4(clamp(1. - suma / float(lecturas) * 2.3, 0., 1.), -p.z, 0., 1.); }`);
    this.mSuave = paso({ t: { value: null }, dir: { value: new T.Vector2() } }, `uniform sampler2D t; uniform vec2 dir; varying vec2 u;
      void main(){ vec2 c = texture2D(t, u).rg; float s = c.r, w = 1., f = 9. / max(1., c.g * .25); for (int i = 1; i <= 4; i++) { float g = exp(-float(i * i) / 9.); vec2 a = texture2D(t, u + dir * float(i)).rg, b = texture2D(t, u - dir * float(i)).rg; float ea = g * exp(-abs(a.g - c.g) * f), eb = g * exp(-abs(b.g - c.g) * f); s += a.r * ea + b.r * eb; w += ea + eb; } gl_FragColor = vec4(s / w, c.g, 0., 1.); }`);
    const BORROSO = 'uniform float foco, apertura; float borroso(float z){ return z > 350. ? 0. : clamp(abs(z - foco) / max(z, .1) * apertura, 0., 1.) * .011; }';
    this.mFoco = paso({ t: { value: this.mitad.texture }, foco: this.foco, apertura: this.apertura, aspecto, lecturas: { value: 22 } }, `uniform sampler2D t; uniform int lecturas; uniform float aspecto; varying vec2 u; ${BORROSO}
      void main(){ vec4 c0 = texture2D(t, u); float z = c0.a, c = borroso(z), w = 1.; vec3 s = min(c0.rgb, vec3(6.)); if (c > .0004) { float giro = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * .8;
        for (int i = 1; i < lecturas; i++) { float k = sqrt(float(i) / float(lecturas)), a = float(i) * 2.39996 + giro; vec4 m = texture2D(t, u + vec2(cos(a) / aspecto, sin(a)) * k * c); float cq = borroso(m.a), e = m.a < z - .15 ? smoothstep(0., .003, cq) : 1.; e *= smoothstep(.0006, .002, c + cq * .5); s += min(m.rgb, vec3(6.)) * e; w += e; } }
        gl_FragColor = vec4(s / w, 1.); }`);
    // Brillo: baja de a mitades y vuelve sumando. En la primera bajada queda solo lo que pasa del umbral
    this.mBaja = paso({ t: { value: null }, px, umbral: { value: 0 } }, `uniform sampler2D t; uniform vec2 px; uniform float umbral; varying vec2 u; vec3 lee(vec2 d){ vec3 c = texture2D(t, u + d * px).rgb; if (umbral > 0.) c = min(c, vec3(12.)) * smoothstep(umbral, umbral + .01, dot(c, vec3(.299, .587, .114))); return c; }
      void main(){ gl_FragColor = vec4(lee(vec2(0.)) * .25 + (lee(vec2(-1.)) + lee(vec2(1.)) + lee(vec2(1., -1.)) + lee(vec2(-1., 1.))) * .1875, 1.); }`);
    this.mSube = paso({ t: { value: null }, mas: { value: null }, px, peso: { value: 1 } }, `uniform sampler2D t, mas; uniform vec2 px; uniform float peso; varying vec2 u; vec3 l(float x, float y){ return texture2D(t, u + vec2(x, y) * px).rgb; }
      void main(){ vec3 s = l(0., 0.) * 4. + (l(1., 0.) + l(-1., 0.) + l(0., 1.) + l(0., -1.)) * 2. + l(1., 1.) + l(-1., 1.) + l(1., -1.) + l(-1., -1.); gl_FragColor = vec4(texture2D(mas, u).rgb * peso + s / 16., 1.); }`);
    this.px = px;
    this.mFinal = paso({ t: { value: this.principal.texture }, prof: { value: this.principal.depthTexture }, foto: { value: this.foto.texture }, osc: { value: this.osc[0].texture }, halo: { value: this.halo2[0].texture }, lente, foco: this.foco, apertura: this.apertura }, `uniform sampler2D t, prof, foto, osc, halo; uniform vec4 lente; varying vec2 u; ${BORROSO}
      void main(){ float z = lente.z * lente.w / (lente.w - texture2D(prof, u).x * (lente.w - lente.z)); vec3 s = texture2D(t, u).rgb;
        if (apertura > .01) s = mix(s, texture2D(foto, u).rgb, smoothstep(.0005, .0022, borroso(z)));
        s *= mix(vec3(.34, .22, .2), vec3(1.), texture2D(osc, u).r); vec2 v = u - .5; s *= 1. - dot(v, v) * .62; s += texture2D(halo, u).rgb * .34;
        gl_FragColor = vec4(s, 1.); ${'\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n'} gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.; }`); this.mFinal.toneMapped = true;
  }
  poner(nivel) { this.nivel = nivel; if (this.principal.samples !== nivel.muestras) { this.principal.samples = nivel.muestras; this.principal.dispose(); } this.mOscuro.uniforms.lecturas.value = nivel.rincones; this.mFoco.uniforms.lecturas.value = nivel.foco; }
  tamano(w, h) { this.w = w; this.h = h; const d = (t, k) => t.setSize(Math.max(2, Math.ceil(w / k)), Math.max(2, Math.ceil(h / k))); this.principal.setSize(w, h); d(this.mitad, 2); d(this.foto, 2); this.osc.forEach((t) => d(t, this.nivel.divide)); this.halo.forEach((t, i) => d(t, 4 << i)); this.halo2.forEach((t, i) => d(t, 4 << i)); this.aspecto.value = w / h; this.fijo = false; }
  pinta(R, m, destino) { this.lleno.material = m; R.setRenderTarget(destino); this.lleno.render(R); }
  // `igual`: la cámara no se ha movido desde el cuadro anterior; los rincones y el brillo de recién siguen sirviendo
  render(R, igual) {
    const { cam } = this, tan = Math.tan(cam.fov * Math.PI / 360), [o0, o1] = this.osc; this.lente.value.set(tan * cam.aspect, tan, cam.near, cam.far); R.setRenderTarget(this.principal); R.clear(); R.render(this.S, cam); this.pinta(R, this.mMitad, this.mitad);
    if (!igual || !this.fijo) { this.mOscuro.uniforms.escala.value = .5 / tan; this.pinta(R, this.mOscuro, o0); const s = this.mSuave.uniforms; s.t.value = o0.texture; s.dir.value.set(1 / o0.width, 0); this.pinta(R, this.mSuave, o1); s.t.value = o1.texture; s.dir.value.set(0, 1 / o0.height); this.pinta(R, this.mSuave, o0); }
    if (this.apertura.value > .01) this.pinta(R, this.mFoco, this.foto);
    const { halo, halo2 } = this, b = this.mBaja.uniforms, q = this.mSube.uniforms; let de = this.mitad; for (let i = 0; i < 5; i++) { b.t.value = de.texture; b.umbral.value = i ? 0 : .92; this.px.value.set(1 / de.width, 1 / de.height); this.pinta(R, this.mBaja, halo[i]); de = halo[i]; }
    for (let i = 3; i >= 0; i--) { q.t.value = de.texture; q.mas.value = halo[i].texture; q.peso.value = PESOS[i]; this.px.value.set(1 / de.width, 1 / de.height); this.pinta(R, this.mSube, halo2[i]); de = halo2[i]; }
    this.pinta(R, this.mFinal, null); this.fijo = true;
  }
}
const PESOS = [.75, .8, .9, 1];

// Adentro de una habitación solo se calculan su lámpara, su relleno y, en la cocina, el fuego; afuera, las dos lámparas más cercanas. Antes cada punto de la pantalla pagaba las once: era el 60% del cuadro.
// Es un solo giro con índice y no once copias del cálculo, así el programa es chico y compila rápido la primera vez.
// El orden de las luces en la escena es el de HABITACIONES, con el fuego como primera luz de punto.
{
  const lista = Object.entries(HABITACIONES), n = lista.length, num = (x) => x.toFixed(3), C = T.ShaderChunk, cocina = lista.findIndex(([h]) => h === 'cocina');
  const cambia = (trozo, de, a) => { if (!C[trozo].includes(de)) throw new Error(`luz.js: three cambió ${trozo}`); C[trozo] = C[trozo].replace(de, () => a); };
  for (const v of ['shadowmap_pars_vertex', 'shadowmap_vertex']) C[v] = C[v].replaceAll('#if NUM_SPOT_LIGHT_COORDS > 0', '#if NUM_SPOT_LIGHT_COORDS > 99').replaceAll('( NUM_SPOT_LIGHT_COORDS > 0 )', 'false');
  cambia('shadowmap_pars_fragment', 'varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];', 'uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];');
  const luces = C.lights_fragment_begin, desde = luces.indexOf('#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )'), hasta = luces.indexOf('#if ( NUM_SUN_LIGHTS > 0 ) && defined( RE_Direct )'); if (desde < 0 || hasta < desde) throw new Error('luz.js: three cambió lights_fragment_begin');
  cambia('lights_pars_begin', '#if NUM_RECT_AREA_LIGHTS > 0', `#if NUM_SPOT_LIGHTS == ${n}
    const vec3 SALAS[ ${n} ] = vec3[ ${n} ]( ${lista.map(([, { en: [x, y, z] }]) => `vec3( ${num(x)}, ${num(y + 1.4)}, ${num(z)} )`).join(', ')} );
    void cualesSalas( vec3 p, out int cual, out int otra ) { float a = 1e6, b = 1e6; cual = otra = -1;
      for ( int i = 0; i < ${n}; i ++ ) { vec3 q = p - SALAS[ i ]; if ( abs( q.z ) < 2.35 && abs( q.x ) < 3.07 && abs( q.y ) < 1.56 ) { cual = i; otra = -1; return; } float d = ${PARADO ? 'length( vec3( q.xy, max( 0., abs( q.z ) - 2.35 ) ) )' : 'q.z > 9. ? 1e7 : length( q.xy )'}; if ( d > 5.6 ) continue; if ( d < a ) { b = a; otra = cual; a = d; cual = i; } else if ( d < b ) { b = d; otra = i; } } }
  #endif
  #if NUM_RECT_AREA_LIGHTS > 0`);
  C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.trimEnd().replace(/#endif$/, `
    #if NUM_SPOT_LIGHT_SHADOWS == ${n} && defined( SHADOWMAP_TYPE_PCF )
    float mapaLampara( int i, vec3 c ) { ${lista.map((_, i) => (i < n - 1 ? `if ( i == ${i} ) ` : '') + `return texture( spotShadowMap[ ${i} ], c );`).join(' ')} }
    float sombraLampara( int i, vec3 p, vec3 normalMundo ) { SpotLightShadow s = spotLightShadows[ i ]; vec4 c = spotLightMatrix[ i ] * vec4( p + normalMundo * s.shadowNormalBias, 1. ); c.xyz /= c.w; c.z += s.shadowBias; if ( c.w <= 0. || c.z > 1. || any( lessThan( c.xy, vec2( 0. ) ) ) || any( greaterThan( c.xy, vec2( 1. ) ) ) ) return 1.;
      vec2 r = s.shadowRadius / s.shadowMapSize; float giro = interleavedGradientNoise( gl_FragCoord.xy ) * PI2, suma = 0.; for ( int k = 0; k < 5; k ++ ) suma += mapaLampara( i, vec3( c.xy + vogelDiskSample( k, 5, giro ) * r, c.z ) ); return suma * .2; }
    #endif
#endif
`);
  C.lights_fragment_begin = luces.slice(0, desde) + `#if NUM_SPOT_LIGHTS == ${n} && defined( RE_Direct )
  { mat3 aMundo = transpose( mat3( viewMatrix ) ); vec3 mundo = aMundo * ( geometryPosition - viewMatrix[ 3 ].xyz ); int cual, otra; cualesSalas( mundo, cual, otra );
    for ( int k = 0; k < 5; k ++ ) { int i = k == 1 || k == 3 ? otra : cual;
      if ( k == 4 ) { if ( cual != ${cocina} && otra != ${cocina} ) break; getPointLightInfo( pointLights[ 0 ], geometryPosition, directLight ); }
      else if ( i < 0 ) continue;
      else if ( k < 2 ) { getSpotLightInfo( spotLights[ i ], geometryPosition, directLight );
        #if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS == ${n} && defined( SHADOWMAP_TYPE_PCF )
        if ( directLight.visible && receiveShadow ) directLight.color *= sombraLampara( i, mundo, aMundo * nonPerturbedNormal );
        #endif
      } else getPointLightInfo( pointLights[ i + 1 ], geometryPosition, directLight );
      if ( directLight.visible ) RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); } }
#endif
` + luces.slice(hasta);
}

export function crearLuz(R, S, cam) {
  R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; R.toneMapping = T.ACESFilmicToneMapping;
  const u = { alto: { value: new T.Color() }, medio: { value: new T.Color() }, bajo: { value: new T.Color() }, suelo: { value: new T.Color() }, luzSol: { value: new T.Color() }, sol: { value: new T.Vector3() }, noche: VIDA.noche };
  const cielo = new T.Mesh(new T.SphereGeometry(400, 40, 24), new T.ShaderMaterial({ uniforms: u, side: T.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec3 d; uniform vec3 alto, medio, bajo, suelo, luzSol, sol; uniform float noche;
    float az(vec3 p){ return fract(sin(dot(p, vec3(17.1, 113.5, 71.7))) * 43758.5453); }
    void main(){ vec3 v = normalize(d); float y = v.y; vec3 c = mix(bajo, medio, smoothstep(-.02, .22, y)); c = mix(c, alto, smoothstep(.16, .8, y)); c = mix(c, suelo, smoothstep(.0, -.12, y));
      float s = max(dot(v, normalize(sol)), 0.); c += luzSol * (pow(s, 700.) * 5. + pow(s, 24.) * .16);
      if (noche > .5 && y > 0.) { vec3 q = v * 260., i = floor(q); float r = az(i); c += step(.991, r) * smoothstep(.5, .1, length(fract(q) - .5)) * (r - .985) * 90. * smoothstep(.5, 1., noche) * smoothstep(0., .25, y) * vec3(.9, .93, 1.); }
      gl_FragColor = vec4(c, 1.); }` }));
  S.add(cielo); S.fog = new T.FogExp2('#fff', .01);
  const pm = new T.PMREMGenerator(R), aparte = new T.Scene(); let entorno = null;
  const hemi = new T.HemisphereLight('#fff', '#fff', 1), sol = new T.DirectionalLight('#fff', 1); sol.castShadow = true; sol.shadow.autoUpdate = false; sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -.0004; sol.shadow.normalBias = .025; sol.shadow.radius = 5;
  Object.assign(sol.shadow.camera, { left: -14, right: 14, top: 11, bottom: -9, near: 1, far: 70 }); const centro = PARADO ? new T.Vector3(-3, 1.6, 4) : new T.Vector3(0, 2.6, 0); sol.target.position.copy(centro);
  // Una lámpara con sombra y un relleno cálido por habitación. Ninguna sombra se rehace sola: hay que pedirla con sombras(habitación)
  const salas = {}, fuego = new T.PointLight('#ff7a35', 0, 5, 1.7); fuego.position.set(-1.8, .55, -.95); S.add(hemi, sol, sol.target, fuego);
  for (const [h, { en: [x, y, z] }] of Object.entries(HABITACIONES)) {
    const patio = h === 'huerto', l = new T.SpotLight('#ffc98a', 0, 9, 1.18, .9, 1.6), p = new T.PointLight('#ffb877', 0, 6.5, 1.5); l.position.set(x + (patio ? -1.2 : .55), y + (patio ? 2.9 : 2.28), z + .35); l.target.position.set(x + (patio ? .2 : .4), y, z + .2); p.position.set(x + .2, y + 1.9, z + 1.1);
    l.castShadow = true; l.shadow.mapSize.set(768, 768); l.shadow.bias = -.0006; l.shadow.normalBias = .02; l.shadow.radius = 6; l.shadow.autoUpdate = false; l.shadow.needsUpdate = true; S.add(l, l.target, p); salas[h] = { l, p, vida: patio ? .5 : .3, meta: .3, patio };
  }
  const escena = new Revelado(S, cam); let nivel = NIVELES.alto; escena.poner(nivel);

  const C = (x) => new T.Color(x), copia = (h) => ({ ...h, sol: new T.Vector3(...h.sol), luzSol: C(h.luzSol), alto: C(h.alto), medio: C(h.medio), bajo: C(h.bajo), suelo: C(h.suelo), bruma: C(h.bruma) });
  let pedidas = 0, ahora = copia(HORAS.noche), desde = null, hacia = null, k = 1; const estado = { hora: 'noche', fuego: 0, abierta: 0 };
  function aplicar() {
    for (const n of ['alto', 'medio', 'bajo', 'suelo', 'luzSol']) u[n].value.copy(ahora[n]); u.sol.value.copy(ahora.sol); VIDA.noche.value = ahora.noche;
    S.fog.color.copy(ahora.bruma); S.fog.density = ahora.densidad * (PARADO ? .45 : 1); hemi.color.copy(ahora.medio).lerp(C('#fff'), .35); hemi.groundColor.copy(ahora.suelo); hemi.intensity = ahora.hemi; sol.color.copy(ahora.luzSol); sol.intensity = ahora.fuerza; sol.position.copy(ahora.sol).normalize().multiplyScalar(26); if (PARADO) sol.position.add(centro); sol.shadow.needsUpdate = true; R.toneMappingExposure = ahora.expo; S.environmentIntensity = ahora.entorno;
  }
  function reflejar() { aparte.add(cielo); const n = pm.fromScene(aparte, .03, 1, 900); S.add(cielo); S.environment = n.texture; entorno?.dispose(); entorno = n; }
  function ponerHora(h, ya = false) { if (!HORAS[h]) return; estado.hora = h; if (ya) { ahora = copia(HORAS[h]); k = 1; aplicar(); reflejar(); } else { desde = ahora; hacia = copia(HORAS[h]); k = 0; } }
  function cuadro(dt, t) {
    if (k < 1) { k = Math.min(1, k + dt / 1.8); const e = k * k * (3 - 2 * k), m = {}; for (const n in hacia) m[n] = typeof hacia[n] === 'number' ? desde[n] + (hacia[n] - desde[n]) * e : desde[n].clone().lerp(hacia[n], e); ahora = m; aplicar(); if (k === 1) reflejar(); }
    const n = .3 + .7 * VIDA.noche.value; for (const [h, q] of Object.entries(salas)) { q.vida += (q.meta - q.vida) * Math.min(1, dt * 1.6); VIVA[h] = q.vida; q.l.intensity = (q.patio ? 9 : 13) * q.vida * n; q.p.intensity = (q.patio ? 3 : 6.5) * q.vida * n; }
    actualizarLuces(); fuego.intensity = estado.fuego * (3.6 + Math.sin(t * 9.1) * .35 + Math.sin(t * 23.7) * .25) * n;
  }
  ponerHora('noche', true);
  const claro = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); claro.colorSpace = T.SRGBColorSpace; claro.needsUpdate = true;
  // Un material sin dibujo recibe un punto blanco: así comparte programa con los que sí tienen, y hay la mitad de programas que compilar
  const parejo = (g) => g.traverse((o) => { for (const m of [o.material].flat()) if (m?.isMeshStandardMaterial && !m.map && !m.onBeforeCompile.toString().includes('shader')) { m.map = claro; m.needsUpdate = true; } });
  return { escena, parejo, cambia: () => k < 1 || Object.values(salas).some((q) => Math.abs(q.meta - q.vida) > .004), revivir() { reflejar(); escena.fijo = false; this.sombras(); },
    async preparar(cam, revisa) { R.debug.checkShaderErrors = revisa; parejo(S); R.setRenderTarget(escena.principal); const listo = R.compileAsync(S, cam); R.setRenderTarget(null); await listo; },
    pinta: (igual) => escena.render(R, igual),
    calidad(n) { nivel = n; escena.poner(n); for (const [l, m] of [[sol, n.sol], ...Object.values(salas).map((q) => [q.l, n.lampara])]) if (l.shadow.mapSize.x !== m) { l.shadow.mapSize.set(m, m); l.shadow.needsUpdate = true; } },
    fuego, salas, // Sin habitación, todas y el sol. Con habitación, su lámpara; el sol la sigue de a saltos porque su sombra dibuja la casa entera
    sombras(h) { if (!h) { sol.shadow.needsUpdate = true; for (const q of Object.values(salas)) q.l.shadow.needsUpdate = true; } else { salas[h].l.shadow.needsUpdate = true; if (++pedidas % 8 === 0) sol.shadow.needsUpdate = true; } }, estado, ponerHora, cuadro, tamano(w, h, pr) { R.setPixelRatio(pr); R.setSize(w, h); escena.tamano(R.domElement.width, R.domElement.height); } };
}
