/* =========================================================
   SABERES · Interfaz
   Pantallas del prototipo de diseño + voz (hablar / escuchar).
   Necesita dibujos.js (íconos y retratos) y mock.js.
   ========================================================= */
'use strict';

// WhatsApp de SABERES. Mientras sea null, la portada dice «muy pronto por WhatsApp»;
// con un número (solo dígitos, con 56), muestra el número y el enlace https://wa.me/<número>.
const WHATSAPP_NUMERO = null;

// ---------- Estado global (mínimo) ----------
// La sesión es este único objeto. Se guarda en localStorage («saberes-sesion») y se lee una vez al arrancar.
let usuario = null;        // persona mayor con sesión
const CLAVE_SESION = 'saberes-sesion';
let velocidadVoz = 0.9;    // rate de la voz; «más lento» la baja a 0.75
let guiaActual = null;     // guía que se está siguiendo

// ---------- Estado interno ----------
const CANCELADO = { cancelado: true };   // corta un flujo al cambiar de pantalla
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const ERRORES_MIC = ['not-allowed', 'service-not-allowed', 'audio-capture', 'network'];
let micOk = !!SR;
const PARAMS = new URLSearchParams(location.search);
let modoMock = PARAMS.get('mock') === '1' || PARAMS.get('recorrido') === '1';   // el recorrido siempre es simulado
// Menú de demo (tecla D): solo con ?demo=1, para que nadie lo abra por accidente en un centro
const MODO_DEMO = PARAMS.get('demo') === '1';
let generacion = 0;        // sube cada vez que se cancela todo
let turnoHabla = 0;        // sube cada vez que se corta la voz
let reconActual = null;    // reconocimiento de voz en curso
let grabando = false;
let relojGrabacion = null;
let pantallaActual = null; // { id, args }
let historial = [];
let estadoRegistro = { paso: 0, respuestas: {} };
let filtroCategoria = 'todas';
let filtroExperiencia = 'Todas';
const pendientes = new Set();

const CATEGORIAS = {
  cocina:    { nombre: 'Cocina', icono: 'bread', bg: '#F6D9C4', fg: '#8E3717' },
  oficios:   { nombre: 'Oficios', icono: 'wrench', bg: '#E6EEDC', fg: '#3F5A24' },
  huerto:    { nombre: 'Jardín', icono: 'leaf', bg: '#DCE8CC', fg: '#2F451A' },
  hogar:     { nombre: 'Manualidades', icono: 'yarn', bg: '#F8E7B9', fg: '#6B4A0E' },
  digital:   { nombre: 'Tecnología', icono: 'phone', bg: '#E3E8EC', fg: '#2B1D14' },
  historias: { nombre: 'Lecciones de vida', icono: 'quote', bg: '#F1E1D3', fg: '#8E3717' }
};
const ESCALAS = [1, 1.11, 1.22];   // A, A+, A++
const esCelular = () => matchMedia('(max-width: 760px)').matches;

/* =========================================================
   Utilidades
   ========================================================= */
const $ = (sel) => document.querySelector(sel);
const pausa = (ms) => new Promise(r => setTimeout(r, ms));

// Minúsculas, sin tildes ni signos
function normal(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[¿?¡!.,;:"«»()]/g, ' ').replace(/\s+/g, ' ').trim();
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

const listaConY = (a) => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1];
const mayus = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
const primerNombre = (n) => String(n || '').replace(/^(señora|señor|don|doña)\s+/i, '').split(' ')[0];
const aQuien = (n) => /^el /.test(n) ? 'al ' + n.slice(3) : 'a ' + n;     // «a Rosa», «al Equipo SABERES»
const deQuien = (n) => /^el /.test(n) ? 'del ' + n.slice(3) : 'de ' + n;
// Cómo nombrar a quien escribió una guía: «Rosa», «Don Luis», «el Equipo SABERES»
const nombreAutor = (n) => /^equipo\b/i.test(n || '') ? 'el ' + n : /^(don|doña|señora|señor)\s/i.test(n || '') ? n : primerNombre(n);
const visible = (e) => !!e && !e.closest('[hidden]');
const cat = (g) => CATEGORIAS[g.categoria] || { nombre: mayus(g.categoria || 'Guía'), icono: 'book', bg: '#F6EBDA', fg: '#2B1D14' };
const iconoGuia = (g) => g.icono || cat(g).icono;
const textoAprendieron = (n) => `${Number(n) || 0} aprendieron`;
// Nueva: nadie ha aprendido con ella todavía (la de Rosa en la demo parte en 0)
const esNueva = (g) => !!g.nueva || !Number(g.aprendieron);

// Cuando el botón que la persona tocó desaparece (se cambian los botones de respuesta), el foco
// quedaba en <body>: con teclado o lector de pantalla había que volver a recorrer toda la página.
function focoPerdido() {
  const a = document.activeElement;
  return !a || a === document.body || !a.isConnected || !visible(a);
}
function cuidarFoco(destino) {
  if (destino && focoPerdido()) destino.focus({ preventScroll: true });
}
const tituloVisible = () => document.querySelector('.pantalla:not([hidden]) h1[tabindex="-1"]');

// Avisa a los lectores de pantalla sin mover el foco
function anunciar(texto) {
  const r = $('#anuncios');
  if (!r) return;
  r.textContent = '';
  setTimeout(() => { r.textContent = texto; }, 60);
}

function leerLocal(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function guardarLocal(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } }

// Identificador estable para guardar y recuperar los certificados. Las personas
// con cuenta los conservan por usuario; en la vista pública quedan en este navegador.
function claveCertificados() {
  if (usuario?.id) return `usuario:${usuario.id}`;
  const llave = 'saberes-certificados-clave';
  let valor = leerLocal(llave);
  if (!valor) {
    const aleatorio = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    valor = `navegador:${aleatorio}`;
    guardarLocal(llave, valor);
  }
  return valor;
}

function nombreCuentaAprendiz() {
  return String(usuario?.nombre || leerLocal('saberes-joven') || '').trim();
}

function guardarCuentaAprendiz(nombre) {
  if (!usuario && nombre) guardarLocal('saberes-joven', nombre.trim());
}

function datosParaCompletar(guia, aprendiz, extra = {}) {
  return Object.assign({
    guiaId: guia.id,
    aprendiz: usuario?.nombre || aprendiz || 'Participante',
    usuarioId: usuario?.id || null,
    propietarioClave: claveCertificados()
  }, extra);
}

// Promesa que se rechaza con CANCELADO si se llama a cancelarTodo()
function cancelable(fn) {
  return new Promise((res, rej) => {
    const cancelar = () => rej(CANCELADO);
    pendientes.add(cancelar);
    fn(v => { pendientes.delete(cancelar); res(v); }, e => { pendientes.delete(cancelar); rej(e); });
  });
}

// Corta el flujo si la persona ya se fue a otra pantalla
function vigente(g) {
  if (g !== generacion) throw CANCELADO;
}

// ¿La frase contiene la palabra? (palabras cortas: exactas; largas: como prefijo)
function coincide(n, p) {
  p = normal(p);
  return p.length <= 3 ? new RegExp(`(^|\\s)${p}(\\s|$)`).test(n) : new RegExp(`(^|\\s)${p}`).test(n);
}

// Retrato ilustrado si lo hay; si no, iniciales
function avatar(persona, s = 64) {
  const who = persona && persona.who;
  if (who && PERSONAS[who]) return retrato(who, s);
  if (/^equipo saberes/i.test((persona && (persona.nombre || persona.autor)) || '')) return `<span class="iniciales" aria-hidden="true" style="width:${s}px;height:${s}px">${logo(Math.round(s * 0.62))}</span>`;
  const p = String((persona && (persona.nombre || persona.autor)) || '?').replace(/^(señora|señor|don|doña|equipo)\s+/i, '').split(' ');
  const ini = ((p[0] || '?')[0] + ((p[1] || '')[0] || '')).toUpperCase();
  return `<span class="iniciales" aria-hidden="true" style="width:${s}px;height:${s}px;font-size:${Math.round(s * 0.38)}px">${esc(ini)}</span>`;
}

/* =========================================================
   Subtítulos y estado (Hablando / Escuchando… / Pensando…)
   ========================================================= */
const ESTADOS = {
  hablando: 'SABERES está leyendo en voz alta',
  escuchando: 'SABERES le escucha · hable con calma, sin apuro',
  pensando: 'Un momento, SABERES está pensando…',
  reposo: 'SABERES le dijo'
};
let ultimoTexto = '';   // lo último que dijo SABERES: siempre se puede leer y volver a escuchar
let lecturaCerrada = false;
const TEXTO_DESPERTANDO = 'El servidor está despertando, un momento…';
let despertando = false;   // «Pensando…» lleva más de 5 s   // la persona cerró la barra: vuelve a aparecer cuando SABERES hable de nuevo

// La barra de abajo siempre muestra lo último que dijo SABERES y en qué está
function setEstado(tipo, texto) {
  const barra = $('#subtitulos');
  const sp = $('#estado');
  if (tipo === 'hablando' && texto) { ultimoTexto = texto; lecturaCerrada = false; }
  const estado = tipo || 'reposo';
  if (!tipo) {
    document.querySelectorAll('[data-escuchar-pagina]').forEach(b => { b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); });
    $('#btn-escuchar-joven').classList.remove('on');
    $('#btn-escuchar-joven').setAttribute('aria-pressed', 'false');
  }
  // Si la pantalla ya tiene su barra de micrófono, la de voz solo aparece mientras SABERES habla:
  // así no se apilan dos barras abajo diciendo lo mismo
  const conBarraVoz = estado !== 'hablando' && [...document.querySelectorAll('.pantalla:not([hidden]) :is(.barra-voz, .barra-acciones, .voz--grabar)')].some(visible);
  // En reposo, si lo que SABERES dijo ya está escrito en la pantalla (globo, título o en cualquier parte), no se repite abajo:
  // la barra aparece mientras habla, escucha o piensa, o cuando el mensaje no se ve en otro lado
  const repetido = estado === 'reposo' && (yaEnPantalla(ultimoTexto) || yaSeVe(ultimoTexto));
  barra.hidden = lecturaCerrada || conBarraVoz || repetido || (!ultimoTexto && estado === 'reposo');
  barra.dataset.estado = estado;
  sp.className = 'speaker ' + (estado === 'hablando' || estado === 'reposo' ? '' : estado);
  sp.innerHTML = estado === 'hablando' ? '<span class="eq"><i></i><i></i><i></i></span>'
    : estado === 'escuchando' ? icono('mic', 30) : estado === 'pensando' ? iconoMicrofono('processing', 30) : icono('speaker', 30);
  $('#lectura-titulo').textContent = ESTADOS[estado];
  $('#subtitulo').textContent = estado === 'pensando' && despertando ? TEXTO_DESPERTANDO : ultimoTexto;
  $('#btn-detener').hidden = estado !== 'hablando';
  $('#btn-otra-vez').hidden = estado === 'hablando' || !ultimoTexto;
  // Las barras fijas de abajo suben para no quedar tapadas
  ponerAltoLectura();
}

// La píldora flota 12 px sobre el borde: la página deja ese espacio más su alto
function ponerAltoLectura() {
  const barra = $('#subtitulos');
  document.documentElement.style.setProperty('--alto-lectura', (barra.hidden ? 0 : barra.offsetHeight + 20) + 'px');
}

function yaSeVe(texto) {
  const t = normal(texto);
  const sec = document.querySelector('.pantalla:not([hidden])');
  return !!t && !!sec && normal(sec.innerText).includes(t);
}

// ¿Lo que dijo SABERES ya se lee en un globo «SABERES le dice/pregunta» visible?
function yaEnPantalla(texto) {
  const dicho = normal(texto);
  // Un título grande que ya dice lo mismo («Carmen, nunca es tarde para…»)
  if ([...document.querySelectorAll('.pantalla:not([hidden]) h1')].filter(visible).some(h => {
    const escrito = normal(h.textContent);
    return escrito.length > 20 && dicho.startsWith(escrito);
  })) return true;
  return [...document.querySelectorAll('.pantalla:not([hidden]) :is(.dice .bubble, p.dice, [data-dicho])')].filter(visible).some(b => {
    const escrito = normal(b.matches('p') ? b.textContent : [...b.querySelectorAll('h1, p:not(.bubble-titulo)')].map(e => e.textContent).join(' '));
    return escrito.length > 10 && dicho.includes(escrito);
  }) || [...document.querySelectorAll('.pantalla:not([hidden]) .zona-voz [data-campo]')].filter(visible).some(c => {
    // «Escuché: Vicente Rodríguez. ¿Está bien?» con «Vicente Rodríguez» ya escrito en el campo
    const escrito = normal(c.value);
    return escrito.length > 1 && dicho.includes(escrito) && dicho.length - escrito.length < 30;
  });
}

// Si la barra cambia de alto (letra más grande, texto largo, pantalla girada), la página se acomoda
function seguirAltoLectura() {
  const barra = $('#subtitulos');
  new ResizeObserver(ponerAltoLectura).observe(barra);
}

function mostrarSubtitulo(texto) {
  ultimoTexto = texto;
  $('#subtitulo').textContent = texto;
}

// Muestra «Pensando…» mientras espera una respuesta
// A los 5 segundos se avisa que el servidor está despertando (Render se duerme si nadie lo usa)
async function pensar(promesa) {
  setEstado('pensando', 'Un momento, por favor…');
  const reloj = setTimeout(() => {
    despertando = true;
    setEstado('pensando');
    document.querySelectorAll('.voz[data-estado="pensando"] [data-mic-etiqueta]').forEach(l => { l.textContent = TEXTO_DESPERTANDO; });
  }, 5000);
  try { return await promesa; } finally { clearTimeout(reloj); despertando = false; setEstado(null); }
}

/* =========================================================
   Voz: hablar
   ========================================================= */
let vozElegida = null;

function elegirVoz() {
  const voces = speechSynthesis.getVoices();
  vozElegida = voces.find(v => v.lang === 'es-CL')
    || voces.find(v => /^es[-_](419|US|MX|AR|CO)/i.test(v.lang))
    || voces.find(v => /^es/i.test(v.lang))
    || null;
}
if ('speechSynthesis' in window) {
  elegirVoz();
  speechSynthesis.onvoiceschanged = elegirVoz;
}

// Chrome corta frases largas: se lee por trozos
function trozos(texto) {
  const salida = [];
  for (const p of texto.split(/(?<=[.!?…:])\s+/)) {
    if (salida.length && (salida[salida.length - 1] + ' ' + p).length < 160) salida[salida.length - 1] += ' ' + p;
    else salida.push(p);
  }
  return salida.filter(Boolean);
}

// Voz del navegador (respaldo)
function decirNavegador(trozo) {
  return new Promise(res => {
    const u = new SpeechSynthesisUtterance(trozo);
    u.lang = 'es-CL';
    if (vozElegida) u.voice = vozElegida;
    u.rate = velocidadVoz;
    let listo = false;
    const fin = () => { if (!listo) { listo = true; clearTimeout(vigia); res(); } };
    // Respaldo por si Chrome no avisa que terminó (no es un límite para la persona)
    const vigia = setTimeout(fin, 3000 + trozo.length * 110 / velocidadVoz);
    u.onend = fin;
    u.onerror = fin;
    speechSynthesis.resume();
    speechSynthesis.speak(u);
  });
}

/* Voz: por defecto la de SABERES (ElevenLabs, vía /api/voz). Si el backend no la tiene
   o falla dos veces seguidas, se usa la del navegador. Con ?voz=navegador se fuerza la del navegador. */
let vozIA = PARAMS.get('voz') !== 'navegador';
let fallasVozIA = 0;
let audioActual = null;    // { audio, fin }
const cacheVoz = new Map(); // texto -> Promise<url del MP3>

function audioIA(trozo) {
  const clave = trozo;
  if (!cacheVoz.has(clave)) {
    const pedido = fetch('/api/voz', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texto: trozo }),
      signal: AbortSignal.timeout(9000)
    }).then(async r => {
      if (!r.ok || !(r.headers.get('Content-Type') || '').startsWith('audio/')) throw new Error('voz ' + r.status);
      return URL.createObjectURL(await r.blob());
    });
    pedido.catch(() => cacheVoz.delete(clave));
    cacheVoz.set(clave, pedido);
  }
  return cacheVoz.get(clave);
}

const usarVozIA = () => vozIA && !modoMock;

function reproducir(url, trozo) {
  return new Promise((res, rej) => {
    const audio = new Audio(url);
    audio.playbackRate = velocidadVoz / 0.9;   // 0.9 = ritmo normal de la voz; «más lento» la baja
    let listo = false;
    const fin = () => { if (!listo) { listo = true; clearTimeout(vigia); if (audioActual?.audio === audio) audioActual = null; res(); } };
    const vigia = setTimeout(fin, 4000 + trozo.length * 120 / velocidadVoz);
    audioActual = { audio, fin };
    audio.onended = fin;
    audio.onerror = fin;
    // Sin un toque previo el navegador puede bloquear el audio: se avisa para usar el respaldo
    audio.play().catch(e => { listo = true; clearTimeout(vigia); audioActual = null; rej(e); });
  });
}

async function decir(trozo, turno) {
  if (usarVozIA()) {
    try {
      const url = await audioIA(trozo);
      if (turno !== turnoHabla) return;
      fallasVozIA = 0;
      return await reproducir(url, trozo);
    } catch (e) {
      if (turno !== turnoHabla) return;
      // Dos fallas seguidas: se queda con la voz del navegador en esta sesión
      if (e?.name !== 'NotAllowedError' && ++fallasVozIA >= 2) {
        vozIA = false;
        console.warn('[SABERES] La voz del backend (/api/voz) no respondió; uso la del navegador.', e?.message);
      }
    }
  }
  if ('speechSynthesis' in window) return decirNavegador(trozo);
  return pausa(400 + trozo.length * 40);
}

function callar() {
  turnoHabla++;
  if (audioActual) { audioActual.audio.pause(); audioActual.fin(); }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}

// Nada se activa solo: por defecto SABERES no habla ni escucha hasta que la persona
// toca «Escuchar» o el micrófono. Con ?voz=auto vuelve el modo automático (demo).
const VOZ_AUTO = new URLSearchParams(location.search).get('voz') === 'auto';

// Lee en voz alta y SIEMPRE muestra el subtítulo.
// Sin VOZ_AUTO solo muestra el texto (con «Escuchar» en la barra); forzar = lo pidió la persona.
function hablar(texto, { forzar = false } = {}) {
  texto = String(texto ?? '').replace(/\s+/g, ' ').trim();
  if (!texto) return Promise.resolve();
  if (!VOZ_AUTO && !forzar) {
    ultimoTexto = texto;
    lecturaCerrada = false;
    setEstado(null);
    return Promise.resolve();
  }
  setEstado('hablando', texto);
  if (!('speechSynthesis' in window) && !usarVozIA()) return pausa(400 + texto.length * 40).then(() => setEstado(null));
  callar();
  const turno = turnoHabla;
  return cancelable(async (resolver) => {
    await pausa(80);
    const partes = trozos(texto);
    for (let i = 0; i < partes.length; i++) {
      if (turno !== turnoHabla) return resolver();
      // Pide el audio del trozo siguiente mientras suena este (sin silencios)
      if (usarVozIA() && partes[i + 1]) audioIA(partes[i + 1]).catch(() => {});
      await decir(partes[i], turno);
    }
    if (turno === turnoHabla) setEstado(null);
    resolver();
  });
}

/* =========================================================
   Voz: escuchar
   ========================================================= */
function detenerEscucha() {
  if (!reconActual) return;
  try { reconActual.abort(); } catch (e) { /* ya estaba detenido */ }
  reconActual = null;
  setEstado(null);
}

// El micrófono solo escucha después de que la persona lo toca (o la barra espaciadora).
// Si nadie lo ha tocado, la escucha espera ese toque en vez de prenderse sola.
let ultimoToqueMic = 0;
let esperandoToqueMic = null;
document.addEventListener('click', (e) => {
  if (!e.target.closest || !e.target.closest('.mic, [data-hablar]')) return;
  ultimoToqueMic = Date.now();
  if (esperandoToqueMic) { const seguir = esperandoToqueMic; esperandoToqueMic = null; seguir(); }
}, true);
// Cuando una escucha termina (se respondió con un botón o escribiendo), su espera de toque
// se suelta: si no, se quedaba con el siguiente toque del micrófono y había que tocar dos veces
function soltarEsperaMic() { esperandoToqueMic = null; }

function esperarToqueMic() {
  if (VOZ_AUTO || Date.now() - ultimoToqueMic < 1500) { ultimoToqueMic = 0; return Promise.resolve(); }
  return new Promise((res) => { esperandoToqueMic = () => { ultimoToqueMic = 0; res(); }; });
}

// Reconoce una frase (o un relato largo con continuo = true)
function escuchar(opciones = {}) {
  if (!micOk) return Promise.reject(new Error('sin-microfono'));
  return esperarToqueMic().then(() => escucharAhora(opciones));
}

function escucharAhora({ onParcial = null, continuo = false } = {}) {
  if (!micOk) return Promise.reject(new Error('sin-microfono'));
  callar();
  detenerEscucha();
  return new Promise((res, rej) => {
    const r = new SR();
    reconActual = r;
    r.lang = 'es-CL';
    r.interimResults = !!onParcial;
    r.continuous = continuo;
    r.maxAlternatives = 1;
    let final = '', parcial = '', fallo = null;
    r.onresult = (e) => {
      parcial = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) final += (final ? ' ' : '') + t.trim();
        else parcial += t;
      }
      if (onParcial) onParcial((final + ' ' + parcial).trim());
    };
    r.onerror = (e) => {
      fallo = e.error;
      if (ERRORES_MIC.includes(e.error)) micOk = false;
    };
    r.onend = () => {
      if (reconActual === r) { reconActual = null; setEstado(null); }
      const t = (final + ' ' + parcial).trim();
      t ? res(t) : rej(new Error(fallo || 'sin-voz'));
    };
    setEstado('escuchando', continuo ? 'La escucho. Cuando termine, toque el micrófono.' : 'Hable con calma, sin apuro.');
    try { r.start(); } catch (e) { reconActual = null; setEstado(null); rej(e); }
  });
}

/* =========================================================
   Zona de voz: micrófono grande + un solo campo. Lo que la persona dice se escribe en ese
   mismo campo: ahí lo ve, lo corrige o lo escribe desde cero (no hay dos cuadros)
   ========================================================= */
const MIC_ARIA = {
  idle: 'Hablar. Toque el micrófono o presione la barra espaciadora',
  listening: 'Escuchando. Hable con calma',
  processing: 'Un momento, estoy entendiendo lo que dijo',
  done: 'Listo. Toque para hablar de nuevo',
  rec: 'Grabando. Toque para pausar'
};

// La zona de voz es una sola píldora: micrófono a la izquierda, lo que oyó (o lo que escribe) al centro
// y «Listo» a la derecha. Su estado (reposo, escuchando, pensando) cambia color y texto, no solo la animación.
const MIC_SVG = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"></rect><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"></path></svg>';
const MIC_INTERIOR = `${MIC_SVG}<span class="voz-stop"></span><span class="voz-pausa"><i></i><i></i></span><span class="voz-puntos"><i></i><i></i><i></i></span>`;
const VOZ_NIVEL = '<span class="voz-nivel" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>';
const VOZ_REPOSO = 'Hable o escriba';
function construirZona(contenedor, i) {
  const multilinea = contenedor.hasAttribute('data-multilinea');
  const id = 'campo-zona-' + i;
  // En el celular el campo es angosto: el ejemplo largo quedaba cortado
  const ejemplo = (!esCelular() && contenedor.dataset.ejemplo) || 'Escriba aquí';
  contenedor.classList.add('zona-voz', 'voz');
  contenedor.classList.toggle('voz-larga', multilinea);
  contenedor.dataset.estado = 'reposo';
  contenedor.innerHTML = `
    <form class="voz-pill" data-escribir>
      <button type="button" class="voz-mic mic idle" data-mic aria-label="${MIC_ARIA.idle}">${MIC_INTERIOR}</button>
      <div class="voz-centro">
        <p class="voz-estado" aria-live="polite"><span data-mic-etiqueta>${VOZ_REPOSO}</span>${VOZ_NIVEL}</p>
        <label for="${id}" class="sr-only" data-escribir-etiqueta>O escriba su respuesta</label>
        ${multilinea ? `<textarea id="${id}" class="voz-campo" rows="3" data-campo placeholder="${esc(ejemplo)}"></textarea>` : `<input id="${id}" class="voz-campo" type="text" autocomplete="off" data-campo placeholder="${esc(ejemplo)}">`}
      </div>
      <button type="submit" class="btn btn-p voz-listo"><span data-enviar>Listo</span></button>
    </form>
    <div class="controles" data-controles></div>`;
}

function zonaActiva() {
  return [...document.querySelectorAll('.pantalla:not([hidden]) .zona-voz')].find(visible) || null;
}

// El micrófono guarda su estado en la clase (idle, listening, processing, done, rec) y la zona
// lo muestra con data-estado: reposo, escuchando o pensando
const ESTADO_VOZ = { idle: 'reposo', done: 'reposo', listening: 'escuchando', rec: 'escuchando', processing: 'pensando' };
function micEstado(boton, estado, etiqueta) {
  boton.classList.remove('idle', 'listening', 'processing', 'done', 'rec');
  boton.classList.add(estado);
  boton.setAttribute('aria-label', MIC_ARIA[estado] || MIC_ARIA.idle);
  const z = boton.closest('.voz');
  if (z) z.dataset.estado = ESTADO_VOZ[estado] || 'reposo';
  const linea = z && z.querySelector('[data-mic-etiqueta]');
  if (linea && etiqueta) linea.textContent = etiqueta;
}

// Lo que se va oyendo se escribe en el campo de la zona (role=status en la etiqueta lo anuncia)
function oirEnCampo(z, etiqueta, texto) {
  z.querySelector('[data-escribir-etiqueta]').textContent = etiqueta;
  z.querySelector('[data-campo]').value = texto;
}

// Deja la zona de voz como nueva: micrófono en reposo y campo vacío.
// Se usa al pasar a otra pregunta, para que no quede a la vista la respuesta anterior.
function limpiarZona(z) {
  if (!z) return;
  detenerEscucha();
  const mic = z.querySelector('[data-mic]');
  if (mic) micEstado(mic, 'idle', micOk ? VOZ_REPOSO : 'Sin micrófono: escriba aquí');
  const campo = z.querySelector('[data-campo]');
  if (campo) campo.value = '';
  const controles = z.querySelector('[data-controles]');
  if (controles) controles.innerHTML = '';
}

// Pide una respuesta por voz o escrita (las dos opciones a la vista). Resuelve { texto, escrito }
function pedirRespuesta({ etiqueta = 'O escriba su respuesta', boton = 'Enviar', continuo = false } = {}) {
  const z = zonaActiva();
  const g = generacion;
  return cancelable((resolver) => {
    let hecho = false, intento = 0, reintentos = 0, detenido = false;
    const mic = z.querySelector('[data-mic]');
    const form = z.querySelector('[data-escribir]');
    const campo = form.querySelector('[data-campo]');
    z.querySelector('[data-escribir-etiqueta]').textContent = etiqueta;
    z.querySelector('[data-enviar]').textContent = boton;
    form.querySelector('button[type="submit"]').hidden = false;
    z.querySelector('[data-controles]').innerHTML = '';
    campo.value = '';
    micEstado(mic, 'idle', micOk ? VOZ_REPOSO : 'Sin micrófono: escriba aquí');
    z.classList.toggle('sin-mic', !micOk);

    const fin = (texto, escrito) => {
      if (hecho) return;
      hecho = true;
      intento++;
      soltarEsperaMic(); detenerEscucha();
      mic.onclick = form.onsubmit = campo.onfocus = campo.oninput = null;
      resolver({ texto, escrito });
    };
    // Si la persona empieza a escribir, el micrófono se pausa
    const pausarVoz = () => {
      if (!mic.classList.contains('listening')) return;
      intento++;
      detenerEscucha();
      // Lo que alcanzó a oír queda en el campo para que lo corrija
      z.querySelector('[data-escribir-etiqueta]').textContent = etiqueta;
      micEstado(mic, 'idle', `Escriba y toque «${boton}»`);
    };
    const oir = async () => {
      if (hecho || g !== generacion || !micOk) return;
      const yo = ++intento;
      micEstado(mic, 'listening', continuo ? 'Le escucho · toque al terminar' : 'Le escucho…');
      oirEnCampo(z, 'Lo que diga aparece aquí:', '');
      try {
        const t = await escuchar({ continuo, onParcial: p => { if (yo === intento) oirEnCampo(z, 'Lo que diga aparece aquí:', p); } });
        if (hecho || yo !== intento || g !== generacion) return;
        micEstado(mic, 'processing', 'Pensando…');
        oirEnCampo(z, 'Usted dijo:', t);
        await pausa(350);
        if (hecho || yo !== intento) return;
        micEstado(mic, 'done', 'Listo');
        fin(t, false);
      } catch (e) {
        if (hecho || yo !== intento || g !== generacion) return;
        oirEnCampo(z, etiqueta, '');
        // La persona lo detuvo antes de decir algo: queda en reposo, sin volver a escuchar sola
        if (detenido) { detenido = false; micEstado(mic, 'idle', VOZ_REPOSO); return; }
        if (!micOk) { micEstado(mic, 'idle', 'Sin micrófono: escriba aquí'); z.classList.add('sin-mic'); campo.focus(); return; }
        if (reintentos++ < 1) return oir();
        micEstado(mic, 'idle', 'No le escuché bien · otra vez');
      }
    };

    mic.onclick = () => {
      if (mic.classList.contains('listening')) {
        // Tocarlo de nuevo lo detiene: si alcanzó a oír algo, eso queda como respuesta
        detenido = true;
        if (reconActual) reconActual.stop();
        else { intento++; soltarEsperaMic(); oirEnCampo(z, etiqueta, ''); micEstado(mic, 'idle', VOZ_REPOSO); detenido = false; }
        return;
      }
      detenido = false;
      reintentos = 0;
      oir();
    };
    campo.onfocus = pausarVoz;
    campo.oninput = pausarVoz;
    form.onsubmit = (e) => {
      e.preventDefault();
      const v = campo.value.trim();
      if (v) fin(v, true); else campo.focus();
    };
    cuidarFoco(tituloVisible());
    // Medio segundo antes de escuchar: así no se cuela un «sí» de la pregunta anterior
    if (micOk && VOZ_AUTO) pausa(500).then(oir);
  });
}

// Si la voz falla, aparece un campo de texto grande
async function escucharConRespaldo(opciones) {
  const r = await pedirRespuesta(opciones);
  return r.texto;
}

/* =========================================================
   Controles: botones de respuesta (también por voz)
   ========================================================= */
function controlesActivos() {
  const z = zonaActiva();
  if (z) return z.querySelector('[data-controles]');
  return [...document.querySelectorAll('.pantalla:not([hidden]) [data-controles]')].find(visible) || null;
}

function limpiarControles() {
  document.querySelectorAll('[data-controles]').forEach(c => { c.innerHTML = ''; });
}

function boton(texto, clase, accion, nombreIcono, despues = false) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn ' + (clase || '');
  const ico = nombreIcono ? icono(nombreIcono, 28) : '';
  b.innerHTML = despues ? `<span>${esc(texto)}</span>${ico}` : `${ico}<span>${esc(texto)}</span>`;
  if (accion) b.addEventListener('click', accion);
  return b;
}

// Deja los botones a la vista. El micrófono solo aparenta escuchar si de verdad escucha
// (con ?voz=auto); si no, queda en reposo y dice que hay que tocarlo.
function mostrarControles(caja) {
  const z = caja.closest('.zona-voz');
  if (z) {
    const mic = z.querySelector('[data-mic]');
    const escucha = micOk && VOZ_AUTO;
    if (mic.classList.contains('idle') || !escucha) {
      micEstado(mic, escucha ? 'listening' : 'idle',
        escucha ? 'Le escucho · o toque un botón' : micOk ? 'Toque el micrófono o un botón' : 'Toque un botón');
    }
  }
  const suave = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  caja.scrollIntoView({ block: 'nearest', behavior: suave ? 'smooth' : 'auto' });
}

function ponerControles(...nodos) {
  const c = controlesActivos();
  if (!c) return null;
  c.innerHTML = '';
  nodos.forEach(n => c.append(n));
  return c;
}

// Campo chico para responder escribiendo junto a los botones
let numCampo = 0;
function formularioRespuesta(etiqueta, textoBoton, alEnviar, alEscribir) {
  const id = 'resp-' + (++numCampo);
  const f = el(`<form class="escribir-chico voz-pill"><div class="voz-centro"><label class="voz-estado" for="${id}">${esc(etiqueta)}</label><input id="${id}" class="voz-campo" type="text" autocomplete="off" placeholder="Escriba aquí"></div><button type="submit" class="btn btn-s voz-listo">${esc(textoBoton)}</button></form>`);
  const campo = f.querySelector('input');
  campo.addEventListener('focus', alEscribir);
  campo.addEventListener('input', alEscribir);
  f.addEventListener('submit', (e) => { e.preventDefault(); const v = campo.value.trim(); if (v) alEnviar(v, campo); else campo.focus(); });
  return f;
}

// Muestra opciones y espera un toque, una palabra dicha o escrita. Resuelve el valor elegido
// prellenar: el campo de la zona muestra ese texto para corregirlo; Enter (o «Sí») lo confirma
// Con botones, la casilla «O escriba su respuesta» no aporta (y confunde): por defecto no se muestra.
// sinCampo: false la muestra (se puede responder escribiendo «sí», «no»…)
// aviso: un error que queda escrito sobre los botones (no solo dicho en voz alta)
function elegir(opciones, { clasificar = null, prellenar = null, sinCampo = true, aviso = '' } = {}) {
  const g = generacion;
  return cancelable((resolver) => {
    let hecho = false, escribiendo = false;
    const caja = controlesActivos();
    const fin = (v) => {
      if (hecho) return;
      hecho = true;
      soltarEsperaMic(); detenerEscucha();
      if (caja) caja.innerHTML = '';
      if (zona) {
        const f = zona.querySelector('[data-escribir]');
        f.onsubmit = null;
        f.querySelector('[data-campo]').onfocus = f.querySelector('[data-campo]').oninput = null;
        f.querySelector('button[type="submit"]').hidden = false;
      }
      resolver(v);
    };
    // Interpreta lo dicho o escrito
    const interpretar = (t) => {
      const n = normal(t);
      const o = opciones.find(op => [...(op.voz || []), op.texto].some(p => coincide(n, p)));
      return o ? o.valor : (clasificar ? clasificar(t) : null);
    };
    const alEscribir = () => { escribiendo = true; detenerEscucha(); };
    const alEnviar = (t, campo) => {
      const v = interpretar(t);
      if (v !== null && v !== undefined) return fin(v);
      campo.value = '';
      campo.placeholder = 'No le entendí. Toque un botón o escriba, por ejemplo, «sí» o «no».';
    };
    const zona = caja && caja.closest('.zona-voz');
    if (caja) {
      caja.innerHTML = '';
      if (aviso) caja.append(el(`<div class="aviso-error" role="alert"><p>${esc(aviso)}</p></div>`));
      opciones.forEach(o => caja.append(boton(o.texto, o.clase, () => fin(o.valor), o.icono, o.despues)));
      if (zona) {
        // En las pantallas con micrófono, el campo de la zona sirve para responder
        const f = zona.querySelector('[data-escribir]');
        const campo = f.querySelector('[data-campo]');
        campo.onfocus = campo.oninput = alEscribir;
        if (prellenar !== null) {
          // Un solo campo: lo escuchado queda ahí para corregirlo; los botones de abajo lo confirman
          campo.value = prellenar;
          zona.querySelector('[data-escribir-etiqueta]').textContent = 'Usted dijo (si algo está mal, corríjalo aquí):';
          f.querySelector('button[type="submit"]').hidden = true;
          f.onsubmit = (e) => { e.preventDefault(); if (campo.value.trim()) fin(opciones[0].valor); };
        } else {
          campo.value = '';
          zona.querySelector('[data-escribir-etiqueta]').textContent = 'O escriba su respuesta';
          f.onsubmit = (e) => { e.preventDefault(); const v = campo.value.trim(); if (v) alEnviar(v, campo); };
        }
      } else if (!sinCampo) {
        caja.append(formularioRespuesta('O escriba su respuesta', 'Enviar', alEnviar, alEscribir));
      }
      mostrarControles(caja);
      cuidarFoco(caja.querySelector('button'));
    }
    (async () => {
      while (!hecho && g === generacion && micOk) {
        if (escribiendo) { await pausa(400); continue; }
        try {
          const t = await escuchar();
          if (hecho || g !== generacion) return;
          const v = interpretar(t);
          if (v !== null && v !== undefined) fin(v);
        } catch (e) { await pausa(300); }
      }
    })();
  });
}

/* ---------- Confirmar: voz («sí», «bueno», «ya», «dale», «claro») o botones ---------- */
function clasificarSiNo(t) {
  const n = normal(t);
  if (/^(no|nop|tampoco|para nada)\b/.test(n) || /\b(repet|repit|corregir|corrige|cambiar|otra vez|esta mal)/.test(n)) return false;
  if (/\b(si|bueno|ya|dale|claro|correcto|esta bien|ok|okey|perfecto|exacto|de acuerdo|obvio|por supuesto)\b/.test(n)) return true;
  return null;
}

function confirmar({ si = 'Sí', no = 'No', iconoSi = 'check', iconoNo = 'repeat', vozSi = [], vozNo = [], prellenar = null, aviso = '' } = {}) {
  return elegir([
    { texto: si, clase: 'btn-p', icono: iconoSi, valor: true, voz: vozSi },
    { texto: no, clase: 'btn-s', icono: iconoNo, valor: false, voz: vozNo }
  ], { clasificar: clasificarSiNo, prellenar, aviso });
}

/* ---------- Esperar una orden: Listo, Repita, Más lento, No entendí ---------- */
const ORDENES = [
  { tipo: 'listo', texto: 'Listo, siguiente', clase: 'btn-p principal', icono: 'check' },
  { tipo: 'repetir', texto: 'Repita', clase: 'btn-s btn-md', icono: 'repeat' },
  { tipo: 'lento', texto: 'Más lento', clase: 'btn-s btn-md', icono: 'slow' },
  { tipo: 'duda', texto: 'No entendí', clase: 'btn-s btn-md', icono: 'help' }
];

function clasificarOrden(t) {
  const n = normal(t);
  if (/\b(esperame|espere|espera|un momento|un rato|todavia no|aun no|no estoy list)/.test(n)) return 'esperar';
  if (/\b(lento|lenta|despacio|despacito)\b/.test(n)) return 'lento';
  if (/\b(repet|repit|otra vez|de nuevo)/.test(n)) return 'repetir';
  if (/\bno (entendi|entiendo|comprendo|cache|capte)\b/.test(n)) return 'duda';
  if (/^(ya|listo|lista|siguiente|sigue|sigamos|avanza|avancemos|continua|continuemos|hecho|ok|okey|termine|vamos|perfecto)\b/.test(n)
    || /\b(listo|lista|siguiente)\b/.test(n)) return 'listo';
  return 'duda';
}

// Carrera entre la voz, los botones y lo escrito. Resuelve { tipo, texto }
function esperarOrden() {
  const g = generacion;
  return cancelable((resolver) => {
    let hecho = false, escribiendo = false;
    const caja = controlesActivos();
    const fin = (orden) => {
      if (hecho) return;
      hecho = true;
      soltarEsperaMic(); detenerEscucha();
      caja.innerHTML = '';
      resolver(orden);
    };
    caja.innerHTML = '';
    ORDENES.forEach(o => caja.append(boton(o.texto, o.clase, () => fin({ tipo: o.tipo, texto: o.tipo === 'duda' ? 'No entendí' : '' }), o.icono)));
    // Siempre se puede escribir: «listo», «repita» o una duda
    caja.append(formularioRespuesta('Diga «listo» o escriba su duda', 'Enviar',
      (t) => fin({ tipo: clasificarOrden(t), texto: t }),
      () => { escribiendo = true; detenerEscucha(); }));
    mostrarControles(caja);
    cuidarFoco(caja.querySelector('button'));

    (async () => {
      while (!hecho && g === generacion && micOk) {
        if (escribiendo) { await pausa(400); continue; }
        try {
          const t = await escuchar();
          if (!hecho && g === generacion) fin({ tipo: clasificarOrden(t), texto: t });
        } catch (e) { await pausa(300); }
      }
    })();
  });
}

/* =========================================================
   Grabar hasta que toque «Terminé» (pantalla Enseñar)
   ========================================================= */
function grabarHastaQueToque() {
  const g = generacion;
  const btnT = $('#btn-terminar'), btnP = $('#btn-pausa'), caja = $('#transcripcion'), mic = $('#e1-mic');
  let segundos = 0, base = '', final = '', pausado = true;
  const dos = (n) => (n < 10 ? '0' : '') + n;

  return cancelable((resolver) => {
    const pintarTiempo = () => { $('#e1-tiempo').textContent = dos(Math.floor(segundos / 60)) + ':' + dos(segundos % 60); };
    const pintar = (parcial = '') => {
      caja.value = (base + ' ' + final + ' ' + parcial).replace(/\s+/g, ' ').trim();
      caja.scrollTop = caja.scrollHeight;
      btnT.disabled = !caja.value.trim();
    };
    const pintarEstado = () => {
      micEstado(mic, pausado ? 'idle' : 'rec');
      $('#e1-estado').textContent = pausado ? (segundos ? 'En pausa · toque para seguir' : 'Listo para grabar') : 'Grabando · le escucho';
      btnP.hidden = !micOk;
      btnP.innerHTML = pausado
        ? `${icono('mic', 26)}<span>${segundos ? 'Seguir grabando' : 'Empezar a grabar'}</span>`
        : `${icono('pause', 26)}<span>Pausar</span>`;
    };
    const iniciar = () => {
      if (pausado || g !== generacion) return;
      const r = new SR();
      reconActual = r;
      r.lang = 'es-CL';
      r.continuous = true;
      r.interimResults = true;
      r.onresult = (e) => {
        let parcial = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const t = e.results[i][0].transcript;
          if (e.results[i].isFinal) final += t.trim() + '. ';
          else parcial += t;
        }
        pintar(parcial);
      };
      r.onerror = (e) => {
        if (ERRORES_MIC.includes(e.error)) { micOk = false; pausar(); $('#ensenar-aviso-mic').hidden = false; }
      };
      // Chrome corta la grabación cada cierto rato: se reanuda sola
      r.onend = () => {
        if (reconActual === r) reconActual = null;
        if (!pausado && g === generacion) setTimeout(iniciar, 250);
      };
      try { r.start(); } catch (e) { setTimeout(iniciar, 500); }
    };
    const grabar = () => {
      if (!micOk) { $('#ensenar-aviso-mic').hidden = false; caja.focus(); return; }
      base = caja.value.trim();   // lo que ya estaba escrito se conserva
      final = '';
      pausado = false;
      grabando = true;
      callar();
      clearInterval(relojGrabacion);
      relojGrabacion = setInterval(() => { segundos++; pintarTiempo(); }, 1000);
      pintarEstado();
      setEstado('escuchando');
      iniciar();
    };
    const pausar = () => {
      pausado = true;
      grabando = false;
      clearInterval(relojGrabacion);
      detenerEscucha();
      pintarEstado();
    };

    // Escribir pausa la grabación; el micrófono la retoma
    caja.onfocus = () => { if (!pausado) pausar(); };
    caja.oninput = () => { btnT.disabled = !caja.value.trim(); };
    mic.onclick = btnP.onclick = () => (pausado ? grabar() : pausar());
    btnT.onclick = () => {
      const t = caja.value.trim();
      if (!t) return;
      pausar();
      resolver(t);
    };

    // Lo que ya estaba escrito se conserva (flujoEnsenar decide si parte en blanco)
    caja.readOnly = false;
    btnT.disabled = !caja.value.trim();
    $('#ensenar-aviso-mic').hidden = micOk;
    pintarTiempo();
    pintarEstado();
    // Solo graba cuando la persona toca «Empezar a grabar» (o el micrófono)
    if (micOk && VOZ_AUTO) grabar();
  });
}

/* =========================================================
   API (con modo simulado de respaldo)
   ========================================================= */
// Si el backend no responde NO se pasa al modo simulado: la persona creería que
// su guía quedó guardada. Se avisa con calma y la pantalla ofrece reintentar.
const SIN_CONEXION = 'No pude conectarme. Revise que haya internet y vuelva a intentarlo en un momento.';
const TIEMPO_API = 25000;   // la IA (OpenRouter) puede tardar varios segundos en ordenar una guía

function avisoConexion(hayProblema) {
  const aviso = $('#aviso-conexion');
  if (aviso) aviso.hidden = !hayProblema;
}

async function pedirApi(metodo, url, body) {
  if (modoMock) return window.MOCK.api(metodo, url, body, usuario);
  const ctrl = new AbortController();
  const reloj = setTimeout(() => ctrl.abort(), TIEMPO_API);
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (usuario?.token) headers.Authorization = `Bearer ${usuario.token}`;
  try {
    const res = await fetch(url, {
      method: metodo,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal
    });
    const datos = await res.json().catch(() => null);
    avisoConexion(false);
    if (res.status === 401 && usuario) {
      // La sesión venció: se pide entrar de nuevo, sin perder la calma, y después sigue donde estaba
      const aviso = 'Su sesión se cerró. Por favor, entre de nuevo con su nombre y su palabra clave.';
      const donde = pantallaActual;
      cerrarSesion();
      abrir('entrar', { aviso, despues: donde && PANTALLAS[donde.id]?.recarga ? { id: donde.id, args: {} } : null });
      return { error: aviso, sesionVencida: true };
    }
    if (res.ok && datos) return datos;
    if (res.status < 500 && datos && datos.error) return datos;   // error «normal», p. ej. clave equivocada
    throw new Error('Respuesta ' + res.status);
  } catch (e) {
    console.warn('[SABERES] El backend no respondió:', e.message);
    avisoConexion(true);
    return { error: SIN_CONEXION, sinConexion: true };
  } finally {
    clearTimeout(reloj);
  }
}

const post = (url, body) => pedirApi('POST', url, body);
const get = (url) => pedirApi('GET', url);

// Gracias que recibió la persona con sesión (GET /api/gracias). «cuando» llega como
// fecha ISO desde el backend, o ya como texto («Hoy») desde el modo simulado.
async function traerGracias() {
  const r = await get('/api/gracias');
  return Array.isArray(r) ? r.map(x => Object.assign({}, x, { cuando: cuandoLegible(x.cuando) })) : [];
}

function cuandoLegible(valor) {
  const d = new Date(valor);
  if (!valor || Number.isNaN(d.getTime())) return valor || '';
  const dia = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dias = Math.round((dia(new Date()) - dia(d)) / 864e5);
  if (dias <= 0) return 'Hoy';
  if (dias === 1) return 'Ayer';
  if (dias < 7) return mayus(d.toLocaleDateString('es-CL', { weekday: 'long' }));
  return d.toLocaleDateString('es-CL', { day: 'numeric', month: 'long' });
}

async function traerGuias() {
  const guias = await get('/api/guias');
  return Array.isArray(guias) ? guias : [];
}

/* =========================================================
   Navegación
   ========================================================= */
// Cada pantalla, en un solo lugar:
//   barra       qué barra de arriba lleva (landing, app, joven, simple o ninguna)
//   seccion     qué pestaña queda marcada · joven: ídem en la barra de Explorar
//   volver      false = sin la fila «Volver» (tiene su pestaña, o volver no tiene sentido)
//   sesion      'si' = solo con sesión (sin ella pide entrar y después sigue ahí)
//               'no' = solo sin sesión (con sesión lleva a Mi inicio)
//   conSesion   cómo cambia la pantalla cuando hay sesión (p. ej. Explorar con la barra de la app)
//   sinHistorial  de paso: «Volver» y Atrás nunca regresan a ella
//   reemplaza   al llegar desde esa pantalla, la saca del historial (ya no tiene sentido volver)
//   recarga     al recargar el navegador se puede abrir de nuevo sola
const CON_APP = (seccion) => ({ barra: 'app', seccion, joven: null, volver: true });
const PANTALLAS = {
  bienvenida: { barra: 'landing', volver: false, recarga: true },
  entrar: { barra: 'simple', angosta: true, sesion: 'no', sinHistorial: true },
  registro: { barra: 'simple', angosta: true, sesion: 'no' },
  perfil: { barra: 'simple', volver: false, conSesion: CON_APP(null), recarga: true },
  transicion: { barra: 'ninguna', volver: false, sinHistorial: true, sesion: 'si' },
  inicio: { barra: 'app', seccion: 'inicio', volver: false, sesion: 'si', recarga: true },
  aprender: { barra: 'app', seccion: 'aprender', volver: false, sesion: 'si', recarga: true },
  guia: { barra: 'app', seccion: 'aprender', sesion: 'si' },
  logro: { barra: 'app', seccion: 'aprender', volver: false, sesion: 'si', sinHistorial: true, reemplaza: 'guia' },
  ensenar: { barra: 'app', seccion: 'ensenar', angosta: true, volver: false, sesion: 'si', recarga: true },
  ordenando: { barra: 'app', seccion: 'ensenar', angosta: true, sesion: 'si', sinHistorial: true },
  'guia-creada': { barra: 'app', seccion: 'ensenar', sesion: 'si' },
  publicada: { barra: 'app', seccion: 'ensenar', volver: false, sesion: 'si', reemplaza: 'guia-creada' },
  'mi-historia': { barra: 'app', seccion: 'mi-historia', volver: false, sesion: 'si', recarga: true },
  leccion: { barra: 'app', seccion: 'mi-historia', sesion: 'si', recarga: true },
  'mis-guias': { barra: 'app', seccion: 'inicio', sesion: 'si', recarga: true },
  'mis-cursos': { barra: 'app', seccion: 'mis-cursos', volver: false, sesion: 'si', recarga: true },
  certificados: { barra: 'joven', joven: 'certificados', volver: false, conSesion: CON_APP('mis-cursos'), recarga: true },
  jovenes: { barra: 'joven', joven: 'explorar', volver: false, conSesion: CON_APP('aprender'), recarga: true },
  'guia-joven': { barra: 'joven', joven: 'explorar', conSesion: CON_APP('aprender') },
  'gracias-joven': { barra: 'joven', joven: 'explorar', conSesion: CON_APP('aprender') },
  experiencia: { barra: 'joven', joven: 'experiencia', volver: false, conSesion: CON_APP('mi-historia'), reemplaza: 'leccion', recarga: true }
};

// La configuración que vale ahora (con o sin sesión)
function configDe(id) {
  const base = PANTALLAS[id] || {};
  return usuario && base.conSesion ? Object.assign({}, base, base.conSesion) : base;
}

// Lo que depende de la sesión fuera de las pantallas: el logo y los botones de la portada (por CSS)
function marcarSesion() {
  document.body.dataset.sesion = usuario ? 'si' : 'no';
  const etiqueta = usuario ? 'SABERES, ir a mi inicio' : 'SABERES, ir a la portada';
  ['#btn-marca', '#btn-marca-joven'].forEach(s => $(s)?.setAttribute('aria-label', etiqueta));
}

let pantallaPrevia = null;
function irA(idPantalla) {
  const cfg = configDe(idPantalla);
  marcarSesion();
  document.querySelectorAll('.pantalla').forEach(s => { s.hidden = s.id !== idPantalla; });
  const eraJoven = document.body.dataset.barra === 'joven';
  document.body.dataset.barra = cfg.barra || 'simple';
  // Al cambiar entre la vista Aprender y la de personas mayores, los subtítulos parten de cero
  if (eraJoven !== (cfg.barra === 'joven')) { ultimoTexto = ''; setEstado(null); }
  document.querySelectorAll('[data-seccion]').forEach(b => {
    const on = b.dataset.seccion === cfg.seccion;
    b.classList.toggle('on', on);
    on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  });
  document.querySelectorAll('[data-seccion-joven]').forEach(b => {
    const on = b.dataset.seccionJoven === cfg.joven;
    b.classList.toggle('on', on);
    on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  });
  $('#fila-volver').hidden = cfg.volver === false;
  // Pantalla nueva: la barra de abajo no repite lo que se dijo en la anterior
  if (idPantalla !== pantallaPrevia) { ultimoTexto = ''; setEstado(null); }
  pantallaPrevia = idPantalla;
  window.scrollTo({ top: 0, behavior: 'instant' });
  const titulo = document.querySelector(`#${idPantalla} [tabindex="-1"]`);
  if (titulo) titulo.focus({ preventScroll: true });
}

// El historial de la app y el del navegador van juntos: cada pantalla anotada en «historial»
// es una entrada del navegador, así Atrás del celular hace lo mismo que «Volver».
let pasoNavegador = 0;   // n de la entrada del navegador en la que está la app
function anotarNavegador(id, args, nueva) {
  try {
    if (nueva) history.pushState({ saberes: id, n: ++pasoNavegador, args }, '');
    else history.replaceState({ saberes: id, n: pasoNavegador, args }, '');
  } catch (e) {   // args que el navegador no sabe copiar: se anota sin ellos
    if (nueva) history.replaceState({ saberes: id, n: pasoNavegador }, '');
    else history.replaceState({ saberes: id, n: pasoNavegador }, '');
  }
}

// Cambia de pantalla dentro de un flujo y la anota en el historial.
// navegador: el navegador ya se movió (Adelante), no hay que anotar otra entrada.
function irAPantalla(id, args = {}, { navegador = false } = {}) {
  const actual = pantallaActual;
  const anota = actual && actual.id !== id && !PANTALLAS[actual.id]?.sinHistorial && PANTALLAS[id]?.reemplaza !== actual.id;
  if (anota) {
    historial.push(actual);
    historial = historial.slice(-40);
  }
  pantallaActual = { id, args };
  if (!navegador) anotarNavegador(id, args, anota);
  irA(id);
}

// Detiene voz, micrófono y esperas pendientes
function cancelarTodo() {
  generacion++;
  soltarEsperaMic();
  grabando = false;
  clearInterval(relojGrabacion);
  callar();
  detenerEscucha();
  pendientes.forEach(cancelar => cancelar());
  pendientes.clear();
  limpiarControles();
  setEstado(null);
}

// Corre un flujo; si algo falla, lo dice con calma
function ejecutar(flujo) {
  cancelarTodo();
  const g = generacion;
  return Promise.resolve()
    .then(() => flujo(g))
    .catch(e => {
      if (e === CANCELADO || g !== generacion) return;
      manejarError(e);
    });
}

const ENTRADAS = {
  bienvenida: (g) => flujoBienvenida(g),
  entrar: (g, a) => flujoEntrar(g, a),
  registro: (g) => flujoRegistro(g),
  perfil: (g) => flujoPerfil(g),
  transicion: (g) => flujoTransicion(g),
  inicio: (g) => flujoInicio(g),
  aprender: (g, a) => flujoAprender(g, a),
  guia: (g, a) => correrGuia(g, a.guia),
  logro: (g, a) => flujoLogro(g, a.guia),
  ensenar: (g, a) => flujoEnsenar(g, a),
  ordenando: (g, a) => flujoOrdenando(g, a),
  'guia-creada': (g, a) => flujoGuiaCreada(g, a),
  publicada: (g, a) => flujoPublicada(g, a),
  'mi-historia': (g) => flujoMiHistoria(g),
  leccion: (g) => flujoLeccion(g),
  'mis-guias': (g) => flujoMisGuias(g),
  certificados: (g) => flujoCertificados(g),
  'mis-cursos': (g) => flujoMisCursos(g),
  jovenes: (g, a) => flujoJovenes(g, a),
  'guia-joven': (g, a) => flujoGuiaJoven(g, a),
  'gracias-joven': (g, a) => flujoGraciasJoven(g, a),
  experiencia: (g) => flujoExperiencia(g)
};

// Sin sesión, las pantallas de la cuenta piden entrar (y después siguen ahí); con sesión,
// entrar y crear cuenta llevan a Mi inicio. Así ningún botón deja a nadie en una pantalla rota.
const AVISO_ENTRAR = 'Para ver eso, primero entre con su nombre y su palabra clave.';
function destinoPermitido(id, args) {
  const cfg = PANTALLAS[id] || {};
  if (cfg.sesion === 'si' && !usuario) return ['entrar', { aviso: AVISO_ENTRAR, despues: { id, args } }];
  if (cfg.sesion === 'no' && usuario) return ['inicio', {}];
  return [id, args];
}

function abrir(idPedido, argsPedidos = {}, { desdeVolver = false, navegador = false } = {}) {
  const [id, args] = destinoPermitido(idPedido, argsPedidos);
  return ejecutar(async (g) => {
    if (desdeVolver) { pantallaActual = { id, args }; anotarNavegador(id, args, false); irA(id); } else irAPantalla(id, args, { navegador });
    if (ENTRADAS[id]) await ENTRADAS[id](g, args);
  });
}

function volver({ navegador = false } = {}) {
  // En el registro, «Volver» retrocede una pregunta (y Atrás del navegador también)
  if (pantallaActual && pantallaActual.id === 'registro' && estadoRegistro.paso > 0) {
    estadoRegistro.paso--;
    if (navegador) history.pushState({ saberes: 'registro', n: ++pasoNavegador }, '');
    return abrir('registro', {}, { desdeVolver: true });
  }
  const prev = historial.pop();
  if (prev) return abrir(prev.id, prev.args, { desdeVolver: true });
  // Sin historial: al inicio que corresponda (si ya está ahí, no se mueve)
  const destino = pantallaInicio();
  if (pantallaActual && destino === pantallaActual.id) return;
  return abrir(destino, {}, { desdeVolver: true });
}

// El botón «Volver»: si hay una entrada del navegador que retroceder, se usa Atrás (y popstate
// hace el resto), así los dos historiales no se separan
function tocarVolver() {
  const enRegistro = pantallaActual && pantallaActual.id === 'registro' && estadoRegistro.paso > 0;
  if (!enRegistro && historial.length && pasoNavegador > 0) return history.back();
  return volver();
}

function alMoverseElNavegador(e) {
  const s = e.state;
  if (!s || !s.saberes) return;   // un ancla de la portada (#como, #guias…): el navegador baja solo
  if (s.n < pasoNavegador) { pasoNavegador = s.n; return volver({ navegador: true }); }
  if (s.n > pasoNavegador) { pasoNavegador = s.n; return abrir(s.saberes, s.args || {}, { navegador: true }); }
}

// [data-ir-a]: baja a una parte de la pantalla. Si la pantalla aún está cargando,
// vuelve a bajar cuando termina (si no, la página todavía es corta y no alcanza a bajar).
let parteGuardada = null;
function bajarAParte(id) {
  parteGuardada = { id, cuando: Date.now() };
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function irAParteGuardada() {
  const p = parteGuardada;
  parteGuardada = null;
  const destino = p && Date.now() - p.cuando < 8000 && document.getElementById(p.id);
  if (destino && visible(destino)) requestAnimationFrame(() => destino.scrollIntoView({ behavior: 'instant', block: 'start' }));
}

/* ---------- Sesión ---------- */
function guardarSesion() {
  if (PARAMS.get('recorrido') === '1') return;   // el recorrido es de mentira: no deja sesión guardada
  try { usuario ? localStorage.setItem(CLAVE_SESION, JSON.stringify(usuario)) : localStorage.removeItem(CLAVE_SESION); } catch (e) { /* modo privado */ }
}

function leerSesion() {
  try { return JSON.parse(localStorage.getItem(CLAVE_SESION) || 'null'); } catch (e) { return null; }
}

function iniciarSesion(datos) {
  usuario = datos;
  historial = [];   // lo de antes de entrar (portada, registro) ya no es a donde volver
  guardarSesion();
  pintarBarraUsuario();
  marcarSesion();
}

// Solo «Salir» (o una sesión vencida) cierra la sesión
function cerrarSesion() {
  usuario = null;
  estadoRegistro = { paso: 0, respuestas: {} };
  historial = [];
  guardarSesion();
  marcarSesion();
}

// Cualquier cambio a los datos de la persona (p. ej. desde Mi perfil) queda guardado
function actualizarUsuario(cambios) {
  if (!usuario) return;
  Object.assign(usuario, cambios);
  guardarSesion();
  pintarBarraUsuario();
}

/* =========================================================
   Aviso suave antes de crear la cuenta (consentimiento, issue #14).
   «Entrar» no lleva aviso: va directo a pedir el nombre.
   ========================================================= */
const AVISO_REGISTRO = {
  titulo: 'Antes de empezar',
  texto: 'Le haremos unas pocas preguntas, una por una, para armar su perfil. Toma unos 3 minutos.',
  lista: ['Su nombre y su comuna', 'A qué se dedicó y qué le gustaría aprender', 'Qué sabe hacer que podría enseñar', 'Su WhatsApp, si quiere', 'Una palabra clave para volver a entrar'],
  si: 'Empezar', otro: '¿Ya tiene cuenta? Entrar'
};

function empezarRegistro({ seguir = false } = {}) {
  if (!seguir) estadoRegistro = { paso: 0, respuestas: {} };
  abrir('registro');
}

// Con sesión, «Quiero empezar» ya no crea otra cuenta: lleva a Mi inicio
function quieroEmpezar() {
  if (usuario) return abrir('inicio');
  avisarAntes();
}

function avisarAntes() {
  const d = $('#antes');
  if (!d || typeof d.showModal !== 'function') return empezarRegistro();
  // Si ya respondió algunas preguntas, puede seguir donde quedó (no se borra nada)
  const respondidas = Object.keys(estadoRegistro.respuestas).length;
  $('#antes-t').textContent = AVISO_REGISTRO.titulo;
  $('#antes-texto').textContent = respondidas
    ? `Ya respondió ${respondidas} de ${PREGUNTAS_REGISTRO.length} preguntas. Puede seguir donde quedó.`
    : AVISO_REGISTRO.texto;
  const lista = $('#antes-lista');
  lista.innerHTML = '';
  if (!respondidas) AVISO_REGISTRO.lista.forEach(t => { const li = document.createElement('li'); li.textContent = t; lista.append(li); });
  lista.hidden = !!respondidas;
  $('#antes-si').textContent = respondidas ? 'Seguir donde quedó' : AVISO_REGISTRO.si;
  $('#antes-si').onclick = () => { d.close(); empezarRegistro({ seguir: !!respondidas }); };
  $('#antes-otro').textContent = AVISO_REGISTRO.otro;
  $('#antes-otro').onclick = () => { d.close(); abrir('entrar'); };
  if (!d.open) d.showModal();
  $('#antes-si').focus();
}

function pantallaInicio() {
  if (usuario) return 'inicio';
  return document.body.dataset.barra === 'joven' ? 'jovenes' : 'bienvenida';
}

// Lo que dice un botón según a dónde lleva: el mismo destino, siempre el mismo nombre
function volverA(destino) {
  return { inicio: 'Volver a mi inicio', bienvenida: 'Volver a la portada', jovenes: 'Volver a Explorar guías' }[destino] || 'Volver';
}

function manejarError(e) {
  console.error('[SABERES]', e);
  setEstado(null);
  const aviso = el('<div class="aviso-error" role="alert"><p>Disculpe, algo no funcionó. No es su culpa.</p></div>');
  const destino = pantallaInicio();
  const caja = ponerControles(aviso, boton(volverA(destino), 'btn-p', () => abrir(destino), 'home'));
  if (!caja) {
    const sec = document.querySelector('.pantalla:not([hidden])');
    const cajaError = el('<div class="wrap aviso-error-caja"></div>');
    cajaError.append(aviso, boton(volverA(destino), 'btn-p', () => abrir(destino), 'home'));
    if (sec) sec.append(cajaError);
  }
  hablar('Disculpe, algo no funcionó. No es su culpa. Puede volver cuando quiera.').catch(() => {});
}

// Red de seguridad: abrir() ya manda a Entrar a quien no tiene sesión
function requiereUsuario() {
  if (usuario) return true;
  abrir('entrar', { aviso: AVISO_ENTRAR });
  return false;
}

function pintarBarraUsuario() {
  if (!usuario) return;
  $('#barra-avatar').innerHTML = avatar(usuario, 40);
  $('#barra-hola').textContent = primerNombre(usuario.nombre);
  $('#btn-perfil').setAttribute('aria-label', `Menú de ${primerNombre(usuario.nombre)}: perfil, certificados y salir`);
}

// Menús de la barra (tamaño de letra y perfil): se abren con un toque y se cierran al tocar fuera o con Esc
function cerrarMenusBarra(salvo) {
  document.querySelectorAll('.herr-menu > [aria-expanded]').forEach(b => {
    if (b === salvo) return;
    b.setAttribute('aria-expanded', 'false');
    document.getElementById(b.getAttribute('aria-controls')).hidden = true;
  });
}

function prepararMenusBarra() {
  document.querySelectorAll('.herr-menu > [aria-expanded]').forEach(b => {
    b.addEventListener('click', () => {
      const abrirlo = b.getAttribute('aria-expanded') !== 'true';
      cerrarMenusBarra(b);
      b.setAttribute('aria-expanded', String(abrirlo));
      const menu = document.getElementById(b.getAttribute('aria-controls'));
      menu.hidden = !abrirlo;
      if (abrirlo) { const primero = menu.querySelector('button'); if (primero) primero.focus(); }
    });
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('.herr-menu')) cerrarMenusBarra(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const abierto = document.querySelector('.herr-menu > [aria-expanded="true"]');
    if (abierto) { cerrarMenusBarra(); abierto.focus(); }
  });
  document.querySelectorAll('[data-perfil]').forEach(b => b.addEventListener('click', () => {
    cerrarMenusBarra();
    const que = b.dataset.perfil;
    if (que === 'salir') {
      cerrarSesion();
      return abrir('bienvenida');
    }
    if (que === 'perfil') estadoRegistro = { paso: 0, respuestas: {} };
    abrir(que);
  }));
}

/* =========================================================
   Piezas reutilizables
   ========================================================= */
const CONFETI = [];
(function () {
  const cols = ['#C4552D', '#E3A72F', '#5B7B3A', '#F2C6A8', '#8E3717'];
  for (let i = 0; i < 40; i++) CONFETI.push({ l: ((i * 37) % 100) + '%', d: ((i * 0.137) % 1.8).toFixed(2) + 's', c: cols[i % 5], w: (8 + (i * 7) % 8) + 'px' });
})();

function lanzarConfeti(seccion) {
  const caja = seccion.querySelector('.confetti');
  if (!caja) return;
  caja.innerHTML = CONFETI.map(c => `<i style="left:${c.l};width:${c.w};background:${c.c};animation-delay:${c.d}"></i>`).join('');
}

function descargarCertificado(certificado) {
  if (!certificado || !window.SABERES_CERTIFICADOS) return;
  window.SABERES_CERTIFICADOS.descargarCertificado(certificado);
}

function tarjetaCertificado(certificado) {
  const fecha = window.SABERES_CERTIFICADOS?.fechaLarga(certificado.emitidoEn) || '';
  const tarjeta = el(`<article class="card certificado-tarjeta">
      <div class="certificado-mini" aria-hidden="true">
        <span class="certificado-mini-franja"></span>
        <div class="certificado-mini-contenido">
          <p class="certificado-mini-marca">SABERES <span>· APRENDA, ENSEÑE Y DEJE SU HUELLA</span></p>
          <p class="certificado-mini-tipo">CERTIFICADO <strong>DE APRENDIZAJE</strong></p>
          <p class="certificado-mini-otorgado">Otorgado a</p>
          <p class="certificado-mini-nombre">${esc(certificado.aprendiz)}</p>
          <p class="certificado-mini-curso">${esc(certificado.cursoTitulo)}</p>
          <p class="certificado-mini-autor">Compartido por ${esc(certificado.autor)}</p>
        </div>
        <span class="certificado-mini-sello">S</span>
      </div>
      <div class="certificado-cuerpo">
        <p class="pill" style="align-self: flex-start; background: #E6EEDC; color: #2F451A">Curso completado</p>
        <h2 style="font-size: 1.3em; line-height: 1.15">${esc(certificado.cursoTitulo)}</h2>
        <p>Enseñado por <strong>${esc(certificado.autor)}</strong>${fecha ? ` · ${esc(fecha)}` : ''}</p>
        <p style="font-size: .75em; color: #6B5A4C">Código ${esc(certificado.codigo)}</p>
        <button type="button" class="btn btn-p btn-md">${icono('download', 25)}Descargar PDF</button>
      </div>
    </article>`);
  tarjeta.querySelector('button').addEventListener('click', () => descargarCertificado(certificado));
  return tarjeta;
}

function pintarCertificadoEntregado(caja, certificado) {
  if (!caja || !certificado) return;
  const fecha = window.SABERES_CERTIFICADOS?.fechaLarga(certificado.emitidoEn) || '';
  caja.hidden = false;
  caja.innerHTML = `<figure class="certificado" aria-label="Su certificado: ${esc(certificado.cursoTitulo)}">
      <div class="cert-marco">
        <p class="cert-marca">${logo(24)}SABERES · CERTIFICADO</p>
        <p class="cert-nombre">${esc(certificado.aprendiz)}</p>
        <p class="cert-que">aprendió</p>
        <p class="cert-curso">${esc(certificado.cursoTitulo)}</p>
        <p class="cert-pie">${esc(fecha ? fecha.toUpperCase() : '')}${certificado.codigo ? ` · ${esc(certificado.codigo)}` : ''}</p>
      </div>
      <span class="sello" aria-hidden="true">${icono('award', 40)}</span>
    </figure>
    <button type="button" class="btn btn-s btn-m cert-bajar">${icono('download', 24)}Descargar certificado</button>`;
  caja.querySelector('button').addEventListener('click', () => descargarCertificado(certificado));
}

// Avance en segmentos: hechos (verde), el de ahora (terracota) y los que faltan
function pintarPuntos(caja, total, actual) {
  caja.innerHTML = Array.from({ length: total }, (_, i) => `<i class="${i < actual ? 'hecho' : i === actual ? 'ahora' : ''}"></i>`).join('');
}

// Tarjeta de guía (portada, Aprender y Explorar): degradado por categoría, etiqueta mono, título y quién la enseña
const TONOS = { cocina: 'cocina', oficios: 'oficios', huerto: 'huerto', hogar: 'hogar', digital: 'digital', historias: 'vida' };
function tarjetaGuia(g, alTocar, joven = false) {
  const quien = `${nombreAutor(g.autor) || g.autor}${g.edad ? ', ' + g.edad : ''}`;
  const b = el(`<button type="button" class="gcard tono-${TONOS[g.categoria] || 'hogar'}">
      <span class="gcard-arriba"><span class="etq">${esc(cat(g).nombre)}</span>${joven && esNueva(g) ? '<span class="etq etq-nueva">Nueva</span>' : ''}</span>
      <span class="gcard-t">${esc(g.titulo)}</span>
      <span class="gcard-pie"><span class="gcard-autor">${esc(quien)}<span>${textoAprendieron(g.aprendieron)}</span></span><span class="flecha-circ" aria-hidden="true">${icono('next', 20)}</span></span>
    </button>`);
  b.dataset.id = g.id;
  b.addEventListener('click', alTocar);
  return b;
}

// Audio o video con la voz de quien enseña (cursos creados por WhatsApp o subidos)
function bloqueMedia(guia) {
  const m = guia.media;
  // https:// (Supabase Storage en producción), /media/ o blob: (vista previa); http://localhost solo en desarrollo
  if (!m || !/^(https:\/\/|\/media\/|blob:|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/)/.test(m.url || '')) return '';
  const reproductor = m.tipo === 'video'
    ? `<video controls playsinline preload="metadata" src="${esc(m.url)}"></video>`
    : `<audio controls preload="metadata" src="${esc(m.url)}"></audio>`;
  return `<section class="media-guia">
      ${guia.origen === 'whatsapp' ? `<span class="insignia-wa">${icono('send', 24)}Creado por WhatsApp</span>` : ''}
      <h2>Escuche ${esc(aQuien(nombreAutor(guia.autor) || 'quien la enseña'))} explicarlo</h2>
      ${reproductor}
    </section>`;
}

/* Guías nuevas sin recargar: cada 5 s se revisa /api/guias.
   Es el momento clave de la demo: alguien crea un curso por WhatsApp y aparece solo. */
function vigilarGuiasNuevas(g, conocidas, alLlegar) {
  const ids = new Set(conocidas.map(x => x.id));
  const revisar = async () => {
    if (g !== generacion) return;
    try {
      const guias = modoMock ? await window.MOCK.api('GET', '/api/guias') : await (await fetch('/api/guias')).json();
      if (g !== generacion || !Array.isArray(guias)) return;
      const nuevas = guias.filter(x => !ids.has(x.id) && x.estado !== 'en revisión');
      guias.forEach(x => ids.add(x.id));
      if (nuevas.length) alLlegar(nuevas, guias.filter(x => x.estado !== 'en revisión'));
    } catch (e) { /* sin conexión: se intenta de nuevo en 5 s */ }
    if (g === generacion) setTimeout(revisar, 5000);
  };
  setTimeout(revisar, 5000);
}

// Aviso «¡Nuevo curso!» y brillo suave en la tarjeta recién llegada
function anunciarNuevas(nuevas) {
  nuevas.forEach(n => document.querySelectorAll(`[data-id="${CSS.escape(n.id)}"]`).forEach(t => t.classList.add('recien')));
  const n = nuevas[0];
  document.querySelector('.aviso-nuevo')?.remove();
  anunciar(`Nuevo curso: ${n.titulo}, de ${n.autor}.`);
  // 20 segundos (con 8 no alcanzaba a leerse) y una X para cerrarlo antes
  const aviso = el(`<div class="aviso-nuevo" role="status">
      <button type="button" class="aviso-nuevo-abrir"><span class="aviso-nuevo-tit">¡Nuevo curso!</span><span>${esc(n.titulo)} · de ${esc(n.autor)}</span></button>
      <button type="button" class="aviso-nuevo-cerrar" aria-label="Cerrar el aviso">${icono('x', 26)}</button>
    </div>`);
  aviso.querySelector('.aviso-nuevo-abrir').addEventListener('click', () => { aviso.remove(); abrir('guia-joven', { guia: n }); });
  aviso.querySelector('.aviso-nuevo-cerrar').addEventListener('click', () => aviso.remove());
  $('#app').append(aviso);
  setTimeout(() => aviso.remove(), 20000);
}

/* =========================================================
   A · Portada
   ========================================================= */
// La portada promete WhatsApp solo si hay un número (WHATSAPP_NUMERO, arriba del todo).
// El HTML trae el texto de «muy pronto»; con número se cambia por el número y su enlace.
function pintarWhatsApp() {
  const numero = String(WHATSAPP_NUMERO || '').replace(/\D/g, '');
  if (!numero) return;
  const legible = numero.replace(/^56(9)(\d{4})(\d{4})$/, '+56 $1 $2 $3');
  const enlace = (texto) => `<a class="lp-wa-enlace" href="https://wa.me/${numero}" target="_blank" rel="noopener">${esc(texto)}</a>`;
  $('#lp-h1-wa').textContent = 'Enseñe con un audio por WhatsApp.';
  $('#wa-panel-nota').innerHTML = `Escríbanos al ${enlace(legible)}`;
  $('#wa-tarjeta-nota').innerHTML = enlace(legible);
  $('#wa-pregunta-nota').innerHTML = `El número es el ${enlace(legible)}.`;
}

async function flujoBienvenida(g) {
  const guias = (await traerGuias()).filter(x => x.estado !== 'en revisión');
  vigente(g);
  const pintar = (lista) => {
    const orden = lista.slice().sort((a, b) => esNueva(b) - esNueva(a) || (b.aprendieron || 0) - (a.aprendieron || 0));
    const caja = $('#destacadas');
    caja.innerHTML = '';
    // Sin guías (por ejemplo, sin conexión) no se muestra «Hay 0 guías»
    caja.closest('section').hidden = !lista.length;
    const enlaceGuias = document.querySelector('.nav-landing a[href="#guias"]');
    if (enlaceGuias) enlaceGuias.style.display = lista.length ? '' : 'none';
    orden.slice(0, 3).forEach(guia => caja.append(tarjetaGuia(guia, () => abrir('guia-joven', { guia }))));
    window.EFECTOS?.observar(caja.parentElement);

    // La cifra de la portada sale de las guías reales, no de números inventados
    const cifra = $('#lp-cifra');
    cifra.hidden = !lista.length;
    const aprendieron = lista.reduce((t, x) => t + (Number(x.aprendieron) || 0), 0);
    cifra.innerHTML = `Ya hay <strong>${lista.length} ${lista.length === 1 ? 'guía' : 'guías'}</strong>` +
      (aprendieron ? `, y <strong>${aprendieron.toLocaleString('es-CL')} ${aprendieron === 1 ? 'vez' : 'veces'}</strong> que alguien aprendió con ellas.` : '.');
  };
  pintar(guias);
  vigilarGuiasNuevas(g, guias, (nuevas, todas) => { pintar(todas); anunciarNuevas(nuevas); });
}

/* =========================================================
   Entrar con la voz
   ========================================================= */
function separarNombreYClave(t) {
  const partes = String(t).split(/\b(?:y\s+)?(?:mi\s+)?(?:palabra\s+)?clave(?:\s+es)?\b/i);
  const nombre = limpiarRespuesta('nombre', partes[0] || '');
  const clave = partes[1] ? limpiarRespuesta('clave', partes[1]) : '';
  return { nombre, clave };
}

// a.aviso: por qué se pide entrar · a.despues: { id, args } a dónde sigue después de entrar
// Las dos preguntas de Entrar, con lo ya respondido a la vista
const PREGUNTAS_ENTRAR = [{ corto: 'Su nombre' }, { corto: 'Su palabra clave' }];
function pintarPasoEntrar(i, nombre = '') {
  $('#entrar-num').textContent = `Pregunta ${i + 1} de 2`;
  pintarPuntos($('#entrar-puntos'), 2, i);
  $('#entrar-q').textContent = PREGUNTAS_ENTRAR[i].corto;
  pintarListaCuenta($('#entrar-lista'), PREGUNTAS_ENTRAR, i, [nombre]);
}

async function flujoEntrar(g, a = {}) {
  const dice = $('#entrar-dice');
  pintarPasoEntrar(0);
  dice.textContent = a.aviso ? `${a.aviso} Dígame su nombre.` : 'Qué gusto tenerle de vuelta. Dígame su nombre y su palabra clave.';
  await hablar(dice.textContent);
  let r = await pedirRespuesta({ etiqueta: 'O escriba su nombre', boton: 'Seguir' });
  let { nombre, clave } = r.escrito ? { nombre: limpiarRespuesta('nombre', r.texto), clave: '' } : separarNombreYClave(r.texto);
  if (!clave) {
    pintarPasoEntrar(1, nombre);
    dice.textContent = `Gracias${nombre ? ', ' + primerNombre(nombre) : ''}. ¿Y su palabra clave?`;
    limpiarZona(zonaActiva());
    await hablar(dice.textContent);
    r = await pedirRespuesta({ etiqueta: 'O escriba su palabra clave', boton: 'Entrar' });
    clave = limpiarRespuesta('clave', r.texto);
  }
  const datos = await pensar(post('/api/entrar', { nombre, clave }));
  vigente(g);
  if (!datos || datos.error) {
    dice.textContent = `${datos?.error || 'No encontré una cuenta con ese nombre y esa palabra clave.'} No se preocupe. ¿Lo intentamos de nuevo?`;
    await hablar(dice.textContent);
    const otraVez = await confirmar({ si: 'Intentar de nuevo', no: volverA('bienvenida'), iconoNo: 'home', vozSi: ['intent', 'de nuevo', 'otra vez'], vozNo: ['volver', 'portada'] });
    return otraVez ? flujoEntrar(g, a) : abrir('bienvenida');
  }
  // La reconoció: directo a Mi inicio (o a donde quería ir), sin otro toque
  iniciarSesion(datos);
  if (a.despues && PANTALLAS[a.despues.id]) return abrir(a.despues.id, a.despues.args || {});
  return abrir('inicio');
}

/* =========================================================
   B · Registro por voz
   ========================================================= */
const PREGUNTAS_REGISTRO = [
  { clave: 'nombre', corto: 'Su nombre', q: '¿Cómo se llama?', h: 'Diga su nombre y su apellido.' },
  { clave: 'comuna', corto: 'Su comuna', q: '¿En qué comuna vive?', h: 'Por ejemplo: Maipú, Valparaíso o Temuco.' },
  { clave: 'oficio', corto: 'A qué se dedicó', q: '¿A qué se dedicó en su vida?', h: 'Puede ser un oficio, su casa o varios trabajos.' },
  { clave: 'sueno', corto: 'Su sueño', q: '¿A qué le hubiera gustado dedicarse?', h: 'Ese sueño que la vida dejó pendiente.' },
  { clave: 'ensenar', corto: 'Qué puede enseñar', q: '¿Qué sabe hacer que podría enseñar?', h: 'Cocina, oficios, jardín, manualidades… todo vale.' },
  // confirmar: lo dicho con el micrófono se lee y se pregunta «¿Está bien?». Solo en el número y
  // la palabra clave, donde un error cuesta caro; lo demás se revisa al final en el perfil.
  { clave: 'telefono', confirmar: true, corto: 'Su WhatsApp', q: '¿Cuál es su WhatsApp?', h: 'Es para avisarle cuando alguien aprenda con usted o le dé las gracias. Diga o escriba los 9 números (empiezan con 9), o diga «no tengo».' },
  { clave: 'clave', confirmar: true, corto: 'Su palabra clave', q: 'Diga una palabra clave para entrar', h: 'Una palabra fácil de recordar, por ejemplo el nombre de una flor. No se la diga a nadie.' }
];

// Quita «me llamo», «soy de», «fui…», etc.
// «nueve ocho siete…», «9 8765 4321» o «+56 9…» → «+569XXXXXXXX». «No tengo» → «ninguno».
const NUMEROS_DICHOS = { cero: 0, uno: 1, un: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9 };
function telefonoDicho(texto) {
  const n = normal(texto);
  if (/^(no|nada|ninguno|no tengo|no quiero|paso|sin)\b/.test(n)) return 'ninguno';
  const digitos = n.split(' ').map(w => (w in NUMEROS_DICHOS ? String(NUMEROS_DICHOS[w]) : w.replace(/\D/g, ''))).join('');
  const local = digitos.replace(/^56/, '');
  return /^9\d{8}$/.test(local) ? '+56' + local : '';
}

function limpiarRespuesta(clave, texto) {
  let t = String(texto).trim().replace(/[.¡!¿?]+$/, '').trim();
  const prefijos = {
    nombre: /^(hola,?\s*)?(me llamo|mi nombre es|yo me llamo|yo soy|soy)\s+/i,
    comuna: /^(yo\s+)?(soy|vivo)?\s*(de|en)\s+(la comuna de\s+)?/i,
    oficio: /^(yo\s+)?(fui|era|trabaj[eé] (de|como|en)|me dediqu[eé] (a|al)|toda la vida (fui|trabaj[eé] de))\s+/i,
    sueno: /^(siempre\s+)?(quise|quer[ií]a|me hubiera gustado|hubiera querido|me habr[ií]a gustado|so[nñ][eé] con)\s+/i,
    ensenar: /^(s[eé] hacer|me gustar[ií]a enseñar|quiero enseñar|puedo enseñar|podr[ií]a enseñar|enseñar|s[eé])(\s+a)?\s+/i,
    clave: /^(mi (palabra clave|palabra|clave) (es|ser[aá])|la palabra (es|ser[aá])|elijo|que sea|es)\s+/i
  };
  if (prefijos[clave]) t = t.replace(prefijos[clave], '');
  if (clave === 'oficio') t = t.split(',')[0].trim();
  if (clave === 'nombre' || clave === 'comuna') {
    t = t.split(' ').map((w, i) => (i > 0 && /^(de|del|la|las|los|y)$/i.test(w)) ? w.toLowerCase() : mayus(w)).join(' ');
  }
  if (clave === 'oficio' || clave === 'sueno') t = mayus(t);
  if (clave === 'clave') t = normal(t).split(' ')[0] || '';
  if (clave === 'telefono') t = telefonoDicho(t);
  // Nombre, comuna, oficio, sueño, lo que enseña y la palabra clave: solo letras
  if (CAMPOS_SOLO_LETRAS.includes(clave)) t = soloLetras(t, clave).trim();
  if (clave === 'nombre' && t.replace(/[^\p{L}]/gu, '').length < 2) t = '';
  return t;
}

// Campos que solo aceptan texto: letras (con tildes y ñ), espacios y algunos signos simples
const CAMPOS_SOLO_LETRAS = ['nombre', 'comuna', 'oficio', 'sueno', 'ensenar', 'clave'];
function soloLetras(texto, clave) {
  const fuera = clave === 'clave' ? /[^\p{L}]/gu : /[^\p{L}\s.,'-]/gu;
  return String(texto).replace(fuera, '').replace(/\s{2,}/g, ' ');
}

// Mientras escribe su WhatsApp, junto al micrófono se ve cómo quedó: «+56 9 8765 4321»
function mostrarTelefonoEscrito(e) {
  const campo = e.target;
  if (!campo.matches || !campo.matches('#registro [data-campo]') || PREGUNTAS_REGISTRO[estadoRegistro.paso]?.clave !== 'telefono') return;
  const linea = campo.closest('.voz')?.querySelector('[data-mic-etiqueta]');
  const t = telefonoDicho(campo.value);
  if (linea) linea.textContent = t === 'ninguno' ? 'Sin número' : t ? `Su número: ${telefonoVisible(t)}` : 'Son 9 números, empiezan con 9';
}

// Mientras se escribe: lo que no es letra no entra, y se avisa con calma
function filtrarAlEscribir(e) {
  const campo = e.target;
  const clave = campo && campo.dataset && campo.dataset.soloLetras;
  if (!clave) return;
  const limpio = soloLetras(campo.value, clave);
  if (limpio === campo.value) return;
  const pos = Math.max(0, (campo.selectionStart || 0) - (campo.value.length - limpio.length));
  campo.value = limpio;
  try { campo.setSelectionRange(pos, pos); } catch (err) { /* algunos campos no tienen cursor */ }
  let aviso = campo.parentElement.querySelector('.aviso-letras');
  if (!aviso) {
    aviso = el('<p class="aviso-letras" role="status"></p>');
    campo.insertAdjacentElement('afterend', aviso);
  }
  aviso.textContent = clave === 'clave' ? 'La palabra clave lleva solo letras, sin números ni espacios.' : 'Aquí solo se pueden escribir letras.';
  aviso.hidden = false;
  clearTimeout(aviso._reloj);
  aviso._reloj = setTimeout(() => { aviso.hidden = true; }, 3500);
}

/* ---------- Comunas de Chile (lista en comunas.js) ---------- */
const normalComuna = (t) => normal(t).replace(/['’\-]/g, ' ').replace(/\s+/g, ' ').trim();
const NOMBRES_COMUNA = window.COMUNAS_CHILE
  ? [...COMUNAS_CHILE.lista.map(c => [normalComuna(c), c]), ...Object.entries(COMUNAS_CHILE.otrosNombres).map(([o, c]) => [normalComuna(o), c])]
  : [];

function distancia(a, b) {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let previo = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, previo + (a[i - 1] === b[j - 1] ? 0 : 1));
      previo = t;
    }
  }
  return d[b.length];
}

// «maipu» → Maipú, «viña» → Viña del Mar, «vivo en puente alto» → Puente Alto, «maipo» → Maipú.
// Si no se parece a ninguna comuna, null
function buscarComuna(texto) {
  const n = normalComuna(texto);
  if (!n || !NOMBRES_COMUNA.length) return null;
  const exacta = NOMBRES_COMUNA.find(([k]) => k === n);
  if (exacta) return exacta[1];
  const dentro = NOMBRES_COMUNA.filter(([k]) => (' ' + n + ' ').includes(' ' + k + ' ')).sort((a, b) => b[0].length - a[0].length)[0];
  if (dentro) return dentro[1];
  let mejor = null, menor = Infinity;
  for (const [k, c] of NOMBRES_COMUNA) {
    const d = distancia(n, k);
    if (d < menor) { menor = d; mejor = c; }
  }
  return menor <= Math.max(1, Math.floor(n.length / 4)) ? mejor : null;
}

// Al escribir la comuna, el navegador sugiere las de la lista
function listaComunas() {
  if (!NOMBRES_COMUNA.length || $('#lista-comunas')) return;
  const dl = document.createElement('datalist');
  dl.id = 'lista-comunas';
  dl.innerHTML = COMUNAS_CHILE.lista.map(c => `<option value="${esc(c)}"></option>`).join('');
  document.body.append(dl);
}

// Lista de preguntas (hechas, la de ahora y las que faltan) con lo que respondió
function pintarListaCuenta(ol, preguntas, i, respuestas) {
  ol.innerHTML = preguntas.map((p, k) => {
    const r = respuestas[k], estado = k === i ? 'ahora' : r ? 'hecho' : '';
    const ver = k === i ? 'Ahora' : r || 'Falta';
    return `<li class="preg-fila ${estado}"${k === i ? ' aria-current="step"' : ''}><span class="paso-num">${r && k !== i ? icono('check', 18, 3) : k + 1}</span><span><b>${esc(p.corto)}</b><em>${esc(ver)}</em></span></li>`;
  }).join('');
}

// +56912345678 → +56 9 1234 5678
const telefonoVisible = (t) => (/^\+569\d{8}$/.test(t || '') ? `+56 9 ${t.slice(4, 8)} ${t.slice(8)}` : t === 'ninguno' ? 'No dejó un número' : t || '');

function respuestaVisible(clave, v) {
  if (!v) return '';
  return clave === 'clave' ? 'Anotada' : clave === 'telefono' ? telefonoVisible(v) : v;
}

function pintarPregunta(i) {
  const p = PREGUNTAS_REGISTRO[i];
  $('#reg-num').textContent = `Pregunta ${i + 1} de ${PREGUNTAS_REGISTRO.length}`;
  pintarPuntos($('#reg-puntos'), PREGUNTAS_REGISTRO.length, i);
  $('#reg-pregunta').textContent = p.q;
  $('#reg-ayuda').textContent = p.h;
  pintarListaCuenta($('#reg-lista'), PREGUNTAS_REGISTRO, i, PREGUNTAS_REGISTRO.map(x => respuestaVisible(x.clave, estadoRegistro.respuestas[x.clave])));
  const campo = zonaActiva()?.querySelector('[data-campo]');
  if (campo) campo.inputMode = p.clave === 'telefono' ? 'tel' : 'text';
}

// Hace una pregunta del registro hasta tener una respuesta (confirmada, si la pregunta lo pide)
async function preguntarRegistro(i, intro = '') {
  estadoRegistro.paso = i;
  const p = PREGUNTAS_REGISTRO[i];
  pintarPregunta(i);
  limpiarZona(zonaActiva());
  // En la comuna, al escribir aparece la lista de comunas de Chile
  const campoZona = zonaActiva()?.querySelector('[data-campo]');
  if (campoZona) p.clave === 'comuna' ? campoZona.setAttribute('list', 'lista-comunas') : campoZona.removeAttribute('list');
  if (campoZona) CAMPOS_SOLO_LETRAS.includes(p.clave) ? campoZona.dataset.soloLetras = p.clave : delete campoZona.dataset.soloLetras;
  await hablar(intro + `${p.q} ${p.h}`);
  let comunaRara = 0;
  while (true) {
    const r = await pedirRespuesta({ etiqueta: 'O escriba su respuesta' });
    let valor = limpiarRespuesta(p.clave, r.texto);
    if (!valor) {
      const otraVez = p.clave === 'telefono'
        ? 'Ese número no me cuadra. Diga o escriba los 9 números, empezando por el 9. Si no quiere dejarlo, diga «no tengo».'
        : 'Disculpe, no alcancé a entender. Vamos de nuevo.';
      $('#reg-ayuda').textContent = otraVez;
      await hablar(otraVez);
      continue;
    }
    if (p.clave === 'comuna') {
      const c = buscarComuna(valor);
      if (c) valor = c;
      // Una vez se pide de nuevo; si a la segunda tampoco está en la lista, se anota como la dijo
      else if (!comunaRara++) {
        limpiarZona(zonaActiva());
        await hablar(`No encontré la comuna «${valor}». ¿Me la puede decir de nuevo? Si la escribe, le muestro la lista.`);
        continue;
      }
    }
    // Lo escrito ya se ve (el WhatsApp, además, se muestra como +56 9 XXXX XXXX mientras se escribe)
    if (r.escrito || !p.confirmar) { estadoRegistro.respuestas[p.clave] = valor; return; }
    const z = zonaActiva();
    const leido = p.clave === 'telefono'
      ? (valor === 'ninguno' ? 'Entendí que no quiere dejar un número.' : `Anoté el número ${telefonoVisible(valor)}.`)
      : `Escuché: ${valor}.`;
    if (p.clave === 'telefono') $('#reg-ayuda').textContent = `${leido} ¿Está bien?`;
    await hablar(p.clave === 'clave' ? 'Anoté su palabra clave. ¿Está bien?' : p.clave === 'telefono' ? `Anoté el número ${valor === 'ninguno' ? '' : valor.slice(3).split('').join(' ')}. ¿Está bien?`.replace('número .', 'que no quiere dejar un número.') : `${leido} ¿Está bien?`);
    // Lo escuchado queda en el campo: si la persona lo corrige, vale lo corregido
    if (await confirmar({ si: 'Sí, está bien', no: 'Repetir', prellenar: p.clave === 'telefono' ? telefonoVisible(valor) : valor })) {
      let corregido = z && (p.clave === 'telefono' && /^no dej/i.test(z.querySelector('[data-campo]').value) ? 'ninguno' : limpiarRespuesta(p.clave, z.querySelector('[data-campo]').value));
      if (corregido && p.clave === 'comuna') corregido = buscarComuna(corregido) || corregido;
      estadoRegistro.respuestas[p.clave] = corregido || valor;
      return;
    }
    limpiarZona(zonaActiva());
    $('#reg-ayuda').textContent = p.h;
    await hablar(`Bueno, de nuevo. ${p.q}`);
  }
}

async function flujoRegistro(g) {
  for (let i = estadoRegistro.paso; i < PREGUNTAS_REGISTRO.length; i++) {
    await preguntarRegistro(i, i === 0 ? 'Le doy la bienvenida a SABERES. ' : '');
  }
  // La cuenta se crea recién cuando la persona confirma su perfil: así puede corregir ahí mismo
  irAPantalla('perfil');
  await flujoPerfil(g);
}

/* =========================================================
   B2 · Su perfil
   ========================================================= */
// Lo mismo que lee el backend al crear la cuenta (y mock.js)
function textoPerfil(r) {
  return [
    `Así quedó su perfil: ${r.nombre}${r.comuna ? ', de ' + r.comuna : ''}.`,
    r.oficio && `Se dedicó a ${aUsted(r.oficio.toLowerCase())}`,
    r.sueno ? `${r.oficio ? 'y' : 'Usted'} soñaba con ${aUsted(r.sueno.toLowerCase())}.` : (r.oficio ? '.' : ''),
    r.ensenar && `Puede enseñar ${aUsted(r.ensenar)}.`,
    '¿Está todo bien? Si algo está mal, toque «Cambiar» al lado.'
  ].filter(Boolean).join(' ').replace(' .', '.');
}

const DATOS_PERFIL = {
  nombre: { id: 'perfil-nombre', nombre: 'su nombre', ver: (v) => v },
  comuna: { id: 'perfil-comuna', nombre: 'su comuna', ver: (v) => v },
  telefono: { id: 'perfil-telefono', nombre: 'su WhatsApp', ver: (v) => telefonoVisible(v) || 'No dejó un número' },
  oficio: { id: 'perfil-oficio', nombre: 'a qué se dedicó', ver: (v) => aUsted(v) },
  sueno: { id: 'perfil-sueno', nombre: 'su sueño', ver: (v) => aUsted(v) },
  ensenar: { id: 'perfil-ensena', nombre: 'lo que puede enseñar', ver: (v) => aUsted(mayus(v)) }
};

function pintarPerfil(r) {
  $('#perfil-retrato').innerHTML = avatar({ nombre: r.nombre }, 96);
  for (const [clave, d] of Object.entries(DATOS_PERFIL)) {
    const caja = document.querySelector(`#perfil [data-dato="${clave}"]`);
    caja.querySelector('.editar-dato')?.remove();
    const valor = $('#' + d.id);
    valor.hidden = false;
    caja.querySelector('[data-editar]').hidden = false;
    valor.textContent = d.ver(r[clave] || '') || '—';
  }
}

// «Cambiar»: el dato se vuelve un campo ahí mismo, con «Guardar» y «Cancelar».
// alGuardar: en «Mi perfil» (con sesión) cada cambio queda guardado al tiro
function editarDatoPerfil(r, clave, alGuardar) {
  const d = DATOS_PERFIL[clave];
  const caja = document.querySelector(`#perfil [data-dato="${clave}"]`);
  if (!d || !caja || caja.querySelector('.editar-dato')) return;
  pintarPerfil(r);   // solo un dato a la vez
  const valor = $('#' + d.id);
  const botonCambiar = caja.querySelector('[data-editar]');
  valor.hidden = true;
  botonCambiar.hidden = true;
  const id = 'editar-' + clave;
  const f = el(`<form class="editar-dato">
    <label for="${id}">${clave === 'telefono' ? 'Escriba los 9 números de su WhatsApp (empiezan con 9), o «no tengo»:' : `Escriba ${esc(d.nombre)}:`}</label>
    <input id="${id}" class="field" type="${clave === 'telefono' ? 'tel' : 'text'}" autocomplete="off" ${clave === 'comuna' ? 'list="lista-comunas"' : ''} ${CAMPOS_SOLO_LETRAS.includes(clave) ? `data-solo-letras="${clave}"` : ''}>
    <p class="aviso" role="alert" hidden></p>
    <div class="fila-botones">
      <button type="submit" class="btn btn-p btn-md">${icono('check', 24)}<span>Guardar</span></button>
      <button type="button" class="btn btn-s btn-md" data-cancelar>${icono('x', 24)}<span>Cancelar</span></button>
    </div></form>`);
  const campo = f.querySelector('input');
  const aviso = f.querySelector('.aviso');
  campo.value = clave === 'telefono' ? (r.telefono && r.telefono !== 'ninguno' ? telefonoVisible(r.telefono) : '') : r[clave] || '';
  const cerrar = () => { pintarPerfil(r); botonCambiar.focus(); };
  f.querySelector('[data-cancelar]').addEventListener('click', cerrar);
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    let v = limpiarRespuesta(clave, campo.value);
    if (!v) { aviso.hidden = false; aviso.textContent = clave === 'nombre' ? 'Escriba su nombre con letras, por favor, o toque «Cancelar».' : clave === 'telefono' ? 'Ese número no me cuadra: son 9 números y empiezan con 9. Por ejemplo: 9 8765 4321.' : 'Escriba algo, por favor, o toque «Cancelar».'; campo.focus(); return; }
    if (clave === 'comuna') {
      const c = buscarComuna(v);
      if (!c) { aviso.hidden = false; aviso.textContent = `No encontré la comuna «${v}». Elija una de la lista que aparece al escribir.`; campo.focus(); return; }
      v = c;
    }
    r[clave] = v;
    if (alGuardar) alGuardar();
    cerrar();
    hablar(`Listo, cambié ${d.nombre}: ${d.ver(v)}.`);
  });
  caja.insertBefore(f, botonCambiar);
  campo.focus();
  campo.select();
}

// «Cambiar la comuna», «corregir mi nombre»… por voz
function datoDicho(t) {
  const n = normal(t);
  if (!/\b(cambi|corregi|corrij|arregl|esta mal|no es)/.test(n)) return null;
  if (/\bnombre|llamo\b/.test(n)) return 'editar:nombre';
  if (/\bcomuna|vivo\b/.test(n)) return 'editar:comuna';
  if (/\b(whatsapp|telefono|numero|celular)\b/.test(n)) return 'editar:telefono';
  if (/\b(dedic|oficio|trabaj)/.test(n)) return 'editar:oficio';
  if (/\bsue(n|ñ)o/.test(n)) return 'editar:sueno';
  if (/\bensen/.test(n)) return 'editar:ensenar';
  return 'editar:';
}

// Del perfil a los datos de la sesión (lo que puede enseñar se guarda como lista)
function datosDePerfil(r) {
  return { nombre: r.nombre, comuna: r.comuna, telefono: r.telefono === 'ninguno' ? '' : r.telefono, oficio: r.oficio, sueno: r.sueno, saberes: String(r.ensenar || '').split(/\s*,\s*/).filter(Boolean) };
}

async function flujoPerfil(g) {
  const r = estadoRegistro.respuestas;
  // «Mi perfil» (con sesión, sin un registro a medias): se muestra la cuenta y los cambios se guardan.
  // docs/API.md no tiene una ruta para cambiar el perfil: queda en la sesión de este navegador.
  const miPerfil = !!usuario && !r.nombre;
  if (!usuario && !r.nombre) return abrir('entrar', { aviso: AVISO_ENTRAR, despues: { id: 'perfil', args: {} } });
  if (miPerfil) Object.assign(r, { nombre: usuario.nombre, comuna: usuario.comuna, telefono: usuario.telefono || 'ninguno', oficio: usuario.oficio, sueno: usuario.sueno, ensenar: (usuario.saberes || []).join(', ') });
  const alGuardar = miPerfil ? () => actualizarUsuario(datosDePerfil(r)) : null;
  listaComunas();
  pintarPerfil(r);
  document.querySelectorAll('#perfil [data-editar]').forEach(b => { b.onclick = () => editarDatoPerfil(r, b.dataset.editar, alGuardar); });
  $('#perfil-dice').textContent = miPerfil
    ? 'Si algo está mal, toque «Cambiar» al lado. Lo que cambie queda guardado.'
    : 'Así quedó su perfil. ¿Está todo bien? Si algo está mal, toque «Cambiar» al lado.';
  await hablar(miPerfil
    ? `Este es su perfil, ${primerNombre(r.nombre)}. Si algo está mal, toque «Cambiar» al lado. Cuando termine, toque «Listo».`
    : textoPerfil(r));
  while (true) {
    // Un solo botón (sin campo para escribir: aquí no aporta). Corregir es con «Cambiar» en cada dato
    const v = await elegir([miPerfil
      ? { texto: 'Listo', clase: 'btn-p', icono: 'check', valor: true, voz: ['listo', 'correcto', 'todo bien', 'esta bien'] }
      : { texto: 'Todo correcto', clase: 'btn-p', icono: 'check', valor: true, voz: ['correcto', 'todo bien', 'esta bien'] }],
    { clasificar: (t) => datoDicho(t) || (clasificarSiNo(t) === true ? true : null), sinCampo: true });
    vigente(g);
    if (typeof v === 'string') {
      const clave = v.slice('editar:'.length);
      if (clave) editarDatoPerfil(r, clave, alGuardar);
      else await hablar('Toque «Cambiar» al lado de lo que quiere corregir.');
      continue;
    }
    // Si quedó un dato a medio cambiar, vale lo que ya está guardado
    pintarPerfil(r);
    if (miPerfil) {
      alGuardar();
      estadoRegistro = { paso: 0, respuestas: {} };
      return abrir('inicio');
    }
    const datos = await pensar(post('/api/registro', { respuestas: r }));
    vigente(g);
    if (datos && !datos.error) {
      iniciarSesion(Object.assign({ oficio: r.oficio, sueno: r.sueno }, datos));
      break;
    }
    // El servidor rechazó una respuesta (p. ej. palabra clave repetida): se vuelve a preguntar solo esa
    const campoMalo = datos?.campo
      || (/nombre/i.test(datos?.error || '') && 'nombre')
      || (/palabra clave/i.test(datos?.error || '') && 'clave');
    const i = PREGUNTAS_REGISTRO.findIndex(p => p.clave === campoMalo);
    if (i >= 0) {
      delete r[campoMalo];
      irAPantalla('registro');
      await preguntarRegistro(i, `${datos.error} `);
      vigente(g);
      irAPantalla('perfil');
      pintarPerfil(r);
      continue;
    }
    // Sus respuestas quedan guardadas: no tiene que contestar todo de nuevo
    await hablar(`${datos?.error || 'No pude crear su perfil.'} Sus respuestas quedaron anotadas. Toque «Todo correcto» para intentarlo de nuevo.`);
  }
  irAPantalla('transicion');
  await flujoTransicion(g);
}

/* =========================================================
   Transición emotiva
   ========================================================= */
// Pasa a "usted" lo que la persona dijo de sí misma, para que SABERES se lo diga a ella:
// "tener mi propio restaurante" → "tener su propio restaurante"; "dedicarme a pintar" → "dedicarse a pintar".
// Sin IA: funciona igual aunque la IA no responda. Las citas textuales («Usted nos contó: …») no se pasan.
// «me» suelto no se toca: «que me vieran» sería «que la/lo vieran» y no sabemos cuál
const A_USTED = { mi: 'su', mis: 'sus', 'mí': 'usted', irme: 'irse', conmigo: 'consigo', 'mío': 'suyo', 'mía': 'suya', 'míos': 'suyos', 'mías': 'suyas' };
// Terminan como «dedicarme» pero no son un verbo + «me»
const NO_ENCLITICO = new Set(['duerme', 'firme', 'afirme', 'confirme', 'enferme', 'informe', 'conforme', 'enorme', 'uniforme']);
function aUsted(texto) {
  return String(texto ?? '').replace(/(^|[^\p{L}])(\p{L}+)(?=[^\p{L}]|$)/gu, (todo, antes, palabra) => {
    const p = palabra.toLowerCase();
    let nueva = A_USTED[p];
    // dedicarme → dedicarse, jubilándome → jubilándose
    if (!nueva && !NO_ENCLITICO.has(p)) nueva = p.match(/^(\p{L}{2,}(?:ar|er|ir|ír|ndo))me$/u)?.[1]?.concat('se');
    if (!nueva) return todo;
    if (palabra[0] !== palabra[0].toLowerCase()) nueva = nueva[0].toUpperCase() + nueva.slice(1);
    return antes + nueva;
  });
}

function fraseSueno(s) {
  const t = String(s || '').trim();
  if (!t) return '';
  const n = normal(t);
  return /^(ser|tener|viajar|estudiar|aprender|hacer|trabajar|vivir|conocer|escribir|cantar|bailar|pintar|ensenar|abrir|cocinar|tocar)\b/.test(n) ? t.charAt(0).toLowerCase() + t.slice(1) : '';
}

function temaPizarra() {
  const s = (usuario && usuario.saberes && usuario.saberes[0]) || 'Mi saber';
  const t = mayus(String(s).split(/\s+y\s+|,/)[0].trim());
  if (t.length <= 14) return t;
  // Corta en una palabra completa para que quepa en la pizarra
  const palabras = [];
  for (const w of t.split(' ')) { if ((palabras.join(' ') + ' ' + w).trim().length > 14) break; palabras.push(w); }
  while (palabras.length > 1 && /^(de|del|la|el|los|las|y|a|en|con)$/i.test(palabras[palabras.length - 1])) palabras.pop();
  return palabras.join(' ') || t.slice(0, 13) + '…';
}

async function flujoTransicion(g) {
  if (!requiereUsuario()) return;
  const verbo = aUsted(fraseSueno(usuario.sueno));
  const sueno = verbo || 'cumplir un sueño';
  const titulo = `${primerNombre(usuario.nombre)}, nunca es tarde para ${sueno}.`;
  // El sueño, en otro color
  $('#bt-titulo').innerHTML = `${esc(primerNombre(usuario.nombre))}, nunca es tarde para <span class="bt-sueno">${esc(sueno)}</span>.`;
  $('#bt-ilus').innerHTML = ilustracion('pizarra', temaPizarra());
  // La cuenta ya existe: el registro queda cerrado
  estadoRegistro = { paso: 0, respuestas: {} };
  await hablar(`${titulo} Aquí puede enseñar desde hoy.`);
  // Solo el botón (y la voz): escribir aquí no aporta
  await elegir([{ texto: 'Ir a mi inicio', clase: 'btn-w', icono: 'next', despues: true, valor: true, voz: ['inicio', 'vamos', 'si', 'ya', 'dale', 'listo', 'ir'] }], { sinCampo: true });
  irAPantalla('inicio');
  await flujoInicio(g);
}

/* =========================================================
   C · Inicio
   ========================================================= */
function fechaDeHoy() {
  const f = new Date().toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
  return mayus(f);
}

function saludoDelDia() {
  const h = new Date().getHours();
  return h < 12 ? 'Buenos días' : h < 20 ? 'Buenas tardes' : 'Buenas noches';
}

function esMia(guia) {
  if (!usuario) return false;
  if (guia.autorId && guia.autorId === usuario.id) return true;
  return normal(guia.autor) === normal(usuario.nombre);
}

// Los 5 pasos del camino hacia el sueño
function calcularHitos(mias) {
  const total = mias.reduce((s, x) => s + (Number(x.aprendieron) || 0), 0);
  const hitos = [
    { t: 'Enseñar su primera guía', ok: mias.length > 0 },
    { t: 'Que 10 personas aprendan', ok: total >= 10 },
    { t: 'Grabar una lección de vida', ok: !!usuario.leccion },
    { t: 'Dar una clase por videollamada', ok: false },
    { t: 'Acompañar a alguien que aprende', ok: false }
  ];
  const sig = hitos.findIndex(h => !h.ok);
  hitos.forEach((h, i) => { h.estado = h.ok ? 'done' : i === sig ? 'next' : 'todo'; });
  return { hitos, logrados: hitos.filter(h => h.ok).length, siguiente: hitos[sig], total };
}

function interpretarMenu(t) {
  const n = normal(t);
  if (/ensen/.test(n)) return { id: 'ensenar' };
  if (/certific|diploma/.test(n)) return { id: 'certificados' };
  if (/(mis cursos|cursos que|que (complete|termine|subi))/.test(n)) return { id: 'mis-cursos' };
  if (/(suen|histori|leccion|camino)/.test(n)) return { id: 'mi-historia' };
  if (/(gracias|mis guias)/.test(n)) return { id: 'mis-guias' };
  if (/(explor|todas las guias|ver (las )?guias)/.test(n)) return { id: 'jovenes' };
  if (/(aprend|como se|quiero (ver|hacer|saber|usar|pagar))/.test(n)) {
    // «quiero aprender a tejer» ya trae el tema: basta una palabra
    const resto = n.replace(/\b(quiero|quisiera|me gustaria|aprender|a)\b/g, '').trim();
    return { id: 'aprender', args: resto ? { pregunta: t } : {} };
  }
  return null;
}

// Barra de voz de abajo: micrófono y campo para escribir, siempre juntos.
// aviso: lo que se muestra al lado del micrófono (p. ej. «No le entendí…»)
function escucharBarraInicio({ aviso = '' } = {}) {
  const g = generacion;
  const mic = $('#c-mic'), linea = $('#c-voz-linea'), form = $('#c-escribir'), campo = $('#c-in');
  return cancelable((resolver) => {
    let hecho = false, intento = 0;
    const fin = (t) => { if (hecho) return; hecho = true; intento++; soltarEsperaMic(); detenerEscucha(); mic.onclick = form.onsubmit = campo.onfocus = campo.oninput = null; resolver(t); };
    const pausarVoz = () => {
      if (!mic.classList.contains('listening')) return;
      intento++;
      detenerEscucha();
      micEstado(mic, 'idle');
      linea.textContent = 'Escriba y toque «Listo»';
    };
    const oir = async () => {
      if (hecho || g !== generacion || !micOk) return;
      const yo = ++intento;
      micEstado(mic, 'listening');
      linea.classList.remove('voz-aviso');
      linea.textContent = 'Le escucho · toque al terminar';
      campo.value = '';
      try {
        const t = await escuchar({ onParcial: p => { if (yo === intento) campo.value = p; } });
        if (hecho || yo !== intento) return;
        micEstado(mic, 'done');
        campo.value = t;
        linea.textContent = '¡Vamos!';
        fin(t);
      } catch (e) {
        if (hecho || yo !== intento) return;
        micEstado(mic, 'idle');
        campo.value = '';
        linea.textContent = micOk ? VOZ_REPOSO : 'Sin micrófono: escriba aquí';
      }
    };
    // Tocarlo mientras escucha lo detiene (si alcanzó a oír algo, eso vale)
    mic.onclick = () => {
      if (!mic.classList.contains('listening')) return oir();
      if (reconActual) reconActual.stop();
      else { intento++; soltarEsperaMic(); micEstado(mic, 'idle'); linea.textContent = VOZ_REPOSO; }
    };
    campo.onfocus = campo.oninput = pausarVoz;
    form.onsubmit = (e) => { e.preventDefault(); const v = campo.value.trim(); if (v) fin(v); else campo.focus(); };
    campo.value = '';
    micEstado(mic, 'idle');
    linea.textContent = aviso || (micOk ? VOZ_REPOSO : 'Sin micrófono: escriba aquí');
    linea.classList.toggle('voz-aviso', !!aviso);
    if (micOk && VOZ_AUTO) oir();
  });
}

async function flujoInicio(g) {
  if (!requiereUsuario()) return;
  pintarBarraUsuario();
  const pn = primerNombre(usuario.nombre);
  $('#c-fecha').textContent = fechaDeHoy();
  $('#inicio-saludo').textContent = `${saludoDelDia()}, ${pn}`;

  const guias = await traerGuias();
  vigente(g);
  const mias = guias.filter(esMia);
  const { logrados, total } = calcularHitos(mias);
  $('#c-logro').textContent = total
    ? `${total} ${total === 1 ? 'persona aprendió' : 'personas aprendieron'} de usted`
    : 'Lo que enseñó y quién le dio las gracias';

  // Su sueño: el avance como subtítulo de la fila
  $('#c-sueno-pasos').textContent = logrados >= 5 ? '¡Completó su camino!' : `${logrados} de 5 pasos`;

  // El último gracias, como una nota (si no hay, no se muestra nada)
  const [ultimo] = await traerGracias();
  vigente(g);
  $('#c-gracias-card').hidden = !ultimo;
  if (ultimo) $('#c-gracias').innerHTML = `<strong>${esc(ultimo.nombre)}</strong> le escribió: «${esc(ultimo.mensaje)}»`;

  await hablar(`${saludoDelDia()}, ${pn}. ${total ? `${total} ${total === 1 ? 'persona aprendió' : 'personas aprendieron'} de usted. ` : ''}¿Qué quiere hacer hoy? Puede decir: aprender, enseñar, mi sueño, mis cursos, mis certificados, mis gracias o explorar guías.`);
  let aviso = '';
  while (true) {
    const t = await escucharBarraInicio({ aviso });
    const destino = interpretarMenu(t);
    if (destino) return abrir(destino.id, destino.args || {});
    // Lo que no se entendió se dice y también queda escrito junto al micrófono
    aviso = `No le entendí «${t}» · pruebe otra vez`;
    $('#c-voz-linea').textContent = aviso;
    $('#c-voz-linea').classList.add('voz-aviso');
    await hablar('Disculpe, no le entendí. Puede decir: aprender, enseñar, mi sueño, mis cursos, mis certificados, mis gracias o explorar guías. También puede tocar una opción.');
  }
}

/* =========================================================
   D1 · ¿Qué quiere aprender?
   ========================================================= */
async function flujoAprender(g, args = {}) {
  if (!requiereUsuario()) return;
  const dice = $('#d1-dice');
  const guias = (await traerGuias()).filter(x => x.estado !== 'en revisión' && x.categoria !== 'historias' && (x.pasos || []).length);
  vigente(g);
  const sug = $('#sugerencias');
  sug.innerHTML = '';
  guias.slice().sort((a, b) => (b.aprendieron || 0) - (a.aprendieron || 0)).slice(0, 4)
    .forEach(guia => sug.append(tarjetaGuia(guia, () => abrir('guia', { guia }))));

  let pregunta = args.pregunta || '';
  dice.textContent = 'Dígamelo con sus palabras. Por ejemplo: «quiero ver a mis nietos por el celular».';
  if (!pregunta) await hablar('¿Qué quiere aprender hoy? ' + dice.textContent);
  while (true) {
    if (!pregunta) pregunta = (await pedirRespuesta({ etiqueta: 'O escriba qué quiere aprender', boton: 'Empezar' })).texto;
    dice.textContent = 'Déjeme buscar…';
    const guia = await pensar(post('/api/buscar', { pregunta }));
    vigente(g);
    pregunta = '';
    if (!guia || guia.error || !Array.isArray(guia.pasos) || !guia.pasos.length) {
      dice.textContent = `${guia?.error || 'No encontré una guía sobre eso.'} Puede intentarlo otra vez, o elegir una de las que más están aprendiendo.`;
      await hablar(dice.textContent);
      continue;
    }
    dice.textContent = `Encontré «${guia.titulo}», de ${guia.autor}. ¿Empezamos?`;
    await hablar(dice.textContent);
    if (await confirmar({ si: 'Sí, empecemos', no: 'No, otra cosa', iconoSi: 'next', iconoNo: 'x', vozSi: ['empec', 'empez'], vozNo: ['otra cosa'] })) {
      irAPantalla('guia', { guia });
      return correrGuia(g, guia);
    }
    dice.textContent = 'Bueno. Dígame otra cosa que quiera aprender.';
    await hablar(dice.textContent);
  }
}

/* =========================================================
   D2 · Guía paso a paso
   ========================================================= */
const APPS = [
  { l: 'Teléfono', i: 'call', c: '#4F7FA8' }, { l: 'Cámara', i: 'camera', c: '#7B6A58' }, { l: 'Fotos', i: 'sprout', c: '#C9893E' },
  { l: 'Mensajes', i: 'chat', c: '#5B7B3A' }, { l: 'WhatsApp', i: 'chat', c: '#1F8A4C', hi: true }, { l: 'Mapas', i: 'pin', c: '#A9461F' },
  { l: 'Reloj', i: 'clock', c: '#2B1D14' }, { l: 'Calendario', i: 'calendar', c: '#8E3717' }, { l: 'Radio', i: 'speaker', c: '#6B4A0E' }
];

// Pantalla del celular de ejemplo (guía de videollamada)
function pantallaCelular(k) {
  switch (k) {
    case 'apps': return `<div style="padding: 52px 20px 20px; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 26px 12px; background: #FBF3E6; height: 100%">
      ${APPS.map(a => `<div style="display: flex; flex-direction: column; align-items: center; gap: 8px"><span class="${a.hi ? 'pulse' : ''}" style="width: 64px; height: 64px; border-radius: 18px; background: ${a.c}; color: #FFFFFF; display: flex; align-items: center; justify-content: center">${icono(a.i, 32)}</span><span style="font-size: 14px; font-weight: ${a.hi ? 700 : 400}">${a.l}</span></div>`).join('')}</div>`;
    case 'chats': return `<div style="background: #1F6E42; color: #FFFFFF; padding: 40px 18px 16px; font-weight: 700; font-size: 22px">WhatsApp</div>
      <div style="display: flex; flex-direction: column">
        <div class="pulse" style="display: flex; gap: 12px; align-items: center; padding: 14px 16px; background: #FFF1D6; border-radius: 14px; margin: 10px">${retrato('carolina', 48)}<div><p style="font-weight: 700">Hija Carolina</p><p style="font-size: 14px">¿Hablamos a la once?</p></div></div>
        <div style="display: flex; gap: 12px; align-items: center; padding: 14px 26px">${retrato('tomas', 48)}<div><p style="font-weight: 700">Nieto Tomás</p><p style="font-size: 14px">Abuela, ¿me manda la receta?</p></div></div>
        <div style="display: flex; gap: 12px; align-items: center; padding: 14px 26px">${retrato('carmen', 48)}<div><p style="font-weight: 700">Comadre Lucía</p><p style="font-size: 14px">Mañana paso a verla</p></div></div>
      </div>`;
    case 'chat': return `<div style="background: #1F6E42; color: #FFFFFF; padding: 40px 12px 12px; display: flex; align-items: center; gap: 10px">${icono('back', 22)}${retrato('carolina', 40)}<p style="font-weight: 700; flex-grow: 1">Hija Carolina</p><span class="pulse" style="display: inline-flex; width: 46px; height: 46px; border-radius: 12px; background: #FFF1D6; color: #1F6E42; align-items: center; justify-content: center">${icono('video', 28)}</span>${icono('call', 22)}</div>
      <div style="flex-grow: 1; background: #F3EDE3; padding: 18px 14px; display: flex; flex-direction: column; gap: 10px">
        <p style="align-self: flex-start; background: #FFFFFF; padding: 10px 14px; border-radius: 14px; max-width: 80%">Mamá, ¿hablamos a la once?</p>
        <p style="align-self: flex-end; background: #DFF2D4; padding: 10px 14px; border-radius: 14px; max-width: 80%">Sí, mijita. Te llamo con video.</p>
      </div>`;
    case 'call': return `<div style="height: 100%; background: #2B1D14; color: #FFF8EE; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 18px; padding: 24px">${retrato('carolina', 170)}<p style="font-size: 22px; font-weight: 700">Hija Carolina</p><p>Llamando…</p></div>`;
    case 'eyes': return `<div style="height: 100%; background: #9A6342; position: relative; display: flex; align-items: center; justify-content: center">${retrato('carolina', 250)}
      <div class="pulse" style="position: absolute; right: 14px; top: 40px; width: 92px; height: 124px; border-radius: 14px; overflow: hidden; border: 3px solid #FFFFFF; background: #F6D9C4; display: flex; align-items: center; justify-content: center">${retrato('rosa', 84)}</div>
      <p style="position: absolute; left: 14px; bottom: 20px; right: 14px; background: rgba(43,29,20,.85); color: #FFF8EE; padding: 10px 12px; border-radius: 12px; font-size: 15px">En el cuadrito chico se ve usted.</p></div>`;
    case 'end': return `<div style="height: 100%; background: #9A6342; position: relative; display: flex; align-items: center; justify-content: center">${retrato('carolina', 230)}
      <div style="position: absolute; left: 0; right: 0; bottom: 28px; display: flex; justify-content: center; gap: 22px">
        <span style="width: 58px; height: 58px; border-radius: 50%; background: rgba(255,255,255,.25); color: #FFFFFF; display: flex; align-items: center; justify-content: center">${icono('mic', 28)}</span>
        <span class="pulse" style="width: 70px; height: 70px; border-radius: 50%; background: #C62828; color: #FFFFFF; display: flex; align-items: center; justify-content: center">${icono('call', 32)}</span>
        <span style="width: 58px; height: 58px; border-radius: 50%; background: rgba(255,255,255,.25); color: #FFFFFF; display: flex; align-items: center; justify-content: center">${icono('video', 28)}</span>
      </div></div>`;
    default: return '';
  }
}

// La lista de pasos al costado (hechos, el de ahora y los que faltan) y, si la guía trae
// pantallas de ejemplo, el celular dentro de la tarjeta del paso
function pintarAsideGuia(guia, i) {
  const titulos = (guia.pasos || []).map((p, k) => (guia.titulos || [])[k] || p);
  $('#g-lista').innerHTML = [['Antes de empezar', -1], ...titulos.map((t, k) => [t, k])].map(([t, k]) => {
    const estado = k < i ? 'hecho' : k === i ? 'ahora' : '';
    return `<li class="paso-fila ${estado}"${k === i ? ' aria-current="step"' : ''}><span class="paso-num">${k < i ? icono('check', 20, 3) : k < 0 ? icono('book', 20) : k + 1}</span><span>${k === i ? '<small>Ahora</small>' : ''}${esc(t)}</span></li>`;
  }).join('');
  const k = guia.pantallas && i >= 0 ? guia.pantallas[i] : null;
  $('#g-celular').hidden = !k;
  $('#g-celular').innerHTML = k ? `<div class="celular" role="img" aria-label="Así se ve en su celular"><div class="celular-pantalla">${pantallaCelular(k)}</div></div>` : '';
}

// Lo que SABERES agrega al paso: «Se lo repito», «Más despacio» o la explicación de otra forma.
// Leer el paso tal cual no agrega nada (ya está escrito en grande).
function pintarBurbuja(texto, titulo = '', alternativa = false) {
  $('#g-burbuja').hidden = !titulo;
  $('#g-burbuja').classList.toggle('paso-ayuda-larga', alternativa);
  $('#g-burbuja-titulo').textContent = titulo;
  $('#g-burbuja-texto').textContent = alternativa ? texto : '';
}

function pintarMateriales(guia) {
  const mats = guia.materiales || [];
  const adv = guia.advertencias || [];
  const total = (guia.pasos || []).length;
  $('#g-num').textContent = `${total} pasos`;
  pintarPuntos($('#g-puntos'), total, -1);
  $('#g-puntos').setAttribute('aria-label', `Antes de empezar: 0 de ${total} pasos`);
  $('#g-paso').innerHTML = `<p class="ceja">Antes de empezar</p>
    <h2 class="paso-t">${mats.length ? 'Va a necesitar' : 'Prepárese: vamos a empezar'}</h2>
    ${mats.length ? `<p class="chips">${mats.map(m => `<span>${esc(m)}</span>`).join('')}</p>` : ''}
    ${adv.length ? `<div class="paso-ayuda"><strong>${icono('alert', 20)} Importante</strong>${adv.map(a => `<span>${esc(a)}</span>`).join('')}</div>` : ''}
    <p class="paso-siguiente">Cuando tenga todo a mano, toque <b>«Listo, siguiente»</b>.</p>`;
}

function pintarPasoGuia(guia, i) {
  const total = guia.pasos.length;
  const titulo = (guia.titulos || [])[i];
  const sig = (guia.titulos || [])[i + 1] || guia.pasos[i + 1];
  $('#g-num').textContent = `Paso ${i + 1} de ${total}`;
  pintarPuntos($('#g-puntos'), total, i);
  $('#g-puntos').setAttribute('aria-label', `Paso ${i + 1} de ${total}`);
  $('#g-paso').innerHTML = `<p class="ceja">Paso ${i + 1}</p>
    ${titulo ? `<h2 class="paso-t">${esc(titulo)}</h2><p class="paso-x">${esc(guia.pasos[i])}</p>` : `<p class="paso-x paso-x-grande">${esc(guia.pasos[i])}</p>`}
    <p class="paso-siguiente">${sig ? `Después: <b>${esc(sig)}</b>` : 'Es el último paso.'}</p>`;
}

// Lee un texto y espera «listo»; atiende repetir, más lento y dudas
async function leerHastaListo(g, texto, paso) {
  pintarBurbuja(texto);
  await hablar(texto);
  while (true) {
    const orden = await esperarOrden();
    if (orden.tipo === 'listo') return;
    if (orden.tipo === 'repetir') {
      pintarBurbuja(texto, 'Se lo repito, sin apuro');
      await hablar(texto);
    } else if (orden.tipo === 'lento') {
      velocidadVoz = 0.75;
      pintarBurbuja(texto, 'Se lo digo más despacio');
      await hablar(texto);
    } else if (orden.tipo === 'esperar') {
      pintarBurbuja('', 'No hay apuro. Cuando quiera seguir, dígame «listo».');
      await hablar('No hay apuro. Cuando quiera seguir, dígame «listo».');
    } else {
      const r = await pensar(post('/api/ayuda', { guia: guiaActual, paso, duda: orden.texto || 'No entendí' }));
      vigente(g);
      const explicacion = r?.texto || `Se lo leo otra vez, con calma. ${texto}`;
      pintarBurbuja(explicacion, 'Se lo explico de otra forma', true);
      await hablar(`${explicacion} Cuando quiera seguir, dígame «listo».`);
    }
  }
}

async function correrGuia(g, guia) {
  if (!requiereUsuario()) return;
  guiaActual = guia;
  const pasos = guia.pasos || [];
  $('#g-titulo').textContent = guia.titulo;
  $('#g-autor').textContent = `Una guía de ${guia.autor}${guia.edad ? ', ' + guia.edad : ''}${guia.comuna ? ' · ' + guia.comuna : ''} · ${textoAprendieron(guia.aprendieron)}`;
  pintarMateriales(guia);
  pintarAsideGuia(guia, -1);

  const mats = guia.materiales || [];
  const intro = `${guia.titulo}. Una guía de ${guia.autor}${guia.comuna ? ', de ' + guia.comuna : ''}. `
    + (guia.advertencias?.length ? 'Algo importante: ' + guia.advertencias.join(' ') + ' ' : '')
    + (mats.length ? `Va a necesitar: ${listaConY(mats)}. ` : '')
    + 'Cuando tenga todo a mano, dígame «listo» y empezamos.';
  await leerHastaListo(g, intro, 'Materiales: ' + mats.join(', '));

  for (let i = 0; i < pasos.length; i++) {
    pintarPasoGuia(guia, i);
    pintarAsideGuia(guia, i);
    const titulo = (guia.titulos || [])[i];
    const dicho = (guia.dichos || [])[i] || pasos[i];
    await leerHastaListo(g, `Paso ${i + 1}. ${titulo ? titulo + '. ' : ''}${dicho}`, pasos[i]);
  }
  irAPantalla('logro', { guia });
  await flujoLogro(g, guia);
}

/* =========================================================
   D3 · ¡Lo logró!
   ========================================================= */
async function flujoLogro(g, guia) {
  if (!requiereUsuario()) return;
  $('#d3-titulo').textContent = `¡Lo logró, ${primerNombre(usuario.nombre)}!`;
  $('#d3-texto').textContent = 'Un momento: estoy guardando su certificado…';
  const cajaCertificado = $('#d3-certificado');
  cajaCertificado.hidden = true;
  cajaCertificado.innerHTML = '';
  const finalizacion = await pensar(post('/api/completar', datosParaCompletar(guia, usuario.nombre)));
  vigente(g);
  if (!finalizacion?.certificado) throw new Error(finalizacion?.error || 'No se pudo emitir el certificado');
  if (finalizacion.aprendieron != null) guia.aprendieron = finalizacion.aprendieron;
  pintarCertificadoEntregado(cajaCertificado, finalizacion.certificado);
  const consejo = (guia.consejos || [])[0];
  const texto = (guia.logro || `Terminó «${guia.titulo}». ¡Muy bien hecho!`) + (consejo ? ` Un consejo de ${nombreAutor(guia.autor)}: ${consejo}` : '');
  $('#d3-texto').textContent = texto;
  await hablar('¡Lo logró! ' + texto + ' Su certificado ya está guardado en la plataforma y puede descargarlo cuando quiera.');

  if (!esMia(guia)) {
    const pn = nombreAutor(guia.autor);
    $('#d3-texto').textContent = `¿Quiere darle las gracias ${aQuien(pn)}? Le llega un mensaje por WhatsApp.`;
    await hablar(`¿Quiere darle las gracias ${aQuien(pn)}? Le llega un mensaje por WhatsApp.`);
    if (await confirmar({ si: 'Sí, dar las gracias', no: 'No, gracias', iconoSi: 'heart', iconoNo: 'x', vozSi: ['gracias'], vozNo: ['no gracias'] })) {
      await pensar(post('/api/agradecer', { guiaId: guia.id, aprendiz: usuario.nombre, mensaje: '¡Gracias por enseñarme!' }));
      vigente(g);
      $('#d3-texto').textContent = `Le enviamos su agradecimiento ${aQuien(pn)} 💌`;
      await hablar(`Le enviamos su agradecimiento ${aQuien(pn)}.`);
    }
  }
  const destino = await elegir([
    { texto: 'Aprender otra cosa', clase: 'btn-p', valor: 'aprender', voz: ['aprender', 'otra cosa'] },
    { texto: 'Ver mis certificados', clase: 'btn-s', icono: 'award', valor: 'certificados', voz: ['certificado', 'mis certificados'] },
    { texto: volverA('inicio'), clase: 'btn-s', icono: 'home', valor: 'inicio', voz: ['inicio', 'volver'] }
  ]);
  return abrir(destino);
}

/* =========================================================
   E1 · Enseñar (grabar)
   ========================================================= */
// trasFalla: se vuelve aquí después de una subida que falló (sin repetir la introducción ni borrar lo escrito)
// relato: lo que ya contó (para corregirlo o grabar de nuevo sin perderlo) · aviso: queda escrito arriba del botón
async function flujoEnsenar(g, { trasFalla = false, relato: previo = null, aviso = '' } = {}) {
  if (!requiereUsuario()) return;
  // Puede enseñar lo que quiera: no se da por hecho el tema que dijo al registrarse
  $('#e1-tiempo').textContent = '00:00';
  $('#e1-estado').textContent = 'Listo para grabar';
  if (previo !== null) $('#transcripcion').value = previo;
  else if (!trasFalla) $('#transcripcion').value = '';
  $('#btn-terminar').disabled = !normal($('#transcripcion').value);
  $('#e1-aviso').hidden = !aviso;
  $('#e1-aviso').textContent = aviso;
  micEstado($('#e1-mic'), 'idle');
  if (aviso) await hablar(aviso);
  else if (!trasFalla && previo === null) await hablar('Cuénteme qué quiere enseñar y cómo se hace, como si se lo explicara a un nieto. Puede ser cualquier cosa que sepa hacer. No se preocupe si se equivoca o se sale del tema. Yo ordeno todo después. Toque «Empezar a grabar» cuando esté listo, y «Terminé» cuando acabe.');
  const relato = await grabarHastaQueToque();
  $('#e1-aviso').hidden = true;
  if (normal(relato).split(' ').filter(Boolean).length < 4) {
    // Lo escrito se conserva: solo falta contar un poco más
    return flujoEnsenar(g, { relato, aviso: 'No alcancé a escuchar lo suficiente. Cuente un poco más (cómo se hace, paso a paso) y toque «Terminé».' });
  }
  irAPantalla('ordenando', { relato });
  await flujoOrdenando(g, { relato });
}

/* =========================================================
   E1b · Subir un audio o video (plan B sin WhatsApp)
   ========================================================= */
// Vercel no deja pasar más de ~4,5 MB por petición: archivos más grandes se mandan por WhatsApp
const LIMITE_SUBIDA_MB = 4;

function enviarArchivo(datos, alTerminarSubida) {
  return new Promise((res, rej) => {
    const x = new XMLHttpRequest();
    x.open('POST', '/api/subir-curso');
    if (usuario?.token) x.setRequestHeader('Authorization', `Bearer ${usuario.token}`);
    x.upload.onload = alTerminarSubida;
    x.onload = () => { try { res(JSON.parse(x.responseText)); } catch (e) { rej(new Error('Respuesta ' + x.status)); } };
    x.onerror = () => rej(new Error('Sin conexión'));
    x.send(datos);
  });
}

function subirCurso() {
  const input = $('#e1-archivo');
  const archivo = input.files[0];
  input.value = '';
  if (!archivo || !usuario) return;
  if (!modoMock && archivo.size > LIMITE_SUBIDA_MB * 1024 * 1024) {
    const aviso = `Ese archivo es muy grande para subirlo aquí (más de ${LIMITE_SUBIDA_MB} MB). Mándelo por WhatsApp, o grabe un audio más corto.`;
    $('#e1-subida-estado').textContent = aviso;
    hablar(aviso).catch(() => {});
    return;
  }
  ejecutar(async (g) => {
    const btn = $('#btn-subir'), estado = $('#e1-subida-estado');
    const pintar = (t) => { btn.querySelector('span').textContent = t || 'Subir un audio o video'; estado.textContent = t; };
    let fallo = false;
    btn.classList.add('ocupado');
    input.disabled = true;
    try {
      pintar('Subiendo…');
      hablar('Estoy recibiendo su grabación. Deme un momentito.').catch(() => {});
      let guia;
      if (modoMock) {
        await pausa(900);
        pintar('Ordenando su curso…');
        guia = await window.MOCK.api('POST', '/api/ensenar', { relato: RELATO_DEMO }, usuario);
        guia.media = { tipo: archivo.type.startsWith('video/') ? 'video' : 'audio', url: URL.createObjectURL(archivo) };
      } else {
        const datos = new FormData();
        datos.append('archivo', archivo);
        datos.append('autor', usuario.nombre || '');
        datos.append('comuna', usuario.comuna || '');
        guia = await enviarArchivo(datos, () => {
          pintar('Ordenando su curso…');
          hablar('Ya la recibí. Ahora estoy ordenando su curso. Tómese un tecito mientras tanto.').catch(() => {});
        });
      }
      vigente(g);
      // El backend ya escribe sus errores para la persona («No alcancé a entender…», «Ahora no pude escuchar…»)
      if (!guia || guia.error || !Array.isArray(guia.pasos)) throw Object.assign(new Error(guia?.error || 'sin guía'), { paraPersona: guia?.error });
      irAPantalla('guia-creada', { guia, nueva: true });
      await flujoGuiaCreada(g, { guia, nueva: true });
    } catch (e) {
      if (e === CANCELADO) throw e;
      console.warn('[SABERES] subir curso:', e.message);
      fallo = true;
      const aviso = e.paraPersona || 'Disculpe, no pude armar su curso con ese archivo. No es su culpa. Probemos de nuevo.';
      estado.textContent = aviso;
      await hablar(aviso);
    } finally {
      btn.classList.remove('ocupado');
      btn.querySelector('span').textContent = 'Subir un audio o video';
      input.disabled = false;
    }
    // La subida reemplazó al flujo de «Enseñar»: si falló, se retoma para que pueda grabar o escribir
    if (fallo && g === generacion) ejecutar((g2) => flujoEnsenar(g2, { trasFalla: true }));
  });
}

/* =========================================================
   E2 · Ordenando
   ========================================================= */
const TAREAS_E2 = ['Escuché su explicación', 'Separando los materiales', 'Ordenando los pasos', 'Agregando sus consejos'];

function pintarTareas(hechas) {
  $('#e2-tareas').innerHTML = TAREAS_E2.map((t, i) => {
    const estado = i < hechas ? 'hecho' : i === hechas ? 'ahora' : '';
    const ico = i < hechas ? icono('check', 22, 3) : i === hechas ? '<span class="spin"></span>' : '';
    return `<li class="tarea ${estado}"><span class="paso-num">${ico}</span><span>${t}</span></li>`;
  }).join('');
}

async function flujoOrdenando(g, { relato }) {
  if (!requiereUsuario()) return;
  pintarTareas(0);
  const pedido = post('/api/ensenar', { relato });
  hablar('Estoy ordenando su guía. Tómese un tecito mientras tanto.').catch(() => {});
  for (let i = 1; i <= 3; i++) { await pausa(900); vigente(g); pintarTareas(i); }
  const guia = await pensar(pedido);
  vigente(g);
  pintarTareas(4);
  await pausa(500);
  vigente(g);
  if (!guia || guia.error || !Array.isArray(guia.pasos)) {
    const aviso = `${guia?.error || 'No pude ordenar su guía esta vez.'} No es su culpa: lo que contó no se perdió.`;
    await hablar(`Disculpe. ${aviso} ¿Probamos de nuevo?`);
    const otraVez = await confirmar({ si: 'Sí, grabar de nuevo', no: volverA('inicio'), iconoNo: 'home', vozNo: ['volver', 'inicio'], aviso });
    // «Grabar de nuevo» vuelve con lo que contó: puede seguir, corregir o mandarlo otra vez
    return otraVez ? abrir('ensenar', { relato }) : abrir('inicio');
  }
  irAPantalla('guia-creada', { guia, nueva: true, relato });
  await flujoGuiaCreada(g, { guia, nueva: true, relato });
}

/* =========================================================
   E3 · Guía creada
   ========================================================= */
function iconoMaterial(t) {
  const n = normal(t);
  if (/harina|arroz|bol/.test(n)) return 'bowl';
  if (/manteca|aceite|cuchar|mantequilla/.test(n)) return 'spoon';
  if (/\bsal\b|azucar/.test(n)) return 'salt';
  if (/agua|leche|cola/.test(n)) return 'drop';
  if (/levadura|semilla|almacigo|planta/.test(n)) return 'sprout';
  if (/pano|trapo|toalla/.test(n)) return 'cloth';
  if (/horno|fuego|gas|cocina/.test(n)) return 'flame';
  if (/lana|palillo|ovillo/.test(n)) return 'yarn';
  if (/aguja|hilo|tijera|cuchillo/.test(n)) return 'scissors';
  if (/celular|telefono|internet|wifi/.test(n)) return 'phone';
  if (/tierra|macet|piedr|hoja/.test(n)) return 'leaf';
  if (/destornillador|martillo|tornillo|lija|enchufe/.test(n)) return 'wrench';
  return 'check';
}

// Ilustración del diseño si la guía es de pan
function ilustracionDe(guia) {
  if (guia.ilustracion) return guia.ilustracion;
  return guia.categoria === 'cocina' && /\bpan\b/.test(normal(guia.titulo)) ? 'pan' : null;
}

function pintarGuiaCreada(guia) {
  const c = cat(guia);
  const revision = guia.estado === 'en revisión';
  $('#e3-estado').textContent = revision ? 'En revisión · una persona del equipo la revisará' : 'Borrador · revíselo y publique';
  $('#e3-cat').textContent = guia.categoria === 'historias' ? 'Lección de vida' : `Guía de ${c.nombre.toLowerCase()}`;
  $('#e3-titulo').textContent = guia.titulo;
  $('#e3-retrato').innerHTML = avatar(guia, 40);
  $('#e3-autor').textContent = `Por ${guia.autor}${guia.edad ? ', ' + guia.edad : ''}${guia.comuna ? ' · ' + guia.comuna : ''}`;
  const media = $('#e3-media');
  media.innerHTML = bloqueMedia(guia);
  media.hidden = !media.innerHTML;
  const pills = [`Nivel: ${(guia.nivel || 'Principiante').toLowerCase()}`];
  if (guia.duracion) pills.push(guia.duracion);
  if (guia.rinde) pills.push(`Rinde ${guia.rinde}`);
  $('#e3-pills').innerHTML = pills.map(t => `<span>${esc(t)}</span>`).join('');
  const mats = guia.materiales || [];
  $('#e3-mats').innerHTML = mats.length ? mats.map(m => `<li>${esc(m)}</li>`).join('') : '<li>No necesita materiales especiales.</li>';
  $('#e3-pasos').innerHTML = (guia.pasos || []).map((p, i) => {
    const t = (guia.titulos || [])[i];
    return `<li>${t ? `<h3>${esc(t)}</h3>` : ''}<p>${esc(p)}</p></li>`;
  }).join('');
  const consejos = guia.consejos || [], adv = guia.advertencias || [];
  $('#e3-extra').innerHTML =
    (consejos.length ? `<section class="nota nota-consejo"><h3>${icono('bulb', 20)}Consejos de ${esc(nombreAutor(guia.autor))}</h3><ul>${consejos.map(x => `<li>«${esc(x.replace(/\.$/, ''))}.»</li>`).join('')}</ul></section>` : '') +
    (adv.length ? `<section class="nota nota-adv"><h3>${icono('alert', 20)}Advertencias</h3><ul>${adv.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>` : '');
}

function textoGuiaCompleta(guia) {
  return `${guia.titulo}. ` + (guia.materiales?.length ? `Materiales: ${listaConY(guia.materiales)}. ` : '')
    + (guia.pasos || []).map((p, i) => `Paso ${i + 1}: ${p}`).join(' ');
}

// relato: lo que contó la persona, para «Corregir lo que dije» sin empezar de cero
async function flujoGuiaCreada(g, { guia, nueva, relato = null }) {
  if (!requiereUsuario()) return;
  pintarGuiaCreada(guia);
  await hablar(guia.resumen_voz || `Esta es su guía: ${guia.titulo}.`);
  // Si quedó en revisión porque la IA no respondió, resumen_voz ya lo explica (no es un tema delicado)
  if (guia.estado === 'en revisión' && !/revisar/i.test(guia.resumen_voz || '')) {
    await hablar('Como su guía habla de un tema delicado, una persona del equipo la va a revisar antes de publicarla. Es solo para cuidar a quienes la lean. Muchas gracias por su paciencia.');
  }
  await hablar('¿La publico así? Si está bien, toque «Publicar mi guía».');
  let aviso = '';
  while (true) {
    const v = await elegir([
      { texto: 'Publicar mi guía', clase: 'btn-p principal', icono: 'check', valor: 'publicar', voz: ['publica', 'si', 'esta bien', 'asi esta bien', 'dale'] },
      { texto: 'Escucharla', clase: 'btn-s', icono: 'speaker', valor: 'escuchar', voz: ['escuch', 'leer', 'leela'] },
      // Un «no» suelto no borra la guía: hay que pedir corregir
      { texto: 'Corregir lo que dije', clase: 'btn-s', icono: 'edit', valor: 'corregir', voz: ['corregir', 'corrig', 'cambiar algo', 'cambiar lo que'] }
    ], { aviso });
    aviso = '';
    if (v === 'escuchar') { await hablar(textoGuiaCompleta(guia)); continue; }
    if (v === 'corregir') {
      if (nueva) await post('/api/descartar', { id: guia.id });
      vigente(g);
      return abrir('ensenar', relato
        ? { relato, aviso: 'Aquí está lo que me contó. Corrija o agregue lo que quiera y toque «Terminé».' }
        : { aviso: 'Cuénteme de nuevo, con calma, y toque «Terminé» cuando acabe.' });
    }
    if (nueva) {
      const r = await pensar(post('/api/publicar', { id: guia.id }));
      vigente(g);
      if (!r || r.error) {
        aviso = `${r?.error || 'No pude publicar su guía.'} Su guía no se perdió: toque «Publicar mi guía» para intentarlo de nuevo.`;
        await hablar(aviso);
        continue;
      }
      if (r.estado) guia.estado = r.estado;
    }
    usuario.ensenados = (Number(usuario.ensenados) || 0) + 1;
    irAPantalla('publicada', { guia });
    return flujoPublicada(g, { guia });
  }
}

/* =========================================================
   E4 · Publicada
   ========================================================= */
async function flujoPublicada(g, { guia }) {
  if (!requiereUsuario()) return;
  const revision = guia.estado === 'en revisión';
  $('#e4-titulo').textContent = revision ? 'Su guía quedó en revisión.' : 'Su guía ya está disponible.';
  // Solo se promete el WhatsApp si la persona dejó su número al registrarse
  const conWhatsapp = Boolean(usuario?.telefono);
  $('#e4-dice').textContent = revision
    ? 'Apenas la revisemos, quedará publicada con su nombre.'
    : conWhatsapp
      ? 'Le avisaremos por WhatsApp cuando alguien aprenda de usted.'
      : 'Cuando alguien aprenda de usted, lo verá en «Mis guías y gracias».';
  $('#e4-tarjeta').innerHTML = `<div class="gcard gcard-grande tono-${TONOS[guia.categoria] || 'hogar'}">
      <span class="gcard-arriba"><span class="etq">${revision ? 'En revisión' : 'Publicada hoy'}</span><span class="etq">${esc(cat(guia).nombre)}</span></span>
      <span class="gcard-t">${esc(guia.titulo)}</span>
      <span class="gcard-pie"><span class="gcard-autor">${esc(guia.autor)}${guia.edad ? ', ' + guia.edad : ''}<span>${guia.comuna ? esc(guia.comuna) : 'Con su voz'}</span></span></span>
    </div>`;
  await hablar(`${$('#e4-titulo').textContent} ${$('#e4-dice').textContent} ¡Gracias por compartir lo que sabe, ${primerNombre(usuario.nombre)}!`);
  const v = await elegir([
    ...(revision ? [] : [{ texto: 'Ver cómo la ven', clase: 'btn-p', icono: 'next', valor: 'joven', voz: ['ver como', 'ver'] }]),
    { texto: volverA('inicio'), clase: 'btn-s', icono: 'home', valor: 'inicio', voz: ['inicio', 'volver'] }
  ]);
  return v === 'joven' ? abrir('guia-joven', { guia }) : abrir('inicio');
}

/* =========================================================
   F1 · Mi historia (el sueño pendiente)
   ========================================================= */
async function flujoMiHistoria(g) {
  if (!requiereUsuario()) return;
  const guias = await traerGuias();
  vigente(g);
  const mias = guias.filter(esMia);
  const { hitos, logrados } = calcularHitos(mias);
  const sueno = usuario.sueno || '';
  const verbo = aUsted(fraseSueno(sueno));
  // El título se lo dice SABERES (en «usted»); la cita de abajo («Usted nos contó: …») queda con sus palabras
  $('#f1-titulo').innerHTML = sueno
    ? `${verbo ? `Usted quería ${esc(verbo)}.` : `Usted soñaba con: ${esc(aUsted(sueno.toLowerCase()))}.`} <span style="color: #8E3717">Nunca es tarde.</span>`
    : 'Su historia también enseña. <span style="color: #8E3717">Nunca es tarde.</span>';
  $('#f1-cita').innerHTML = sueno
    ? `Usted nos contó: <strong>«${esc(sueno)}.»</strong> ${mias.length ? 'Ya está enseñando. ' : ''}Este es su camino.`
    : 'Cada guía que enseña y cada historia que cuenta acompaña a alguien. Este es su camino.';
  $('#f1-ilus').innerHTML = ilustracion('pizarra', temaPizarra());
  $('#f1-logrados').querySelector('span').textContent = `${logrados} de 5 pasos logrados`;
  $('#f1-avance').style.width = logrados ? ((logrados - 1) * 20 + (logrados < 5 ? 10 : 0)) + '%' : '0';
  $('#f1-hitos').innerHTML = hitos.map((h, i) => {
    const done = h.estado === 'done', next = h.estado === 'next';
    const bg = done ? '#5B7B3A' : '#FFFFFF', fg = done ? '#FFFFFF' : next ? '#8E3717' : '#6B5A4C', bd = done ? '#5B7B3A' : next ? '#A9461F' : '#D9C3A5';
    const pbg = done ? '#E6EEDC' : next ? '#F8E0CC' : '#F3EDE3', pfg = done ? '#2F451A' : next ? '#8E3717' : '#4A3B30';
    return `<li class="hito"><span class="hito-circulo ${next ? 'pulse' : ''}" style="background: ${bg}; color: ${fg}; border: 4px solid ${bd}">${done ? icono('check', 44, 2.6) : i + 1}</span>
      <span class="hito-texto">${h.t}</span><span class="pill" style="background: ${pbg}; color: ${pfg}">${done ? 'Logrado' : next ? 'Siguiente' : 'Pendiente'}</span></li>`;
  }).join('');
  // Si ya grabó una lección, no se le pide «grabar una lección» como si faltara
  $('#f1-sig-titulo').textContent = usuario.leccion ? 'Grabar otra lección de vida' : 'Grabar una lección de vida';
  $('#f1-sig-boton').textContent = usuario.leccion ? 'Grabar otra lección' : 'Grabar mi lección';
  await hablar(`${$('#f1-titulo').textContent} ${logrados ? `Ya logró ${logrados} de 5 pasos.` : 'Su camino empieza con el primer paso.'}`);
}

/* =========================================================
   F2 · Lección de vida
   ========================================================= */
function pintarLeccion(l) {
  $('#f2-tarjeta').innerHTML = `
    <div style="display: flex; gap: 20px; align-items: center; flex-wrap: wrap">
      ${avatar(usuario, 88)}
      <div style="flex-grow: 1"><p style="font-weight: 700; color: #8E3717; font-size: .85em">Lección de vida de ${esc(usuario.nombre)}${usuario.edad ? ', ' + usuario.edad : ''}</p><h1 id="f2-titulo" tabindex="-1" style="font-size: 1.9em; line-height: 1.1">«${esc(l.titulo)}»</h1></div>
      <div class="row" style="gap: 8px">${(l.etiquetas || []).map(t => `<span class="pill" style="background: #F6EBDA">${esc(t)}</span>`).join('')}</div>
    </div>
    <div class="g2" style="margin-top: 32px; gap: 20px">
      <section class="bloque" style="background: #F8E0CC"><h2 style="color: #8E3717">1 · Situación</h2><p>${esc(l.situacion)}</p></section>
      <section class="bloque" style="background: #E6EEDC"><h2 style="color: #2F451A">2 · Qué hice</h2><p>${esc(l.hice)}</p></section>
      <section class="bloque" style="background: #FBEACB"><h2 style="color: #6B4A0E">3 · Qué aprendí</h2><p>${esc(l.aprendi)}</p></section>
      <section class="bloque dark" style="background: #2B1D14; color: #FFF8EE"><h2 style="color: #E3A72F">4 · Mi consejo</h2><p style="font-weight: 700">${esc(l.consejo)}</p></section>
    </div>`;
}

async function flujoLeccion(g) {
  if (!requiereUsuario()) return;
  $('#f2-grabar').hidden = false;
  $('#f2-resultado').hidden = true;
  await hablar('Cuénteme un momento difícil de su vida y qué aprendió de él. Yo lo ordeno en cuatro partes para que cualquier persona lo entienda. Cuando termine, toque el micrófono.');
  const r = await pedirRespuesta({ etiqueta: 'O escriba su historia', boton: 'Ordenar mi historia', continuo: true });
  const leccion = await pensar(post('/api/lecciones', { relato: r.texto }));
  vigente(g);
  if (!leccion || leccion.error) {
    const aviso = `${leccion?.error || 'No pude ordenar su historia esta vez.'} No es su culpa.`;
    await hablar(`${aviso} ¿Probamos de nuevo?`);
    const otraVez = await confirmar({ si: 'Sí, contar de nuevo', no: volverA('inicio'), iconoNo: 'home', vozNo: ['volver', 'inicio'], aviso });
    return abrir(otraVez ? 'leccion' : 'inicio');
  }
  usuario.leccion = true;
  $('#f2-grabar').hidden = true;
  $('#f2-resultado').hidden = false;
  pintarLeccion(leccion);
  window.scrollTo(0, 0);
  $('#f2-titulo').focus({ preventScroll: true });
  await hablar(`Así quedó su lección. Le puse el título con sus propias palabras: «${leccion.titulo}».`);
  // Si compartir falla, se queda aquí con su lección y puede intentarlo de nuevo
  let aviso = '';
  while (true) {
    const v = await elegir([
      { texto: aviso ? 'Intentar de nuevo' : 'Compartir con quienes viven lo mismo', clase: 'btn-p', icono: aviso ? 'repeat' : 'users', valor: 'compartir', voz: ['compart', 'intent', 'si', 'dale'] },
      { texto: 'Contarla de nuevo', clase: 'btn-s', icono: 'edit', valor: 'cambiar', voz: ['cambi', 'corrig', 'de nuevo'] }
    ], { aviso });
    if (v === 'cambiar') return abrir('leccion');
    const compartida = await pensar(post('/api/publicar-leccion', { id: leccion.id }));
    vigente(g);
    if (compartida && !compartida.error) break;
    aviso = `${compartida?.error || 'No pude compartir su lección.'} Su lección no se perdió.`;
    await hablar(`${aviso} Toque «Intentar de nuevo».`);
  }
  const listo = el(`<div class="card fade" style="width: 100%; padding: 28px; display: flex; gap: 20px; align-items: center; flex-wrap: wrap; background: #EEF3E6; border-color: #B9CBA0">
      <span class="circulo-ok" style="width: 64px; height: 64px; box-shadow: none">${icono('check', 36)}</span>
      <p style="flex-grow: 1; font-weight: 700; font-size: 1.1em">Listo. Su lección ya acompaña a quienes viven lo mismo.</p>
    </div>`);
  ponerControles(listo);
  await hablar('Listo. Su lección ya acompaña a quienes viven lo mismo.');
  const fin = await elegir([
    { texto: 'Ver cómo la ven', clase: 'btn-o', valor: 'ver', voz: ['ver'] },
    { texto: volverA('inicio'), clase: 'btn-s', icono: 'home', valor: 'inicio', voz: ['inicio', 'volver'] }
  ]);
  return fin === 'ver' ? abrir('experiencia') : abrir('inicio');
}

/* =========================================================
   G · Mis guías y gracias
   ========================================================= */
function pintarCelular(gracias) {
  const ahora = new Date();
  const hora = ahora.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
  const fecha = ahora.toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
  const [g1, g2] = gracias;
  const pn = primerNombre(usuario.nombre);
  $('#mg-celular-titulo').textContent = `Lo que le llega ${aQuien(pn)} en su celular`;
  $('#mg-celular').setAttribute('aria-label', g1 ? `Celular con una notificación de WhatsApp: ${g1.nombre} aprendió su ${g1.guia} gracias a usted` : 'Celular sin notificaciones todavía');
  $('#mg-celular').innerHTML = `<div class="celular-bloqueo-pantalla">
      <p style="font-size: 18px">${esc(fecha)}</p>
      <p style="font-size: 76px; font-weight: 700; line-height: 1; margin-top: 6px">${hora}</p>
      ${g1 ? `<div class="notif notificacion" style="margin-top: 36px">
        <div style="display: flex; align-items: center; gap: 8px; font-size: 14px"><span class="wa-ico">${icono('chat', 16)}</span><span style="font-weight: 700">WhatsApp</span><span style="margin-left: auto">ahora</span></div>
        <p style="font-weight: 700; margin-top: 10px; font-size: 17px">SABERES</p>
        <p style="margin-top: 4px; font-size: 18px; font-weight: 700; line-height: 1.25">${esc(g1.nombre)} aprendió su ${esc(g1.guia)} gracias a usted.</p>
        <p style="margin-top: 8px; font-size: 16px">Le dejó un mensaje: «${esc(g1.mensaje)}»</p>
      </div>` : `<div class="notificacion" style="margin-top: 36px; background: rgba(255,253,248,.88)"><p style="font-size: 16px">Cuando alguien aprenda de usted, le llegará un WhatsApp aquí.</p></div>`}
      ${g2 ? `<div class="notif2 notificacion" style="margin-top: 12px; background: rgba(255,253,248,.88); box-shadow: none">
        <div style="display: flex; align-items: center; gap: 8px; font-size: 14px"><span class="wa-ico">${icono('chat', 16)}</span><span style="font-weight: 700">WhatsApp</span><span style="margin-left: auto">${esc(g2.cuando || '')}</span></div>
        <p style="margin-top: 8px; font-size: 16px"><strong>SABERES:</strong> ${esc(g2.nombre)}${g2.edad ? ', ' + g2.edad : ''}, también le dio las gracias.</p>
      </div>` : ''}
    </div>`;
}

function textoGracias(gracias) {
  return gracias.map(x => `${x.nombre}${x.edad ? ', de ' + x.edad + ' años' : ''}, aprendió su ${x.guia} gracias a usted. Le dice: ${x.mensaje}`).join(' ');
}

async function flujoMisGuias(g) {
  if (!requiereUsuario()) return;
  const guias = await traerGuias();
  vigente(g);
  const mias = guias.filter(esMia);
  const total = mias.reduce((s, x) => s + (Number(x.aprendieron) || 0), 0);
  const frase = total === 1 ? 'persona aprendió con usted' : 'personas aprendieron con usted';
  $('#contador-texto').innerHTML = `<span id="contador-numero">${total}</span> ${frase}`;

  const lista = $('#lista-mis-guias');
  lista.innerHTML = '';
  if (!mias.length) {
    lista.append(el('<li class="card mi-guia"><p>Todavía no tiene guías. Lo que usted sabe le puede servir a mucha gente.</p></li>'));
    lista.append(boton('Quiero enseñar', 'btn-p', () => abrir('ensenar'), 'board'));
  }
  mias.forEach(guia => {
    const c = cat(guia);
    const leccion = guia.categoria === 'historias';
    const fecha = guia.estado === 'en revisión' ? 'En revisión' : guia.publicada ? `Publicada el ${guia.publicada}` : 'Publicada hoy';
    lista.append(el(`<li class="card mi-guia">
        <span class="icono-caja" style="width: 64px; height: 64px; border-radius: 18px; background: ${c.bg}; color: ${c.fg}">${icono(iconoGuia(guia), 36)}</span>
        <div style="flex-grow: 1; min-width: 200px"><p style="font-weight: 700; font-size: 1.1em">${esc(guia.titulo)}</p><p style="font-size: .85em">${esc(fecha)}</p></div>
        <p class="mi-guia-num"><span style="font-size: 1.6em">${Number(guia.aprendieron) || 0}</span><br><span style="font-size: .85em">${Number(guia.aprendieron) === 1 ? (leccion ? 'persona la guardó' : 'persona aprendió') : (leccion ? 'personas la guardaron' : 'personas aprendieron')}</span></p>
      </li>`));
    // Su guía, tal como la ven quienes aprenden
    lista.lastElementChild.append(boton('Ver guía', 'btn-s btn-sm', () => abrir('guia-joven', { guia }), 'play'));
  });

  const gracias = await traerGracias();
  vigente(g);
  $('#mg-muro').innerHTML = gracias.length ? gracias.map(x => `<article class="card gracia">
      <div style="display: flex; gap: 14px; align-items: center">${avatar(x, 60)}<p><strong>${esc(x.nombre)}${x.edad ? ', ' + x.edad : ''}</strong>${x.comuna ? ', de ' + esc(x.comuna) : ''}, aprendió su <strong>${esc(x.guia)}</strong> gracias a usted.</p></div>
      <p class="gracia-msg">«${esc(x.mensaje)}»</p>
      <p style="font-size: .85em; font-weight: 700; color: #8E3717">${esc(x.cuando)}</p>
    </article>`).join('') : '<p class="card gracia" style="grid-column: 1 / -1">Cuando alguien aprenda de usted, sus gracias aparecerán aquí.</p>';
  $('#mg-escuchar').onclick = () => hablar(gracias.length ? textoGracias(gracias) : 'Todavía no hay gracias. Cuando alguien aprenda de usted, le avisaremos.', { forzar: true }).catch(() => {});
  pintarCelular(gracias);

  await hablar(`${total} ${frase}. ¡Gracias por compartir lo que sabe!` + (gracias[0] ? ` ${gracias[0].nombre} aprendió su ${gracias[0].guia} gracias a usted.` : ''));
}

/* =========================================================
   Mis cursos: los que completó (con su certificado) y las guías que subió
   ========================================================= */
async function flujoMisCursos(g) {
  if (!requiereUsuario()) return;
  const [datos, guias] = await pensar(Promise.all([
    post('/api/certificados', { propietarioClave: claveCertificados() }),
    traerGuias()
  ]));
  vigente(g);
  const certificados = Array.isArray(datos) ? datos : [];
  const porId = new Map(guias.map(x => [x.id, x]));
  const mias = guias.filter(esMia);
  const nC = certificados.length, nS = mias.length;
  $('#mc-n-completados').innerHTML = `<span data-contar="${nC}">${nC}</span>`;
  $('#mc-t-completados').textContent = nC === 1 ? 'curso completado' : 'cursos completados';
  $('#mc-n-subidos').innerHTML = `<span data-contar="${nS}">${nS}</span>`;
  $('#mc-t-subidos').textContent = 'Mis guías y gracias';
  $('#mc-n-cert').innerHTML = `<span data-contar="${nC}">${nC}</span>`;
  $('#mc-t-cert').textContent = nC === 1 ? 'certificado' : 'certificados';
  window.EFECTOS?.observar($('#mis-cursos'));

  const fila = (guia, titulo, meta, extra = '') => {
    const c = guia ? cat(guia) : { bg: '#F6EBDA', fg: '#2B1D14' };
    return el(`<li class="card mc-item">
        <span class="icono-caja mc-item-ico" style="background: ${c.bg}; color: ${c.fg}">${icono(guia ? iconoGuia(guia) : 'book', 36)}</span>
        <div class="mc-item-texto"><p class="mc-item-titulo">${esc(titulo)}</p><p class="mc-item-meta">${meta}</p></div>
        ${extra}
        <div class="mc-item-acciones"></div>
      </li>`);
  };

  const listaC = $('#mc-lista-completados');
  listaC.innerHTML = '';
  if (!nC) {
    listaC.append(el('<li class="card mc-vacio"><p>Todavía no completa ningún curso. Cuando termine uno, aparece aquí con su certificado.</p></li>'));
    listaC.lastElementChild.append(boton('Elegir algo para aprender', 'btn-p btn-md', () => abrir('aprender'), 'book'));
  }
  certificados.forEach(cert => {
    const guia = porId.get(cert.guiaId);
    const fecha = window.SABERES_CERTIFICADOS?.fechaLarga(cert.emitidoEn) || '';
    const li = fila(guia, cert.cursoTitulo || guia?.titulo || 'Curso',
      `Enseñado por <strong>${esc(cert.autor || guia?.autor || '')}</strong>${fecha ? ` · Completado el ${esc(fecha)}` : ''}`,
      '<span class="pill mc-estado" style="background: #E6EEDC; color: #2F451A">' + icono('check', 18) + 'Completado</span>');
    const acc = li.querySelector('.mc-item-acciones');
    // Una guía propia se ve como la ven otros (nadie se certifica con su propia guía)
    if (guia) acc.append(boton('Repasar', 'btn-s btn-sm', () => abrir(esMia(guia) ? 'guia-joven' : 'guia', { guia }), 'repeat'));
    acc.append(boton('Certificado', 'btn-p btn-sm', () => descargarCertificado(cert), 'download'));
    listaC.append(li);
  });

  irAParteGuardada();
  const dicho = nC ? `Completó ${nC} ${nC === 1 ? 'curso' : 'cursos'}.` : 'Todavía no completa cursos.';
  await hablar(dicho + (nC ? ' Puede repasar un curso o ver sus certificados.' : ' Cuando termine uno, aparece aquí con su certificado.') + ' Lo que enseñó está en «Mis guías y gracias».');
}

/* =========================================================
   Mis certificados
   ========================================================= */
async function flujoCertificados(g) {
  pintarJovenUsuario();
  const datos = await pensar(post('/api/certificados', { propietarioClave: claveCertificados() }));
  vigente(g);
  const certificados = Array.isArray(datos) ? datos : [];
  const lista = $('#lista-certificados');
  lista.innerHTML = '';
  $('#certificados-resumen').textContent = certificados.length
    ? `${certificados.length === 1 ? 'Tiene 1 certificado' : `Tiene ${certificados.length} certificados`}. Puede descargarlos cuando quiera.`
    : 'Cada guía que termine le da un certificado con su nombre.';

  if (!certificados.length) {
    const vacio = el(`<div class="card cert-vacio">
        <span class="cert-vacio-ico" aria-hidden="true">${icono('award', 64)}</span>
        <h2>Todavía no tiene certificados</h2>
        <ol class="cert-vacio-pasos">
          <li><span>1</span>Elija algo que quiera aprender.</li>
          <li><span>2</span>Siga los pasos hasta el final.</li>
          <li><span>3</span>Su certificado aparece aquí, listo para guardar o imprimir.</li>
        </ol>
        <button type="button" class="btn btn-p">${icono('book', 28)}<span>Elegir algo para aprender</span></button>
      </div>`);
    vacio.querySelector('button').addEventListener('click', () => abrir(usuario ? 'aprender' : 'jovenes'));
    lista.append(vacio);
  } else certificados.forEach(certificado => lista.append(tarjetaCertificado(certificado)));
}

/* =========================================================
   Vista Aprender · J1 Explorar (para cualquier persona)
   ========================================================= */
let guiasJovenes = [];

function pintarFiltrosJovenes() {
  const caja = $('#filtros');
  const claves = ['todas', ...Object.keys(CATEGORIAS)];
  caja.innerHTML = '';
  claves.forEach(k => {
    const ocultas = new Set(JSON.parse(leerLocal('saberes-ocultas') || '[]'));
    const vivas = guiasJovenes.filter(x => !ocultas.has(x.id));
    const n = k === 'todas' ? vivas.length : vivas.filter(x => x.categoria === k).length;
    const li = el(`<li><button type="button" class="catbtn ${filtroCategoria === k ? 'on' : ''}" aria-pressed="${filtroCategoria === k}"><span>${k === 'todas' ? 'Todas' : CATEGORIAS[k].nombre}</span><span style="font-size: 15px">${n}</span></button></li>`);
    li.querySelector('button').addEventListener('click', () => { filtroCategoria = k; pintarFiltrosJovenes(); pintarListaJovenes(); });
    caja.append(li);
  });
}

// Palabras que no sirven para buscar («quiero aprender a hacer pan» → «pan»). Igual que VACIAS del backend.
const PALABRAS_VACIAS = new Set(['quiero', 'aprender', 'como', 'hacer', 'para', 'una', 'uno', 'unos', 'unas', 'las', 'los', 'del',
  'que', 'por', 'favor', 'gustaria', 'saber', 'ensename', 'ensenar', 'necesito', 'algo', 'sobre', 'mas', 'menos', 'mis', 'con']);

let ultimaOculta = null;   // la última guía ocultada, para «Deshacer»
function pintarListaJovenes() {
  const palabras = normal($('#buscador').value).split(' ').filter(p => p.length > 2 && !PALABRAS_VACIAS.has(p));
  const ocultas = new Set(JSON.parse(leerLocal('saberes-ocultas') || '[]'));
  const visibles = guiasJovenes.filter(guia => {
    if (ocultas.has(guia.id)) return false;
    if (filtroCategoria !== 'todas' && guia.categoria !== filtroCategoria) return false;
    const texto = normal([guia.titulo, cat(guia).nombre, guia.autor, guia.comuna, ...(guia.materiales || []), ...(guia.claves || [])].join(' '));
    // «sopaipilla» también encuentra «sopaipillas» (y al revés)
    return palabras.every(p => texto.includes(p) || (p.length > 4 && texto.includes(p.slice(0, -1))));
  }).sort((a, b) => esNueva(b) - esNueva(a) || (b.aprendieron || 0) - (a.aprendieron || 0));
  $('#j-cuenta').textContent = `${visibles.length === 1 ? '1 guía' : visibles.length + ' guías'} · las nuevas y las más agradecidas primero`;
  const lista = $('#lista-jovenes');
  lista.innerHTML = '';
  // Recién ocultó una: arriba de la lista, a la vista, «Deshacer»
  if (ultimaOculta && ocultas.has(ultimaOculta.id)) {
    const oculta = ultimaOculta;
    const aviso = el(`<div class="aviso-deshacer" role="status"><span>Ocultó «${esc(oculta.titulo)}».</span><button type="button" class="btn btn-s btn-sm">${icono('repeat', 22)}<span>Deshacer</span></button></div>`);
    aviso.querySelector('button').addEventListener('click', () => {
      ocultas.delete(oculta.id);
      ultimaOculta = null;
      guardarLocal('saberes-ocultas', JSON.stringify([...ocultas]));
      pintarFiltrosJovenes();
      pintarListaJovenes();
      anunciar(`Volví a mostrar «${oculta.titulo}».`);
      cuidarFoco($(`#lista-jovenes .gcard[data-id="${CSS.escape(oculta.id)}"]`) || $('#lista-jovenes .gcard'));
    });
    lista.append(aviso);
  }
  visibles.forEach(guia => {
    // Solo visual (demo): «Ocultar» esconde la tarjeta en este navegador; no borra nada de la base.
    // Va debajo de la tarjeta, con su nombre escrito, para que no se toque por error al abrir la guía.
    const caja = el('<div class="tarjeta-ocultable"></div>');
    const quitar = el(`<button type="button" class="btn-ocultar" aria-label="Ocultar «${esc(guia.titulo)}» de la lista">${icono('x', 18)}<span>Ocultar</span></button>`);
    quitar.addEventListener('click', () => {
      ocultas.add(guia.id);
      ultimaOculta = { id: guia.id, titulo: guia.titulo };
      guardarLocal('saberes-ocultas', JSON.stringify([...ocultas]));
      pintarFiltrosJovenes();
      pintarListaJovenes();
      anunciar(`Oculté «${guia.titulo}». Puede deshacerlo arriba de la lista.`);
      cuidarFoco($('#lista-jovenes .aviso-deshacer button') || $('#buscador'));
    });
    caja.append(tarjetaGuia(guia, () => abrir('guia-joven', { guia }), true), quitar);
    lista.append(caja);
  });
  if (!visibles.length) lista.append(el('<p class="card" style="padding: 28px; grid-column: 1 / -1">No hay guías con esa búsqueda todavía. Pruebe con otra palabra o categoría.</p>'));
  // Antes no había cómo recuperar una guía quitada por error
  const quitadas = guiasJovenes.filter(x => ocultas.has(x.id)).length;
  if (quitadas) {
    const caja = el(`<div class="restaurar-ocultas"><button type="button" class="btn btn-s btn-md">${icono('repeat', 24)}<span>Volver a mostrar ${quitadas === 1 ? 'la guía quitada' : `las ${quitadas} guías quitadas`}</span></button></div>`);
    caja.querySelector('button').addEventListener('click', () => {
      guardarLocal('saberes-ocultas', '[]');
      pintarFiltrosJovenes();
      pintarListaJovenes();
      anunciar('Volví a mostrar todas las guías.');
      cuidarFoco($('#lista-jovenes .gcard'));
    });
    lista.append(caja);
  }
}

function pintarJovenUsuario() {
  const nombre = nombreCuentaAprendiz();
  $('#joven-usuario').hidden = !nombre;
  if (nombre) {
    $('#joven-avatar').innerHTML = avatar({ nombre }, 40);
    $('#joven-nombre').textContent = nombre;
  }
}

async function flujoJovenes(g) {
  pintarJovenUsuario();
  guiasJovenes = (await traerGuias()).filter(x => x.estado !== 'en revisión');
  vigente(g);
  pintarFiltrosJovenes();
  pintarListaJovenes();
  vigilarGuiasNuevas(g, guiasJovenes, (nuevas, todas) => {
    guiasJovenes = todas;
    pintarFiltrosJovenes();
    pintarListaJovenes();
    anunciarNuevas(nuevas);
  });
}

/* =========================================================
   J2 · Guía (vista Aprender)
   ========================================================= */
function pintarAvanceJoven(total, hechos) {
  $('#j2-avance-texto').textContent = `${hechos} de ${total} pasos`;
  $('#j2-barra').style.width = (total ? Math.round(hechos / total * 100) : 0) + '%';
}

async function flujoGuiaJoven(g, { guia }) {
  pintarJovenUsuario();
  const c = cat(guia);
  const pn = nombreAutor(guia.autor);
  $('#j2-pills').innerHTML = `<span class="pill" style="background: #F6EBDA; font-size: 15px">${esc(c.nombre)}</span>`
    + (guia.categoria !== 'historias' ? `<span class="pill" style="background: #E6EEDC; color: #2F451A; font-size: 15px">${esc(guia.nivel || 'Principiante')}${guia.duracion ? ' · ' + esc(guia.duracion) : ''}</span>` : '');
  $('#j2-titulo').textContent = guia.titulo;
  const nAprendieron = Number(guia.aprendieron) || 0;
  $('#j2-cuenta').textContent = `${nAprendieron} ${nAprendieron === 1 ? 'persona aprendió' : 'personas aprendieron'} con esta guía`;

  const cuerpo = $('#j2-cuerpo');
  // Su propia guía: la autora la ve como quienes aprenden, pero no se agradece ni se certifica a sí misma
  const propia = esMia(guia);
  const gracias = propia ? `<div class="card" style="padding: 24px 28px; background: #EEF3E6; border-color: #B9CBA0" id="j2-resulto">
      <p style="font-size: 20px; font-weight: 700; color: #2F451A">Esta es su guía. Así la ven quienes aprenden con usted.</p>
    </div>` : `<div class="card" style="padding: 28px; display: flex; flex-direction: column; gap: 14px; align-items: flex-start; background: #FFFDF8" id="j2-resulto">
      <p style="font-size: 22px; font-weight: 700">${guia.leccion ? '¿Le sirvió?' : '¿Le resultó?'}</p>
      <button type="button" class="btn btn-p" id="j2-gracias" style="font-size: 21px" ${guia.leccion ? '' : 'disabled'}>${icono(guia.leccion ? 'heart' : 'check', 26)}<span>${guia.leccion ? `Dar las gracias ${esc(aQuien(pn))}` : `Complete los ${(guia.pasos || []).length} pasos para recibir su certificado`}</span></button>
    </div>`;
  if (guia.leccion) {
    const l = guia.leccion;
    cuerpo.innerHTML = `<div class="g2" style="gap: 16px">
        <section class="bloque" style="background: #F8E0CC"><h2 style="color: #8E3717">1 · Situación</h2><p>${esc(l.situacion)}</p></section>
        <section class="bloque" style="background: #E6EEDC"><h2 style="color: #2F451A">2 · Qué hizo</h2><p>${esc(l.hice)}</p></section>
        <section class="bloque" style="background: #FBEACB"><h2 style="color: #6B4A0E">3 · Qué aprendió</h2><p>${esc(l.aprendi)}</p></section>
        <section class="bloque dark" style="background: #2B1D14; color: #FFF8EE"><h2 style="color: #E3A72F">4 · Su consejo</h2><p style="font-weight: 700">${esc(l.consejo)}</p></section>
      </div>${gracias}`;
  } else {
    const pasos = guia.pasos || [];
    const hechos = new Set();
    cuerpo.innerHTML = `<div>
        <div style="display: flex; justify-content: space-between; font-weight: 700"><span>Su avance</span><span id="j2-avance-texto"></span></div>
        <div class="barra-suave" style="height: 12px; margin-top: 8px"><div id="j2-barra" class="barra-verde" style="background: #3F5A24"></div></div>
      </div>
      ${(guia.materiales || []).length ? `<div class="card" style="padding: 20px 24px"><p style="font-weight: 700">Va a necesitar</p><p class="row" style="gap: 8px; margin-top: 10px">${guia.materiales.map(m => `<span class="pill" style="background: #F6EBDA; font-weight: 400; font-size: 15px">${esc(m)}</span>`).join('')}</p></div>` : ''}
      <ol style="display: flex; flex-direction: column; gap: 12px" id="j2-pasos"></ol>
      ${gracias}`;
    const ol = $('#j2-pasos');
    pasos.forEach((p, i) => {
      const li = el(`<li><button type="button" class="steprow" aria-pressed="false"><span class="check">${icono('check', 24, 3)}</span><span><span style="display: block; font-weight: 700; color: #8E3717; font-size: 15px">Paso ${i + 1}</span><span style="display: block; margin-top: 2px">${esc(p)}</span></span></button></li>`);
      const b = li.querySelector('button');
      b.addEventListener('click', () => {
        hechos.has(i) ? hechos.delete(i) : hechos.add(i);
        const on = hechos.has(i);
        b.classList.toggle('on', on);
        b.querySelector('.check').classList.toggle('on', on);
        b.setAttribute('aria-pressed', String(on));
        pintarAvanceJoven(pasos.length, hechos.size);
        const completo = pasos.length > 0 && hechos.size === pasos.length;
        const botonFinal = $('#j2-gracias');
        if (!botonFinal) return;
        botonFinal.disabled = !completo;
        botonFinal.querySelector('span').textContent = guia.leccion
          ? `Dar las gracias ${aQuien(pn)}`
          : completo
          ? `¡Curso completado! Recibir certificado y dar las gracias ${aQuien(pn)}`
          : `Complete los ${pasos.length} pasos para recibir su certificado (${hechos.size} de ${pasos.length})`;
        if (completo) $('#j2-resulto').scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
      ol.append(li);
    });
    pintarAvanceJoven(pasos.length, 0);
  }
  cuerpo.insertAdjacentHTML('afterbegin', bloqueMedia(guia));
  $('#j2-gracias')?.addEventListener('click', () => abrir('gracias-joven', { guia }));

  // Ficha de la autora o autor, con la guía leída en voz alta
  $('#j2-autor').innerHTML = `${avatar(guia, 104)}
    <div><p style="font-size: 22px; font-weight: 700">${esc(guia.autor)}${guia.edad ? ', ' + guia.edad : ''}</p>${guia.comuna ? `<p class="con-icono" style="gap: 6px">${icono('pin', 18)}${esc(guia.comuna)}</p>` : ''}</div>
    ${guia.bio ? `<p>${esc(guia.bio)}</p>` : ''}
    <div style="background: #FFF8EE; border-radius: 16px; padding: 16px; display: flex; flex-direction: column; gap: 12px">
      <p style="font-weight: 700">Escucha la guía en voz alta</p>
      <div style="display: flex; align-items: center; gap: 12px">
        <button type="button" id="j2-play" aria-label="Escuchar la guía" style="width: 52px; height: 52px; border-radius: 50%; background: #A9461F; color: #FFFFFF; display: flex; align-items: center; justify-content: center; flex: none">${icono('play', 24)}</button>
        <div style="flex-grow: 1; height: 10px; background: #F3E5D0; border-radius: 6px; overflow: hidden"><div class="audiofill" id="j2-audio"></div></div>
      </div>
      <p style="font-size: 15px">Con la voz de SABERES.</p>
    </div>`;
  const play = $('#j2-play');
  play.addEventListener('click', async () => {
    if (play.dataset.sonando) { callar(); setEstado(null); return; }
    const texto = guia.leccion ? `${guia.titulo}. ${guia.leccion.situacion} ${guia.leccion.hice} ${guia.leccion.aprendi} Su consejo: ${guia.leccion.consejo}` : textoGuiaCompleta(guia);
    const barra = $('#j2-audio');
    play.dataset.sonando = '1';
    play.innerHTML = icono('pause', 24);
    play.setAttribute('aria-label', 'Detener');
    barra.style.transition = `width ${Math.round(texto.length / 13 / velocidadVoz)}s linear`;
    barra.style.width = '100%';
    await hablar(texto, { forzar: true }).catch(() => {});
    delete play.dataset.sonando;
    play.innerHTML = icono('play', 24);
    play.setAttribute('aria-label', 'Escuchar la guía');
    barra.style.transition = 'none';
    barra.style.width = '0';
  });
  pintarPreguntas(guia);
}

// Bloque «Preguntas» bajo la ficha de la guía: la persona escribe o dice su duda
// sobre ESTA guía y SABERES responde con la guía y la enciclopedia (otros temas: mensaje fijo del backend)
// El ejemplo es de la misma guía, para no invitar a preguntar otras cosas
const EJEMPLO_PREGUNTA = { cocina: '¿con qué puedo reemplazar un ingrediente?', digital: '¿qué hago si no me aparece ese botón?',
  huerto: '¿cada cuánto lo riego?', oficios: '¿qué hago si no tengo esa herramienta?' };
function pintarPreguntas(guia) {
  const ejemplo = EJEMPLO_PREGUNTA[guia.categoria] || 'no entendí uno de los pasos';
  $('#j2-autor').insertAdjacentHTML('beforeend', `
    <form id="j2-preguntas" class="preguntas" novalidate>
      <h2 class="con-icono" style="font-size: 20px; gap: 8px">${icono('chat', 24)}Preguntas</h2>
      <p style="font-size: 16px">¿Tiene una duda sobre «${esc(guia.titulo)}»? Escríbala o dígala con el micrófono.</p>
      <textarea id="j2-pregunta" rows="3" aria-label="Escriba su pregunta" placeholder="Por ejemplo: ${esc(ejemplo)}"></textarea>
      <div class="preguntas-botones">
        <button type="button" class="btn btn-w btn-md" id="j2-hablar" data-hablar>${icono('mic', 24)}<span>Hablar</span></button>
        <button type="submit" class="btn btn-p btn-md">${icono('send', 24)}<span>Preguntar</span></button>
      </div>
      <div id="j2-respuesta" class="preguntas-respuesta" aria-live="polite" hidden></div>
    </form>`);
  const form = $('#j2-preguntas'), campo = $('#j2-pregunta'), caja = $('#j2-respuesta'), hablarBtn = $('#j2-hablar');

  async function preguntar() {
    const texto = campo.value.trim();
    if (!texto) { campo.focus(); return; }
    caja.hidden = false;
    caja.innerHTML = '<p>Un momento, estoy buscando la respuesta…</p>';
    const r = await pensar(post('/api/ayuda', { guia, paso: '', duda: texto }));
    const respuesta = r?.texto || 'Disculpe, no pude responder ahora. Inténtelo otra vez en un momento.';
    caja.innerHTML = `<p class="preguntas-dijo">Usted preguntó: «${esc(texto)}»</p><p>${esc(respuesta)}</p>`;
    const rel = r?.guiaRelacionada;
    if (rel) {
      const ir = el(`<button type="button" class="btn btn-w btn-md">${icono('book', 22)}<span>Ver la guía «${esc(rel.titulo)}»</span></button>`);
      ir.addEventListener('click', async () => {
        const otra = (await traerGuias()).find(x => x.id === rel.id);
        if (otra) abrir('guia-joven', { guia: otra });
      });
      caja.append(ir);
    }
    campo.value = '';
    hablar(respuesta, { forzar: true }).catch(() => {});
  }

  form.addEventListener('submit', (e) => { e.preventDefault(); preguntar(); });
  // Enter envía; Shift+Enter hace un salto de línea
  campo.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); preguntar(); } });
  hablarBtn.addEventListener('click', async () => {
    if (reconActual) { detenerEscucha(); return; }
    hablarBtn.querySelector('span').textContent = 'Escuchando… toque para parar';
    try {
      campo.value = await escuchar({ onParcial: (t) => { campo.value = t; } });
      preguntar();
    } catch (e) {
      caja.hidden = false;
      caja.innerHTML = '<p>No alcancé a escucharle. Puede escribir su pregunta en el recuadro.</p>';
      campo.focus();
    } finally {
      hablarBtn.querySelector('span').textContent = 'Hablar';
    }
  });
}

/* =========================================================
   J3 · Dar las gracias
   ========================================================= */
async function flujoGraciasJoven(g, { guia }) {
  pintarJovenUsuario();
  const sec = $('#gracias-joven');
  const pn = nombreAutor(guia.autor);
  $('#j3-pendiente').hidden = false;
  $('#j3-enviado').hidden = true;
  $('#j3-certificado').innerHTML = '';
  sec.querySelector('.confetti').innerHTML = '';
  $('#j3-retrato').innerHTML = avatar(guia, 128);
  $('#j3-titulo').textContent = guia.leccion ? `¿Le sirvió la historia ${deQuien(pn)}?` : `¿Le resultó «${guia.titulo}»?`;
  $('#j3-sub').textContent = `Cuéntele ${aQuien(pn)}. Le llegará su mensaje por WhatsApp.`;
  const campoNombre = $('#nombre-joven');
  const nombreCuenta = nombreCuentaAprendiz();
  campoNombre.value = nombreCuenta;
  campoNombre.readOnly = !!nombreCuenta;
  $('#nombre-joven-ayuda').textContent = nombreCuenta
    ? `Este es el nombre guardado en su ${usuario ? 'cuenta' : 'perfil'} de SABERES.`
    : 'Escríbalo una sola vez. Quedará guardado en su perfil para los próximos certificados.';
  const msg = $('#j3-msg');
  msg.value = '';
  msg.placeholder = `Escríbale algo ${aQuien(pn)}`;
  const rapidos = ['¡Me quedó muy bien! Gracias.', `Gracias por la paciencia, ${pn}.`, 'Lo hice para mi familia.'];
  const caja = $('#j3-rapidos');
  caja.innerHTML = '';
  rapidos.forEach(t => {
    const b = el(`<button type="button" class="chip" style="font-size: 16px">${esc(t)}</button>`);
    b.addEventListener('click', () => {
      msg.value = t;
      caja.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b));
    });
    caja.append(b);
  });
  const enviar = $('#j3-enviar');
  // Una lección de vida no da certificado: solo se agradece
  enviar.querySelector('span').textContent = guia.leccion ? `Dar las gracias ${aQuien(pn)}` : `Recibir mi certificado y dar las gracias ${aQuien(pn)}`;
  enviar.disabled = !campoNombre.value.trim();
  campoNombre.oninput = () => { enviar.disabled = !campoNombre.value.trim(); };

  await cancelable((resolver) => { enviar.onclick = () => resolver(); });
  enviar.disabled = true;
  campoNombre.oninput = null;
  const aprendiz = usuario?.nombre || campoNombre.value.trim();
  guardarCuentaAprendiz(aprendiz);
  const mensaje = msg.value.trim() || '¡Gracias por enseñarme!';
  // Una lección de vida solo se agradece; una guía completa además da su certificado
  const r = guia.leccion
    ? await pensar(post('/api/agradecer', { guiaId: guia.id, aprendiz, mensaje }))
    : await pensar(post('/api/completar', datosParaCompletar(guia, aprendiz, { mensaje, agradecer: true })));
  vigente(g);
  if (!guia.leccion && !r?.certificado) throw new Error(r?.error || 'No se pudo emitir el certificado');
  if (guia.leccion && (!r || r.error)) throw new Error(r?.error || 'No se pudo enviar el agradecimiento');
  if (r?.aprendieron != null) guia.aprendieron = r.aprendieron;
  pintarJovenUsuario();
  $('#j3-pendiente').hidden = true;
  $('#j3-enviado').hidden = false;
  lanzarConfeti(sec);
  $('#j3-ok').textContent = guia.leccion
    ? `¡Gracias enviadas! ${mayus(pn)} recibirá su mensaje por WhatsApp`
    : `¡Certificado emitido! ${mayus(pn)} recibirá su agradecimiento por WhatsApp`;
  $('#j3-wa').innerHTML = `<p class="con-icono" style="gap: 8px; font-size: 14px; font-weight: 700"><span class="wa-ico" style="width: 22px; height: 22px; border-radius: 6px">${icono('chat', 14)}</span>WhatsApp · SABERES</p>
    <p style="font-weight: 700; margin-top: 8px">${esc(aprendiz)} aprendió su ${esc(guia.titulo.toLowerCase())} gracias a usted.</p>
    <p style="margin-top: 4px">«${esc(mensaje)}»</p>`;
  if (r.certificado) pintarCertificadoEntregado($('#j3-certificado'), r.certificado);
  $('#j3-ok').focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: 'instant' });
  await hablar(`Le enviamos su agradecimiento a ${guia.autor}.` + (r.certificado ? ' Su certificado ya está guardado en la plataforma y puede descargarlo cuando quiera.' : ''));
}

/* =========================================================
   J4 · Por experiencia
   ========================================================= */
const EXPERIENCIAS = ['Todas', 'Estudio y trabajo', 'Primera generación', 'Cambié de rumbo', 'Cuidé a mi familia'];

function pintarExperiencia() {
  const filtros = $('#j4-filtros');
  filtros.innerHTML = '';
  EXPERIENCIAS.forEach(x => {
    const b = el(`<button type="button" class="j4-filtro ${filtroExperiencia === x ? 'on' : ''}" aria-pressed="${filtroExperiencia === x}">${esc(x)}</button>`);
    b.addEventListener('click', () => { filtroExperiencia = x; pintarExperiencia(); });
    filtros.append(b);
  });
  const lecciones = leccionesPublicadas.filter(l => filtroExperiencia === 'Todas' || l.etiqueta === filtroExperiencia);
  const lista = $('#j4-lista');
  lista.innerHTML = '';
  lecciones.forEach(l => {
    const card = el(`<article class="leccion-card">
        <div class="leccion-arriba">
          <span class="leccion-etiqueta">${esc(l.etiqueta)}</span>
          ${l.nueva ? '<span class="leccion-nueva">Nueva</span>' : ''}
        </div>
        <h2 class="leccion-titulo">«${esc(l.titulo)}»</h2>
        <p class="leccion-resumen">${esc(l.resumen)}</p>
        <p class="leccion-consejo"><span class="leccion-consejo-t">${icono('bulb', 18)}Su consejo</span>${esc(l.consejo)}</p>
        <div class="leccion-pie">
          ${avatar(l, 52)}
          <div class="leccion-autor"><p>${esc(l.autor)}${l.edad ? ', ' + l.edad : ''}</p><p>${esc(l.comuna || '')}</p></div>
          <button type="button" class="leccion-play" aria-label="Escuchar la historia de ${esc(l.autor)}, ${esc(l.minutos || '3 min')}">${icono('play', 18)}<span>${esc(l.minutos || '3 min')}</span></button>
        </div>
      </article>`);
    card.querySelector('button').addEventListener('click', () => hablar(`${l.titulo}. ${l.autor} cuenta: ${l.resumen} Su consejo: ${l.consejo}`, { forzar: true }).catch(() => {}));
    lista.append(card);
  });
  if (!lecciones.length) lista.append(el('<p class="card" style="padding: 28px; grid-column: 1 / -1">Todavía no hay historias con esa experiencia.</p>'));
}

let leccionesPublicadas = [];

async function flujoExperiencia(g) {
  pintarJovenUsuario();
  const r = await pensar(get('/api/lecciones'));
  if (g !== undefined) vigente(g);
  leccionesPublicadas = Array.isArray(r) ? r : [];
  pintarExperiencia();
}

/* =========================================================
   Escuchar esta página · tamaño de letra · teclado
   ========================================================= */
// Todo lo que se ve en la pantalla, en orden y una sola vez: títulos, globos, listas,
// tarjetas y botones grandes con descripción. Se saltan controles cortos y ayudas.
const NO_LEER = /^(SABERES le (dice|pregunta)|o presione la barra|La escucho|Escuchando|O escriba)/i;

function textoDePantalla() {
  const sec = document.querySelector('.pantalla:not([hidden])');
  if (!sec) return '';
  const vistos = new Set();
  const partes = [];
  for (const e of sec.querySelectorAll('h1, h2, h3, h4, p, li, blockquote, .steprow, button, a')) {
    if (!visible(e) || !e.getClientRects().length || e.closest('[aria-hidden="true"], label, .speaker-boton')) continue;
    const esControl = e.matches('button, a');
    // Un botón o link solo se lee si es una tarjeta con descripción (ej. «Quiero aprender · Le enseño…»)
    if (esControl && e.innerText.trim().split(/\s+/).length < 5) continue;
    // Se lee el elemento más externo que tenga el texto; lo de adentro ya va incluido
    if (!esControl && e.parentElement.closest('li, blockquote, .steprow, button, a') && sec.contains(e.parentElement)) continue;
    // Cada línea visible (título, descripción) termina en punto: así la voz hace la pausa
    const t = e.innerText.split(/\n+/).map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean)
      .map(s => (/[.!?…:»"]$/.test(s) ? s : s + '.')).join(' ');
    if (t.length < 3 || NO_LEER.test(t) || vistos.has(t)) continue;
    vistos.add(t);
    partes.push(t);
  }
  return partes.join(' ');
}

function alternarLectura() {
  const btns = document.querySelectorAll('[data-escuchar-pagina]');
  if (btns[0].classList.contains('on')) { callar(); setEstado(null); return; }
  const texto = textoDePantalla();
  if (!texto) return;
  hablar(texto, { forzar: true }).catch(() => {});
  btns.forEach(b => { b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); });
}

const NOMBRES_LETRA = ['A', 'A+', 'A++'];
const LETRA_DICHA = ['normal', 'grande', 'muy grande'];
let tamanoLetra = 0;
function ponerTamano(i) {
  tamanoLetra = ESCALAS[i] ? i : 0;
  $('#app').style.fontSize = `calc(var(--base) * ${ESCALAS[tamanoLetra]})`;
  // Con la letra más grande, el celular esconde lo secundario para que lo principal quepa
  document.body.dataset.letra = tamanoLetra;
  document.querySelectorAll('[data-fs]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.fs) === tamanoLetra)));
  document.querySelectorAll('[data-letra-ciclo]').forEach(b => {
    b.textContent = NOMBRES_LETRA[tamanoLetra];
    b.setAttribute('aria-label', `Tamaño de letra: ${LETRA_DICHA[tamanoLetra]}. Toque para cambiarlo`);
  });
  guardarLocal('saberes-letra', String(tamanoLetra));
}

// Barra espaciadora = tocar el micrófono visible
function teclado(e) {
  const tag = (e.target && e.target.tagName) || '';
  if (e.key === 'Escape' && !$('#demo').hidden) { cerrarDemo(); return; }
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
  if (MODO_DEMO && (e.key === 'd' || e.key === 'D')) { e.preventDefault(); alternarDemo(); return; }
  if (e.key === ' ' && tag !== 'BUTTON' && tag !== 'A') {
    const mic = [...document.querySelectorAll('.pantalla:not([hidden]) .mic')].find(visible);
    if (mic) { e.preventDefault(); mic.click(); }
  }
}

// El parlante junto a cada globo «SABERES le dice» lee ese mensaje en voz alta
function hacerParlantesTocables() {
  document.querySelectorAll('.dice > .speaker').forEach(sp => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'speaker speaker-boton';
    b.innerHTML = sp.innerHTML;
    b.setAttribute('aria-label', 'Escuchar este mensaje');
    b.title = 'Escuchar este mensaje';
    b.addEventListener('click', () => {
      const burbuja = b.parentElement.querySelector('.bubble');
      const texto = [...burbuja.querySelectorAll('h1, p:not(.bubble-titulo)')].map(e => e.textContent.trim()).filter(Boolean).join(' ');
      if (texto) hablar(texto, { forzar: true }).catch(() => {});
    });
    sp.replaceWith(b);
  });
}

/* =========================================================
   Menú de demo (tecla D) para presentar frente al jurado
   ========================================================= */
const RELATO_DEMO = 'Ya, mijo, mire: primero se pone la harina en el mesón, harto espacio, y se le hace un hoyito al medio, como un volcán. La sal va por el ladito, nunca encima de la levadura, porque la mata. Después la manteca tibia, no caliente, y el agua de a poquito. Y ahí se amasa, se amasa harto, con la palma de la mano, unos diez minutos, hasta que la masa ya no se le pegue en los dedos. Mi mamá decía que el pan sabe a las manos que lo amasan.';

const GRUPOS_DEMO = [
  { g: 'BIENVENIDA', items: [['bienvenida', 'A · Portada'], ['entrar', 'Entrar con la voz']] },
  { g: 'REGISTRO', items: [['registro', 'B · Registro por voz'], ['perfil', 'B2 · Su perfil'], ['transicion', 'Transición emotiva']] },
  { g: 'INICIO Y APRENDER', items: [['inicio', 'C · Inicio'], ['aprender', 'D1 · ¿Qué quiere aprender?'], ['guia', 'D2 · Paso a paso'], ['logro', 'D3 · ¡Lo logró!']] },
  { g: 'ENSEÑAR', items: [['ensenar', 'E1 · Grabar'], ['ordenando', 'E2 · Ordenando'], ['guia-creada', 'E3 · Guía creada'], ['publicada', 'E4 · Publicada']] },
  { g: 'MI HISTORIA Y GRACIAS', items: [['mi-historia', 'F1 · Mi sueño'], ['leccion', 'F2 · Lección de vida'], ['mis-guias', 'G · Guías y gracias']] },
  { g: 'VISTA APRENDER', items: [['jovenes', 'J1 · Explorar'], ['guia-joven', 'J2 · Guía'], ['gracias-joven', 'J3 · Dar las gracias'], ['certificados', 'J4 · Mis certificados'], ['experiencia', 'J5 · Por experiencia']] }
];
const RECORRIDO_DEMO = [['bienvenida', 'Portada'], ['registro', 'Registro'], ['perfil', 'Perfil'], ['inicio', 'Inicio'], ['ensenar', 'Enseñar'],
  ['guia-creada', 'Guía creada'], ['publicada', 'Publicada'], ['jovenes', 'Alguien explora'], ['gracias-joven', 'Da las gracias'], ['mis-guias', 'WhatsApp'], ['mi-historia', 'Su sueño']];

async function irDemo(id) {
  $('#demo').hidden = true;
  $('#demo-fab').setAttribute('aria-expanded', 'false');
  focoAntesDemo = null;
  const necesitaUsuario = !['bienvenida', 'entrar', 'registro', 'jovenes', 'guia-joven', 'gracias-joven', 'certificados', 'experiencia'].includes(id);
  if (necesitaUsuario && !usuario) { usuario = window.MOCK.usuarioDemo(); pintarBarraUsuario(); }
  if (id === 'registro') estadoRegistro = { paso: 0, respuestas: {} };
  const guias = await traerGuias();
  const pan = guias.find(x => x.id === 'g-pan-amasado') || guias[0];
  const video = guias.find(x => x.id === 'g-videollamada') || guias[0];
  const args = {
    guia: { guia: video }, logro: { guia: video }, ordenando: { relato: RELATO_DEMO },
    'guia-creada': { guia: pan }, publicada: { guia: pan }, 'guia-joven': { guia: pan }, 'gracias-joven': { guia: pan }
  }[id] || {};
  abrir(id, args);
}

let focoAntesDemo = null;
function cerrarDemo() {
  $('#demo').hidden = true;
  $('#demo-fab').setAttribute('aria-expanded', 'false');
  if (focoAntesDemo && focoAntesDemo.isConnected && visible(focoAntesDemo)) focoAntesDemo.focus();
  focoAntesDemo = null;
}

function alternarDemo() {
  const d = $('#demo');
  if (!d.hidden) return cerrarDemo();
  focoAntesDemo = document.activeElement;
  d.hidden = false;
  $('#demo-fab').setAttribute('aria-expanded', 'true');
  const actual = pantallaActual && pantallaActual.id;
  $('#demo-recorrido').innerHTML = '';
  RECORRIDO_DEMO.forEach(([id, l], i) => {
    const li = el(`<li><button type="button" class="chip ${id === actual ? 'on' : ''}" style="font-size: 15px; min-height: 44px">${i + 1} · ${l}</button></li>`);
    li.querySelector('button').addEventListener('click', () => irDemo(id));
    $('#demo-recorrido').append(li);
  });
  $('#demo-grupos').innerHTML = '';
  GRUPOS_DEMO.forEach(gr => {
    const caja = el(`<div style="background: #FFF8EE; border-radius: 16px; padding: 14px"><p style="font-weight: 700; font-size: 14px; letter-spacing: .04em; color: #8E3717; padding: 0 14px 6px">${gr.g}</p></div>`);
    gr.items.forEach(([id, l]) => {
      const b = el(`<button type="button" class="demo-item" style="${id === actual ? 'background: #2B1D14; color: #FFF8EE' : ''}">${l}</button>`);
      b.addEventListener('click', () => irDemo(id));
      caja.append(b);
    });
    $('#demo-grupos').append(caja);
  });
  $('#demo-cerrar').focus();
}

/* =========================================================
   Arranque
   ========================================================= */
function init() {
  pintarDibujos();
  document.querySelectorAll('[data-zona-voz]').forEach(construirZona);
  $('#e1-onda').innerHTML = Array.from({ length: 52 }, (_, i) => `<i style="height:${28 + (i * 53) % 72}%;animation-delay:${((i * 0.093) % 1.2).toFixed(2)}s"></i>`).join('');
  micEstado($('#e1-mic'), 'idle');
  $('#c-mic').innerHTML = MIC_INTERIOR;
  $('#e1-mic').innerHTML = MIC_INTERIOR;
  // La onda de la grabadora: barras fijas que se encienden al grabar
  $('#e1-onda').innerHTML = Array.from({ length: 48 }, (_, i) => `<i style="height:${18 + Math.round(70 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * .45)))}%"></i>`).join('');
  if (esCelular()) $('#c-in').placeholder = 'Escriba aquí';
  micEstado($('#c-mic'), 'idle');
  ponerTamano(Number(leerLocal('saberes-letra')) || 0);

  // Ningún formulario recarga la página: si alguien aprieta Enter antes de que la app
  // esté escuchando ese campo, antes se recargaba todo y se perdía lo avanzado.
  document.addEventListener('submit', (e) => e.preventDefault(), true);

  // Navegación por data-ir (otra pantalla), data-ir-a (bajar a una parte de la misma) y data-accion
  document.addEventListener('click', (e) => {
    const ir = e.target.closest('[data-ir]');
    if (ir) { e.preventDefault(); return abrir(ir.dataset.ir); }
    const irAParte = e.target.closest('[data-ir-a]');
    if (irAParte) { e.preventDefault(); return bajarAParte(irAParte.dataset.irA); }
    const acc = e.target.closest('[data-accion]');
    if (acc && acc.dataset.accion === 'registro') return quieroEmpezar();
    if (acc && acc.dataset.accion === 'entrar') return abrir('entrar');
  });
  $('#btn-volver').addEventListener('click', tocarVolver);
  window.addEventListener('popstate', alMoverseElNavegador);
  $('#antes').addEventListener('click', (e) => { if (e.target.id === 'antes') $('#antes').close(); });
  // «Ahora no» cierra el aviso. Antes era un submit del <form method="dialog">, pero el
  // preventDefault de todos los submit (arriba) impedía que el diálogo se cerrara.
  $('#antes-no').addEventListener('click', () => $('#antes').close());
  // El logo: con sesión lleva a Mi inicio; sin sesión, al comienzo de la portada. Nunca cierra la sesión.
  const irAlLogo = () => {
    const destino = usuario ? 'inicio' : 'bienvenida';
    if (pantallaActual && pantallaActual.id === destino) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    abrir(destino);
  };
  $('#btn-marca').addEventListener('click', irAlLogo);
  $('#btn-marca-joven').addEventListener('click', irAlLogo);
  // «Quiero enseñar» (barra de Explorar): con sesión, a Enseñar; sin sesión, a crear la cuenta
  $('#btn-soy-mayor').addEventListener('click', () => (usuario ? abrir('ensenar') : quieroEmpezar()));
  document.querySelectorAll('[data-escuchar-pagina]').forEach(b => b.addEventListener('click', alternarLectura));
  // Portada: la barra flota sobre el cielo y toma un fondo de vidrio al bajar
  const marcarBarra = () => document.body.classList.toggle('barra-sobre', window.scrollY > 24);
  window.addEventListener('scroll', marcarBarra, { passive: true });
  marcarBarra();
  prepararMenusBarra();
  document.addEventListener('input', filtrarAlEscribir, true);
  document.addEventListener('input', mostrarTelefonoEscrito);
  $('#btn-detener').addEventListener('click', () => { callar(); setEstado(null); });
  $('#btn-cerrar-lectura').addEventListener('click', () => { lecturaCerrada = true; callar(); setEstado(null); });
  $('#btn-otra-vez').addEventListener('click', () => { if (ultimoTexto) hablar(ultimoTexto, { forzar: true }).catch(() => {}); });
  $('#btn-escuchar-joven').addEventListener('click', () => {
    const b = $('#btn-escuchar-joven');
    if (b.classList.contains('on')) { callar(); setEstado(null); return; }
    const t = textoDePantalla();
    if (t) { hablar(t, { forzar: true }).catch(() => {}); b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); }
  });
  hacerParlantesTocables();
  seguirAltoLectura();
  document.querySelectorAll('[data-fs]').forEach(b => b.addEventListener('click', () => ponerTamano(Number(b.dataset.fs))));
  document.querySelectorAll('[data-letra-ciclo]').forEach(b => b.addEventListener('click', () => ponerTamano((tamanoLetra + 1) % ESCALAS.length)));
  $('#j-buscar').addEventListener('submit', (e) => { e.preventDefault(); pintarListaJovenes(); });
  $('#buscador').addEventListener('input', pintarListaJovenes);
  // Sugerencias rápidas: rellenan el buscador
  document.querySelectorAll('[data-buscar]').forEach(b => b.addEventListener('click', () => {
    $('#buscador').value = b.dataset.buscar;
    filtroCategoria = 'todas';
    pintarFiltrosJovenes();
    pintarListaJovenes();
    document.getElementById('lista-jovenes').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
  $('#demo-fab').hidden = !MODO_DEMO;
  $('#demo-fab').addEventListener('click', alternarDemo);
  $('#e1-archivo').addEventListener('change', subirCurso);
  $('#demo-cerrar').addEventListener('click', cerrarDemo);
  $('#demo').addEventListener('click', (e) => { if (e.target.id === 'demo') cerrarDemo(); });
  document.addEventListener('keydown', teclado);

  pintarWhatsApp();

  // La sesión se lee una sola vez, aquí (el recorrido siempre parte sin sesión)
  const enRecorrido = PARAMS.get('recorrido') === '1';
  if (!enRecorrido) {
    const guardada = leerSesion();
    if (guardada && guardada.nombre) { usuario = guardada; pintarBarraUsuario(); }
  }
  // Al recargar, la persona sigue en la pantalla donde estaba (si se puede abrir sola)
  const previo = history.state && history.state.saberes ? history.state : null;
  pasoNavegador = previo ? previo.n : 0;
  pantallaActual = { id: 'bienvenida', args: {} };
  anotarNavegador('bienvenida', {}, false);
  irA('bienvenida');
  // /?guia=<id> (el link que llega por WhatsApp) abre esa guía directo
  const idGuia = PARAMS.get('guia');
  if (idGuia) {
    traerGuias().then(guias => {
      const guia = guias.find(x => x.id === idGuia);
      guia ? abrir('guia-joven', { guia }) : abrir(pantallaInicio());
    });
    return;
  }
  // /?empezar=1 (botón final del recorrido): la portada con «Antes de empezar» abierto
  if (PARAMS.get('empezar') === '1') {
    const url = new URL(location.href);
    url.searchParams.delete('empezar');
    history.replaceState(history.state, '', url.toString());
    ejecutar(flujoBienvenida);
    return quieroEmpezar();
  }
  const alRecargar = previo && PANTALLAS[previo.saberes]?.recarga ? previo.saberes : null;
  if (alRecargar && alRecargar !== 'bienvenida') return abrir(alRecargar, {}, { desdeVolver: true });
  if (usuario && !enRecorrido && !previo) return abrir('inicio', {}, { desdeVolver: true });
  return ejecutar(flujoBienvenida);
}

init();
