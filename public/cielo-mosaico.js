/* Cielo de mosaico en WebGL para la portada (adaptado del héroe de Quita).
   Toma la foto del cielo (.lp-cielo-foto) y la dibuja como una grilla nítida de celdas: cada celda es
   una muestra de la foto, con tramado ordenado y una junta fina en las nubes, como un tejido.
   Las nubes se mecen lento, titilan apenas y el mouse las ilumina y las corre un poco.
   Sin WebGL queda la foto tal cual. Con «reducir movimiento», un cuadro quieto. Decorativo. */
(() => {
  const cielo = document.querySelector('.lp-cielo');
  const foto = cielo && cielo.querySelector('.lp-cielo-foto');
  if (!cielo || !foto) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'lp-cielo-mosaico';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: true, alpha: false });
  if (!gl) return;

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
  return (p - (u_res - size) * vec2(0.5, 0.4)) / size;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y);
  vec2 celda = floor(p / u_cell);
  vec2 f = fract(p / u_cell);
  vec2 c = (celda + 0.5) * u_cell;

  // Paralaje: lo de abajo se mueve más que lo de arriba. Vaivén lento + mouse.
  float hondo = clamp(c.y / u_res.y, 0.0, 1.0);
  vec2 m = (u_mouse - 0.5) * u_mouse_on;
  vec2 corre = vec2(sin(u_t * 0.06) * 0.018 * u_res.x + m.x * 0.025 * u_res.x, cos(u_t * 0.045) * 0.006 * u_res.y + m.y * 0.015 * u_res.y) * (0.35 + hondo);
  vec2 uv = clamp(cover(c + corre), vec2(0.001), vec2(0.999));
  vec3 col = texture2D(u_img, uv).rgb;

  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  // Nubes: lo claro y tibio (crema, durazno) frente al celeste.
  float nube = smoothstep(0.0, 0.08, col.r - col.b) * smoothstep(0.62, 0.86, lum);

  // Tramado ordenado por celda, solo en la luz: el cielo queda liso, las nubes en pocos tonos.
  float niveles = mix(34.0, 12.0, nube);
  float lq = floor(lum * niveles + (bayer4(celda) - 0.5) * 0.9 + 0.5) / niveles;
  col *= lq / max(lum, 0.001);

  // Titilar por celda y luz bajo el mouse.
  float tit = hash(celda + floor(u_t * 1.2 + hash(celda) * 3.0));
  col += (tit - 0.5) * 0.03 * nube;
  vec2 dm = (c - u_mouse * u_res) / u_res.y;
  float luz = exp(-dot(dm, dm) * 12.0) * u_mouse_on;
  col += luz * (0.035 + 0.07 * nube);

  // Junta entre celdas en las nubes y líneas de barrido finas en el cielo.
  vec2 g = step(vec2(0.12), f) * step(f, vec2(0.88));
  float dentro = g.x * g.y;
  float fila = step(0.16, f.y);
  vec3 sombra = vec3(0.80, 0.66, 0.58); // durazno tostado, pariente de la terracota
  vec3 cieloC = col * mix(0.962, 1.0, fila);
  vec3 nubes = mix(mix(col, sombra, 0.3), col, dentro);
  gl_FragColor = vec4(mix(cieloC, nubes, smoothstep(0.12, 0.55, nube)), 1.0);
}`;

  const compilar = (tipo, src) => {
    const s = gl.createShader(tipo);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn('cielo-mosaico:', gl.getShaderInfoLog(s)); return null; }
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
  const U = { res: u('u_res'), img: u('u_img_px'), cell: u('u_cell'), t: u('u_t'), mouse: u('u_mouse'), on: u('u_mouse_on') };
  gl.uniform1i(u('u_img'), 0);

  const reducir = matchMedia('(prefers-reduced-motion: reduce)');
  const raton = { x: 0.5, y: 0.5, on: 0, ox: 0.5, oy: 0.5, oon: 0 };
  const inicio = performance.now();
  let listo = false, visible = true;

  function dibujar(ahora) {
    if (!listo) return;
    raton.ox += (raton.x - raton.ox) * 0.08;
    raton.oy += (raton.y - raton.oy) * 0.08;
    raton.oon += (raton.on - raton.oon) * 0.06;
    gl.uniform1f(U.t, reducir.matches ? 0 : (ahora - inicio) / 1000);
    gl.uniform2f(U.mouse, raton.ox, raton.oy);
    gl.uniform1f(U.on, reducir.matches ? 0 : raton.oon);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function medir() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.res, canvas.width, canvas.height);
    gl.uniform1f(U.cell, Math.max(2, Math.round(4 * dpr))); // celda entera en px del equipo: sin moiré
    dibujar(performance.now());
  }

  function bucle(ahora) {
    requestAnimationFrame(bucle);
    if (visible && !document.hidden && !reducir.matches) dibujar(ahora);
  }

  const img = new Image();
  img.decoding = 'async';
  img.src = foto.currentSrc || foto.src;
  img.onload = () => {
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform2f(U.img, img.naturalWidth, img.naturalHeight);
    foto.after(canvas);
    cielo.classList.add('con-mosaico');
    listo = true;
    medir();
    new ResizeObserver(medir).observe(canvas);
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { rootMargin: '80px' }).observe(canvas);
    const hero = cielo.parentElement;
    hero.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      raton.x = (e.clientX - r.left) / r.width;
      raton.y = (e.clientY - r.top) / r.height;
      raton.on = 1;
    });
    hero.addEventListener('pointerleave', () => { raton.on = 0; });
    reducir.addEventListener('change', () => dibujar(performance.now()));
    requestAnimationFrame(bucle);
  };
})();
