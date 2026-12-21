/* Mosaico en WebGL para las fotos de la portada (idea del héroe de Quita).
   Cada <img data-mosaico="x y"> (x y = object-position de 0 a 1) se dibuja en un <canvas> como una grilla
   nítida de celdas: cada celda es una muestra de la foto, con tramado ordenado y una junta fina en las nubes.
   - Al entrar en pantalla, el mosaico se arma: de celdas grandes a finas.
   - Las nubes se mecen lento y titilan apenas.
   - El mouse ilumina, corre un poco la imagen y hace de lupa: cerca del puntero, las celdas crecen.
   Sin WebGL queda la foto. Con «reducir movimiento», el mosaico final, quieto. Decorativo.
   Rendimiento: un triángulo por lienzo, resolución acotada a 2x y un solo bucle que dibuja solo lo visible. */
(() => {
  const fotos = [...document.querySelectorAll('img[data-mosaico]')];
  if (!fotos.length || !document.createElement('canvas').getContext('webgl')) return;
  // Aparato modesto o datos limitados: queda la foto fija (no calienta un Android barato ni gasta datos)
  const red = navigator.connection || {};
  if (red.saveData || (navigator.deviceMemory && navigator.deviceMemory <= 4)) return;

  const VERTEX = 'attribute vec2 a_pos; void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }';
  const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D u_img;
uniform vec2 u_res;
uniform vec2 u_img_px;
uniform vec2 u_pos;
uniform float u_cell;
uniform float u_t;
uniform vec2 u_mouse;
uniform float u_mouse_on;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }

vec2 cover(vec2 p) {
  float s = max(u_res.x / u_img_px.x, u_res.y / u_img_px.y) * 1.06;
  vec2 size = u_img_px * s;
  return (p - (u_res - size) * u_pos) / size;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y);

  // Lupa: cerca del mouse la celda crece en escalones (1x a 4x), como un vidrio que distorsiona.
  vec2 dp = (p - u_mouse * u_res) / u_res.y;
  float lupa = exp(-dot(dp, dp) * 16.0) * u_mouse_on;
  float lado = u_cell * (1.0 + floor(lupa * 3.0 + 0.35));

  vec2 celda = floor(p / lado);
  vec2 f = fract(p / lado);
  vec2 c = (celda + 0.5) * lado;

  // Paralaje: lo de abajo se mueve más. Vaivén lento + mouse.
  float hondo = clamp(c.y / u_res.y, 0.0, 1.0);
  vec2 m = (u_mouse - 0.5) * u_mouse_on;
  vec2 corre = vec2(sin(u_t * 0.06) * 0.016 * u_res.x + m.x * 0.025 * u_res.x, cos(u_t * 0.045) * 0.006 * u_res.y + m.y * 0.015 * u_res.y) * (0.35 + hondo);
  vec2 uv = clamp(cover(c + corre), vec2(0.001), vec2(0.999));
  vec3 col = texture2D(u_img, uv).rgb;

  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  // Nubes: lo claro y tibio (crema, durazno) frente al celeste.
  float nube = smoothstep(0.0, 0.08, col.r - col.b) * smoothstep(0.62, 0.86, lum);

  // Tramado ordenado por celda, solo en la luz: el cielo queda liso, las nubes en pocos tonos.
  float niveles = mix(34.0, 12.0, nube);
  float lq = floor(lum * niveles + (bayer4(celda) - 0.5) * 0.9 + 0.5) / niveles;
  col *= lq / max(lum, 0.001);

  // Titilar por celda y luz bajo el mouse (más fuerte dentro de la lupa).
  float tit = hash(celda + floor(u_t * 1.2 + hash(celda) * 3.0));
  col += (tit - 0.5) * 0.03 * nube;
  col += lupa * (0.04 + 0.08 * nube);

  // Junta entre celdas en las nubes y en la lupa; líneas de barrido finas en el resto.
  vec2 g = step(vec2(0.12), f) * step(f, vec2(0.88));
  float dentro = g.x * g.y;
  float fila = step(0.16, f.y);
  vec3 sombra = vec3(0.80, 0.66, 0.58); // durazno tostado, pariente de la terracota
  vec3 liso = col * mix(0.962, 1.0, fila);
  vec3 tejido = mix(mix(col, sombra, 0.3), col, dentro);
  gl_FragColor = vec4(mix(liso, tejido, max(smoothstep(0.12, 0.55, nube), step(0.5, lupa))), 1.0);
}`;

  const reducir = matchMedia('(prefers-reduced-motion: reduce)');
  const FINO = 4;     // px CSS de la celda final
  const GRUESO = 40;  // px CSS de la celda al empezar a armarse
  const ARMAR = 1600; // ms que tarda en armarse
  const lienzos = [];

  function crear(foto) {
    const canvas = document.createElement('canvas');
    canvas.className = 'mosaico';
    canvas.setAttribute('aria-hidden', 'true');
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false });
    if (!gl) return;
    const compilar = (tipo, src) => {
      const s = gl.createShader(tipo);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn('mosaico:', gl.getShaderInfoLog(s)); return null; }
      return s;
    };
    const vs = compilar(gl.VERTEX_SHADER, VERTEX);
    const fs = compilar(gl.FRAGMENT_SHADER, FRAGMENT);
    if (!vs || !fs) return;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = (n) => gl.getUniformLocation(prog, n);
    const U = { res: u('u_res'), img: u('u_img_px'), pos: u('u_pos'), cell: u('u_cell'), t: u('u_t'), mouse: u('u_mouse'), on: u('u_mouse_on') };
    gl.uniform1i(u('u_img'), 0);
    const [px, py] = (foto.dataset.mosaico || '0.5 0.5').split(' ').map(Number);
    gl.uniform2f(U.pos, px, py);

    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, foto);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform2f(U.img, foto.naturalWidth, foto.naturalHeight);

    canvas.style.zIndex = getComputedStyle(foto).zIndex;
    foto.after(canvas);
    foto.classList.add('en-mosaico');
    foto.parentElement.classList.add('con-mosaico');

    const yo = { canvas, gl, U, dpr: 1, visible: false, armado: null, raton: { x: 0.5, y: 0.5, on: 0, ox: 0.5, oy: 0.5, oon: 0 } };
    const zona = foto.closest('.lp-hero, section') || foto.parentElement;
    zona.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      yo.raton.x = (e.clientX - r.left) / r.width;
      yo.raton.y = (e.clientY - r.top) / r.height;
      yo.raton.on = 1;
    });
    zona.addEventListener('pointerleave', () => { yo.raton.on = 0; });
    const medir = () => {
      yo.dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * yo.dpr));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * yo.dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(U.res, canvas.width, canvas.height);
      dibujar(yo, performance.now());
    };
    new ResizeObserver(medir).observe(canvas);
    new IntersectionObserver(([e]) => { yo.visible = e.isIntersecting; }, { rootMargin: '0px 0px -10% 0px' }).observe(canvas);
    lienzos.push(yo);
    medir();
  }

  const inicio = performance.now();
  function dibujar(yo, ahora) {
    const { gl, U, raton } = yo;
    const quieto = reducir.matches;
    // Empieza a armarse cuando se ve de verdad (después de la cortina de entrada).
    if (yo.armado === null && yo.visible && !document.documentElement.classList.contains('con-intro')) yo.armado = ahora;
    raton.ox += (raton.x - raton.ox) * 0.08;
    raton.oy += (raton.y - raton.oy) * 0.08;
    raton.oon += (raton.on - raton.oon) * 0.06;
    // Se arma de celdas grandes a finas (pasos enteros: se ve como un mosaico que se ordena).
    const k = quieto || yo.armado === null ? (quieto ? 1 : 0) : Math.min(1, (ahora - yo.armado) / ARMAR);
    const suave = 1 - Math.pow(1 - k, 3);
    const lado = Math.round((GRUESO + (FINO - GRUESO) * suave) * yo.dpr);
    gl.uniform1f(U.cell, Math.max(2, lado));
    gl.uniform1f(U.t, quieto ? 0 : (ahora - inicio) / 1000);
    gl.uniform2f(U.mouse, raton.ox, raton.oy);
    gl.uniform1f(U.on, quieto ? 0 : raton.oon);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function bucle(ahora) {
    requestAnimationFrame(bucle);
    if (document.hidden || reducir.matches) return;
    // A 30 cuadros por segundo: el vaivén de las nubes es lento y así gasta la mitad
    if (ahora - (bucle.ultimo || 0) < 33) return;
    bucle.ultimo = ahora;
    for (const yo of lienzos) if (yo.visible) dibujar(yo, ahora);
  }
  reducir.addEventListener('change', () => lienzos.forEach((yo) => dibujar(yo, performance.now())));

  for (const foto of fotos) {
    if (foto.complete && foto.naturalWidth) crear(foto);
    else foto.addEventListener('load', () => crear(foto), { once: true });
  }
  requestAnimationFrame(bucle);
})();
