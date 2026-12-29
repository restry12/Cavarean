/* =========================================================
   SABERES · Interfaz
   Pantallas del prototipo de diseño + voz (hablar / escuchar).
   Necesita dibujos.js (íconos y retratos) y mock.js.
   ========================================================= */
'use strict';

// WhatsApp de SABERES. Mientras sea null, la portada dice «muy pronto por WhatsApp»;
// con un número (solo dígitos, con 56), muestra el número y el enlace https://wa.me/<número>.
const WHATSAPP_NUMERO = null;

// Acceso solo con pago (auditoría dic. 2026). Se paga con tarjeta en Webpay (Transbank, Oneclick):
// la persona inscribe su tarjeta una vez y se cobra sola cada mes (backend/src/tarjeta.js).
// Planes: persona ($9.990 al mes, con prueba gratis) o convenio con su municipalidad, centro o club (código).
// Los mismos valores que backend/src/acceso.js
const PRECIO_MENSUAL = '$9.990';
const DIAS_PRUEBA = 3, GUIAS_PRUEBA = 2;
// Plan Gratis (mientras el pago con tarjeta no esté activo: PAGO_TARJETA en el backend). /api/planes lo confirma.
let PLANES = { pagoActivo: false, gratis: { guias: 2, historias: 1, preguntasDia: 10 } };
// El paso 1 nombra el botón que se ve: «Ir a pagar» al pagar, «Inscribir mi tarjeta» al cambiarla (pasosDePago)
const COMO_PAGAR = [
  'Toque «Ir a pagar». Se abre Webpay, la página de Transbank que usan los bancos y las tiendas de Chile.',
  'Los datos de su tarjeta se escriben solo ahí. SABERES nunca los ve, y nunca se los vamos a pedir por WhatsApp ni por teléfono.',
  'Vuelve aquí con su cuenta activa. Se cobra una vez al mes, y lo deja cuando quiera en Mi plan.'
];
const pasosDePago = (cambiar) => cambiar
  ? [COMO_PAGAR[0].replace('«Ir a pagar»', '«Inscribir mi tarjeta»'), COMO_PAGAR[1]]
  : COMO_PAGAR;
// Condiciones de uso: la misma versión que CONDICIONES_VIGENTES en backend/src/acceso.js
const CONDICIONES = '2026-12';
// Correo para avisar el pago (null: no se muestra). Con WHATSAPP_NUMERO, también se ofrece escribir por WhatsApp.
const CONTACTO_PAGO = null;

// ---------- Estado global (mínimo) ----------
// La sesión es este único objeto. Se guarda en localStorage («saberes-sesion») y se lee una vez al arrancar.
let usuario = null;        // persona mayor con sesión
const CLAVE_SESION = 'saberes-sesion';
// rate de la voz: 0.9 normal; «Más lento» la baja a 0.75 y «Velocidad normal» la devuelve.
// Queda guardada en este aparato (saberes-velocidad) para la próxima vez.
const VOZ_NORMAL = 0.9, VOZ_LENTA = 0.75;
let velocidadVoz = (() => { try { return localStorage.getItem('saberes-velocidad') === 'lenta' ? VOZ_LENTA : VOZ_NORMAL; } catch (e) { return VOZ_NORMAL; } })();
function ponerVelocidad(lenta) {
  velocidadVoz = lenta ? VOZ_LENTA : VOZ_NORMAL;
  try { localStorage.setItem('saberes-velocidad', lenta ? 'lenta' : 'normal'); } catch (e) { /* modo privado */ }
}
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
let pantallaActual = null; // { id, args, seccion }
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
const textoAprendieron = (n) => {
  const k = Number(n) || 0;
  return k === 0 ? 'Guía nueva' : k === 1 ? '1 persona aprendió' : `${k.toLocaleString('es-CL')} aprendieron`;
};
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
  return [...document.querySelectorAll('.pantalla:not([hidden]) :is(p.dice, [data-dicho])')].filter(visible).some(b => {
    const escrito = normal(b.matches('p') ? b.textContent : [...b.querySelectorAll('h1, p')].map(e => e.textContent).join(' '));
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
// enSilencio: la pantalla ya muestra que espera (p. ej. el botón verde apagado), así que la barra de abajo
// no aparece unos segundos para repetir lo mismo; solo sale si tarda, para avisar que el servidor despierta
async function pensar(promesa, { enSilencio = false } = {}) {
  if (!enSilencio) setEstado('pensando', 'Un momento, por favor…');
  const reloj = setTimeout(() => {
    despertando = true;
    setEstado('pensando');
    document.querySelectorAll('.voz[data-estado="pensando"] [data-mic-etiqueta]').forEach(l => { l.textContent = TEXTO_DESPERTANDO; });
  }, 5000);
  // Mientras se espera, los botones de la pantalla no se pueden tocar dos veces (Volver sí)
  const ocupados = [...document.querySelectorAll('.pantalla:not([hidden]) .btn:not([data-volver]):not(.volver)')];
  ocupados.forEach(b => b.setAttribute('aria-busy', 'true'));
  try { return await promesa; } finally {
    clearTimeout(reloj); despertando = false; setEstado(null);
    ocupados.forEach(b => b.removeAttribute('aria-busy'));
  }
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
    // Con sesión: las frases nuevas solo se generan para personas con cuenta (sin ella, la voz del navegador)
    const headers = { 'Content-Type': 'application/json' };
    if (usuario?.token) headers.Authorization = `Bearer ${usuario.token}`;
    const pedido = fetch('/api/voz', {
      method: 'POST',
      headers,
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
  pausarHistoria();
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
  if (!VOZ_AUTO && !forzar && !leerPantallas()) {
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
      if (ERRORES_MIC.includes(e.error)) { micOk = false; window.VIGIA?.mic(e.error); window.MEDICION?.evento('microfono_fallo'); }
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
  // La zona de voz de cada pantalla, o la barra chica con micrófono de la guía
  const z = boton.closest('.voz') || boton.closest('.voz-pill');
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
let tocoEnEstaPantalla = false;
['pointerdown', 'keydown'].forEach(t => document.addEventListener(t, () => { tocoEnEstaPantalla = true; }, true));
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
  // Toda pantalla abre arriba: solo se baja a los botones si la persona ya tocó o escribió algo en ella
  if (!tocoEnEstaPantalla) return;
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
// conMic: suma el micrófono a la izquierda (la guía: «Diga “listo”» solo sirve si hay algo que tocar para hablar)
function formularioRespuesta(etiqueta, textoBoton, alEnviar, alEscribir, { conMic = false } = {}) {
  const id = 'resp-' + (++numCampo);
  const mic = conMic ? `<button type="button" class="voz-mic mic idle" data-mic aria-label="${MIC_ARIA.idle}">${MIC_INTERIOR}</button>` : '';
  const f = el(`<form class="escribir-chico voz-pill${conMic ? ' con-mic' : ''}" data-estado="reposo">${mic}<div class="voz-centro"><label class="voz-estado" for="${id}"><span data-mic-etiqueta>${esc(etiqueta)}</span></label><input id="${id}" class="voz-campo" type="text" autocomplete="off" placeholder="Escriba aquí"></div><button type="submit" class="btn btn-s voz-listo">${esc(textoBoton)}</button></form>`);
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
  { tipo: 'anterior', texto: 'Paso anterior', clase: 'btn-s btn-md', icono: 'back' },
  { tipo: 'repetir', texto: 'Repita', clase: 'btn-s btn-md', icono: 'repeat' },
  { tipo: 'lento', texto: 'Más lento', clase: 'btn-s btn-md', icono: 'slow' },
  { tipo: 'normal', texto: 'Velocidad normal', clase: 'btn-s btn-md', icono: 'speaker' },
  { tipo: 'duda', texto: 'No entendí', clase: 'btn-s btn-md', icono: 'help' }
];

function clasificarOrden(t) {
  const n = normal(t);
  if (/\b(esperame|espere|espera|un momento|un rato|todavia no|aun no|no estoy list)/.test(n)) return 'esperar';
  if (/\b(paso anterior|anterior|atras|paso de antes|el de antes|volver al paso)\b/.test(n)) return 'anterior';
  if (/\b(mas rapido|mas ligero|velocidad normal|normal|rapido)\b/.test(n)) return 'normal';
  if (/\b(lento|lenta|despacio|despacito)\b/.test(n)) return 'lento';
  if (/\b(repet|repit|otra vez|de nuevo)/.test(n)) return 'repetir';
  if (/\bno (entendi|entiendo|comprendo|cache|capte)\b/.test(n)) return 'duda';
  if (/^(ya|listo|lista|siguiente|sigue|sigamos|avanza|avancemos|continua|continuemos|hecho|ok|okey|termine|vamos|perfecto)\b/.test(n)
    || /\b(listo|lista|siguiente)\b/.test(n)) return 'listo';
  return 'duda';
}

// Carrera entre la voz, los botones y lo escrito. Resuelve { tipo, texto }
// anterior: se ofrece «Paso anterior» (no en los materiales ni en el primer paso)
function esperarOrden({ anterior = false } = {}) {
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
    // «Más lento» o «Velocidad normal», según cómo esté sonando ahora
    ORDENES.filter(o => o.tipo !== (velocidadVoz < VOZ_NORMAL ? 'lento' : 'normal') && (anterior || o.tipo !== 'anterior')).forEach(o => caja.append(boton(o.texto, o.clase, () => fin({ tipo: o.tipo, texto: o.tipo === 'duda' ? 'No entendí' : '' }), o.icono)));
    // Siempre se puede escribir: «listo», «repita» o una duda. Con micrófono, también decirlo (tocándolo primero)
    const ETIQUETA_REPOSO = micOk ? (VOZ_AUTO ? 'Le escucho · o escriba su duda' : 'Toque el micrófono y diga «listo»') : 'Escriba «listo» o su duda';
    const form = formularioRespuesta(ETIQUETA_REPOSO, 'Enviar',
      (t) => fin({ tipo: clasificarOrden(t), texto: t }),
      () => { escribiendo = true; detenerEscucha(); if (mic) micEstado(mic, 'idle', ETIQUETA_REPOSO); },
      { conMic: micOk });
    caja.append(form);
    const mic = form.querySelector('[data-mic]');
    // Al tocarlo se nota que escucha (el clic mismo lo atiende esperarToqueMic)
    if (mic) mic.addEventListener('click', () => { if (!hecho) { escribiendo = false; micEstado(mic, 'listening', 'Le escucho…'); } });
    mostrarControles(caja);
    cuidarFoco(caja.querySelector('button'));

    (async () => {
      while (!hecho && g === generacion && micOk) {
        if (escribiendo) { await pausa(400); continue; }
        try {
          const t = await escuchar({ onParcial: (x) => { if (mic && !hecho) micEstado(mic, 'listening', x); } });
          if (!hecho && g === generacion) fin({ tipo: clasificarOrden(t), texto: t });
        } catch (e) {
          // No se oyó nada (o se cortó): vuelve a esperar un toque, sin dejar el micrófono aparentando escuchar
          if (mic && !hecho) micEstado(mic, 'idle', ['no-speech', 'sin-voz'].includes(e?.message) ? 'No le escuché. Toque el micrófono otra vez' : ETIQUETA_REPOSO);
          await pausa(300);
        }
      }
      // Sin permiso para el micrófono: se saca, y queda escribir y los botones
      if (mic && !micOk && !hecho) { mic.remove(); form.classList.remove('con-mic'); form.querySelector('[data-mic-etiqueta]').textContent = 'Escriba «listo» o su duda'; }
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
    // Lo principal (en color) es grabar; cuando ya hay algo y está en pausa, lo principal es «Terminé»
    const destacar = () => {
      const listo = !!caja.value.trim() && pausado;
      btnP.classList.toggle('btn-p', !listo); btnP.classList.toggle('btn-s', listo);
      btnT.classList.toggle('btn-p', listo); btnT.classList.toggle('btn-s', !listo);
      btnP.classList.toggle('grabando', !pausado);
      const g = btnP.closest('.grabadora');
      if (g) g.classList.toggle('grabando', !pausado);
    };
    const latido = () => {
      const g = btnP.closest('.grabadora');
      if (!g) return;
      g.classList.remove('oye'); void g.offsetWidth; g.classList.add('oye');
    };
    const pintar = (parcial = '') => {
      caja.value = (base + ' ' + final + ' ' + parcial).replace(/\s+/g, ' ').trim();
      caja.scrollTop = caja.scrollHeight;
      btnT.disabled = !caja.value.trim();
      latido();
      destacar();
    };
    const pintarEstado = () => {
      micEstado(mic, pausado ? 'idle' : 'rec');
      $('#e1-estado').textContent = pausado ? (segundos ? 'En pausa · toque para seguir' : 'Listo para grabar') : 'Grabando · le escucho';
      btnP.hidden = !micOk;
      btnP.innerHTML = pausado
        ? `${icono('mic', 26)}<span>${segundos ? 'Seguir grabando' : 'Empezar a grabar'}</span>`
        : `<span class="punto-rec" aria-hidden="true"></span><span>Grabando · pausar</span>`;
      destacar();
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
        if (ERRORES_MIC.includes(e.error)) { micOk = false; window.VIGIA?.mic(e.error); window.MEDICION?.evento('microfono_fallo'); pausar(); $('#ensenar-aviso-mic').hidden = false; }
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
      window.MEDICION?.evento('ensenar_empezado');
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
    caja.oninput = () => { window.MEDICION?.evento('ensenar_empezado'); btnT.disabled = !caja.value.trim(); destacar(); };
    // Sin reconocimiento de voz en el navegador (algunos iPhone, Firefox): se graba el audio y se envía,
    // y el servidor lo transcribe igual que un audio subido (auditoría #26)
    if (!SR && grabarArchivoPosible()) {
      btnP.hidden = false;
      $('#ensenar-aviso-mic').hidden = true;
      const pintarGrabadora = (grabando) => {
        micEstado(mic, grabando ? 'rec' : 'idle');
        $('#e1-estado').textContent = grabando ? 'Grabando · toque otra vez para terminar y enviar' : 'Toque el micrófono para grabar';
        btnP.innerHTML = grabando ? `${icono('check', 26)}<span>Terminar y enviar</span>` : `${icono('mic', 26)}<span>Grabar mi explicación</span>`;
      };
      pintarGrabadora(false);
      mic.onclick = btnP.onclick = () => alternarGrabacionArchivo(pintarGrabadora, () => { $('#ensenar-aviso-mic').hidden = false; });
    } else mic.onclick = btnP.onclick = () => (pausado ? grabar() : pausar());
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
    if (!SR && grabarArchivoPosible()) {   // grabar y enviar (ver arriba): su propio botón
      $('#ensenar-aviso-mic').hidden = true;
      btnP.hidden = false;
      btnP.onclick = mic.onclick;
      micEstado(mic, 'idle');
      $('#e1-estado').textContent = 'Toque el micrófono para grabar';
      btnP.innerHTML = `${icono('mic', 26)}<span>Grabar mi explicación</span>`;
    }
    // Solo graba cuando la persona toca «Empezar a grabar» (o el micrófono)
    if (micOk && VOZ_AUTO) grabar();
  });
}

/* =========================================================
   API (con modo simulado de respaldo)
   ========================================================= */
// Si el backend no responde NO se pasa al modo simulado: la persona creería que
// su guía quedó guardada. Se avisa con calma y la pantalla ofrece reintentar.
// Solo se culpa al internet si de verdad no hay; si no, lo más probable es que el servidor esté despertando
// (Render duerme el backend gratis: tarda unos 50 s en volver)
const SIN_INTERNET = 'No hay internet en este aparato. Revise la conexión y vuelva a intentarlo: lo que hizo no se perdió.';
const SERVIDOR_DORMIDO = 'SABERES está tardando en responder. Espere un minuto y vuelva a intentarlo: lo que hizo no se perdió.';
const DESPERTANDO = 'Estamos despertando el sistema. Espere unos segundos…';
let SIN_CONEXION = SERVIDOR_DORMIDO;
const textoSinConexion = () => (navigator.onLine === false ? SIN_INTERNET : SERVIDOR_DORMIDO);
const TIEMPO_API = 25000;
const TIEMPO_AGENTES = 52000;   // ordenar una guía o una historia pasa por varios agentes de IA

function avisoConexion(hayProblema, texto = textoSinConexion()) {
  const aviso = $('#aviso-conexion');
  if (!aviso) return;
  aviso.hidden = !hayProblema;
  if (hayProblema) aviso.textContent = texto;
}

// Reintentos: hasta 3 intentos más (a los 4, 8 y 12 s) cuando el servidor no contestó o respondió 502-504
// (está despertando). Un POST solo se repite si la petición no llegó a la app (no se crea nada dos veces).
async function pedirApi(metodo, url, body) {
  for (let intento = 0; ; intento++) {
    const r = await pedirApiUnaVez(metodo, url, body);
    if (!r?.reintentable || intento >= 3 || navigator.onLine === false) {
      if (r?.reintentable) { SIN_CONEXION = textoSinConexion(); avisoConexion(true); window.VIGIA?.api(url, r.estado); window.MEDICION?.evento('sin_conexion'); return { error: SIN_CONEXION, sinConexion: true }; }
      return r;
    }
    avisoConexion(true, DESPERTANDO);
    await pausa(4000 * (intento + 1));
  }
}

async function pedirApiUnaVez(metodo, url, body) {
  if (modoMock) {
    const r = await window.MOCK.api(metodo, url, body, usuario);
    // Igual que con el backend: una cuenta sin pago va a la pantalla que explica cómo activarla
    if (r?.sinPago) { cerrarSesion(); abrir('sin-acceso', r); }
    return r;
  }
  const ctrl = new AbortController();
  const reloj = setTimeout(() => ctrl.abort(), /^\/api\/(ensenar|lecciones)$/.test(url) && metodo === 'POST' ? TIEMPO_AGENTES : TIEMPO_API);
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
      const aviso = 'Su sesión se cerró. Por favor, entre de nuevo.';
      const donde = pantallaActual;
      // Lo que estaba contando no se pierde: después de entrar vuelve a Enseñar con su relato
      const relato = url === '/api/ensenar' && body?.relato;
      const despues = relato ? { id: 'ensenar', args: { relato, aviso: 'Aquí está lo que contó. Toque «Terminé» para ordenarlo.' } }
        : donde && PANTALLAS[donde.id]?.recarga ? { id: donde.id, args: {} } : null;
      cerrarSesion();
      abrir('entrar', { aviso, despues });
      return { error: aviso, sesionVencida: true };
    }
    // Cuenta sin el pago al día (pendiente, vencida o suspendida): se cierra la sesión y se explica cómo activarla
    if (res.status === 403 && datos?.sinPago) {
      if (datos.cuentaCreada) window.MEDICION?.evento('registro_terminado');
      guardarEntrada(null);
      cerrarSesion();
      abrir('sin-acceso', datos);
      return Object.assign({}, datos, { sinPago: true });
    }
    if (res.ok && datos) return datos;
    // Error «normal» (p. ej. clave equivocada), o WhatsApp sin configurar: la página ofrece otra forma de entrar
    if (datos && datos.error && (res.status < 500 || datos.sinWhatsapp)) return datos;
    // 502-504: el proxy no alcanzó al backend (dormido o reiniciándose): la petición no llegó, se puede repetir
    if ([502, 503, 504].includes(res.status)) return { reintentable: true, estado: res.status };
    throw Object.assign(new Error('Respuesta ' + res.status), { estado: res.status });
  } catch (e) {
    console.warn('[SABERES] El backend no respondió:', e.message);
    // Sin respuesta (red caída o servidor dormido): un GET se puede repetir; un POST no (pudo haber llegado)
    const estado = e.estado || (e.name === 'AbortError' ? 'tiempo' : 'red');
    if (metodo === 'GET' && (e.name === 'TypeError' || e.name === 'AbortError')) return { reintentable: true, estado };
    window.VIGIA?.api(url, estado);
    SIN_CONEXION = textoSinConexion();
    avisoConexion(true);
    window.MEDICION?.evento('sin_conexion');
    return { error: SIN_CONEXION, sinConexion: true };
  } finally {
    clearTimeout(reloj);
  }
}

const post = (url, body) => pedirApi('POST', url, body);
// ¿Este aparato lo usan otras personas? (la casilla de las pantallas de entrar) → sesión que se cierra sola
const aparatoCompartido = () => [...document.querySelectorAll('[data-compartido]')].some(c => c.checked);
const CLAVE_COMPARTIDO = 'saberes-aparato-compartido';   // se anota al entrar: al salir se borra lo que quedó en el aparato
const conAparato = (body) => {
  const compartido = !!usuario?.compartido || aparatoCompartido();
  guardarLocal(CLAVE_COMPARTIDO, compartido ? '1' : '');
  return Object.assign({}, body, { compartido });
};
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
//   hereda      pantalla de adentro: deja marcada la pestaña desde la que se llegó
//               (Mis cursos → Mis guías sigue en Mis cursos); «seccion» vale al abrirla directo
//   volver      false = sin la fila «Volver» (tiene su pestaña, o volver no tiene sentido)
//   sesion      'si' = solo con sesión (sin ella pide entrar y después sigue ahí)
//               'no' = solo sin sesión (con sesión lleva a Mi inicio)
//   conSesion   cómo cambia la pantalla cuando hay sesión (p. ej. Explorar con la barra de la app)
//   sinHistorial  de paso: «Volver» y Atrás nunca regresan a ella
//   reemplaza   al llegar desde esa pantalla, la saca del historial (ya no tiene sentido volver)
//   recarga     al recargar el navegador se puede abrir de nuevo sola
const CON_APP = (seccion, extra = {}) => ({ barra: 'app', seccion, joven: null, volver: true, ...extra });
const PANTALLAS = {
  bienvenida: { barra: 'landing', volver: false, recarga: true },
  // «Volver» desde la palabra clave o desde crear sin WhatsApp regresa aquí (cambiar de camino, crear ↔ iniciar sesión, es la misma pantalla y no se acumula)
  entrar: { barra: 'simple', angosta: true, sesion: 'no', recarga: true },
  'entrar-clave': { barra: 'simple', angosta: true, sesion: 'no', sinHistorial: true },
  registro: { barra: 'simple', angosta: true, sesion: 'no' },
  // Sin sesión: la cuenta no tiene acceso. Con sesión: «Activar mi cuenta» durante la prueba gratis
  'sin-acceso': { barra: 'simple', angosta: true, volver: false, sinHistorial: true },
  perfil: { barra: 'simple', volver: false, conSesion: CON_APP('mis-cursos', { padre: 'mis-cursos' }), recarga: true },
  transicion: { barra: 'ninguna', volver: false, sinHistorial: true, sesion: 'si' },
  hogar: { sesion: 'si' },   // la casa 3D es otra página (/hogar): ver abrir()
  // Menú de la cuenta: Mi plan y Configuración (lo de la cuenta, aparte del perfil)
  // padre: la pantalla de la que cuelga. Arriba se ven las migas («Mi espacio › Mi plan») en vez de «Volver»,
  // y llevan siempre al mismo lugar, se haya llegado desde donde se haya llegado (Atrás del celular sí sigue el historial)
  plan: CON_APP('mis-cursos', { padre: 'mis-cursos', sesion: 'si', recarga: true }),
  ajustes: CON_APP('mis-cursos', { padre: 'mis-cursos', sesion: 'si', recarga: true }),
  inicio: { barra: 'app', seccion: 'inicio', volver: false, sesion: 'si', recarga: true },
  aprender: { barra: 'app', seccion: 'aprender', volver: false, sesion: 'si', recarga: true },
  guia: { barra: 'app', seccion: 'aprender', hereda: true, sesion: 'si' },
  logro: { barra: 'app', seccion: 'aprender', hereda: true, volver: false, sesion: 'si', sinHistorial: true, reemplaza: 'guia' },
  ensenar: { barra: 'app', seccion: 'ensenar', angosta: true, volver: false, sesion: 'si', recarga: true },
  ordenando: { barra: 'app', seccion: 'ensenar', angosta: true, sesion: 'si', sinHistorial: true },
  'guia-creada': { barra: 'app', seccion: 'ensenar', sesion: 'si' },
  publicada: { barra: 'app', seccion: 'ensenar', volver: false, sesion: 'si', reemplaza: 'guia-creada' },
  // Mi sueño vive dentro de Mi espacio: esta entrada solo lleva hasta allá
  'mi-historia': { barra: 'app', seccion: 'mis-cursos', volver: false, sesion: 'si', sinHistorial: true },
  leccion: { barra: 'app', seccion: 'mis-cursos', padre: 'mis-cursos', sesion: 'si', recarga: true },
  'mis-guias': { barra: 'app', seccion: 'mis-cursos', padre: 'mis-cursos', sesion: 'si', recarga: true },
  'mi-libro': { barra: 'app', seccion: 'mis-cursos', padre: 'mis-cursos', sesion: 'si', recarga: true },
  'mis-cursos': { barra: 'app', seccion: 'mis-cursos', volver: false, sesion: 'si', recarga: true },
  certificados: { barra: 'joven', joven: 'certificados', volver: false, sesion: 'si', conSesion: CON_APP('mis-cursos', { padre: 'mis-cursos' }), recarga: true },
  jovenes: { barra: 'joven', joven: 'explorar', volver: false, conSesion: CON_APP('aprender', { padre: 'aprender' }), recarga: true },
  'guia-joven': { barra: 'joven', joven: 'explorar', conSesion: CON_APP('aprender', { hereda: true }) },
  'gracias-joven': { barra: 'joven', joven: 'explorar', sesion: 'si', conSesion: CON_APP('aprender', { hereda: true }) },
  experiencia: { barra: 'joven', joven: 'experiencia', volver: false, sesion: 'si', conSesion: CON_APP('inicio', { hereda: true }), reemplaza: 'leccion', recarga: true },
  historias: { barra: 'joven', joven: 'historias', volver: false, sesion: 'si', conSesion: { barra: 'app', seccion: 'historias', joven: null }, recarga: true },
  'contar-historia': { barra: 'app', seccion: 'historias', padre: 'historias', angosta: true, sesion: 'si' },
  // Preguntarle al autor (preguntar.js)
  'preguntar-autor': { barra: 'app', seccion: 'aprender', hereda: true, sesion: 'si', sinHistorial: true },
  contestar: { barra: 'app', seccion: 'inicio', padre: 'inicio', sesion: 'si', recarga: true }
};
const NOMBRE_PANTALLA = {
  'mis-cursos': 'Mi espacio', perfil: 'Mi perfil', plan: 'Mi plan', ajustes: 'Configuración', certificados: 'Mis certificados',
  'mi-libro': 'Mi libro', 'mis-guias': 'Mis guías y gracias', aprender: 'Aprender', jovenes: 'Explorar guías', leccion: 'Lección de vida', historias: 'Historias', 'contar-historia': 'Contar una historia', contestar: 'Contestar'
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

// La pestaña marcada: la propia de la pantalla o, si es de adentro, la de donde se llegó
function seccionAlLlegar(id, desde) {
  const cfg = configDe(id);
  if (cfg.hereda && desde?.seccion && configDe(desde.id).barra === 'app') return desde.seccion;
  return cfg.seccion ?? null;
}

let pantallaPrevia = null;
function irA(idPantalla, seccion = configDe(idPantalla).seccion) {
  const cfg = configDe(idPantalla);
  window.MEDICION?.pantalla(idPantalla);
  marcarSesion();
  document.querySelectorAll('.pantalla').forEach(s => { s.hidden = s.id !== idPantalla; });
  const eraJoven = document.body.dataset.barra === 'joven';
  document.body.dataset.barra = cfg.barra || 'simple';
  // Al cambiar entre la vista Aprender y la de personas mayores, los subtítulos parten de cero
  if (eraJoven !== (cfg.barra === 'joven')) { ultimoTexto = ''; setEstado(null); }
  document.querySelectorAll('[data-seccion]').forEach(b => {
    const on = !!seccion && b.dataset.seccion === seccion;
    b.classList.toggle('on', on);
    on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  });
  document.querySelectorAll('[data-seccion-joven]').forEach(b => {
    const on = b.dataset.seccionJoven === cfg.joven;
    b.classList.toggle('on', on);
    on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  });
  // Con padre: migas de pan. Sin padre: «Volver» (los pasos de un trámite, como el registro o una guía)
  const migas = $('#migas');
  if (cfg.padre && usuario) {
    $('#fila-volver').hidden = false;
    $('#btn-volver').hidden = true;
    migas.hidden = false;
    migas.innerHTML = `<ol><li><button type="button" data-ir="${cfg.padre}">${icono('back', 20, 2.4)}<span>${esc(NOMBRE_PANTALLA[cfg.padre] || 'Inicio')}</span></button></li>
      <li aria-current="page">${esc(NOMBRE_PANTALLA[idPantalla] || '')}</li></ol>`;
  } else {
    $('#fila-volver').hidden = cfg.volver === false;
    $('#btn-volver').hidden = false;
    migas.hidden = true;
  }
  // Pantalla nueva: la barra de abajo no repite lo que se dijo en la anterior
  if (idPantalla !== pantallaPrevia) { ultimoTexto = ''; setEstado(null); }
  pantallaPrevia = idPantalla;
  tocoEnEstaPantalla = false;
  window.scrollTo({ top: 0, behavior: 'instant' });
  requestAnimationFrame(() => { if (!tocoEnEstaPantalla) window.scrollTo({ top: 0, behavior: 'instant' }); });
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
  pantallaActual = { id, args, seccion: seccionAlLlegar(id, actual) };
  if (!navegador) anotarNavegador(id, args, anota);
  irA(id, pantallaActual.seccion);
}

// Detiene voz, micrófono y esperas pendientes
function cancelarTodo() {
  generacion++;
  soltarEsperaMic();
  // Salir de la pantalla con una grabación a medias: se apaga el micrófono y no se envía
  if (grabadoraArchivo) { const mr = grabadoraArchivo; grabadoraArchivo = null; mr.ondataavailable = null; mr.onstop = () => mr.stream.getTracks().forEach(t => t.stop()); try { mr.stop(); } catch (e) { /* ya estaba detenida */ } }
  grabando = false;
  clearInterval(relojGrabacion);
  soltarGrabadora?.();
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
  entrar: (g, a) => flujoWhatsapp(g, a),
  'entrar-clave': (g, a) => flujoEntrar(g, a),
  'sin-acceso': (g, a) => flujoSinAcceso(g, a),
  registro: (g) => flujoRegistro(g),
  perfil: (g) => flujoPerfil(g),
  transicion: (g) => flujoTransicion(g),
  plan: (g, a) => flujoPlan(g, a),
  ajustes: (g) => flujoAjustes(g),
  inicio: (g) => flujoInicio(g),
  aprender: (g, a) => flujoAprender(g, a),
  guia: (g, a) => correrGuia(g, a.guia),
  logro: (g, a) => flujoLogro(g, a.guia),
  // Plan Gratis: si ya usó sus guías o su historia, se avisa ANTES de grabar (no después)
  ensenar: async (g, a) => (await hayCupoGratis(g, 'guias')) && flujoEnsenar(g, a),
  ordenando: (g, a) => flujoOrdenando(g, a),
  'guia-creada': (g, a) => flujoGuiaCreada(g, a),
  publicada: (g, a) => flujoPublicada(g, a),
  'mi-historia': (g) => flujoMiHistoria(g),
  leccion: async (g) => (await hayCupoGratis(g, 'historias')) && flujoLeccion(g),
  'mis-guias': (g) => flujoMisGuias(g),
  'mi-libro': (g) => flujoMiLibro(g),
  certificados: (g) => flujoCertificados(g),
  'mis-cursos': (g, a) => flujoMisCursos(g, a),
  jovenes: (g, a) => flujoJovenes(g, a),
  'guia-joven': (g, a) => flujoGuiaJoven(g, a),
  'gracias-joven': (g, a) => flujoGraciasJoven(g, a),
  experiencia: (g) => flujoExperiencia(g),
  historias: (g, a) => flujoHistorias(g, a),
  'contar-historia': async (g) => (await hayCupoGratis(g, 'historias')) && flujoContarHistoria(g),
  'preguntar-autor': (g, a) => flujoPreguntarAutor(g, a),
  contestar: (g) => flujoContestar(g)
};

// Sin sesión, las pantallas de la cuenta piden entrar (y después siguen ahí); con sesión,
// entrar y crear cuenta llevan a Mi inicio. Así ningún botón deja a nadie en una pantalla rota.
const AVISO_ENTRAR = 'Para ver eso, primero entre a su cuenta.';
// ¿Está corriendo el recorrido automático (?recorrido=1)? Lo usan otras partes para no interrumpirlo
const recorridoActivo = () => typeof recorrido !== 'undefined' && recorrido.activo;
function destinoPermitido(id, args) {
  const cfg = PANTALLAS[id] || {};
  if (cfg.sesion === 'si' && !usuario) return ['entrar', { aviso: AVISO_ENTRAR, despues: { id, args } }];
  if (cfg.sesion === 'no' && usuario) return ['inicio', {}];
  return [id, args];
}

// ¿Su acceso sigue vigente? Se revisa al abrir una pantalla con cuenta, como mucho cada 5 minutos.
// Si venció, el 403 sinPago lleva solo a «Su cuenta todavía no está activa» (ver pedirApiUnaVez).
let ultimaRevisionCuenta = Date.now();
function revisarCuenta(id) {
  if (!usuario?.token || modoMock || configDe(id).sesion !== 'si' || Date.now() - ultimaRevisionCuenta < 5 * 60 * 1000) return;
  ultimaRevisionCuenta = Date.now();
  get('/api/cuenta').catch(() => {});
}

function abrir(idPedido, argsPedidos = {}, { desdeVolver = false, navegador = false, seccion } = {}) {
  const [id, args] = destinoPermitido(idPedido, argsPedidos);
  if (id === 'hogar') {
    cancelarTodo();
    anotarNavegador('inicio', {}, false);   // al volver de la casa se llega a Mi inicio, no a una pantalla a medias
    window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); }, { once: true });
    return location.assign(`/hogar/${modoMock ? '?mock=1' : ''}`);
  }
  revisarCuenta(id);
  return ejecutar(async (g) => {
    if (desdeVolver) {
      // Al volver, la pantalla queda marcada como cuando se dejó
      pantallaActual = { id, args, seccion: id === idPedido && seccion !== undefined ? seccion : configDe(id).seccion ?? null };
      anotarNavegador(id, args, false);
      irA(id, pantallaActual.seccion);
    } else irAPantalla(id, args, { navegador });
    if (faltanCondiciones(id)) await pedirCondiciones(g);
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
  if (prev) return abrir(prev.id, prev.args, { desdeVolver: true, seccion: prev.seccion });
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

/* ---------- Sesión ---------- */
function guardarSesion() {
  window.MEDICION?.identidad(usuario);   // toda entrada, salida o cambio de cuenta pasa por aquí
  if (PARAMS.get('recorrido') === '1') return;   // el recorrido es de mentira: no deja sesión guardada
  try { usuario ? localStorage.setItem(CLAVE_SESION, JSON.stringify(usuario)) : localStorage.removeItem(CLAVE_SESION); } catch (e) { /* modo privado */ }
}

function leerSesion() {
  try { return JSON.parse(localStorage.getItem(CLAVE_SESION) || 'null'); } catch (e) { return null; }
}

function iniciarSesion(datos) {
  usuario = datos;
  if (aparatoCompartido()) usuario.compartido = true;   // lo usa compania.js: ahí no se pregunta nada delicado
  historial = [];   // lo de antes de entrar (portada, registro) ya no es a donde volver
  guardarSesion();
  pintarBarraUsuario();
  marcarSesion();
  // Traía el código de su municipalidad, centro o club (link o «Tengo un código»): se usa al tiro
  if (usuario.estadoAcceso !== 'activo' && invitacion()) aplicarInvitacion();
}

// Con sesión (por ejemplo, en la prueba gratis) y una invitación guardada: se activa la cuenta con ese código
async function aplicarInvitacion() {
  const inv = invitacion();
  if (!usuario?.token || !inv) return;
  const d = await post('/api/activar-codigo', conAparato({ codigo: inv.codigo }));
  if (d && !d.error && d.token) {
    guardarInvitacion(null);
    usuario = Object.assign(d, { compartido: !!usuario?.compartido || aparatoCompartido() });   // sesión nueva, el mismo aparato
    guardarSesion();
    pintarBarraUsuario();
    pintarPrueba();
    if (d.bienvenida) hablar(d.bienvenida).catch(() => {});
  } else if (d?.campo === 'codigo') guardarInvitacion(null);
}

// Prueba gratis: cuánto le queda (en Mi inicio y al crear la cuenta). Solo durante la prueba.
function textoPrueba(p) {
  if (!p) return '';
  const horas = (new Date(p.hasta) - Date.now()) / 3600000;
  const tiempo = horas > 24 ? `${Math.ceil(horas / 24)} días` : horas > 1 ? `${Math.floor(horas)} horas` : 'menos de una hora';
  const guias = p.guiasQuedan === 1 ? '1 guía' : `${p.guiasQuedan} guías`;
  return p.guiasQuedan > 0
    ? `Prueba gratis: le quedan ${tiempo} y ${guias}, lo que pase primero. Después, ${p.precio || PRECIO_MENSUAL} al mes.`
    : `Ya usó sus guías gratis: le queda ${tiempo} para publicarlas. Después, ${p.precio || PRECIO_MENSUAL} al mes.`;
}
// Plan Gratis: lo que le queda de lo que gasta IA (aprender no tiene límite)
const cuantas = (n, una, varias) => `${n} ${n === 1 ? una : varias}`;
function textoGratis(gr) {
  if (!gr) return '';
  const g = gr.guiasQuedan, h = gr.historiasQuedan;
  if (!g && !h) return 'Plan Gratis: ya usó sus guías e historia gratis. Puede seguir aprendiendo todo lo que quiera.';
  const partes = [g && cuantas(g, 'guía', 'guías'), h && cuantas(h, 'historia', 'historias')].filter(Boolean).join(' y ');
  return `Plan Gratis: puede enseñar ${partes} más. Aprender no tiene límite.`;
}
function pintarPrueba() {
  const texto = usuario?.estadoAcceso === 'prueba' && usuario.prueba ? textoPrueba(usuario.prueba)
    : usuario?.estadoAcceso === 'gratis' ? textoGratis(usuario.gratis) : '';
  const caja = $('#inicio-prueba');
  if (caja) caja.hidden = !texto;
  if (texto) { $('#inicio-prueba-t').textContent = texto; caja.setAttribute('aria-label', `${texto} Ver mi plan`); }
}

// «Tengo un código» (portada y planes): se revisa y queda guardado. Con sesión se usa al tiro;
// sin sesión, crea su cuenta y el código se usa apenas la cuenta existe
function tengoCodigo() {
  const d = $('#dlg-codigo');
  const campo = $('#dlg-codigo-campo'), error = $('#dlg-codigo-error');
  campo.value = '';
  error.hidden = true;
  $('#dlg-codigo-no').onclick = () => d.close();
  $('#dlg-codigo-form').onsubmit = async (e) => {
    e.preventDefault();
    const codigo = campo.value.trim();
    if (!codigo) return campo.focus();
    const r = await post('/api/ver-codigo', { codigo });
    if (!r || r.error || !r.organizacion) {
      error.textContent = r?.error || 'No pude revisar el código. Pruebe de nuevo.';
      error.hidden = false;
      return campo.focus();
    }
    guardarInvitacion(r);
    d.close();
    if (usuario) return aplicarInvitacion().then(() => { if (pantallaActual?.id === 'plan') abrir('plan'); });
    abrir('entrar', { crear: true, aviso: `Código de ${r.organizacion} anotado: cree su cuenta y queda activa al tiro.` });
  };
  d.showModal();
  campo.focus();
}

// Solo «Salir» (o una sesión vencida) cierra la sesión
function cerrarSesion() {
  // En un aparato que usan otras personas no queda la dedicatoria de «Mi libro»
  try { if (usuario && (usuario.compartido || localStorage.getItem(CLAVE_COMPARTIDO) === '1')) localStorage.removeItem(claveLibro()); } catch (e) { /* sin almacenamiento */ }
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


function empezarRegistro({ seguir = false } = {}) {
  if (!seguir) estadoRegistro = { paso: 0, respuestas: {} };
  abrir('registro');
}

// Lo que la portada y el aviso de «Quiero empezar» dicen de los planes, según si ya se cobra con tarjeta
async function traerPlanes() {
  if (modoMock) return;
  const d = await get('/api/planes').catch(() => null);
  if (d && !d.error) PLANES = d;
  if (PLANES.pagoActivo) return;
  const gr = PLANES.gratis;
  const que = `enseñe ${cuantas(gr.guias, 'guía', 'guías')} y cuente ${cuantas(gr.historias, 'historia', 'historias')}`;
  $('#planes-t').textContent = 'Por ahora, gratis.';
  // Prueba gratis: sin fecha de término mientras no se cobre. Persona: «Muy pronto»
  const lista = $('#lp-prueba-lista');
  if (lista) lista.innerHTML = ['Aprenda todas las guías que quiera', `Enseñe ${cuantas(gr.guias, 'guía', 'guías')} y cuente ${cuantas(gr.historias, 'historia', 'historias')}`, 'Sin tarjeta y sin fecha de término']
    .map(t => `<li>${esc(t)}</li>`).join('');
  const pronto = $('#lp-pronto');
  if (pronto) pronto.hidden = false;
  $('#lp-persona')?.classList.add('lp-plan--pronto');
  const costo = $('#lp-costo');
  if (costo) costo.textContent = `Por ahora, SABERES es gratis: aprenda todas las guías que quiera, ${que}. Muy pronto vendrá el plan Persona, de ${PLANES.precio || PRECIO_MENSUAL} al mes con tarjeta. Si su municipalidad, centro o club tiene convenio con SABERES, le dan un código y lo usa sin límites.`;
  AVISO_EMPEZAR.texto = 'Use SABERES gratis:';
  AVISO_EMPEZAR.lista = ['Cree su cuenta, con WhatsApp o sin él: toma un minuto.', `Aprenda todas las guías que quiera, ${que}.`, 'Con el código de su municipalidad, centro o club, no tiene límites.'];
}

// Una sola puerta: crear cuenta y entrar son lo mismo (con WhatsApp). Con sesión, lleva a Mi inicio
const AVISO_EMPEZAR = {
  titulo: 'Así se empieza',
  texto: 'Pruebe SABERES gratis:',
  lista: ['Cree su cuenta, con WhatsApp o sin él: toma un minuto.', `Úselo gratis ${DIAS_PRUEBA} días o ${GUIAS_PRUEBA} guías, lo que pase primero.`, `Después, ${PRECIO_MENSUAL} al mes. Con el código de su municipalidad, centro o club, es gratis.`],
  si: 'Crear mi cuenta', no: 'Ya tengo cuenta: iniciar sesión', otro: 'Ahora no'
};
// Con la invitación de una municipalidad, centro o club: no se habla de pagos
const avisoInvitado = (inv) => ({
  titulo: `Invitación de ${inv.organizacion}`,
  texto: `${inv.organizacion} paga su cuenta. Solo tiene que crearla:`,
  lista: ['Toque «Crear mi cuenta» y responda unas preguntas cortas.', `Su cuenta queda activa al tiro: ${inv.organizacion} la paga.`],
  si: 'Crear mi cuenta', no: 'Ya tengo cuenta: iniciar sesión', otro: 'Ahora no'
});

/* =========================================================
   Invitación de una municipalidad, centro o club: el link /?codigo=LAREINA.
   Se guarda en el aparato (sobrevive a la ida y vuelta por WhatsApp) y se usa
   apenas la cuenta queda creada: la persona nunca ve la pantalla de pagos.
   ========================================================= */
const CLAVE_INVITACION = 'saberes-invitacion';
function invitacion() {
  try {
    const i = JSON.parse(localStorage.getItem(CLAVE_INVITACION) || 'null');
    return i && i.codigo && new Date(i.hasta) > new Date() ? i : null;
  } catch (err) { return null; }
}
function guardarInvitacion(i) {
  try { i ? localStorage.setItem(CLAVE_INVITACION, JSON.stringify(i)) : localStorage.removeItem(CLAVE_INVITACION); } catch (err) { /* sin almacenamiento */ }
  pintarInvitacion();
}
function pintarInvitacion() {
  const inv = usuario ? null : invitacion();
  let b = document.getElementById('lp-invitacion');
  if (!inv) { if (b) b.remove(); return; }
  if (!b) {
    b = el('<p class="lp-invitacion" id="lp-invitacion" role="status"></p>');
    const donde = document.querySelector('#bienvenida .lp-hero-texto');
    if (!donde) return;
    donde.prepend(b);
  }
  b.innerHTML = `${icono('heart', 22)}<span>Invitación de <b>${esc(inv.organizacion)}</b>: su cuenta no tiene costo.</span>`;
}
async function leerInvitacionDelLink() {
  const codigo = PARAMS.get('codigo');
  if (!codigo) return pintarInvitacion();
  const url = new URL(location.href);
  url.searchParams.delete('codigo');
  history.replaceState(history.state, '', url.toString());
  const d = await post('/api/ver-codigo', { codigo });
  if (d && !d.error && d.organizacion) guardarInvitacion(d);
  else pintarInvitacion();
}

// El evento «close» llega un momento después de cerrar. Si el aviso ya se abrió otra vez, se espera al
// próximo cierre: antes se borraba «Ya tengo cuenta» con el aviso abierto y el botón no hacía nada
function alCerrarAviso(d, limpiar) {
  const alCerrar = () => { if (d.open) return; d.removeEventListener('close', alCerrar); limpiar(); };
  d.addEventListener('close', alCerrar);
}

/* =========================================================
   Condiciones de uso: «Leí y acepto», una vez por versión
   Aparece al entrar a cualquier pantalla con cuenta (nueva o de antes). Sin aceptar no se sigue: «Salir» cierra la sesión.
   ========================================================= */
const faltanCondiciones = (id) => !!usuario?.token && usuario.condiciones !== CONDICIONES && id !== 'sin-acceso';
function pedirCondiciones(g) {
  const d = $('#dlg-condiciones');
  if (!d || typeof d.showModal !== 'function') return Promise.resolve();
  const puntos = [
    'Si publica una guía o una historia, se muestra con <strong>su nombre y su voz</strong>. La puede borrar cuando quiera.',
    `El plan pagado cuesta <strong>${PRECIO_MENSUAL} al mes</strong>. Una vez pagado, el mes no se devuelve. Nunca lo pasamos a un plan pagado sin que usted lo decida.`,
    '<strong>Nunca le pedimos</strong> su tarjeta ni su palabra clave por WhatsApp ni por teléfono.'
  ];
  $('#dlg-condiciones-lista').innerHTML = puntos.map(p => `<li>${p}</li>`).join('');
  const casilla = $('#dlg-condiciones-acepto'), error = $('#dlg-condiciones-error'), si = $('#dlg-condiciones-si');
  casilla.checked = false;
  error.hidden = true;
  return new Promise((listo) => {
    const decir = (t) => { error.textContent = t; error.hidden = false; hablar(t).catch(() => {}); };
    const noCerrar = (e) => e.preventDefault();   // Esc no la cierra: hay que aceptar o salir
    const limpiar = () => { d.removeEventListener('cancel', noCerrar); $('#dlg-condiciones-form').onsubmit = null; $('#dlg-condiciones-salir').onclick = null; casilla.onchange = null; };
    d.addEventListener('cancel', noCerrar);
    casilla.onchange = () => { if (casilla.checked) error.hidden = true; };
    $('#dlg-condiciones-salir').onclick = () => { limpiar(); d.close(); listo(); salirDeVerdad(); };
    $('#dlg-condiciones-form').onsubmit = async (e) => {
      e.preventDefault();
      if (!casilla.checked) return decir('Para seguir, marque la casilla «Leí y acepto».');
      si.disabled = true;
      const r = await post('/api/condiciones', { version: CONDICIONES }).catch(() => null);
      si.disabled = false;
      // La sesión venció: ya se la llevó a entrar de nuevo. Se cierra para no tapar esa pantalla
      if (r?.sesionVencida || !usuario) { limpiar(); d.close(); return listo(); }
      if (!r || r.error) return decir(r?.error || 'No pude guardar su respuesta. Revise su conexión y toque «Seguir» otra vez.');
      if (usuario) { usuario.condiciones = r.condiciones || CONDICIONES; guardarSesion(); }
      limpiar();
      d.close();
      listo();
    };
    if (!d.open) d.showModal();
    casilla.focus();
    hablar(`Antes de seguir, lo importante. ${$('#dlg-condiciones-lista').textContent.replace(/\s+/g, ' ')} Si está de acuerdo, marque la casilla «Leí y acepto» y toque «Seguir».`).catch(() => {});
  }).then(() => vigente(g));
}

function quieroEmpezar() {
  if (usuario) return abrir('inicio');
  const d = $('#antes');
  if (!d || typeof d.showModal !== 'function') return abrir('entrar', { crear: true });
  const inv = invitacion();
  const aviso = inv ? avisoInvitado(inv) : AVISO_EMPEZAR;
  $('#antes-t').textContent = aviso.titulo;
  $('#antes-texto').textContent = aviso.texto;
  const lista = $('#antes-lista');
  lista.innerHTML = '';
  aviso.lista.forEach(t => { const li = document.createElement('li'); li.textContent = t; lista.append(li); });
  lista.hidden = false;
  // Dos caminos, uno al lado del otro: crear la cuenta o iniciar sesión. Abajo, solo «Ahora no»
  $('#antes-si').textContent = aviso.si;
  $('#antes-si').onclick = () => { d.close(); abrir('entrar', { crear: true }); };
  $('#antes-no').textContent = aviso.no;
  $('#antes-no').onclick = () => { d.close(); abrir('entrar', { crear: false }); };
  $('#antes-otro').textContent = aviso.otro;
  $('#antes-otro').onclick = () => d.close();
  d.classList.add('antes-dos');
  alCerrarAviso(d, () => { $('#antes-no').onclick = null; $('#antes-no').textContent = 'Ahora no'; d.classList.remove('antes-dos'); });
  if (!d.open) d.showModal();
  $('#antes-si').focus();
}

/* =========================================================
   Plan Gratis: ¿le quedan guías o historias? Si no, se le dice antes de grabar
   ========================================================= */
async function hayCupoGratis(g, tipo) {
  if (usuario?.estadoAcceso !== 'gratis' || modoMock) return true;
  const leQueda = () => {
    const gr = usuario?.gratis;
    return usuario?.estadoAcceso !== 'gratis' || !gr || (tipo === 'guias' ? gr.guiasQuedan : gr.historiasQuedan) > 0;
  };
  // Datos frescos: cada guía u historia descuenta una
  const alDia = get('/api/cuenta').catch(() => null).then(d => { if (d && !d.error && usuario) actualizarUsuario(d); });
  if (leQueda()) {
    // Se parte al tiro: esperando al servidor, «Empezar a grabar» quedaba a la vista y no hacía nada
    const { id } = pantallaActual;
    alDia.then(() => { if (g === generacion && pantallaActual.id === id && !leQueda()) avisoSinCupo(tipo); });
    return true;
  }
  await pensar(alDia);
  if (g !== generacion) return false;
  if (leQueda()) return true;
  avisoSinCupo(tipo);
  return false;
}
function avisoSinCupo(tipo, gr = usuario?.gratis || PLANES.gratis) {
  window.MEDICION?.evento('limite_gratis');
  const titulo = tipo === 'guias' ? `Ya enseñó sus ${cuantas(gr.guias, 'guía', 'guías')} gratis` : 'Ya contó su historia gratis';
  const texto = `Puede seguir aprendiendo todas las guías que quiera. Muy pronto podrá ${tipo === 'guias' ? 'enseñar' : 'contar'} más con el plan Persona, o ahora mismo sin límites con el código de su municipalidad, centro o club.`;
  abrir('inicio');
  const d = $('#antes');
  if (!d || typeof d.showModal !== 'function') return;
  $('#antes-t').textContent = titulo;
  $('#antes-texto').textContent = texto;
  $('#antes-lista').hidden = true;
  d.querySelector('.antes-nota').hidden = true;
  $('#antes-si').classList.remove('btn-rojo');
  $('#antes-si').textContent = 'Aprender una guía';
  $('#antes-si').onclick = () => { d.close(); abrir('aprender'); };
  $('#antes-no').textContent = 'Tengo un código';
  $('#antes-no').onclick = () => { d.close(); tengoCodigo(); };
  $('#antes-otro').hidden = false;
  $('#antes-otro').textContent = 'Ahora no';
  $('#antes-otro').onclick = () => d.close();
  d.classList.add('antes-dos');
  alCerrarAviso(d, () => { $('#antes-no').onclick = null; $('#antes-no').textContent = 'Ahora no'; d.classList.remove('antes-dos'); d.querySelector('.antes-nota').hidden = false; });
  if (!d.open) d.showModal();
  $('#antes-si').focus();
  hablar(`${titulo}. ${texto}`).catch(() => {});
}

/* =========================================================
   Cuenta sin el pago al día: qué pasó y cómo activarla
   ========================================================= */
async function flujoSinAcceso(g, a = {}) {
  // Con sesión solo se llega desde «Activar mi cuenta» (en la prueba gratis)
  if (usuario && a.estado !== 'activar') return abrir('inicio');
  if (!a.estado) return abrir('bienvenida');
  // La cuenta ya existe: si vuelve a «Quiero empezar», no se repiten las preguntas
  estadoRegistro = { paso: 0, respuestas: {} };
  const nombre = primerNombre(a.nombre || '');
  const enSesion = a.estado === 'activar';
  const conCodigo = a.estado !== 'bloqueado' && (!!a.pase || enSesion);
  // Llegó con la invitación de su municipalidad, centro o club: se activa sola, sin mostrar pagos
  const inv = invitacion();
  if (conCodigo && inv && !a.yaProbado) {
    const d = await pensar(post('/api/activar-codigo', conAparato({ pase: a.pase, codigo: inv.codigo })));
    vigente(g);
    if (d && !d.error && d.token) return entrarConCodigo(d);
    a = { ...a, yaProbado: true, errorCodigo: d?.error, codigo: inv.codigo };
    if (d?.campo === 'codigo') guardarInvitacion(null);
  }
  // Al lado, dónde va: la cuenta ya está creada y falta activarla
  const lista = [{ corto: 'Crear su cuenta' }, { corto: a.estado === 'vencido' ? 'Renovar su acceso' : 'Activarla' }];
  pintarListaCuenta($('#sa-lista'), lista, 1, [a.estado === 'vencido' ? 'Su acceso venció' : a.estado === 'prueba' ? 'Prueba gratis terminada' : (a.nombre || 'Lista')]);
  $('#sa-ceja').textContent = a.cambiar ? 'Mi plan' : { vencido: 'Su acceso venció', bloqueado: 'Cuenta suspendida', prueba: 'Terminó su prueba gratis', activar: 'Prueba gratis' }[a.estado] || 'Último paso';
  // Por qué está aquí, en corto (antes de la pregunta por el código)
  const motivo = a.estado === 'prueba' ? (a.motivoPrueba === 'guias' ? `Ya usó sus ${GUIAS_PRUEBA} guías gratis. ` : `Pasaron sus ${DIAS_PRUEBA} días gratis. `) : '';
  const contacto = [WHATSAPP_NUMERO && 'por WhatsApp', CONTACTO_PAGO && `al correo ${CONTACTO_PAGO}`].filter(Boolean);
  const numero = String(WHATSAPP_NUMERO || '').replace(/\D/g, '');
  const escribir = () => numero && el(`<a class="btn btn-p" target="_blank" rel="noopener" href="https://wa.me/${numero}?text=${encodeURIComponent(`Hola SABERES, soy ${a.nombre || ''}. Quiero activar mi cuenta.`)}">${icono('chat', 28)}<span>Escribir por WhatsApp</span></a>`);
  const salida = enSesion ? 'plan' : 'bienvenida';
  const portada = () => boton(enSesion ? 'Volver a mi plan' : volverA(salida), 'btn-s', () => abrir(salida), enSesion ? 'back' : 'home');

  // Una cosa a la vez: primero el código (lo más rápido); si no tiene, cómo pagar
  const verCodigo = () => {
    $('#sa-titulo').textContent = nombre ? `${nombre}, active su cuenta` : 'Active su cuenta';
    $('#sa-dice').textContent = motivo + (a.estado === 'vencido'
      ? '¿Su municipalidad, centro o club le dio un código? Escríbalo aquí y sigue entrando.'
      : '¿Su municipalidad, centro o club le dio un código? Escríbalo aquí y queda activa al tiro.');
    $('#sa-pasos').hidden = true; $('#sa-retracto').hidden = true;
    prepararCodigo(g, a, true);
    ponerControles(boton('No tengo código', 'btn-s', verPago, 'next'), portada());
    $('#sa-codigo-campo').focus();
    return hablar(`${$('#sa-titulo').textContent}. ${$('#sa-dice').textContent}`).catch(() => {});
  };
  const verPago = () => {
    // Cambiar la tarjeta (desde Mi plan, con el mes ya pagado): no se cobra ahora
    $('#sa-titulo').textContent = a.cambiar ? a.cambiar.titulo : nombre ? `${nombre}, siga usando SABERES` : 'Siga usando SABERES';
    $('#sa-dice').textContent = a.cambiar ? a.cambiar.nota : `${motivo}Son ${PRECIO_MENSUAL} al mes. Lo deja cuando quiera.`;
    prepararCodigo(g, a, false);
    const pasos = pasosDePago(a.cambiar);
    $('#sa-pasos').replaceChildren(...pasos.map(t => { const li = document.createElement('li'); li.textContent = t; return li; }));
    $('#sa-pasos').hidden = false;
    $('#sa-retracto').hidden = !!a.cambiar;
    const error = $('#sa-error');
    error.textContent = a.errorPago || '';
    error.hidden = !a.errorPago;
    ponerControles(...[boton(a.cambiar ? 'Inscribir mi tarjeta' : `Ir a pagar · ${PRECIO_MENSUAL}`, 'btn-p', () => pagarConTarjeta(g, a), 'lock'),
      conCodigo && !a.cambiar && boton('Tengo un código', 'btn-s', verCodigo, 'keyboard'), portada()].filter(Boolean));
    return hablar(`${a.errorPago ? a.errorPago + ' ' : ''}${$('#sa-titulo').textContent}. ${$('#sa-dice').textContent} ${pasos.join(' ')}${a.cambiar ? '' : ' Una vez pagado, el mes no se devuelve. Puede dejar el cobro cuando quiera.'}`).catch(() => {});
  };

  if (a.estado === 'bloqueado') {
    $('#sa-titulo').textContent = nombre ? `${nombre}, su cuenta está suspendida` : 'Su cuenta está suspendida';
    $('#sa-dice').textContent = `Escríbanos para saber qué pasó y cómo volver a activarla${contacto.length ? ' ' + contacto.join(' o ') : ''}.`;
    $('#sa-pasos').hidden = true; $('#sa-retracto').hidden = true;
    prepararCodigo(g, a, false);
    ponerControles(...[escribir(), portada()].filter(Boolean));
    await hablar(`${$('#sa-titulo').textContent}. ${$('#sa-dice').textContent}`);
    return vigente(g);
  }
  await (conCodigo && !a.soloPago ? verCodigo() : verPago());
  vigente(g);
}

// Entró con el código de su organización: adentro, con la invitación ya usada
function entrarConCodigo(d) {
  guardarInvitacion(null);
  iniciarSesion(d);
  abrir('inicio');
  if (d.bienvenida) setTimeout(() => hablar(d.bienvenida).catch(() => {}), 600);
}

// El formulario «¿Su municipalidad, centro o club le dio un código?» de la pantalla sin acceso
function prepararCodigo(g, a, mostrar) {
  const form = $('#sa-codigo'), campo = $('#sa-codigo-campo'), error = $('#sa-error');
  form.hidden = !mostrar;
  error.hidden = !a.errorCodigo;
  error.textContent = a.errorCodigo || '';
  campo.value = a.codigo || '';
  form.onsubmit = async (e) => {
    e.preventDefault();
    const codigo = campo.value.trim();
    if (!codigo) return campo.focus();
    const d = await pensar(post('/api/activar-codigo', conAparato({ pase: a.pase, codigo })));
    if (g !== generacion) return;
    if (d && !d.error && d.token) return entrarConCodigo(d);
    error.textContent = d?.paseVencido ? d.error : (d?.error || 'No pude revisar el código. Pruebe de nuevo.');
    error.hidden = false;
    hablar(error.textContent).catch(() => {});
    if (d?.paseVencido) { form.hidden = true; }
    else campo.focus();
  };
}

/* =========================================================
   Pago con tarjeta (Webpay Oneclick): la persona escribe su tarjeta en la página de Transbank
   y vuelve a /?pago=ok|tarjeta|cancelado|rechazado|error. El resultado real lo da /api/tarjeta-listo.
   ========================================================= */
const TEXTO_PAGO = {
  ok: 'Listo, su pago quedó hecho y su cuenta está activa. Desde ahora se cobra solo cada mes.',
  tarjeta: 'Listo, su tarjeta quedó inscrita. Se usa desde el próximo cobro.',
  cancelado: 'No se hizo el pago: lo anuló en la página de Transbank, o pasó mucho rato. No se le cobró nada.',
  rechazado: 'El banco no aceptó la tarjeta y no se le cobró nada. Pruebe con otra tarjeta.',
  error: 'No pude terminar el pago y no se le cobró nada. Pruebe de nuevo en un rato.'
};

async function pagarConTarjeta(g, a) {
  const error = $('#sa-error');
  const fallo = (texto) => { error.textContent = texto; error.hidden = false; hablar(texto).catch(() => {}); };
  const d = await pensar(post('/api/tarjeta-inscribir', { pase: a.pase }));
  if (g !== generacion) return;
  if (!d || d.error || !d.url || !d.token) return fallo(d?.error || 'No pude abrir la página de pago. Pruebe de nuevo.');
  // Solo se manda a la persona a una página de Transbank (https)
  let destino;
  try { destino = new URL(d.url); } catch (e) { destino = null; }
  if (!destino || destino.protocol !== 'https:' || !/(^|\.)transbank\.cl$/.test(destino.hostname)) return fallo('No pude abrir la página de pago. Pruebe de nuevo.');
  // Al volver, con el pase se sabe de qué cuenta se trata (si no tenía sesión)
  try { sessionStorage.setItem('saberes-pago', JSON.stringify({ pase: a.pase || null })); } catch (e) { /* modo privado */ }
  const form = document.createElement('form');
  form.method = 'post';
  form.action = destino.href;
  form.hidden = true;
  const campo = document.createElement('input');
  campo.type = 'hidden';
  campo.name = 'TBK_TOKEN';
  campo.value = d.token;
  form.append(campo);
  document.body.append(form);
  setEstado('Abriendo Webpay…');
  form.submit();
}

async function volverDelPago(resultado) {
  let guardado = {};
  try { guardado = JSON.parse(sessionStorage.getItem('saberes-pago') || '{}') || {}; sessionStorage.removeItem('saberes-pago'); } catch (e) { /* nada guardado */ }
  const texto = TEXTO_PAGO[resultado] || TEXTO_PAGO.error;
  const bien = resultado === 'ok' || resultado === 'tarjeta';
  const d = await pensar(post('/api/tarjeta-listo', { pase: guardado.pase || undefined }));
  if (d?.token) { iniciarSesion(d); return abrir('plan', { aviso: texto, bien }); }
  if (d && !d.error && d.activo !== false && usuario) { actualizarUsuario(d); return abrir('plan', { aviso: texto, bien }); }
  if (d && d.activo === false) {
    if (usuario) cerrarSesion();
    return abrir('sin-acceso', { ...d, soloPago: true, errorPago: bien ? '' : texto });
  }
  // Sin sesión ni pase vigente: que entre de nuevo (si pagó, su cuenta ya está activa)
  return abrir('entrar', { aviso: bien ? 'Su pago quedó hecho. Entre de nuevo para usar su cuenta.' : texto });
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
  window.VIGIA?.codigo(e);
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
    if (que === 'salir') return confirmarSalir();
    if (que === 'perfil') estadoRegistro = { paso: 0, respuestas: {} };
    abrir(que);
  }));
}

// «Salir» pregunta antes: un toque sin querer no deja a la persona afuera
function salirDeVerdad() {
  window.MEDICION?.enviar();   // mientras el token todavía sirve
  if (!modoMock && usuario?.token) post('/api/salir');   // lee el token antes de borrarlo
  cerrarSesion();
  abrir('bienvenida');
}
// Una pregunta con «Sí» (en rojo: es algo que saca o borra) y «No» en el diálogo #antes
function preguntarAntes(titulo, texto, si) {
  const d = $('#antes');
  if (!d || typeof d.showModal !== 'function') return Promise.resolve(true);
  return new Promise(res => {
    $('#antes-t').textContent = titulo;
    $('#antes-texto').textContent = texto;
    $('#antes-lista').hidden = true;
    const nota = d.querySelector('.antes-nota'), otro = $('#antes-otro');
    nota.hidden = true; otro.hidden = true;
    $('#antes-si').textContent = si;
    $('#antes-si').classList.add('btn-rojo');
    let dijo = false;
    $('#antes-si').onclick = () => { dijo = true; d.close(); };
    $('#antes-no').textContent = 'No, volver';
    $('#antes-no').onclick = null;
    d.addEventListener('close', () => {
      nota.hidden = false; otro.hidden = false; $('#antes-no').textContent = 'Ahora no';
      $('#antes-si').classList.remove('btn-rojo');
      res(dijo);
    }, { once: true });
    if (!d.open) d.showModal();
    $('#antes-no').focus();
    hablar(`${titulo} ${texto}`).catch(() => {});
  });
}

function confirmarSalir() {
  const d = $('#antes');
  if (!d || typeof d.showModal !== 'function') return salirDeVerdad();
  const nombre = usuario?.nombre ? `, ${primerNombre(usuario.nombre)}` : '';
  $('#antes-t').textContent = `¿Quiere cerrar su sesión${nombre}?`;
  $('#antes-texto').textContent = usuario?.telefonoVerificado
    ? 'Se va a cerrar su sesión en este aparato. Para volver a entrar, use su WhatsApp.'
    : 'Se va a cerrar su sesión en este aparato. Para volver a entrar, use su WhatsApp o su nombre y su palabra clave.';
  $('#antes-lista').hidden = true;
  const nota = d.querySelector('.antes-nota'), otro = $('#antes-otro');
  nota.hidden = true;
  otro.hidden = true;
  $('#antes-si').textContent = 'Sí, cerrar sesión';
  $('#antes-si').classList.add('btn-rojo');
  $('#antes-si').onclick = () => { d.close(); salirDeVerdad(); };
  $('#antes-no').textContent = 'No, seguir aquí';
  $('#antes-no').onclick = null;
  d.addEventListener('close', () => { nota.hidden = false; otro.hidden = false; $('#antes-no').textContent = 'Ahora no'; $('#antes-si').classList.remove('btn-rojo'); }, { once: true });
  if (!d.open) d.showModal();
  $('#antes-no').focus();   // lo seguro primero: Enter no saca a nadie sin querer
  hablar(`${$('#antes-t').textContent} ${$('#antes-texto').textContent}`).catch(() => {});
}

/* =========================================================
   Piezas reutilizables
   ========================================================= */
function descargarCertificado(certificado) {
  if (!certificado || !window.SABERES_CERTIFICADOS) return;
  window.MEDICION?.evento('certificado_descargado');
  return window.SABERES_CERTIFICADOS.descargarCertificado(certificado);
}

function tarjetaCertificado(certificado, guia = null) {
  const fecha = window.SABERES_CERTIFICADOS?.fechaLarga(certificado.emitidoEn) || '';
  // El mismo certificado que se descarga, enmarcado: así la persona ve lo que gana
  const tarjeta = el(`<article class="cert-logro">
      <button type="button" class="cert-logro-cuadro" aria-label="Descargar el certificado de «${esc(certificado.cursoTitulo)}»">
        <span class="cert-logro-marco"><img class="cert-logro-img" alt="" width="1400" height="989"><span class="cert-logro-brillo" aria-hidden="true"></span></span>
      </button>
      <div class="cert-logro-cuerpo">
        <p class="cert-logro-ceja">${icono('award', 22)}${fecha ? `Logrado el ${esc(fecha)}` : 'Logrado'}</p>
        <h2 class="cert-logro-t">${esc(certificado.cursoTitulo)}</h2>
        <p class="cert-logro-x">Enseñado por <strong>${esc(certificado.autor)}</strong>. A nombre de <strong>${esc(certificado.aprendiz)}</strong>.</p>
        <p class="cert-logro-codigo">Certificado N.º ${esc(certificado.codigo)}</p>
        <p class="fila-botones cert-logro-botones"><button type="button" class="btn btn-p btn-m cert-logro-bajar">${icono('download', 24)}Descargar certificado</button></p>
      </div>
    </article>`);
  const img = tarjeta.querySelector('.cert-logro-img');
  window.SABERES_CERTIFICADOS?.imagenCertificado?.(certificado, 1400).then((url) => { img.src = url; img.alt = `Certificado de «${certificado.cursoTitulo}» a nombre de ${certificado.aprendiz}`; tarjeta.classList.add('cert-listo'); }).catch(() => {});
  const bajar = tarjeta.querySelector('.cert-logro-bajar');
  const descargar = async () => {
    bajar.disabled = true;
    try { await descargarCertificado(certificado); anunciar('Su certificado se está descargando.'); } finally { bajar.disabled = false; }
  };
  bajar.addEventListener('click', descargar);
  tarjeta.querySelector('.cert-logro-cuadro').addEventListener('click', descargar);
  // Repasar el curso (con sesión y si la guía sigue publicada)
  if (guia && usuario) bajar.parentElement.append(boton('Repasar el curso', 'btn-s btn-m', () => abrir(esMia(guia) ? 'guia-joven' : 'guia', { guia }), 'repeat'));
  return tarjeta;
}

function pintarCertificadoEntregado(caja, certificado) {
  if (!caja || !certificado) return;
  const fecha = window.SABERES_CERTIFICADOS?.fechaLarga(certificado.emitidoEn) || '';
  caja.hidden = false;
  // El mismo certificado que se descarga (mientras se dibuja, se ve la tarjeta simple)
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
  window.SABERES_CERTIFICADOS?.imagenCertificado?.(certificado, 1400).then((url) => {
    const fig = caja.querySelector('.certificado');
    if (!fig) return;
    fig.classList.add('certificado--real');
    fig.innerHTML = `<img src="${url}" alt="Certificado de «${esc(certificado.cursoTitulo)}» a nombre de ${esc(certificado.aprendiz)}" width="1400" height="989">`;
  }).catch(() => {});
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
      <span class="gcard-arriba"><span class="etq">${esc(cat(g).nombre)}</span>${joven && esNueva(g) ? '<span class="etq etq-nueva">Nueva</span>' : ''}${g.muestra && !usuario ? '<span class="etq etq-nueva">Muestra gratis</span>' : ''}${g.bloqueada ? `<span class="gcard-candado">${icono('lock', 18)}Con cuenta</span>` : ''}</span>
      <span class="gcard-t">${esc(g.titulo)}</span>
      <span class="gcard-pie"><span class="gcard-autor">${esc(quien)}${Number(g.aprendieron) ? `<span>${textoAprendieron(g.aprendieron)}</span>` : ''}</span><span class="flecha-circ" aria-hidden="true">${icono('next', 20)}</span></span>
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
    // Destacadas: guías de personas mayores; las del «Equipo SABERES» solo si no alcanzan (#28)
    const delEquipo = (x) => /equipo saberes/i.test(x.autor || '');
    const orden = lista.slice().sort((a, b) => delEquipo(a) - delEquipo(b) || esNueva(b) - esNueva(a) || (b.aprendieron || 0) - (a.aprendieron || 0));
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
   Entrar con WhatsApp. Primero, mandando un mensaje que ya va escrito (nadie escribe un código);
   si prefiere: número → código → nombre. Solo la primera vez se pide el nombre.
   Es la misma puerta para entrar y para crear la cuenta.
   ========================================================= */
// Crear la cuenta con WhatsApp pide lo mismo que sin WhatsApp: nombre, comuna y qué puede enseñar
// (el número ya lo da WhatsApp y no hace falta palabra clave)
const PASOS_DATOS = [{ corto: 'Su nombre' }, { corto: 'Su comuna' }, { corto: 'Qué puede enseñar' }];
const PASOS_MENSAJE = [{ corto: 'Mandar un mensaje por WhatsApp' }, ...PASOS_DATOS];
const PASOS_MENSAJE_ENTRAR = [{ corto: 'Mandar un mensaje por WhatsApp' }, { corto: 'Listo: entra a su cuenta' }];
const PASOS_WSP = [{ corto: 'Su número de WhatsApp' }, { corto: 'El código que le llegó' }, ...PASOS_DATOS];
const PASOS_WSP_ENTRAR = [{ corto: 'Su número de WhatsApp' }, { corto: 'El código que le llegó' }];
const CAMPOS_WSP = {
  telefono: { type: 'tel', inputmode: 'tel', autocomplete: 'tel', placeholder: '1234 5678', maxlength: '20' },
  codigo: { type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', placeholder: '6 números', maxlength: '6' },
  nombre: { type: 'text', inputmode: 'text', autocomplete: 'name', placeholder: 'Por ejemplo: Rosa Muñoz', maxlength: '80' },
  comuna: { type: 'text', inputmode: 'text', autocomplete: 'address-level2', placeholder: 'Por ejemplo: Maipú', maxlength: '60', list: 'lista-comunas' },
  ensenar: { type: 'text', inputmode: 'text', autocomplete: 'off', placeholder: 'Por ejemplo: cocina, tejido, jardín', maxlength: '120' }
};
// Las preguntas de la cuenta nueva con WhatsApp (las mismas del registro sin WhatsApp, menos el número y la clave)
const PREGUNTAS_WSP = [
  { campo: 'nombre', titulo: '¿Cómo se llama?', dice: 'Es su primera vez en SABERES. ¿Cómo se llama? Diga su nombre y su apellido.', etiqueta: 'Su nombre', falta: 'Me faltó su nombre. Escríbalo con letras, por favor.' },
  { campo: 'comuna', titulo: '¿En qué comuna vive?', dice: 'Por ejemplo: Maipú, Valparaíso o Temuco.', etiqueta: 'Su comuna', falta: 'Me faltó su comuna. Escríbala con letras, por favor.' },
  { campo: 'ensenar', titulo: '¿Qué sabe hacer que podría enseñar?', dice: 'Cocina, oficios, jardín, manualidades… todo vale.', etiqueta: 'Lo que sabe hacer', falta: 'Cuénteme algo que sepa hacer, con letras, por favor.' }
];

// Celular chileno: «+56 9» queda fijo delante y se escriben los 8 números, que se separan solos de a 4.
// Si pega el número entero (+56912345678) o empieza por el 9, se acomoda igual.
function ochoDigitos(v) {
  let d = String(v ?? '').replace(/\D/g, '');
  if (d.length > 8 && d.startsWith('569')) d = d.slice(3);
  else if (d.length > 8 && d.startsWith('9')) d = d.slice(1);
  return d.slice(0, 8);
}
const celularVisible = (v) => { const d = ochoDigitos(v); return d.length > 4 ? `${d.slice(0, 4)} ${d.slice(4)}` : d; };
function formatearCelular(e) {
  const campo = e.target;
  if (campo.id !== 'wsp-campo' || $('#wsp-form').dataset.campo !== 'telefono') return;
  const visible = celularVisible(campo.value);
  if (visible !== campo.value) { campo.value = visible; campo.setSelectionRange(visible.length, visible.length); }
}

// Pinta un paso: con campo, el formulario para escribir; sin campo, el botón que abre WhatsApp
// «Quiero empezar» abre esta misma pantalla para crear la cuenta; «Entrar», para entrar
let crearCuenta = false;
function pintarWsp(i, { pasos = crearCuenta ? PASOS_WSP : PASOS_WSP_ENTRAR, titulo, dice, campo = null, error = '', nota = '', hechos = [] }) {
  // Dos caminos claros: «Crear su cuenta» o «Iniciar sesión», cada uno con WhatsApp como primera forma
  if (titulo === 'Entrar con WhatsApp') titulo = crearCuenta ? 'Crear su cuenta' : 'Iniciar sesión';
  $('#wsp-abrir span').textContent = crearCuenta ? 'Crear mi cuenta con WhatsApp' : 'Entrar con WhatsApp';
  $('#wsp-lista-t').textContent = crearCuenta ? 'Crear con WhatsApp' : 'Entrar con WhatsApp';
  window.MEDICION?.pantalla(campo ? 'entrar-' + campo : 'entrar');
  $('#wsp-num').textContent = `Paso ${i + 1} de ${pasos.length}`;
  pintarPuntos($('#wsp-puntos'), pasos.length, i);
  pintarListaCuenta($('#wsp-lista'), pasos, i, hechos);
  $('#wsp-q').textContent = titulo;
  $('#wsp-dice').textContent = dice;
  $('#wsp-error').textContent = error;
  $('#wsp-error').hidden = !error;
  $('#wsp-nota').textContent = nota;
  $('#wsp-nota').hidden = !nota;
  $('#wsp-form').hidden = !campo;
  $('#wsp-abrir').hidden = !!campo;
  hablar(error || dice).catch(() => {});
}

// Muestra un paso y espera a que escriba (resuelve { valor }) o toque un botón de abajo (resuelve { accion }).
// acciones: [{ texto, accion, icono, hasta }]: con «hasta» el botón espera, con cuenta regresiva
function pedirWsp(i, { etiqueta, boton: textoBoton, campo, valor = '', ...paso }, acciones = []) {
  pintarWsp(i, { ...paso, campo });
  $('#wsp-etiqueta').textContent = etiqueta;
  $('#wsp-boton').textContent = textoBoton;
  const input = $('#wsp-campo');
  input.removeAttribute('list');
  if (campo === 'comuna') listaComunas();
  Object.entries(CAMPOS_WSP[campo]).forEach(([k, v]) => input.setAttribute(k, v));
  $('#wsp-form').dataset.campo = campo;
  input.value = campo === 'telefono' ? celularVisible(valor) : valor;
  return cancelable((resolver) => {
    let reloj = null;
    const fin = (r) => { clearInterval(reloj); $('#wsp-form').onsubmit = null; resolver(r); };
    const botones = acciones.map(a => {
      const b = boton(a.texto, 'btn-s', () => fin({ accion: a.accion }), a.icono);
      b.dataset.wsp = a.accion;
      return [b, a];
    });
    ponerControles(...botones.map(([b]) => b));
    const contar = () => botones.forEach(([b, a]) => {
      const falta = Math.ceil(((a.hasta || 0) - Date.now()) / 1000);
      b.disabled = falta > 0;
      b.querySelector('span').textContent = falta > 0 ? `${a.texto} (${falta} s)` : a.texto;
    });
    contar();
    if (acciones.some(a => a.hasta > Date.now())) reloj = setInterval(contar, 1000);
    $('#wsp-form').onsubmit = (e) => {
      e.preventDefault();
      const v = input.value.trim();
      if (v) fin({ valor: v }); else input.focus();
    };
    input.focus();
  });
}

// El paso del mensaje. Sin `entrada` (mientras se pide) el botón no abre nada todavía.
// Después de tocarlo, la página pregunta cada 3 s si llegó el mensaje.
// Resuelve { datos } (lo que respondió /estado-entrada) o { accion }
function pintarMensaje(aviso, error, esperando = false) {
  pintarWsp(0, {
    pasos: crearCuenta ? PASOS_MENSAJE : PASOS_MENSAJE_ENTRAR, titulo: 'Entrar con WhatsApp', error: esperando ? '' : error,
    dice: esperando ? 'Toque Enviar en WhatsApp y vuelva aquí. Yo le espero.'
      : `${aviso ? aviso + ' ' : ''}Toque el botón verde: se abre WhatsApp con un mensaje ya escrito. Usted solo toca Enviar.`,
    nota: esperando ? 'Esperando su mensaje…' : ''
  });
}

// yaEnviado: se volvió a abrir la página (recarga) con una entrada en curso: se pregunta al tiro si llegó
function esperarMensaje(g, entrada, aviso, error, yaEnviado = false) {
  const enlace = $('#wsp-abrir');
  const texto = `Hola SABERES, quiero entrar (código ${entrada.clave})`;
  enlace.href = `https://wa.me/${String(entrada.numero).replace(/\D/g, '')}?text=${encodeURIComponent(texto)}`;
  pintarMensaje(aviso, error);
  return cancelable((resolver) => {
    let reloj = null, preguntando = false;
    const fin = (r) => {
      clearInterval(reloj);
      document.removeEventListener('visibilitychange', mirar);
      enlace.onclick = null;
      resolver(r);
    };
    const mirar = async () => {
      if (g !== generacion) return fin({});
      if (preguntando || document.hidden) return;
      preguntando = true;
      const d = await post('/api/estado-entrada', conAparato({ id: entrada.id }));
      preguntando = false;
      if (g !== generacion) return fin({});
      if (d.estado === 'pendiente' || d.sinConexion) return;
      fin({ datos: d });
    };
    const controles = (esperando) => ponerControles(...[
      // En el modo de prueba no se abre WhatsApp: este botón hace como que llegó el mensaje
      modoMock && esperando && boton('Simular que envié el mensaje', 'btn-s', () => { window.MOCK.simularMensaje(entrada.id); mirar(); }),
      ...segundaForma(fin, esperando)
    ].filter(Boolean));
    controles(false);
    const empezarAEsperar = () => {
      pintarMensaje(aviso, '', true);
      controles(true);
      reloj = setInterval(mirar, 3000);
      document.addEventListener('visibilitychange', mirar);
    };
    enlace.onclick = (e) => {
      if (modoMock) e.preventDefault();
      if (reloj) return;
      guardarEntrada(entrada, crearCuenta);   // desde aquí se espera: antes de tocarlo no hay nada que retomar
      empezarAEsperar();
    };
    if (yaEnviado) { empezarAEsperar(); mirar(); }
  });
}

// El paso del número con la misma forma que el botón verde: «o» antes de la segunda forma y el cambio de camino al final
function decorarSegundaForma() {
  const c = controlesActivos();
  const segunda = c?.querySelector('[data-wsp="clave"]');
  if (!segunda) return;
  segunda.classList.add('wsp-segunda');
  segunda.before(el('<p class="wsp-o" aria-hidden="true"><span>o</span></p>'));
  c.append(otroCaminoEnlace());
}
function otroCaminoEnlace(antes) {
  const p = el(`<p class="wsp-camino">${crearCuenta ? '¿Ya tiene cuenta? ' : '¿Primera vez? '}</p>`);
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'enlace';
  b.textContent = crearCuenta ? 'Iniciar sesión' : 'Crear una cuenta';
  b.addEventListener('click', () => { const { despues } = pantallaActual?.args || {}; if (antes) antes(); abrir('entrar', { crear: !crearCuenta, despues }); });
  p.append(b);
  return p;
}

// Debajo del botón verde: «o» y la segunda forma (sin WhatsApp), y en chico el cambio de camino.
// esperando: ya tocó el botón verde; si WhatsApp no se abrió (un computador sin WhatsApp), puede pedir un código
function segundaForma(fin, esperando) {
  const enlace = (texto, accion) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'enlace';
    b.textContent = texto;
    b.addEventListener('click', accion);
    return b;
  };
  const otroCamino = otroCaminoEnlace(() => fin({}));
  const codigo = esperando && el('<p class="wsp-camino">¿No se abrió WhatsApp? </p>');
  if (codigo) codigo.append(enlace('Pídame un código', () => fin({ accion: 'codigo' })));
  return [
    el('<p class="wsp-o" aria-hidden="true"><span>o</span></p>'),
    boton(crearCuenta ? 'Crear mi cuenta sin WhatsApp' : 'Entrar con mi nombre y palabra clave', 'btn-s wsp-segunda', () => fin({ accion: 'clave' }), crearCuenta ? 'mic' : 'next'),
    codigo,
    otroCamino
  ].filter(Boolean);
}


// La entrada en curso (el mensaje que se espera) sobrevive a una recarga: si la persona vuelve de WhatsApp
// y la página se recargó, sigue esperando ese mismo mensaje en vez de pedir uno nuevo
const CLAVE_ENTRADA = 'saberes-entrada';
function entradaGuardada() {
  try {
    const e = JSON.parse(sessionStorage.getItem(CLAVE_ENTRADA) || 'null');
    return e && e.entrada && new Date(e.entrada.vence) > new Date() ? e : null;
  } catch (err) { return null; }
}
function guardarEntrada(entrada, crear) {
  try { entrada ? sessionStorage.setItem(CLAVE_ENTRADA, JSON.stringify({ entrada, crear })) : sessionStorage.removeItem(CLAVE_ENTRADA); } catch (err) { /* sin almacenamiento */ }
}

async function flujoWhatsapp(g, a = {}) {
  const guardada = entradaGuardada();
  crearCuenta = !!(a.crear ?? guardada?.crear);
  // Sin WhatsApp: para crear la cuenta, las preguntas por voz; para entrar, nombre y palabra clave
  const sinWhatsapp = () => (crearCuenta ? empezarRegistro({ seguir: Object.keys(estadoRegistro.respuestas).length > 0 }) : abrir('entrar-clave', a));
  if (crearCuenta && !guardada) window.MEDICION?.evento('registro_empezado');
  let reanudar = !!guardada;
  let paso = 'mensaje', entrada = guardada?.entrada || null, telefono = '', legible = '', codigo = '', error = '', esperaHasta = 0;
  const nuevos = {};
  const entrar = (datos) => {
    guardarEntrada(null);
    iniciarSesion(datos);
    if (a.despues && PANTALLAS[a.despues.id]) return abrir(a.despues.id, a.despues.args || {});
    return abrir('inicio');
  };
  for (;;) {
    vigente(g);
    if (paso === 'mensaje') {
      if (!entrada) {
        $('#wsp-abrir').removeAttribute('href');
        pintarMensaje(a.aviso, error);
        const d = await pensar(post('/api/pedir-entrada', {}), { enSilencio: true });
        vigente(g);
        // Sin WhatsApp para recibir mensajes: queda el código (y si tampoco, la palabra clave)
        // WhatsApp todavía sin conectar: la pantalla se ve igual y el botón avisa; abajo quedan las otras formas
        // WhatsApp no recibe mensajes ahora: si se pueden mandar códigos, la primera forma es el código;
        // si tampoco, directo a la segunda forma (nombre y palabra clave). Nunca un botón verde que no hace nada.
        if (d.sinWhatsapp) {
          if (d.codigos !== false) { paso = 'numero'; continue; }
          return sinWhatsapp();
        }
        if (d.error) { error = d.error; paso = 'numero'; continue; }
        entrada = d;
      }
      // Solo la primera vez después de una recarga: si no, un error repetido preguntaría sin parar
      const r = await esperarMensaje(g, entrada, a.aviso, error, reanudar && entrada === guardada?.entrada);
      reanudar = false;
      vigente(g);
      error = '';
      if (r.accion === 'clave') return sinWhatsapp();
      if (r.accion === 'codigo') { entrada = null; paso = 'numero'; continue; }
      const d = r.datos;
      if (d.necesitaNombre) { paso = 'nombre'; continue; }
      if (d.error) { error = d.error; if (d.vencida) { entrada = null; guardarEntrada(null); } continue; }
      return entrar(d);
    } else if (paso === 'numero') {
      // Cuando el número es la primera forma (WhatsApp no recibe mensajes), la pantalla se ve igual
      // que con el botón verde: el mismo título, la «o», la segunda forma y el cambio de camino
      const pedido = pedirWsp(0, {
        titulo: crearCuenta ? 'Crear su cuenta' : 'Iniciar sesión',
        dice: `${a.aviso ? a.aviso + ' ' : ''}Escriba su número de WhatsApp y le mando un código${crearCuenta ? '' : ' para entrar'}.`,
        etiqueta: 'Su número de WhatsApp', boton: 'Mandarme el código', campo: 'telefono', valor: telefono, error
      }, [{ texto: crearCuenta ? 'Crear mi cuenta sin WhatsApp' : 'Entrar con mi nombre y palabra clave', accion: 'clave' }]);
      decorarSegundaForma();
      const r = await pedido;
      error = '';
      if (r.accion === 'clave') return sinWhatsapp();
      const ocho = ochoDigitos(r.valor);
      if (ocho.length < 8) { telefono = r.valor; error = `Faltan números: son 8 después del +56 9 (lleva ${ocho.length}).`; continue; }
      telefono = `+569${ocho}`;
      paso = 'pedir';
    } else if (paso === 'pedir') {
      const d = await pensar(post('/api/pedir-codigo', { telefono }));
      vigente(g);
      if (d.sinWhatsapp) return crearCuenta ? empezarRegistro({ seguir: Object.keys(estadoRegistro.respuestas).length > 0 }) : abrir('entrar-clave', { ...a, aviso: d.error });
      if (d.error) { error = d.error; paso = legible && d.campo !== 'telefono' ? 'codigo' : 'numero'; continue; }
      legible = d.telefono;
      esperaHasta = Date.now() + (d.espera || 45) * 1000;
      paso = 'codigo';
    } else if (paso === 'codigo') {
      const r = await pedirWsp(1, {
        titulo: 'El código que le llegó',
        dice: `Le mandé un código por WhatsApp al ${legible.replace(/ /g, '\u00a0')}. Escriba los 6 números.`, hechos: [legible],
        etiqueta: 'El código de 6 números', boton: 'Entrar', campo: 'codigo', error,
        nota: modoMock ? 'Modo prueba: el código es 123456' : ''
      }, [{ texto: 'Pedir otro código', accion: 'otro', icono: 'repeat', hasta: esperaHasta }, { texto: 'Cambiar número', accion: 'numero' }]);
      error = '';
      if (r.accion === 'otro') { paso = 'pedir'; continue; }
      if (r.accion === 'numero') { paso = 'numero'; legible = ''; continue; }
      codigo = r.valor.replace(/\D/g, '');
      const d = await pensar(post('/api/verificar-codigo', conAparato({ telefono, codigo })));
      vigente(g);
      if (d.necesitaNombre) { paso = 'nombre'; continue; }
      if (d.error) { error = d.error; if (d.vencido) esperaHasta = 0; continue; }
      return entrar(d);
    } else {
      // Llegó aquí con el mensaje (entrada) o con el código: es su primera vez y se crea la cuenta
      const base = entrada ? 1 : 2;
      const hechos = entrada ? ['Listo'] : [legible, 'Listo'];
      const k = PREGUNTAS_WSP.findIndex(q => !nuevos[q.campo]);
      if (k >= 0) {
        const q = PREGUNTAS_WSP[k];
        const ultima = k === PREGUNTAS_WSP.length - 1;
        const r = await pedirWsp(base + k, {
          pasos: entrada ? PASOS_MENSAJE : PASOS_WSP,
          titulo: q.titulo, dice: q.dice, etiqueta: q.etiqueta, boton: ultima ? 'Crear mi cuenta' : 'Seguir',
          campo: q.campo, error, hechos: [...hechos, ...PREGUNTAS_WSP.slice(0, k).map(x => nuevos[x.campo])]
        }, k > 0 ? [{ texto: 'Anterior', accion: 'anterior', icono: 'back' }] : []);
        error = '';
        if (r.accion === 'anterior') { delete nuevos[PREGUNTAS_WSP[k - 1].campo]; continue; }
        let v = limpiarRespuesta(q.campo, r.valor);
        if (q.campo === 'comuna') v = buscarComuna(v) || v;
        if (!v) { error = q.falta; continue; }
        nuevos[q.campo] = v;
        if (!ultima) continue;
      }
      const datos = { nombre: nuevos.nombre, comuna: nuevos.comuna, ensenar: nuevos.ensenar };
      const d = await pensar(entrada ? post('/api/estado-entrada', conAparato({ id: entrada.id, ...datos })) : post('/api/verificar-codigo', conAparato({ telefono, codigo, ...datos })));
      vigente(g);
      if (d.error) {
        error = d.error;
        if (d.campo === 'nombre' || !d.campo) delete nuevos.ensenar;
        if (d.campo === 'nombre') delete nuevos.nombre;
        if (d.campo === 'codigo') { paso = 'codigo'; esperaHasta = 0; }
        if (d.vencida) { paso = 'mensaje'; entrada = null; }
        continue;
      }
      window.MEDICION?.evento('registro_terminado');
      return entrar(d);
    }
  }
}

/* =========================================================
   Entrar sin WhatsApp: nombre y palabra clave (respaldo)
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

// Olvidó su palabra clave: nunca un callejón sin salida. Con WhatsApp entra sin palabra clave;
// si no, el equipo (o su centro) le ayuda
async function olvideMiClave(g) {
  const { despues } = pantallaActual?.args || {};   // a dónde quería ir: no se pierde por olvidar la clave
  const dice = $('#entrar-dice');
  const contacto = CONTACTO_PAGO ? ` o escríbanos a ${CONTACTO_PAGO}` : '';
  $('#entrar-q').textContent = '¿Olvidó su palabra clave?';
  dice.textContent = `No se preocupe. Si tiene WhatsApp, entre con WhatsApp: así no necesita palabra clave. Si no, pídale ayuda a su centro${contacto}.`;
  limpiarZona(zonaActiva());
  ponerControles(
    boton('Entrar con WhatsApp', 'btn-p', () => abrir('entrar', { crear: false, despues }), 'chat'),
    boton('Intentar de nuevo', 'btn-s', () => abrir('entrar-clave', { despues }), 'repeat')
  );
  // Aquí no se responde nada: solo los dos botones
  modoAyudaClave(true);
  await hablar(dice.textContent);
}

// En «¿Olvidó su palabra clave?» se esconden el campo, «Pregunta 2 de 2» y la casilla del aparato
function modoAyudaClave(ayuda) {
  const p = $('#entrar-clave');
  p.querySelectorAll('.pregunta-num, .compartido').forEach(x => { x.hidden = ayuda; });
  const z = p.querySelector('.zona-voz');
  if (z) [...z.children].forEach(c => { if (!c.matches('[data-controles]')) c.hidden = ayuda; });
}

async function flujoEntrar(g, a = {}) {
  modoAyudaClave(false);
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
  const datos = await pensar(post('/api/entrar', conAparato({ nombre, clave })));
  vigente(g);
  if (!datos || datos.error) {
    dice.textContent = `${datos?.error || 'No encontré una cuenta con ese nombre y esa palabra clave.'} No se preocupe. ¿Lo intentamos de nuevo?`;
    await hablar(dice.textContent);
    const otraVez = await confirmar({ si: 'Intentar de nuevo', no: 'Olvidé mi palabra clave', iconoNo: 'repeat', vozSi: ['intent', 'de nuevo', 'otra vez'], vozNo: ['olvide', 'no me acuerdo', 'no recuerdo'] });
    vigente(g);
    if (otraVez) return flujoEntrar(g, a);
    return olvideMiClave(g);
  }
  const { claveDebil, ...cuenta } = datos;
  // La reconoció: directo a Mi inicio (o a donde quería ir), sin otro toque
  iniciarSesion(cuenta);
  if (claveDebil) {
    dice.textContent = 'Ya entró. Una cosa: su palabra clave es fácil de adivinar y otra persona podría entrar a su cuenta. ¿La cambiamos ahora?';
    await hablar(dice.textContent);
    const cambiar = await confirmar({ si: 'Sí, cambiarla', no: 'Ahora no', iconoNo: 'next', vozSi: ['cambiar'], vozNo: ['ahora no', 'despues'] });
    vigente(g);
    if (cambiar) return abrir('ajustes');
  }
  if (a.despues && PANTALLAS[a.despues.id]) return abrir(a.despues.id, a.despues.args || {});
  return abrir('inicio');
}

/* =========================================================
   B · Registro por voz
   ========================================================= */
const PREGUNTAS_REGISTRO = [
  { clave: 'nombre', corto: 'Su nombre', q: '¿Cómo se llama?', h: 'Diga su nombre y su apellido.' },
  { clave: 'comuna', corto: 'Su comuna', q: '¿En qué comuna vive?', h: 'Por ejemplo: Maipú, Valparaíso o Temuco.' },
  // A qué se dedicó y su sueño ya no se preguntan al crear la cuenta (auditoría #10): se agregan después en Mi perfil
  { clave: 'ensenar', corto: 'Qué puede enseñar', q: '¿Qué sabe hacer que podría enseñar?', h: 'Cocina, oficios, jardín, manualidades… todo vale.' },
  // confirmar: lo dicho con el micrófono se lee y se pregunta «¿Está bien?». Solo en el número y
  // la palabra clave, donde un error cuesta caro; lo demás se revisa al final en el perfil.
  { clave: 'telefono', confirmar: true, corto: 'Su WhatsApp', q: '¿Cuál es su WhatsApp?', h: 'Es para avisarle cuando alguien aprenda con usted o le dé las gracias. Diga o escriba los 9 números (empiezan con 9), o diga «no tengo».' },
  { clave: 'clave', confirmar: true, corto: 'Su palabra clave', q: 'Diga una palabra clave para entrar', h: 'Una palabra que usted recuerde y nadie adivine: ni su nombre, ni una flor, ni su mascota. No se la diga a nadie.' }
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

// Al tocar un botón: una onda que sale del dedo, para que se note que el toque llegó
const TOCABLES = 'button, .btn, a.atajo, a.grande, .nav-vidrio a, .nav-app a, .tile';
const sinMovimiento = matchMedia('(prefers-reduced-motion: reduce)');
function ondaAlTocar(e) {
  const b = e.target.closest && e.target.closest(TOCABLES);
  if (!b || b.disabled || sinMovimiento.matches) return;
  const r = b.getBoundingClientRect();
  const lado = Math.hypot(r.width, r.height) * 2;
  if (getComputedStyle(b).position === 'static') b.style.position = 'relative';
  const capa = document.createElement('span');
  capa.className = 'toque';
  const onda = document.createElement('span');
  onda.className = 'toque-onda';
  onda.style.cssText = `width:${lado}px;height:${lado}px;left:${e.clientX - r.left - lado / 2}px;top:${e.clientY - r.top - lado / 2}px`;
  capa.append(onda);
  b.append(capa);
  onda.addEventListener('animationend', () => capa.remove(), { once: true });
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
// aviso: por qué se vuelve a preguntar. Se lee y además queda escrito, para quien no tiene sonido
async function preguntarRegistro(i, intro = '', aviso = '') {
  estadoRegistro.paso = i;
  const p = PREGUNTAS_REGISTRO[i];
  window.MEDICION?.pantalla('registro-' + p.clave);
  pintarPregunta(i);
  if (aviso) $('#reg-ayuda').textContent = aviso;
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
  window.MEDICION?.evento('registro_empezado');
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

// En «Mi perfil» el WhatsApp no se cambia aquí: un número nuevo hay que verificarlo (se entra con él)
let perfilConCuenta = false;
function pintarPerfil(r) {
  $('#perfil-retrato').innerHTML = avatar({ nombre: r.nombre }, 96);
  for (const [clave, d] of Object.entries(DATOS_PERFIL)) {
    const caja = document.querySelector(`#perfil [data-dato="${clave}"]`);
    caja.querySelector('.editar-dato')?.remove();
    const valor = $('#' + d.id);
    const texto = d.ver(r[clave] || '');
    valor.hidden = false;
    valor.textContent = texto || 'Todavía no lo agrega';
    valor.classList.toggle('sin-dato', !texto);
    const b = caja.querySelector('[data-editar]');
    b.hidden = clave === 'telefono' && perfilConCuenta;
    // Un dato vacío se «agrega», no se «cambia»
    const etiqueta = [...b.childNodes].find(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
    if (etiqueta) etiqueta.textContent = texto ? 'Cambiar' : 'Agregar';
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
    <input id="${id}" class="campo" type="${clave === 'telefono' ? 'tel' : 'text'}" autocomplete="off" ${clave === 'comuna' ? 'list="lista-comunas"' : ''} ${CAMPOS_SOLO_LETRAS.includes(clave) ? `data-solo-letras="${clave}"` : ''}>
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
    const antes = r[clave];
    r[clave] = v;
    cerrar();
    if (!alGuardar) return hablar(`Listo, cambié ${d.nombre}: ${d.ver(v)}.`);
    // Con cuenta: se guarda en el servidor; si no se pudo, vuelve lo de antes y se explica
    alGuardar(clave).then((ok) => {
      if (ok) return hablar(`Listo, guardé ${d.nombre}: ${d.ver(r[clave])}.`);
      r[clave] = antes;
      pintarPerfil(r);
    });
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

// Mi perfil · Su cuenta: mostrar edad y comuna, cambiar la palabra clave y borrar la cuenta (auditoría #20, #21)
/* =========================================================
   Mi plan: qué plan tiene, hasta cuándo, cómo seguir y sus pagos
   ========================================================= */
const fechaLarga = (f) => new Date(f).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' });
const pesos = (n) => '$' + Number(n || 0).toLocaleString('es-CL');
const MEDIOS_PAGO = { tarjeta: 'Tarjeta', transferencia: 'Transferencia', efectivo: 'Efectivo', centro: 'Pagado por su centro', otro: 'Pago' };
const irAPagar = (extra = {}) => abrir('sin-acceso', { estado: 'activar', nombre: primerNombre(usuario.nombre), soloPago: true, ...extra });
const nombreTarjeta = (t) => `${t.tipo ? t.tipo.charAt(0) + t.tipo.slice(1).toLowerCase() : 'Tarjeta'} terminada en ${t.ultimos4}`;

// Una medida del plan: «Días que quedan 2 de 3», con su barrita
function medidaPlan(t, valor, de, nota) {
  const pct = de ? Math.max(0, Math.min(100, Math.round(valor / de * 100))) : null;
  return `<div class="plan-medida"><p class="plan-medida-t">${esc(t)}</p>
    <p class="plan-medida-v"><b>${esc(String(valor))}</b>${de ? ` <span>de ${de}</span>` : ''}</p>
    ${pct != null ? `<span class="plan-medida-barra" aria-hidden="true"><span style="width:${pct}%"></span></span>` : ''}
    ${nota ? `<p class="plan-medida-n">${esc(nota)}</p>` : ''}</div>`;
}

async function flujoPlan(g, a = {}) {
  if (!requiereUsuario()) return;
  $('#plan-estado').textContent = '';
  // Vuelve del pago (o dejó el cobro automático): el resultado arriba, en verde o en rojo
  const aviso = $('#plan-aviso');
  aviso.hidden = !a.aviso;
  aviso.textContent = a.aviso || '';
  aviso.classList.toggle('plan-aviso--mal', !!a.aviso && a.bien === false);
  const d = await pensar(get('/api/mi-plan'));
  vigente(g);
  if (!d || d.error) {
    // Sin la etiqueta («Activo», «Prueba gratis»): vacía se vería como un botón sin nada
    $('#plan-etiqueta').hidden = true;
    $('#plan-nombre').textContent = 'No pude revisar su plan';
    $('#plan-estado').textContent = d?.error || 'Intente de nuevo en un rato.';
    return;
  }
  actualizarUsuario({ estadoAcceso: d.estadoAcceso, accesoHasta: d.accesoHasta, prueba: d.prueba });
  const precio = d.precio || PRECIO_MENSUAL;
  document.querySelectorAll('#plan [data-precio]').forEach(x => { x.textContent = precio; });
  const hasta = d.accesoHasta ? fechaLarga(d.accesoHasta) : '';
  const diasQuedan = d.accesoHasta ? Math.max(0, Math.ceil((new Date(d.accesoHasta) - Date.now()) / 86400000)) : 0;
  let etiqueta, nombre, estado, medidas;
  if (d.plan === 'convenio') {
    etiqueta = 'Activo';
    nombre = 'Convenio';
    estado = `${d.organizacion} paga su cuenta. Usted no paga nada.`;
    medidas = medidaPlan('Usted paga', '$0') + medidaPlan('Vigente hasta', hasta) + medidaPlan('Lo paga', d.organizacion);
  } else if (d.plan === 'persona') {
    const t = d.tarjeta;
    nombre = 'Persona';
    if (t && t.sinCobrar) {
      etiqueta = 'Revise su tarjeta';
      estado = `No pudimos cobrar en su ${nombreTarjeta(t)}. Cambie la tarjeta para no perder el acceso el ${hasta}.`;
    } else if (t) {
      etiqueta = 'Activo';
      estado = `Se cobra solo cada mes en su ${nombreTarjeta(t)}. Próximo cobro: ${fechaLarga(t.proximoCobro || d.accesoHasta)}.`;
    } else {
      etiqueta = diasQuedan <= 7 ? `Vence en ${diasQuedan} ${diasQuedan === 1 ? 'día' : 'días'}` : 'Activo';
      estado = `Pagado hasta el ${hasta}. Para seguir después, pague con su tarjeta.`;
    }
    medidas = medidaPlan('Días que quedan', diasQuedan, Math.max(30, diasQuedan)) + medidaPlan('Precio', `${precio} al mes`)
      + (t ? medidaPlan('Cobro automático', 'Sí', null, nombreTarjeta(t)) : medidaPlan('Cobro automático', 'No', null, 'No tiene tarjeta inscrita'));
  } else if (d.plan === 'gratis') {
    const gr = d.gratis || PLANES.gratis;
    etiqueta = 'Activo';
    nombre = 'Gratis';
    estado = `${textoGratis({ guiasQuedan: gr.guiasQuedan, historiasQuedan: gr.historiasQuedan }).replace(/^Plan Gratis: (.)/, (_, c) => c.toUpperCase())} Muy pronto: el plan Persona, con tarjeta.`;
    medidas = medidaPlan('Guías que puede enseñar', gr.guiasQuedan, gr.guias) + medidaPlan('Historias que puede contar', gr.historiasQuedan, gr.historias)
      + medidaPlan('Aprender', 'Sin límite');
  } else {
    const p = d.prueba || {};
    etiqueta = 'Activo';   // el nombre ya dice «Prueba gratis»: la etiqueta no lo repite
    nombre = 'Prueba gratis';
    estado = `Le quedan ${p.dias ?? DIAS_PRUEBA} días o ${p.guiasQuedan ?? GUIAS_PRUEBA} guías, lo que pase primero. Después elija un plan para seguir.`;
    medidas = medidaPlan('Días que quedan', p.dias ?? DIAS_PRUEBA, DIAS_PRUEBA) + medidaPlan('Guías que quedan', p.guiasQuedan ?? GUIAS_PRUEBA, GUIAS_PRUEBA) + medidaPlan('Después', `${precio} al mes`, null, 'o gratis con un código');
  }
  $('#plan-hero').dataset.tipo = d.plan;
  $('#plan-etiqueta').textContent = etiqueta;
  $('#plan-etiqueta').hidden = !etiqueta;
  $('#plan-nombre').textContent = d.plan === 'prueba' ? nombre : `Plan ${nombre}`;
  $('#plan-estado').textContent = estado;
  $('#plan-medidas').innerHTML = medidas;
  if (hasta && d.plan !== 'prueba') $('#plan-duda-pausa').textContent = `Su cuenta se pausa el ${hasta}. Sus guías, sus historias y sus certificados quedan guardados, y vuelve a usarlos apenas renueve.`;

  // Cambiar de plan: el actual dice «Su plan actual»; el otro, cómo pasarse
  const pie = (id, actual, ...botones) => {
    const art = $(id);
    art.classList.toggle('actual', actual);
    const caja = art.querySelector('.plan-op-pie');
    caja.replaceChildren(...(actual ? [el('<p class="plan-op-actual"><i data-icono="check" data-s="20"></i>Su plan actual</p>')] : []), ...botones);
    pintarDibujos(art);
  };
  const dejar = () => dejarCobro(g, hasta);
  if (d.plan === 'persona' && d.tarjeta) {
    pie('#plan-op-persona', true, boton('Cambiar tarjeta', d.tarjeta.sinCobrar ? 'btn-p btn-md' : 'btn-s btn-md', () => irAPagar({ cambiar: { titulo: 'Cambie su tarjeta', nota: 'Inscriba la tarjeta nueva. No se le cobra ahora: se usa desde el próximo cobro.' } }), 'tarjeta'),
      boton('Dejar el cobro automático', 'btn-s btn-md btn-rojo-texto', dejar, 'x'));
    pie('#plan-op-convenio', false, boton('Usar un código', 'btn-s btn-md', tengoCodigo, 'check'));
  } else if (d.plan === 'persona') {
    pie('#plan-op-persona', true, boton('Inscribir mi tarjeta', 'btn-p btn-md', () => irAPagar({ cambiar: { titulo: 'Inscriba su tarjeta', nota: `No se le cobra ahora: el primer cobro es el ${hasta}, cuando vence su mes pagado.` } }), 'tarjeta'));
    pie('#plan-op-convenio', false, boton('Usar un código', 'btn-s btn-md', tengoCodigo, 'check'));
  } else if (d.plan === 'convenio') {
    pie('#plan-op-persona', false, d.tarjeta
      ? boton('Dejar el cobro automático', 'btn-s btn-md btn-rojo-texto', dejar, 'x')
      : boton('Cambiarme a Persona', 'btn-s btn-md', () => irAPagar({ cambiar: { titulo: 'Inscriba su tarjeta', nota: `No se le cobra ahora: el primer cobro es el ${hasta}, cuando termina el convenio.` } }), 'tarjeta'));
    pie('#plan-op-convenio', true, boton('Usar otro código', 'btn-s btn-md', tengoCodigo, 'check'));
  } else if (d.plan === 'gratis') {
    // Sin pago activo todavía: el plan Persona se muestra, sin botón de pagar
    pie('#plan-op-persona', false, el('<p class="plan-op-pronto">Muy pronto</p>'));
    pie('#plan-op-convenio', false, boton('Tengo un código', 'btn-s btn-md', tengoCodigo, 'check'));
  } else {
    pie('#plan-op-persona', false, boton(`Elegir Persona · ${precio}`, 'btn-p btn-md', () => irAPagar(), 'tarjeta'));
    pie('#plan-op-convenio', false, boton('Tengo un código', 'btn-s btn-md', tengoCodigo, 'check'));
  }

  // Sus pagos
  const lista = $('#plan-pagos');
  lista.replaceChildren(...(d.pagos || []).map(p => el(`<li><span class="plan-pago-ico">${icono('check', 20, 2.6)}</span>
    <span><b>${esc(pesos(p.monto))}</b> · ${esc(MEDIOS_PAGO[p.medio] || 'Pago')}<br><span class="chico">Pagado el ${esc(fechaLarga(p.fecha))} · cubre hasta el ${esc(fechaLarga(p.hasta))}</span></span></li>`)));
  if (!lista.children.length) lista.append(el(`<li class="plan-sin">${d.plan === 'convenio' ? 'Su organización paga su cuenta: usted no tiene pagos.' : d.plan === 'gratis' ? 'Su cuenta es gratis: no tiene pagos.' : 'Todavía no tiene pagos. Cuando pague, aparecen aquí.'}</li>`));
  await hablar(`${a.aviso ? a.aviso + ' ' : ''}${$('#plan-nombre').textContent}. ${estado}`);
  vigente(g);
}

// Dejar el cobro automático: la tarjeta se borra (también en Transbank); sigue hasta el fin del mes pagado
async function dejarCobro(g, hasta) {
  const si = await preguntarAntes('¿Dejar el cobro automático?',
    `Su tarjeta se borra y no se le cobra más. ${hasta ? `Puede seguir usando SABERES hasta el ${hasta}.` : ''}`, 'Sí, dejarlo');
  if (!si || g !== generacion) return;
  const d = await pensar(post('/api/tarjeta-quitar', {}));
  if (g !== generacion) return;
  abrir('plan', d?.ok
    ? { aviso: `Listo. Ya no se le cobrará más.${hasta ? ` Sigue usando SABERES hasta el ${hasta}.` : ''}`, bien: true }
    : { aviso: d?.error || 'No pude quitar la tarjeta. Pruebe de nuevo.', bien: false });
}

/* =========================================================
   Configuración: cómo entra, letra y voz, privacidad, sesión y borrar
   ========================================================= */
const leerPantallas = () => leerLocal('saberes-leer') === 'si';

async function flujoAjustes(g) {
  if (!requiereUsuario()) return;
  $('#aj-avatar').innerHTML = avatar(usuario, 64);
  $('#aj-nombre').textContent = usuario.nombre || '';
  const est = usuario.estadoAcceso;
  $('#aj-plan').textContent = est === 'prueba' ? 'Prueba gratis' : est === 'gratis' ? 'Plan Gratis' : est === 'activo' ? 'Cuenta activa' : 'Cuenta sin activar';
  $('#aj-whatsapp').textContent = usuario.telefono && usuario.telefonoVerificado
    ? `Le mandamos un código a su WhatsApp ${telefonoVisible(usuario.telefono)}.`
    : usuario.telefono ? `Su número ${telefonoVisible(usuario.telefono)} todavía no está confirmado: entre una vez con WhatsApp y queda listo.`
      : 'Su cuenta no tiene WhatsApp. Puede agregarlo en Mi perfil.';
  // Letra y voz (quedan guardadas en este aparato)
  $('#aj-leer').checked = leerPantallas();
  $('#aj-leer').onchange = (e) => {
    guardarLocal('saberes-leer', e.target.checked ? 'si' : 'no');
    if (e.target.checked) hablar('Listo. Desde ahora le leo cada pantalla.', { forzar: true }).catch(() => {});
  };
  const pintarVel = () => document.querySelectorAll('#ajustes [data-vel]').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.vel === 'lenta') === (velocidadVoz < VOZ_NORMAL))));
  document.querySelectorAll('#ajustes [data-vel]').forEach(b => { b.onclick = () => { ponerVelocidad(b.dataset.vel === 'lenta'); pintarVel(); hablar('Así hablo ahora.', { forzar: true }).catch(() => {}); }; });
  pintarVel();
  $('#aj-probar').onclick = () => hablar(`Hola, ${primerNombre(usuario.nombre)}. Así suena mi voz.`, { forzar: true }).catch(() => {});
  // Sus datos: una copia en un archivo
  $('#aj-descargar').onclick = async () => {
    const datos = await pensar(get('/api/mis-datos'));
    vigente(g);
    if (!datos || datos.error) { $('#pc-dice').textContent = datos?.error || 'No pude preparar su copia. Intente de nuevo.'; return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' }));
    a.download = 'mis-datos-saberes.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    $('#pc-dice').textContent = 'Listo: descargué una copia de sus datos en este aparato.';
  };
  $('#aj-salir-todos').onclick = async () => {
    if (!await preguntarAntes('¿Cerrar la sesión en todos los aparatos?', 'También se cierra en este. Para volver a entrar, use su WhatsApp o su palabra clave.', 'Sí, cerrar en todos')) return;
    window.MEDICION?.enviar();
    const r = await pensar(post('/api/salir', { todas: true }));
    if (r && !r.error) { cerrarSesion(); abrir('bienvenida'); hablar('Listo: cerré su sesión en todos los aparatos. Para volver, inicie sesión de nuevo.').catch(() => {}); }
  };
  pintarAjustes();
  window.COMPANIA?.ajuste($('#aj-compania'));   // no se espera
  await hablar('Configuración. Aquí cambia cómo entra, la letra y la voz, su privacidad, o cierra su sesión.');
  vigente(g);
}

function pintarAjustes() {
  const dice = (t) => { $('#pc-dice').textContent = t; hablar(t).catch(() => {}); };
  $('#pc-dice').textContent = '';
  $('#pc-confirmar').hidden = true;
  $('#pc-mostrar').checked = !!usuario.mostrarDatos;
  $('#pc-mostrar').onchange = async (e) => {
    const valor = e.target.checked;
    const r = await pensar(post('/api/perfil', { mostrarDatos: valor }));
    if (!r || r.error) { e.target.checked = !valor; return dice(r?.error || 'No pude guardar el cambio. Intente de nuevo.'); }
    usuario.mostrarDatos = valor;
    dice(valor ? 'Listo: sus guías muestran su edad y su comuna.' : 'Listo: sus guías muestran solo su nombre.');
  };
  $('#pc-medicion').checked = usuario.medicion !== false;
  // Pudo cambiarlo en otro aparato: se muestra lo que dice su cuenta
  let cambiado = false;
  if (usuario.token && !modoMock) get('/api/cuenta').then((d) => { if (d && !d.error && usuario && !cambiado) { actualizarUsuario(d); $('#pc-medicion').checked = usuario.medicion !== false; } }).catch(() => {});
  $('#pc-medicion').onchange = async (e) => {
    const valor = e.target.checked;
    cambiado = e.target.disabled = true;          // un cambio a la vez
    if (!valor) window.MEDICION?.activa(false);   // deja de medir al tiro, sin esperar al servidor
    const r = await pensar(post('/api/medicion', { activa: valor }));
    e.target.disabled = false;
    cuidarFoco(e.target);
    if (!usuario) return;                         // la sesión se cerró mientras tanto
    if (!r || r.error) { e.target.checked = !valor; if (!valor) window.MEDICION?.activa(true); return dice(r?.error || 'No pude guardar el cambio. Intente de nuevo.'); }
    window.MEDICION?.activa(valor);
    actualizarUsuario({ medicion: valor });
    dice(valor ? 'Listo. Gracias: ver cómo usa SABERES nos ayuda a mejorarlo.' : 'Listo: ya no medimos su uso, y borramos lo que habíamos medido.');
  };
  $('#pc-clave-form').onsubmit = async (e) => {
    e.preventDefault();
    const clave = $('#pc-clave').value.trim();
    if (clave.length < 4) return dice('La palabra clave debe tener al menos 4 letras.');
    const r = await pensar(post('/api/cambiar-clave', { clave }));
    if (!r || r.error) return dice(r?.error || 'No pude cambiar su palabra clave. Intente de nuevo.');
    $('#pc-clave').value = '';
    // En pantalla sí, en voz alta no: la voz la hace otra empresa y además la puede oír quien esté al lado
    $('#pc-dice').textContent = `Listo. Su nueva palabra clave es «${clave}». Anótela en un lugar seguro. Si había entrado en otro aparato, ahí se cerró su sesión.`;
    hablar('Listo, cambié su palabra clave. Está escrita en la pantalla: anótela en un lugar seguro.').catch(() => {});
  };
  $('#pc-borrar').onclick = () => { $('#pc-confirmar').hidden = false; $('#pc-borrar-no').focus(); hablar('¿Seguro que quiere borrar su cuenta? No se puede deshacer.').catch(() => {}); };
  $('#pc-borrar-no').onclick = () => { $('#pc-confirmar').hidden = true; $('#pc-borrar').focus(); };
  $('#pc-borrar-si').onclick = async () => {
    const guias = document.querySelector('input[name="pc-guias"]:checked')?.value || 'borrar';
    const r = await pensar(post('/api/borrar-cuenta', { confirmo: true, guias }));
    if (!r || r.error) return dice(r?.error || 'No pude borrar su cuenta. Intente de nuevo.');
    try { localStorage.removeItem(`saberes-hogar:${usuario.id}`); localStorage.removeItem(claveLibro()); } catch (e) { /* sin almacenamiento */ }   // lo que ya vio en Mi hogar, y el título y la dedicatoria de «Mi libro», viven en este aparato
    cerrarSesion();
    abrir('bienvenida');
    hablar('Su cuenta fue borrada. Gracias por haber sido parte de SABERES.').catch(() => {});
  };
}

async function flujoPerfil(g) {
  // «Mi perfil» (con sesión): se muestra la cuenta y los cambios se guardan. Sin sesión es el final del
  // registro. Mi perfil usa su propia copia: no ensucia un registro ni se confunde con uno la próxima vez.
  const miPerfil = !!usuario;
  const r = miPerfil ? {} : estadoRegistro.respuestas;
  perfilConCuenta = miPerfil;
  if (!usuario && !r.nombre) return abrir('entrar', { aviso: AVISO_ENTRAR, despues: { id: 'perfil', args: {} } });
  if (miPerfil) Object.assign(r, { nombre: usuario.nombre, comuna: usuario.comuna, telefono: usuario.telefono || 'ninguno', oficio: usuario.oficio, sueno: usuario.sueno, ensenar: (usuario.saberes || []).join(', ') });
  // Cada dato que cambia se guarda al tiro en su cuenta (POST /api/perfil), no solo en este navegador
  const alGuardar = miPerfil ? async (clave) => {
    const campo = clave === 'ensenar' ? 'saberes' : clave;
    const d = await post('/api/perfil', { [campo]: datosDePerfil(r)[campo] });
    if (d && !d.error) {
      actualizarUsuario(d);
      // Se ve como quedó guardado (tildes, mayúsculas, comuna oficial)
      const guardado = clave === 'ensenar' ? (d.saberes || []).join(', ') : d[clave];
      if (guardado != null && clave !== 'telefono') r[clave] = guardado;
      pintarPerfil(r);
      return true;
    }
    if (!d?.sesionVencida && !d?.sinPago) {
      $('#perfil-dice').textContent = d?.error || 'No pude guardar el cambio. Intente de nuevo en un rato.';
      hablar($('#perfil-dice').textContent);
    }
    return false;
  } : null;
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
      estadoRegistro = { paso: 0, respuestas: {} };
      return abrir('inicio');
    }
    const datos = await pensar(post('/api/registro', conAparato({ respuestas: r })));
    vigente(g);
    if (datos && !datos.error) {
      window.MEDICION?.evento('registro_terminado');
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
      await preguntarRegistro(i, `${datos.error} `, datos.error);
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
  const s = (usuario && usuario.saberes && usuario.saberes[0]) || 'Lo que sé';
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
  // Recién creada: se le cuenta su prueba gratis y lo que viene después
  const p = usuario.estadoAcceso === 'prueba' && usuario.prueba;
  const gr = usuario.estadoAcceso === 'gratis' && usuario.gratis;
  $('#bt-prueba').hidden = !p && !gr;
  if (p) $('#bt-prueba').textContent = `Tiene ${p.dias} días o ${p.guias} guías gratis para probar, lo que pase primero. Después, ${p.precio} al mes, o gratis con el código de su municipalidad, centro o club.`;
  else if (gr) $('#bt-prueba').textContent = `Su cuenta es gratis: aprenda todas las guías que quiera, y enseñe ${cuantas(gr.guias, 'guía', 'guías')} y ${cuantas(gr.historias, 'historia', 'historias')}.`;
  // La cuenta ya existe: el registro queda cerrado
  estadoRegistro = { paso: 0, respuestas: {} };
  await hablar(`${titulo} Aquí puede enseñar desde hoy.${p || gr ? ' ' + $('#bt-prueba').textContent : ''}`);
  // Solo el botón (y la voz): escribir aquí no aporta
  await elegir([{ texto: 'Ir a mi inicio', clase: 'btn-s', icono: 'next', despues: true, valor: true, voz: ['inicio', 'vamos', 'si', 'ya', 'dale', 'listo', 'ir'] }], { sinCampo: true });
  irAPantalla('inicio');
  // Aquí se llega sin pasar por abrir(): la casilla de las condiciones se pide igual
  if (faltanCondiciones('inicio')) await pedirCondiciones(g);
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
  return h < 6 ? 'Buenas noches' : h < 12 ? 'Buenos días' : h < 20 ? 'Buenas tardes' : 'Buenas noches';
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
  if (/^(por favor )?((quiero|quisiera|ver|ir|entrar|abre|abrir|abra|muestrame|muestreme|llevame|lleveme|vamos|a) )*(mi|la) (hogar|casa)( por favor)?$/.test(n)) return { id: 'hogar' };   // «ordenar mi casa» es algo que aprender
  if (/ensen/.test(n)) return { id: 'ensenar' };
  if (/certific|diploma/.test(n)) return { id: 'certificados' };
  if (/(mi espacio|mis cursos|cursos que|que (complete|termine|subi))/.test(n)) return { id: 'mis-cursos' };
  if (/(contar|grabar).*(histori|anecdot|recuerdo)/.test(n)) return { id: 'contar-historia' };
  if (/(histori|anecdot|podcast)/.test(n) && !/mi historia/.test(n)) return { id: 'historias' };
  if (/(suen|histori|leccion|camino)/.test(n)) return { id: 'mi-historia' };
  if (/\b(ver|contestar|responder|leer) (la|las|mis|una) preguntas?\b|^(mis preguntas|contestar|responder)$/.test(n)) return { id: 'contestar' };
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

// Cuántas cosas brillarán al abrir su casa. La misma cuenta que hace la casa (recibir, en casa/src/memoria.js):
// lo que no ha visto en este aparato; si nunca la abrió, lo de las últimas dos semanas; y a lo más 5.
async function pintarMiHogar() {
  const dice = $('#c-hogar'), circulo = $('#c-hogar-nuevo'), quien = usuario.id;
  const pintar = (n) => {
    dice.textContent = n ? `Hay ${n === 1 ? 'algo nuevo' : `${n} cosas nuevas`} en su casa.` : 'La casa que se llena con lo suyo.';
    circulo.textContent = n || '';
    circulo.hidden = !n;
    dice.classList.toggle('hay', !!n);
  };
  pintar(0);
  if (modoMock) return;
  const r = await get('/api/hogar');
  if (!Array.isArray(r?.cosas) || usuario?.id !== quien) return;
  let vistos = null;
  try { vistos = JSON.parse(localStorage.getItem(`saberes-hogar:${quien}`)); } catch (e) { /* como si fuera la primera vez */ }
  const nuevas = r.cosas.filter(c => {
    const marca = c.aviso?.cuando || c.cuando;
    return vistos ? !(vistos[c.id] >= marca) : Date.now() - new Date(marca) < 14 * 864e5;
  });
  pintar(Math.min(nuevas.length, 5));
}

async function flujoInicio(g) {
  if (!requiereUsuario()) return;
  pintarBarraUsuario();
  const pn = primerNombre(usuario.nombre);
  $('#c-fecha').textContent = fechaDeHoy();
  $('#inicio-saludo').textContent = `${saludoDelDia()}, ${pn}`;
  // Prueba gratis: cuánto le queda (datos frescos: cada guía ordenada descuenta una)
  pintarPrueba();
  if (usuario.token && !modoMock) get('/api/cuenta').then((d) => { if (d && !d.error && usuario) { actualizarUsuario(d); pintarPrueba(); } }).catch(() => {});

  const otraTarjeta = window.PREGUNTAS?.seguimiento(g);   // no se espera: si hay una pregunta, aparece como tarjeta
  pintarMiHogar().catch(() => {});

  const guias = await traerGuias();
  vigente(g);
  const mias = guias.filter(esMia);
  const { logrados, total } = calcularHitos(mias);
  $('#c-logro').textContent = total
    ? `${total} ${total === 1 ? 'persona aprendió' : 'personas aprendieron'} de usted`
    : 'Lo que enseñó y quién le dio las gracias';

  // Su sueño: el avance como subtítulo de la fila
  $('#c-sueno-pasos').textContent = logrados >= 5 ? '¡Completó su camino!' : `${logrados} de 5 pasos`;

  // Un gracias que todavía no ve: «Mis guías y gracias» se ilumina y lo dice con palabras (se apaga al abrirla)
  const [ultimo] = await traerGracias();
  vigente(g);
  const nuevoGracias = !!ultimo && leerLocal(claveGraciasVisto()) !== claveGracias(ultimo);
  $('#c-atajo-gracias').classList.toggle('atajo--nuevo', nuevoGracias);
  $('#c-gracias-nuevo').hidden = !nuevoGracias;
  if (nuevoGracias) $('#c-logro').textContent = `${ultimo.nombre} le dio las gracias`;
  window.COMPANIA?.tarjeta(g, otraTarjeta);   // no se espera; solo si no salió la otra
  const preguntas = await avisosDePreguntas($('#inicio-preguntas'));
  vigente(g);

  await hablar(`${saludoDelDia()}, ${pn}. ${nuevoGracias ? `${ultimo.nombre} le dio las gracias. ` : ''}${total ? `${total} ${total === 1 ? 'persona aprendió' : 'personas aprendieron'} de usted. ` : ''}${preguntas}¿Qué quiere hacer hoy? Puede decir: aprender, enseñar, historias, mi espacio o mi hogar.${window.PREGUNTAS?.dicho() || ''}`);
  let aviso = '';
  while (true) {
    const t = await escucharBarraInicio({ aviso });
    const destino = interpretarMenu(t);
    if (destino) return abrir(destino.id, destino.args || {});
    if (window.PREGUNTAS?.oir(t)) { aviso = ''; continue; }
    // Lo que no se entendió se dice y también queda escrito junto al micrófono
    aviso = `No le entendí «${t}» · pruebe otra vez`;
    $('#c-voz-linea').textContent = aviso;
    $('#c-voz-linea').classList.add('voz-aviso');
    await hablar('Disculpe, no le entendí. Puede decir: aprender, enseñar, historias, mi espacio o mi hogar. También puede tocar una opción.');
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
      if (guia?.noHay) window.MEDICION?.evento('busqueda_sin_resultado');
      dice.textContent = `${guia?.error || 'No encontré una guía sobre eso.'} Puede intentarlo otra vez, o elegir una de las que más están aprendiendo.`;
      await hablar(dice.textContent);
      continue;
    }
    window.MEDICION?.evento('busqueda_con_resultado');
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

// Lee un texto y espera «listo»; atiende repetir, más lento y dudas. Resuelve 'listo' o 'anterior'
async function leerHastaListo(g, texto, paso, { anterior = false } = {}) {
  pintarBurbuja(texto);
  await hablar(texto);
  while (true) {
    const orden = await esperarOrden({ anterior });
    if (orden.tipo === 'listo') return 'listo';
    if (orden.tipo === 'anterior') {
      if (anterior) return 'anterior';
      pintarBurbuja(texto, 'Este es el comienzo de la guía');
      await hablar('Este es el comienzo de la guía. Cuando quiera seguir, dígame «listo».', { forzar: true });
      continue;
    }
    // Lo que la persona pide escuchar suena siempre (forzar), aunque la voz automática esté apagada
    if (orden.tipo === 'repetir') {
      pintarBurbuja(texto, 'Se lo repito, sin apuro');
      await hablar(texto, { forzar: true });
    } else if (orden.tipo === 'lento') {
      ponerVelocidad(true);
      pintarBurbuja(texto, 'Se lo digo más despacio');
      await hablar(texto, { forzar: true });
    } else if (orden.tipo === 'normal') {
      ponerVelocidad(false);
      pintarBurbuja(texto, 'Se lo digo a la velocidad de siempre');
      await hablar(texto, { forzar: true });
    } else if (orden.tipo === 'esperar') {
      pintarBurbuja('', 'No hay apuro. Cuando quiera seguir, dígame «listo».');
      await hablar('No hay apuro. Cuando quiera seguir, dígame «listo».');
    } else {
      window.MEDICION?.ayuda();
      const r = await pensar(post('/api/ayuda', { guia: guiaActual, paso, duda: orden.texto || 'No entendí' }));
      vigente(g);
      const explicacion = r?.texto || `Se lo leo otra vez, con calma. ${texto}`;
      pintarBurbuja(explicacion, 'Se lo explico de otra forma', true);
      await hablar(`${explicacion} Cuando quiera seguir, dígame «listo».`, { forzar: true });
    }
  }
}

async function correrGuia(g, guia) {
  if (!requiereUsuario()) return;
  guiaActual = guia;
  window.PREGUNTAS?.preparar(guia);   // se piden ya, para que nadie las espere después de los materiales
  window.MEDICION?.guia(guia);
  const pasos = guia.pasos || [];
  // Una sola guía, dos formas de verla (auditoría #8): todos los pasos juntos, para leerlos o marcarlos
  $('#g-todos').onclick = () => abrir('guia-joven', { guia });
  pintarBotonPreguntar(guia);
  $('#g-titulo').textContent = guia.titulo;
  $('#g-autor').textContent = `Una guía de ${guia.autor}${guia.edad ? ', ' + guia.edad : ''}${guia.comuna ? ' · ' + guia.comuna : ''} · ${textoAprendieron(guia.aprendieron)}`;
  pintarMateriales(guia);
  pintarAsideGuia(guia, -1);

  const mats = guia.materiales || [];
  const intro = `${guia.titulo}. Una guía de ${guia.autor}${guia.comuna ? ', de ' + guia.comuna : ''}. `
    + (guia.advertencias?.length ? 'Algo importante: ' + guia.advertencias.join(' ') + ' ' : '')
    + (mats.length ? `Va a necesitar: ${listaConY(mats)}. ` : '')
    + 'Cuando tenga todo a mano, dígame «listo» y empezamos.';
  // El avance queda guardado por guía: si sale y vuelve, sigue donde iba (auditoría #7)
  const clave = `saberes-avance:${guia.id}`;
  let i = Math.max(0, Math.min(pasos.length - 1, Number(leerLocal(clave)) || 0));
  const retoma = i > 0;
  if (i > 0) {
    $('#g-paso').innerHTML = `<p class="paso-x paso-x-grande">La última vez llegó al paso ${i + 1} de ${pasos.length}.</p>`;
    await hablar(`La última vez llegó al paso ${i + 1}. ¿Seguimos ahí?`);
    const seguir = await confirmar({ si: `Seguir en el paso ${i + 1}`, no: 'Empezar desde el principio', iconoNo: 'repeat', vozSi: ['segui', 'si', 'ahi'], vozNo: ['principio', 'empezar', 'de nuevo'] });
    vigente(g);
    if (!seguir) i = 0;
  }
  if (i === 0) await leerHastaListo(g, intro, 'Materiales: ' + mats.join(', '));
  if (!retoma) await window.PREGUNTAS?.antes(g, guia);   // quien ya vio pasos no puede responder «antes»

  while (i < pasos.length) {
    guardarLocal(clave, String(i));
    window.MEDICION?.paso(i + 1, pasos.length);
    pintarPasoGuia(guia, i);
    pintarAsideGuia(guia, i);
    const titulo = (guia.titulos || [])[i];
    const dicho = (guia.dichos || [])[i] || pasos[i];
    const r = await leerHastaListo(g, `Paso ${i + 1}. ${titulo ? titulo + '. ' : ''}${dicho}`, pasos[i], { anterior: i > 0 });
    i += r === 'anterior' ? -1 : 1;
  }
  try { localStorage.removeItem(clave); } catch (e) { /* sin almacenamiento */ }
  window.MEDICION?.terminada();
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
  window.PREGUNTAS?.preparar(guia);
  const consejo = (guia.consejos || [])[0];
  const texto = (guia.logro || `Terminó «${guia.titulo}». ¡Muy bien hecho!`) + (consejo ? ` Un consejo de ${nombreAutor(guia.autor)}: ${consejo}` : '');
  $('#d3-texto').textContent = texto;
  await hablar('¡Lo logró! ' + texto + ' Su certificado ya está guardado en la plataforma y puede descargarlo cuando quiera.');

  if (!esMia(guia)) {
    const pn = nombreAutor(guia.autor);
    $('#d3-texto').textContent = `¿Quiere darle las gracias ${aQuien(pn)}? Se lo haremos saber.`;
    await hablar($('#d3-texto').textContent);
    if (await confirmar({ si: 'Sí, dar las gracias', no: 'No, gracias', iconoSi: 'heart', iconoNo: 'x', vozSi: ['gracias'], vozNo: ['no gracias'] })) {
      const r = await pensar(post('/api/agradecer', { guiaId: guia.id, aprendiz: usuario.nombre, mensaje: '¡Gracias por enseñarme!' }));
      vigente(g);
      // Solo se dice que llegó si el servidor lo confirmó
      $('#d3-texto').textContent = r && !r.error
        ? `Listo: ${pn || 'quien enseña'} va a saber que usted le dio las gracias 💌`
        : `No pude mandar sus gracias ahora. ${r?.sinConexion ? '' : (r?.error || '')} Puede intentarlo más tarde desde la guía.`.replace(/\s+/g, ' ');
      await hablar($('#d3-texto').textContent);
    }
  }
  await window.PREGUNTAS?.despues(g, guia);   // al final: primero la celebración, el certificado y las gracias
  const destino = await elegir([
    { texto: 'Verlo en mi hogar', clase: 'btn-p', icono: 'home', valor: 'hogar', voz: ['hogar', 'mi casa', 'verlo'] },
    { texto: 'Aprender otra cosa', clase: 'btn-s', valor: 'aprender', voz: ['aprender', 'otra cosa'] },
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

function enviarArchivo(datos, alTerminarSubida, url = '/api/subir-curso') {
  return new Promise((res, rej) => {
    const x = new XMLHttpRequest();
    x.open('POST', url);
    if (usuario?.token) x.setRequestHeader('Authorization', `Bearer ${usuario.token}`);
    x.upload.onload = alTerminarSubida;
    x.onload = () => {
      if (x.status >= 500) window.VIGIA?.api(url, x.status);
      try { res(JSON.parse(x.responseText)); } catch (e) { rej(new Error('Respuesta ' + x.status)); }
    };
    x.onerror = () => { window.VIGIA?.api(url, 'red'); rej(new Error('Sin conexión')); };
    x.send(datos);
  });
}

// Graba con el micrófono y lo manda como un audio subido (para navegadores sin reconocimiento de voz)
const grabarArchivoPosible = () => !!(window.MediaRecorder && navigator.mediaDevices?.getUserMedia);
let grabadoraArchivo = null;
async function alternarGrabacionArchivo(pintar, sinMic) {
  if (grabadoraArchivo) { grabadoraArchivo.stop(); return; }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { window.VIGIA?.mic(e.name); window.MEDICION?.evento('microfono_fallo'); sinMic(); return; }
  callar();
  const partes = [];
  const mr = new MediaRecorder(stream);
  grabadoraArchivo = mr;
  mr.ondataavailable = (e) => { if (e.data.size) partes.push(e.data); };
  mr.onstop = () => {
    stream.getTracks().forEach(t => t.stop());
    grabadoraArchivo = null;
    pintar(false);
    const tipo = (mr.mimeType || 'audio/mp4').split(';')[0];
    const ext = tipo.includes('webm') ? 'webm' : tipo.includes('ogg') ? 'ogg' : 'm4a';
    if (partes.length) subirCurso(new File(partes, `grabacion.${ext}`, { type: tipo }));
  };
  mr.start(1000);
  pintar(true);
}

function subirCurso(dado) {
  const input = $('#e1-archivo');
  const archivo = dado instanceof File ? dado : input.files[0];
  input.value = '';
  if (!archivo || !usuario) return;
  if (!modoMock && archivo.size > LIMITE_SUBIDA_MB * 1024 * 1024) {
    // WhatsApp solo se ofrece si SABERES tiene número; si no, grabar uno más corto (~4 MB ≈ 3 minutos de audio)
    const aviso = `Ese archivo es muy grande para subirlo aquí (más de ${LIMITE_SUBIDA_MB} MB). ${WHATSAPP_NUMERO ? 'Mándelo por WhatsApp, o grabe' : 'Grabe'} uno más corto, de unos 3 minutos.`;
    $('#e1-subida-estado').textContent = aviso;
    hablar(aviso).catch(() => {});
    return;
  }
  window.MEDICION?.evento('ensenar_empezado');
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

// No salió una guía: se explica por escrito y en voz alta, y quedan botones para seguir
async function sinGuia(titulo, texto, opciones) {
  $('#e2-titulo').textContent = titulo;
  $('#e2-dice').textContent = texto;
  $('#e2-tareas').hidden = true;
  await hablar(texto);
  const seguir = await confirmar({ ...opciones, no: 'Volver al inicio', iconoNo: 'home', vozNo: ['volver', 'inicio'] });
  return abrir(seguir ? 'ensenar' : 'inicio');
}

async function flujoOrdenando(g, { relato }) {
  if (!requiereUsuario()) return;
  $('#e2-titulo').textContent = 'Estoy ordenando su guía…';
  $('#e2-dice').textContent = 'Tómese un tecito mientras tanto. Demoro menos de un minuto.';
  $('#e2-tareas').hidden = false;
  pintarTareas(0);
  const pedido = post('/api/ensenar', { relato });
  hablar('Estoy ordenando su guía. Tómese un tecito mientras tanto.').catch(() => {});
  for (let i = 1; i <= 3; i++) { await pausa(900); vigente(g); pintarTareas(i); }
  // Mientras la IA trabaja (puede tardar 30 s o más) nunca hay más de 8 s de silencio; a los 45 s se avisa
  const AVANCE = ['Estoy leyendo con calma lo que me contó…', 'Estoy poniendo los pasos en orden…', 'Estoy revisando que no falte nada de lo que dijo…', 'Ya casi está…'];
  let listo = false;
  pedido.finally(() => { listo = true; });
  (async () => {
    const inicio = Date.now();
    for (let i = 0; !listo && g === generacion; i++) {
      await pausa(8000);
      if (listo || g !== generacion) return;
      const tarde = Date.now() - inicio > 45000;
      const frase = tarde ? 'Está tardando más de lo normal. No se preocupe: le aviso apenas esté.' : AVANCE[Math.min(i, AVANCE.length - 1)];
      $('#e2-dice').textContent = frase;
      hablar(frase).catch(() => {});
    }
  })();
  const guia = await pensar(pedido);
  vigente(g);
  pintarTareas(4);
  await pausa(500);
  vigente(g);
  // Va en contra de las normas: se explica con respeto, sin ofrecer «probar de nuevo» lo mismo
  if (guia?.politica) return sinGuia('Esta guía no se puede publicar', guia.error, { si: 'Enseñar otra cosa' });
  if (guia?.limiteGratis) return avisoSinCupo('guias');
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
    (guia.dudas?.length ? `<section class="nota nota-adv"><h3>${icono('chat', 20)}Tengo una duda</h3><ul>${guia.dudas.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>` : '') +
    (consejos.length ? `<section class="nota nota-consejo"><h3>${icono('bulb', 20)}Consejos de ${esc(nombreAutor(guia.autor))}</h3><ul>${consejos.map(x => `<li>«${esc(x.replace(/\.$/, ''))}.»</li>`).join('')}</ul></section>` : '') +
    (adv.length ? `<section class="nota nota-adv"><h3>${icono('alert', 20)}Advertencias</h3><ul>${adv.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>` : '');
}

function textoGuiaCompleta(guia) {
  return `${guia.titulo}. ` + (guia.materiales?.length ? `Materiales: ${listaConY(guia.materiales)}. ` : '')
    + (guia.pasos || []).map((p, i) => `Paso ${i + 1}: ${p}`).join(' ');
}

// Publicar por primera vez (guía, historia o lección) pide su permiso para mostrarla y, si quiere, su edad y su comuna.
// Devuelve lo que respondió el servidor, o 'ahora no' si prefirió no publicar.
async function publicarConPermiso(g, ruta, datos, comoSeVe) {
  while (true) {
    let consentimiento;
    if (!usuario.consentimiento) {
      const texto = `${comoSeVe} ¿Quiere mostrar también su edad y su comuna?`;
      await hablar(texto);
      const v = await elegir([
        { texto: 'Sí, mostrar edad y comuna', clase: 'btn-p principal', icono: 'check', valor: 'si', voz: ['si', 'mostrar', 'dale'] },
        { texto: 'Solo mi nombre', clase: 'btn-s', icono: 'user', valor: 'no', voz: ['solo', 'nombre', 'no'] },
        { texto: 'Ahora no publicar', clase: 'btn-s', icono: 'x', valor: 'cancelar', voz: ['ahora no', 'no publicar', 'cancelar'] }
      ], { aviso: texto + ' Puede cambiarlo cuando quiera en Configuración, donde también está «Cómo cuidamos sus datos».' });
      vigente(g);
      if (v === 'cancelar') return 'ahora no';
      consentimiento = { mostrarDatos: v === 'si' };
    }
    const r = await pensar(post(ruta, consentimiento ? { ...datos, consentimiento } : datos));
    vigente(g);
    if (r && !r.error && consentimiento) actualizarUsuario({ consentimiento: true, mostrarDatos: consentimiento.mostrarDatos });
    if (r?.pedirConsentimiento && !consentimiento) { usuario.consentimiento = false; continue; }
    return r;
  }
}

// relato: lo que contó la persona, para «Corregir lo que dije» sin empezar de cero
async function flujoGuiaCreada(g, { guia, nueva, relato = null }) {
  if (!requiereUsuario()) return;
  pintarGuiaCreada(guia);
  await hablar(guia.resumen_voz || `Esta es su guía: ${guia.titulo}.`);
  if (guia.dudas?.length) {
    await hablar(`Antes de seguir, tengo una duda. ${guia.dudas.join(' ')} Si me equivoqué, toque «Cambiar algo» y me lo cuenta de nuevo. Si está bien así, publíquela y una persona del equipo la revisa.`);
  } else if (guia.aviso) {
    await hablar(guia.aviso);
  } else if (guia.estado === 'en revisión' && !/revisar/i.test(guia.resumen_voz || '')) {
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
    if (v === 'escuchar') { await hablar(textoGuiaCompleta(guia), { forzar: true }); continue; }
    if (v === 'corregir') {
      if (nueva) await post('/api/descartar', { id: guia.id });
      vigente(g);
      return abrir('ensenar', relato
        ? { relato, aviso: 'Aquí está lo que me contó. Corrija o agregue lo que quiera y toque «Terminé».' }
        : { aviso: 'Cuénteme de nuevo, con calma, y toque «Terminé» cuando acabe.' });
    }
    if (nueva) {
      // La primera vez: su permiso para mostrar la guía (y, si quiere, su edad y comuna)
      const r = await publicarConPermiso(g, '/api/publicar', { id: guia.id }, 'Su guía se va a mostrar en SABERES con su nombre y su voz.');
      if (r === 'ahora no') { aviso = 'Su guía quedó guardada sin publicar. Cuando quiera, toque «Publicar mi guía».'; continue; }
      if (!r || r.error) {
        aviso = `${r?.error || 'No pude publicar su guía.'} Su guía no se perdió: toque «Publicar mi guía» para intentarlo de nuevo.`;
        await hablar(aviso);
        continue;
      }
      if (r.estado) guia.estado = r.estado;
      window.MEDICION?.evento('ensenar_publicado');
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
    ...(revision ? [] : [{ texto: 'Ver cómo la ven', clase: 'btn-p', icono: 'next', valor: 'joven', voz: ['ver como', 'ver'] }, { texto: 'Verla en mi hogar', clase: 'btn-s', icono: 'home', valor: 'hogar', voz: ['hogar', 'mi casa'] }]),
    { texto: volverA('inicio'), clase: 'btn-s', icono: 'home', valor: 'inicio', voz: ['inicio', 'volver'] }
  ]);
  return v === 'joven' ? abrir('guia-joven', { guia }) : abrir(v);
}

/* =========================================================
   F1 · Mi historia (el sueño pendiente)
   ========================================================= */
async function flujoMiHistoria() {
  if (!requiereUsuario()) return;
  abrir('mis-cursos', { ir: 'camino' });
}

// Mi sueño y su camino, dentro de Mi espacio
function pintarCamino(mias) {
  const { hitos, logrados } = calcularHitos(mias);
  const sueno = usuario.sueno || '';
  const verbo = aUsted(fraseSueno(sueno));
  // El título se lo dice SABERES (en «usted»); la cita de abajo («Usted nos contó: …») queda con sus palabras
  $('#f1-titulo').innerHTML = sueno
    ? `${verbo ? `Usted quería ${esc(verbo)}.` : `Usted soñaba con: ${esc(aUsted(sueno.toLowerCase()))}.`} <em>Nunca es tarde.</em>`
    : 'Su historia también enseña. <em>Nunca es tarde.</em>';
  $('#f1-cita').innerHTML = sueno
    ? `Usted nos contó: <strong>«${esc(sueno)}.»</strong> ${mias.length ? 'Ya está enseñando. ' : ''}Este es su camino.`
    : 'Cada guía que enseña y cada historia que cuenta acompaña a alguien. Este es su camino.';
  $('#f1-ilus').innerHTML = ilustracion('pizarra', temaPizarra());
  $('#f1-logrados').querySelector('span').textContent = `${logrados} de 5 pasos logrados`;
  $('#f1-hitos').innerHTML = hitos.map((h, i) => {
    const done = h.estado === 'done', next = h.estado === 'next';
    return `<li class="hito ${done ? 'hecho' : next ? 'ahora' : ''}"><span class="paso-num">${done ? icono('check', 22, 2.6) : i + 1}</span>
      <span class="hito-texto">${h.t}</span><span class="hito-estado">${done ? 'Logrado' : next ? 'Siguiente' : 'Pendiente'}</span></li>`;
  }).join('');
  // Si ya grabó una lección, no se le pide «grabar una lección» como si faltara
  // «Siguiente paso» = el primer paso que falta (el mismo que está marcado arriba)
  const i = hitos.findIndex(h => !h.ok);
  const PASOS = [
    { t: 'Enseñar su primera guía', x: 'Lo que usted sabe le puede servir a mucha gente.', b: 'Enseñar ahora', ir: 'ensenar' },
    { t: 'Que 10 personas aprendan', x: 'Mientras más personas vean sus guías, más aprenden con usted.', b: 'Ver mis guías', ir: 'mis-guias' },
    { t: usuario.leccion ? 'Grabar otra lección de vida' : 'Grabar una lección de vida', x: 'Su historia puede acompañar a alguien que hoy vive lo mismo.', b: usuario.leccion ? 'Grabar otra lección' : 'Grabar mi lección', ir: 'leccion' }
  ];
  const paso = PASOS[i] || PASOS[2];   // los pasos 4 y 5 todavía no se hacen desde la app
  $('#f1-sig-titulo').textContent = paso.t;
  $('#f1-sig-titulo').nextElementSibling.textContent = paso.x;
  $('#f1-sig-boton').textContent = paso.b;
  $('#f1-sig-boton').dataset.ir = paso.ir;
  return logrados;
}

/* =========================================================
   F2 · Lección de vida
   ========================================================= */
function pintarLeccion(l) {
  $('#f2-tarjeta').innerHTML = `
    <div class="leccion-quien">
      ${avatar(usuario, 64)}
      <div><p class="ceja">Lección de vida de ${esc(usuario.nombre)}${usuario.edad ? ', ' + usuario.edad : ''}</p><h1 class="t2" id="f2-titulo" tabindex="-1">«${esc(l.titulo)}»</h1></div>
      <p class="chips">${(l.etiquetas || []).map(t => `<span>${esc(t)}</span>`).join('')}</p>
    </div>
    <div class="bloques">
      <section class="bloque tono-cocina"><h2 class="ceja">1 · Situación</h2><p>${esc(l.situacion)}</p></section>
      <section class="bloque tono-huerto"><h2 class="ceja">2 · Qué hice</h2><p>${esc(l.hice)}</p></section>
      <section class="bloque tono-vida"><h2 class="ceja">3 · Qué aprendí</h2><p>${esc(l.aprendi)}</p></section>
      <section class="bloque bloque-oscuro"><h2 class="ceja">4 · Mi consejo</h2><p>${esc(l.consejo)}</p></section>
    </div>`;
}

async function flujoLeccion(g) {
  if (!requiereUsuario()) return;
  $('#f2-grabar').hidden = false;
  $('#f2-resultado').hidden = true;
  await hablar('Cuénteme un momento difícil de su vida y qué aprendió de él. Yo lo ordeno en cuatro partes para que cualquier persona lo entienda. Cuando termine, toque el micrófono.');
  const r = await pedirRespuesta({ etiqueta: 'O escriba su historia', boton: esCelular() ? 'Ordenar' : 'Ordenar mi historia', continuo: true });
  const leccion = await pensar(post('/api/lecciones', { relato: r.texto }));
  vigente(g);
  if (leccion?.limiteGratis) return avisoSinCupo('historias');
  // Va contra las normas: el mensaje queda escrito hasta que la persona toque «Entendido» (antes se iba al inicio
  // antes de que alcanzara a leerlo)
  if (leccion?.politica) {
    hablar(leccion.error).catch(() => {});
    await elegir([{ texto: 'Entendido', clase: 'btn-p', icono: 'check', valor: true, voz: ['entendido', 'listo', 'ok', 'bueno'] }], { aviso: leccion.error, sinCampo: true });
    return abrir('inicio');
  }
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
  if (leccion.aviso) await hablar(leccion.aviso);
  // Si compartir falla, se queda aquí con su lección y puede intentarlo de nuevo
  let aviso = '', compartida;
  while (true) {
    const v = await elegir([
      { texto: compartida?.error ? 'Intentar de nuevo' : 'Compartir con quienes viven lo mismo', clase: 'btn-p', icono: compartida?.error ? 'repeat' : 'users', valor: 'compartir', voz: ['compart', 'intent', 'si', 'dale'] },
      { texto: 'Contarla de nuevo', clase: 'btn-s', icono: 'edit', valor: 'cambiar', voz: ['cambi', 'corrig', 'de nuevo'] }
    ], { aviso });
    if (v === 'cambiar') return abrir('leccion');
    compartida = await publicarConPermiso(g, '/api/publicar-leccion', { id: leccion.id }, 'Su lección se va a mostrar en SABERES con su nombre.');
    if (compartida === 'ahora no') { aviso = 'Su lección no se compartió. Si cambia de idea, toque «Compartir con quienes viven lo mismo».'; continue; }
    if (compartida && !compartida.error) break;
    aviso = `${compartida?.error || 'No pude compartir su lección.'} Su lección no se perdió.`;
    await hablar(`${aviso} Toque «Intentar de nuevo».`);
  }
  const dice = compartida.estado === 'en revisión' ? 'Listo. La recibimos: apenas una persona del equipo la apruebe, quedará compartida.'
    : 'Listo. Su lección ya acompaña a quienes viven lo mismo.';
  const listo = el(`<p class="borrador listo leccion-lista-ok">${icono('check', 22, 2.6)}${dice}</p>`);
  ponerControles(listo);
  await hablar(dice);
  const fin = await elegir([
    { texto: 'Ver cómo la ven', clase: 'btn-s', valor: 'ver', voz: ['ver'] },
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
      <p class="cel-fecha">${esc(fecha)}</p>
      <p class="cel-hora">${hora}</p>
      ${g1 ? `<div class="notificacion">
        <p class="notif-app"><span class="wa-ico">${icono('chat', 16)}</span><b>WhatsApp</b><span>ahora</span></p>
        <p><b>SABERES</b></p>
        <p><b>${esc(g1.nombre)} aprendió su ${esc(g1.guia)} gracias a usted.</b></p>
        <p>Le dejó un mensaje: «${esc(g1.mensaje)}»</p>
      </div>` : `<div class="notificacion suave"><p>Cuando alguien aprenda de usted, se lo haremos saber aquí.</p></div>`}
      ${g2 ? `<div class="notificacion suave">
        <p class="notif-app"><span class="wa-ico">${icono('chat', 16)}</span><b>WhatsApp</b><span>${esc(g2.cuando || '')}</span></p>
        <p><b>SABERES:</b> ${esc(g2.nombre)}${g2.edad ? ', ' + g2.edad : ''}, también le dio las gracias.</p>
      </div>` : ''}
    </div>`;
}

function textoGracias(gracias) {
  return gracias.map(x => `${x.nombre}${x.edad ? ', de ' + x.edad + ' años' : ''}, aprendió su ${x.guia} gracias a usted. Le dice: ${x.mensaje}`).join(' ');
}

// El último gracias que la persona ya vio (para no iluminar «Mis guías y gracias» otra vez)
const claveGraciasVisto = () => `saberes-gracias-visto-${usuario?.id || ''}`;
const claveGracias = (x) => `${x.nombre}|${x.mensaje}`;

async function flujoMisGuias(g) {
  if (!requiereUsuario()) return;
  traerGracias().then(([ultimo]) => { if (ultimo && usuario) guardarLocal(claveGraciasVisto(), claveGracias(ultimo)); }).catch(() => {});
  $('#c-atajo-gracias').classList.remove('atajo--nuevo');
  $('#c-gracias-nuevo').hidden = true;
  const guias = await traerGuias();
  vigente(g);
  const mias = guias.filter(esMia);
  const total = mias.reduce((s, x) => s + (Number(x.aprendieron) || 0), 0);
  const frase = total === 1 ? 'persona aprendió con usted' : 'personas aprendieron con usted';
  $('#contador-texto').innerHTML = `<span id="contador-numero">${total}</span> ${frase}`;

  const lista = $('#lista-mis-guias');
  lista.innerHTML = '';
  if (!mias.length) {
    lista.append(el('<li class="curso curso-vacio"><p class="curso-x">Todavía no tiene guías. Lo que usted sabe le puede servir a mucha gente.</p></li>'));
    lista.append(boton('Quiero enseñar', 'btn-p btn-m', () => abrir('ensenar'), 'board'));
  }
  mias.forEach(guia => {
    const leccion = guia.categoria === 'historias';
    const fecha = guia.estado === 'en revisión' ? 'En revisión' : guia.publicada ? `Publicada el ${guia.publicada}` : 'Publicada hoy';
    const n = Number(guia.aprendieron) || 0;
    const li = el(`<li class="curso curso-fila">
        <div class="curso-arriba"><span class="curso-ico tono-${TONOS[guia.categoria] || 'cocina'}">${icono(iconoGuia(guia), 24)}</span>
          <div><p class="curso-t">${esc(guia.titulo)}</p><p class="curso-x">${esc(fecha)} · <b>${n}</b> ${n === 1 ? (leccion ? 'persona la guardó' : 'persona aprendió') : (leccion ? 'personas la guardaron' : 'personas aprendieron')}</p></div></div>
      </li>`);
    // Su guía, tal como la ven quienes aprenden
    li.append(boton('Ver guía', 'btn-s btn-m', () => abrir('guia-joven', { guia }), 'play'));
    lista.append(li);
  });

  const gracias = await traerGracias();
  vigente(g);
  $('#mg-muro').innerHTML = gracias.length ? gracias.map(x => `<article class="curso gracia">
      <div class="curso-arriba">${avatar(x, 48)}<p class="curso-x"><b>${esc(x.nombre)}${x.edad ? ', ' + x.edad : ''}</b>${x.comuna ? ', de ' + esc(x.comuna) : ''}, aprendió su <b>${esc(x.guia)}</b> · ${esc(x.cuando)}</p></div>
      <p class="gracias-cita">«${esc(x.mensaje)}»</p>
    </article>`).join('') : '<p class="curso curso-vacio curso-x">Cuando alguien aprenda de usted, sus gracias aparecerán aquí.</p>';
  $('#mg-escuchar').onclick = () => hablar(gracias.length ? textoGracias(gracias) : 'Todavía no hay gracias. Cuando alguien aprenda de usted, le avisaremos.', { forzar: true }).catch(() => {});
  pintarCelular(gracias);
  const preguntas = await avisosDePreguntas($('#mg-preguntas'));
  vigente(g);

  await hablar(`${preguntas}${total} ${frase}. ¡Gracias por compartir lo que sabe!` + (gracias[0] ? ` ${gracias[0].nombre} aprendió su ${gracias[0].guia} gracias a usted.` : ''));
}

/* =========================================================
   Mis cursos: los que completó (con su certificado) y las guías que subió
   ========================================================= */
async function flujoMisCursos(g, a = {}) {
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
  const aprendieron = mias.reduce((t, x) => t + (Number(x.aprendieron) || 0), 0);
  // Las tres tarjetas: una cifra, una línea y adónde llevan
  const tarjeta = (id, n, x, ir, irTexto) => {
    const t = $(`#mc-t-${id}`);
    t.dataset.ir = ir;
    $(`#mc-n-${id}`).textContent = n;
    $(`#mc-x-${id}`).textContent = x;
    t.querySelector('.mc-tarjeta-ir-t').textContent = irTexto;
    t.setAttribute('aria-label', `${t.querySelector('.mc-tarjeta-t').textContent}: ${n} ${x}. ${irTexto}`);
  };
  const ultimo = certificados[0];   // vienen del más nuevo al más antiguo
  tarjeta('aprendio', nC,
    nC ? `${nC === 1 ? 'curso terminado' : 'cursos terminados'}, con su certificado. El último: ${ultimo.cursoTitulo}.` : 'cursos terminados. Cada uno le da un certificado con su nombre.',
    'certificados', nC ? 'Ver cursos y certificados' : 'Ver cómo se consigue');
  tarjeta('enseno', nS,
    nS ? `${nS === 1 ? 'guía enseñada' : 'guías enseñadas'}. ${aprendieron} ${aprendieron === 1 ? 'persona aprendió' : 'personas aprendieron'} con ${nS === 1 ? 'ella' : 'ellas'}.` : 'guías enseñadas. Lo que usted sabe le sirve a mucha gente.',
    nS ? 'mis-guias' : 'ensenar', nS ? 'Ver mis guías y gracias' : 'Enseñar una guía');
  const porAprender = guias.filter(x => !esMia(x) && !certificados.some(c => c.guiaId === x.id)).length;
  tarjeta('sigue', porAprender,
    `${porAprender === 1 ? 'guía que todavía no hace' : 'guías que todavía no hace'}, contadas por personas mayores.`,
    'aprender', 'Elegir qué aprender');

  pintarCamino(mias);
  if (a.ir === 'camino') $('#mc-camino').focus({ preventScroll: true });

  const dicho = nC ? `Completó ${nC} ${nC === 1 ? 'curso' : 'cursos'}.` : 'Todavía no completa cursos.';
  await hablar(dicho + (nC ? ' Puede repasar un curso o ver sus certificados.' : ' Cuando termine uno, aparece aquí con su certificado.') + ' Lo que enseñó está en «Mis guías y gracias».');
}

/* =========================================================
   Mis certificados
   ========================================================= */
async function flujoCertificados(g) {
  pintarJovenUsuario();
  const [datos, guias] = await pensar(Promise.all([post('/api/certificados', { propietarioClave: claveCertificados() }), traerGuias().catch(() => [])]));
  const guiaDe = new Map((guias || []).map(x => [x.id, x]));
  vigente(g);
  const certificados = Array.isArray(datos) ? datos : [];
  const lista = $('#lista-certificados');
  lista.innerHTML = '';
  $('#certificados-resumen').textContent = certificados.length
    ? 'Cada uno es algo que usted aprendió, con su nombre. Guárdelos, imprímalos o compártalos con su familia.'
    : 'Cada guía que termine le da un certificado con su nombre.';

  if (!certificados.length) {
    const vacio = el(`<div class="panel cert-vacio">
        <span class="cert-vacio-ico" aria-hidden="true">${icono('award', 56)}</span>
        <h2 class="t2">Todavía no tiene certificados</h2>
        <ol class="cert-vacio-pasos">
          <li><span class="paso-num">1</span>Elija algo que quiera aprender.</li>
          <li><span class="paso-num">2</span>Siga los pasos hasta el final.</li>
          <li><span class="paso-num">3</span>Su certificado aparece aquí, listo para guardar o imprimir.</li>
        </ol>
        <button type="button" class="btn btn-p">${icono('book', 28)}<span>Elegir algo para aprender</span></button>
      </div>`);
    vacio.querySelector('button').addEventListener('click', () => abrir(usuario ? 'aprender' : 'jovenes'));
    lista.append(vacio);
  } else {
    // El orgullo primero: cuántos lleva, con una medalla
    const n = certificados.length;
    const nombre = primerNombre(usuario?.nombre || certificados[0]?.aprendiz || '');
    lista.append(el(`<div class="cert-orgullo">
        <span class="cert-orgullo-medalla" aria-hidden="true"><span class="cert-orgullo-n">${n}</span></span>
        <div class="cert-orgullo-txt">
          <p class="cert-orgullo-t">${n === 1 ? '1 certificado ganado' : `${n} certificados ganados`}</p>
          <p class="cert-orgullo-x">${nombre ? `¡Felicitaciones, ${esc(nombre)}! ` : '¡Felicitaciones! '}${n === 1 ? 'Ya aprendió algo nuevo de principio a fin.' : 'Cada uno lo aprendió de principio a fin.'}</p>
        </div>
      </div>`));
    certificados.forEach(certificado => lista.append(tarjetaCertificado(certificado, guiaDe.get(certificado.guiaId))));
  }
}

/* =========================================================
   Vista Aprender · J1 Explorar (para cualquier persona)
   ========================================================= */
let guiasJovenes = [];

// Los temas (las categorías que tienen guías) en una lista desplegable junto al buscador
function pintarFiltrosJovenes() {
  const sel = $('#j-temas');
  if (!sel) return;
  const ocultas = new Set(MODO_DEMO ? JSON.parse(leerLocal('saberes-ocultas') || '[]') : []);
  const vivas = guiasJovenes.filter(x => !ocultas.has(x.id));
  const opciones = Object.keys(CATEGORIAS).map(k => [k, vivas.filter(x => x.categoria === k).length]).filter(([, n]) => n);
  sel.replaceChildren(el(`<option value="todas">Todos los temas (${vivas.length})</option>`),
    ...opciones.map(([k, n]) => el(`<option value="${esc(k)}">${esc(CATEGORIAS[k].nombre)} (${n})</option>`)));
  sel.value = opciones.some(([k]) => k === filtroCategoria) ? filtroCategoria : 'todas';
}

// Palabras que no sirven para buscar («quiero aprender a hacer pan» → «pan»). Igual que VACIAS del backend.
const PALABRAS_VACIAS = new Set(['quiero', 'aprender', 'como', 'hacer', 'para', 'una', 'uno', 'unos', 'unas', 'las', 'los', 'del',
  'que', 'por', 'favor', 'gustaria', 'saber', 'ensename', 'ensenar', 'necesito', 'algo', 'sobre', 'mas', 'menos', 'mis', 'con']);

let ultimaOculta = null;   // la última guía ocultada, para «Deshacer»
function pintarListaJovenes() {
  const palabras = normal($('#buscador').value).split(' ').filter(p => p.length > 2 && !PALABRAS_VACIAS.has(p));
  const ocultas = new Set(MODO_DEMO ? JSON.parse(leerLocal('saberes-ocultas') || '[]') : []);
  const visibles = guiasJovenes.filter(guia => {
    if (ocultas.has(guia.id)) return false;
    if (filtroCategoria !== 'todas' && guia.categoria !== filtroCategoria) return false;
    const texto = normal([guia.titulo, cat(guia).nombre, guia.autor, guia.comuna, ...(guia.materiales || []), ...(guia.claves || [])].join(' '));
    // «sopaipilla» también encuentra «sopaipillas» (y al revés)
    return palabras.every(p => texto.includes(p) || (p.length > 4 && texto.includes(p.slice(0, -1))));
  }).sort((a, b) => esNueva(b) - esNueva(a) || (b.aprendieron || 0) - (a.aprendieron || 0));
  $('#j-cuenta').textContent = `${visibles.length === 1 ? '1 guía' : visibles.length + ' guías'}. Primero las nuevas y las más agradecidas.`;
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
    caja.append(tarjetaGuia(guia, () => abrir('guia-joven', { guia }), true));
    if (MODO_DEMO) caja.append(quitar);
    lista.append(caja);
  });
  if (!visibles.length) lista.append(el('<p class="vacio">No hay guías con esa búsqueda todavía. Pruebe con otra palabra o categoría.</p>'));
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

async function flujoJovenes(g, { aviso = '' } = {}) {
  pintarJovenUsuario();
  guiasJovenes = (await traerGuias()).filter(x => x.estado !== 'en revisión');
  vigente(g);
  pintarFiltrosJovenes();
  pintarListaJovenes();
  if (aviso) {
    $('#lista-jovenes').prepend(el(`<p class="aviso-deshacer" role="status">${esc(aviso)}</p>`));
    hablar(aviso);
  }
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

// Sin cuenta, solo la guía de muestra se ve completa: las demás muestran de qué tratan y cómo empezar
function pintarGuiaBloqueada(guia) {
  const n = Number(guia.numPasos) || 0;
  $('#j2-cuerpo').innerHTML = `<section class="j2-bloqueada">
      <p class="ceja">${icono('lock', 22)} Para personas con cuenta</p>
      <h2 class="t2">Esta guía${n ? ` tiene ${n} ${n === 1 ? 'paso' : 'pasos'} y` : ''} es para personas con cuenta en SABERES.</h2>
      <p class="lead">Con su cuenta activa puede seguir todas las guías, preguntar cuando no entienda y recibir su certificado.</p>
      <div class="fila-botones">
        <button type="button" class="btn btn-p" data-accion="registro"><span>Quiero empezar</span>${icono('next', 26)}</button>
        <button type="button" class="btn btn-s" data-accion="entrar"><span>Ya tengo cuenta · Entrar</span></button>
      </div>
    </section>`;
  $('#j2-autor').innerHTML = `<div class="j2-quien">${avatar(guia, 64)}
      <div><p class="j2-nombre">${esc(guia.autor)}${guia.edad ? ', ' + guia.edad : ''}</p>${guia.comuna ? `<p class="chico">${esc(guia.comuna)}</p>` : ''}</div></div>`;
}

async function flujoGuiaJoven(g, { guia }) {
  pintarJovenUsuario();
  // La vio antes de entrar a su cuenta (en la lista vieja o con Atrás): esa copia viene sin los pasos
  if (guia?.bloqueada && usuario) {
    $('#j2-titulo').textContent = guia.titulo;
    $('#j2-pills').innerHTML = $('#j2-cuenta').innerHTML = $('#j2-cuerpo').innerHTML = $('#j2-autor').innerHTML = '';
    const deAhora = (await pensar(traerGuias())).find(x => x.id === guia.id);
    vigente(g);
    if (!deAhora || deAhora.bloqueada) return abrir('jovenes', { aviso: 'No pude abrir esa guía. Tóquela de nuevo, por favor.' });
    guia = deAhora;
  }
  // Con cuenta: la misma guía, paso a paso y con voz (el modo guiado de Aprender)
  $('#j2-voz').hidden = !usuario || !!guia?.leccion || !(guia?.pasos || []).length;
  $('#j2-voz').onclick = () => abrir('guia', { guia });
  if (guia?.bloqueada && !usuario) {
    $('#j2-pills').innerHTML = `<span>${esc(cat(guia).nombre)}</span>`;
    $('#j2-titulo').textContent = guia.titulo;
    $('#j2-cuenta').textContent = textoAprendieron(guia.aprendieron) || '';
    pintarGuiaBloqueada(guia);
    return hablar(`${guia.titulo}. Esta guía es para personas con cuenta en SABERES.`);
  }
  window.MEDICION?.guia(guia);
  const c = cat(guia);
  const pn = nombreAutor(guia.autor);
  $('#j2-pills').innerHTML = `<span>${esc(c.nombre)}</span>`
    + (guia.categoria !== 'historias' ? `<span>${esc(guia.nivel || 'Principiante')}${guia.duracion ? ' · ' + esc(guia.duracion) : ''}</span>` : '');
  $('#j2-titulo').textContent = guia.titulo;
  const nAprendieron = Number(guia.aprendieron) || 0;
  $('#j2-cuenta').textContent = `${nAprendieron} ${nAprendieron === 1 ? 'persona aprendió' : 'personas aprendieron'} con esta guía`;

  const cuerpo = $('#j2-cuerpo');
  // Su propia guía: la autora la ve como quienes aprenden, pero no se agradece ni se certifica a sí misma
  const propia = esMia(guia);
  const gracias = propia ? `<div class="j2-resulto propia" id="j2-resulto">
      <p>Esta es su guía. Así la ven quienes aprenden con usted.</p>
    </div>` : `<div class="j2-resulto" id="j2-resulto">
      <p>${guia.leccion ? '¿Le sirvió?' : '¿Le resultó?'}</p>
      <button type="button" class="btn btn-p" id="j2-gracias" ${guia.leccion ? '' : 'disabled'}>${icono(guia.leccion ? 'heart' : 'check', 26)}<span>${guia.leccion ? `Dar las gracias ${esc(aQuien(pn))}` : `Complete los ${(guia.pasos || []).length} pasos para recibir su certificado`}</span></button>
    </div>`;
  if (guia.leccion) {
    const l = guia.leccion;
    cuerpo.innerHTML = `<div class="bloques">
        <section class="bloque tono-cocina"><h2 class="ceja">1 · Situación</h2><p>${esc(l.situacion)}</p></section>
        <section class="bloque tono-huerto"><h2 class="ceja">2 · Qué hizo</h2><p>${esc(l.hice)}</p></section>
        <section class="bloque tono-vida"><h2 class="ceja">3 · Qué aprendió</h2><p>${esc(l.aprendi)}</p></section>
        <section class="bloque bloque-oscuro"><h2 class="ceja">4 · Su consejo</h2><p>${esc(l.consejo)}</p></section>
      </div>${gracias}`;
  } else {
    const pasos = guia.pasos || [];
    const hechos = new Set();
    cuerpo.innerHTML = `<div class="j2-avance">
        <p><span>Su avance</span><span id="j2-avance-texto"></span></p>
        <div class="barra-suave"><div id="j2-barra" class="barra-verde"></div></div>
      </div>
      ${(guia.materiales || []).length ? `<div class="j2-mats"><p class="ceja">Va a necesitar</p><p class="chips">${guia.materiales.map(m => `<span>${esc(m)}</span>`).join('')}</p></div>` : ''}
      <ol class="j2-pasos" id="j2-pasos"></ol>
      ${gracias}`;
    const ol = $('#j2-pasos');
    pasos.forEach((p, i) => {
      const li = el(`<li><button type="button" class="steprow" aria-pressed="false"><span class="check">${icono('check', 22, 3)}</span><span><small>Paso ${i + 1}</small>${esc(p)}</span></button></li>`);
      const b = li.querySelector('button');
      b.addEventListener('click', () => {
        hechos.has(i) ? hechos.delete(i) : hechos.add(i);
        const on = hechos.has(i);
        b.classList.toggle('on', on);
        b.querySelector('.check').classList.toggle('on', on);
        b.setAttribute('aria-pressed', String(on));
        pintarAvanceJoven(pasos.length, hechos.size);
        const completo = pasos.length > 0 && hechos.size === pasos.length;
        completo ? window.MEDICION?.terminada() : window.MEDICION?.paso(pasos.findIndex((_, k) => !hechos.has(k)) + 1, pasos.length);   // va en el primero sin marcar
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
    if (pasos.length) window.MEDICION?.paso(1, pasos.length);
  }
  cuerpo.insertAdjacentHTML('afterbegin', bloqueMedia(guia));
  $('#j2-gracias')?.addEventListener('click', () => abrir('gracias-joven', { guia }));

  // Ficha de la autora o autor, con la guía leída en voz alta
  $('#j2-autor').innerHTML = `<div class="j2-quien">${avatar(guia, 64)}
      <div><p class="j2-nombre">${esc(guia.autor)}${guia.edad ? ', ' + guia.edad : ''}</p>${guia.comuna ? `<p class="chico">${esc(guia.comuna)}</p>` : ''}</div></div>
    ${guia.bio ? `<p class="chico">${esc(guia.bio)}</p>` : ''}
    <div class="j2-escuchar">
      <button type="button" id="j2-play" class="flecha-circ" aria-label="Escuchar la guía">${icono('play', 24)}</button>
      <div><p>Escuchar la guía en voz alta</p><div class="barra-suave"><div class="audiofill" id="j2-audio"></div></div></div>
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
  await pintarPreguntasAlAutor(g, guia);
  window.PREGUNTAS?.antes(g, guia).catch(() => {});   // nadie la espera: si la persona ya cambió de pantalla, no pasa nada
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
      <h2 class="t3">Una respuesta al tiro</h2>
      <p class="chico">Escriba su duda o dígala con el micrófono. Contesta SABERES, con lo que dice la guía.</p>
      <textarea id="j2-pregunta" rows="3" aria-label="Escriba su pregunta" placeholder="Por ejemplo: ${esc(ejemplo)}"></textarea>
      <div class="preguntas-botones">
        <button type="button" class="btn btn-s btn-sm" id="j2-hablar" data-hablar>${icono('mic', 22)}<span>Hablar</span></button>
        <button type="submit" class="btn btn-p btn-sm">${icono('send', 22)}<span>Preguntar</span></button>
      </div>
      <div id="j2-respuesta" class="preguntas-respuesta" aria-live="polite" hidden></div>
    </form>`);
  const form = $('#j2-preguntas'), campo = $('#j2-pregunta'), caja = $('#j2-respuesta'), hablarBtn = $('#j2-hablar');

  async function preguntar() {
    const texto = campo.value.trim();
    if (!texto) { campo.focus(); return; }
    caja.hidden = false;
    caja.innerHTML = '<p>Un momento, estoy buscando la respuesta…</p>';
    window.MEDICION?.ayuda(false);
    const r = await pensar(post('/api/ayuda', { guia, paso: '', duda: texto }));
    const respuesta = r?.texto || 'Disculpe, no pude responder ahora. Inténtelo otra vez en un momento.';
    caja.innerHTML = `<p class="preguntas-dijo">Usted preguntó: «${esc(texto)}»</p><p>${esc(respuesta)}</p>`;
    const rel = r?.guiaRelacionada;
    if (rel) {
      const ir = el(`<button type="button" class="btn btn-s btn-md">${icono('book', 22)}<span>Ver la guía «${esc(rel.titulo)}»</span></button>`);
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
  const pn = nombreAutor(guia.autor);
  $('#j3-pendiente').hidden = false;
  $('#j3-enviado').hidden = true;
  $('#j3-certificado').innerHTML = '';
  $('#j3-retrato').innerHTML = avatar(guia, 88);
  $('#j3-titulo').textContent = guia.leccion ? `¿Le sirvió la historia ${deQuien(pn)}?` : `¿Le resultó «${guia.titulo}»?`;
  $('#j3-sub').textContent = `Cuéntele ${aQuien(pn)}. Se lo haremos saber.`;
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
    const b = el(`<button type="button" class="chip">${esc(t)}</button>`);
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
  $('#j3-ok').textContent = guia.leccion
    ? `¡Gracias enviadas! Se las haremos saber ${aQuien(pn)}`
    : `¡Certificado emitido! Le haremos saber ${aQuien(pn)} que usted aprendió con su guía`;
  $('#j3-wa').innerHTML = `<p class="ceja">WhatsApp · SABERES</p>
    <p><b>${esc(aprendiz)} aprendió su ${esc(guia.titulo.toLowerCase())} gracias a usted.</b></p>
    <p>«${esc(mensaje)}»</p>`;
  if (r.certificado) pintarCertificadoEntregado($('#j3-certificado'), r.certificado);
  $('#j3-ok').focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: 'instant' });
  await hablar(`Le haremos llegar su agradecimiento a ${guia.autor}.` + (r.certificado ? ' Su certificado ya está guardado en la plataforma y puede descargarlo cuando quiera.' : ''));
  if (r.certificado) await window.PREGUNTAS?.despues(g, guia);
}

/* =========================================================
   J4 · Por experiencia
   ========================================================= */
const EXPERIENCIAS = ['Todas', 'Estudio y trabajo', 'Primera generación', 'Cambié de rumbo', 'Cuidé a mi familia'];

function pintarExperiencia() {
  const filtros = $('#j4-filtros');
  filtros.innerHTML = '';
  EXPERIENCIAS.forEach(x => {
    const b = el(`<button type="button" aria-pressed="${filtroExperiencia === x}">${esc(x)}</button>`);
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
  if (!lecciones.length) lista.append(el(`<div class="vacio"><p>Todavía nadie cuenta una lección de vida con esa experiencia. ¿Se anima a ser la primera persona?</p><button type="button" class="btn btn-s btn-md" data-ir="leccion">${icono('mic', 24)}<span>Contar mi lección de vida</span></button></div>`));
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
    if (!visible(e) || !e.getClientRects().length || e.closest('[aria-hidden="true"], label')) continue;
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
  // Los tamaños fijos de estilos.css (calc(Npx * var(--escala))) también crecen con A+ y A++
  document.documentElement.style.setProperty('--escala', ESCALAS[tamanoLetra]);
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

/* =========================================================
   Menú de demo (tecla D) para presentar frente al jurado
   ========================================================= */
const RELATO_DEMO = 'Ya, mijo, mire: primero se pone la harina en el mesón, harto espacio, y se le hace un hoyito al medio, como un volcán. La sal va por el ladito, nunca encima de la levadura, porque la mata. Después la manteca tibia, no caliente, y el agua de a poquito. Y ahí se amasa, se amasa harto, con la palma de la mano, unos diez minutos, hasta que la masa ya no se le pegue en los dedos. Mi mamá decía que el pan sabe a las manos que lo amasan.';

const GRUPOS_DEMO = [
  { g: 'BIENVENIDA', items: [['bienvenida', 'A · Portada'], ['entrar', 'Entrar con WhatsApp'], ['entrar-clave', 'Entrar sin WhatsApp']] },
  { g: 'CREAR CUENTA', items: [['crear-cuenta', 'B · Crear cuenta con WhatsApp'], ['registro', 'B2 · Crear cuenta sin WhatsApp'], ['perfil', 'B3 · Mi perfil'], ['transicion', 'Transición emotiva']] },
  { g: 'INICIO Y APRENDER', items: [['inicio', 'C · Inicio'], ['aprender', 'D1 · ¿Qué quiere aprender?'], ['guia', 'D2 · Paso a paso'], ['logro', 'D3 · ¡Lo logró!']] },
  { g: 'ENSEÑAR', items: [['ensenar', 'E1 · Grabar'], ['ordenando', 'E2 · Ordenando'], ['guia-creada', 'E3 · Guía creada'], ['publicada', 'E4 · Publicada']] },
  { g: 'MI HISTORIA Y GRACIAS', items: [['mi-historia', 'F1 · Mi sueño'], ['leccion', 'F2 · Lección de vida'], ['mis-guias', 'G · Guías y gracias']] },
  { g: 'VISTA APRENDER', items: [['jovenes', 'J1 · Explorar'], ['guia-joven', 'J2 · Guía'], ['gracias-joven', 'J3 · Dar las gracias'], ['certificados', 'J4 · Mis certificados'], ['experiencia', 'J5 · Por experiencia']] },
  { g: 'HISTORIAS', items: [['historias', 'H1 · Escuchar'], ['contar-historia', 'H2 · Contar']] }
];
// El mismo orden que el recorrido automático («Ver cómo funciona»)
const RECORRIDO_DEMO = [['bienvenida', 'Portada'], ['crear-cuenta', 'Crear cuenta'], ['inicio', 'Inicio'], ['ensenar', 'Enseñar'], ['ordenando', 'Ordenando'],
  ['guia-creada', 'Guía creada'], ['publicada', 'Publicada'], ['jovenes', 'Alguien explora'], ['guia-joven', 'Aprende'], ['gracias-joven', 'Da las gracias'],
  ['mis-guias', 'Guías y gracias']];

async function irDemo(id) {
  $('#demo').hidden = true;
  $('#demo-fab').setAttribute('aria-expanded', 'false');
  focoAntesDemo = null;
  // «Crear cuenta»: la pantalla real (Entrar con WhatsApp en modo crear), sin sesión y sin entrada a medias
  if (id === 'crear-cuenta') {
    if (usuario) cerrarSesion();
    try { sessionStorage.removeItem('saberes-entrada'); } catch (e) { /* sin almacenamiento */ }
    return abrir('entrar', { crear: true });
  }
  // Sin cuenta solo se ve la portada, el catálogo y la guía de muestra (acceso con pago)
  const publicas = ['bienvenida', 'entrar', 'entrar-clave', 'registro', 'jovenes', 'guia-joven', 'sin-acceso'];
  const necesitaUsuario = !publicas.includes(id);
  if (necesitaUsuario && !usuario) { usuario = window.MOCK.usuarioDemo(); pintarBarraUsuario(); }
  if (id === 'registro') estadoRegistro = { paso: 0, respuestas: {} };
  const guias = await traerGuias();
  const pan = guias.find(x => x.id === 'g-pan-amasado') || guias[0];
  const video = guias.find(x => x.id === 'g-videollamada') || guias[0];
  const args = {
    guia: { guia: video }, logro: { guia: video }, ordenando: { relato: RELATO_DEMO },
    'guia-creada': { guia: pan }, publicada: { guia: pan }, 'guia-joven': { guia: pan }, 'gracias-joven': { guia: pan }, 'preguntar-autor': { guia: video }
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
    const on = id === actual || (id === 'crear-cuenta' && actual === 'entrar' && crearCuenta);
    const li = el(`<li><button type="button" class="chip ${on ? 'on' : ''}">${i + 1} · ${l}</button></li>`);
    li.querySelector('button').addEventListener('click', () => irDemo(id));
    $('#demo-recorrido').append(li);
  });
  $('#demo-grupos').innerHTML = '';
  GRUPOS_DEMO.forEach(gr => {
    const caja = el(`<div class="demo-grupo"><p class="ceja">${gr.g}</p></div>`);
    gr.items.forEach(([id, l]) => {
      const b = el(`<button type="button" class="demo-item" aria-current="${id === actual || (id === 'crear-cuenta' && actual === 'entrar' && crearCuenta)}">${l}</button>`);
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
  // Instalable y con lo básico guardado para cuando se corta internet (no en ?mock=1 ni en el recorrido)
  if ('serviceWorker' in navigator && !PARAMS.has('mock') && !PARAMS.has('recorrido')) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
  pintarDibujos();
  document.querySelectorAll('[data-zona-voz]').forEach(construirZona);
  micEstado($('#e1-mic'), 'idle');
  $('#c-mic').innerHTML = MIC_INTERIOR;
  $('#e1-mic').innerHTML = $('#h2-mic').innerHTML = MIC_INTERIOR;
  // La onda de la grabadora: barras fijas que se encienden al grabar
  $('#e1-onda').innerHTML = $('#h2-onda').innerHTML = Array.from({ length: 48 }, (_, i) => `<i style="height:${18 + Math.round(70 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * .45)))}%;animation-delay:${-(i * 83) % 900}ms"></i>`).join('');
  if (esCelular()) $('#c-in').placeholder = 'Escriba aquí';
  micEstado($('#c-mic'), 'idle');
  micEstado($('#h2-mic'), 'idle');
  ponerTamano(Number(leerLocal('saberes-letra')) || 0);

  // Ningún formulario recarga la página: si alguien aprieta Enter antes de que la app
  // esté escuchando ese campo, antes se recargaba todo y se perdía lo avanzado.
  document.addEventListener('submit', (e) => e.preventDefault(), true);

  // Navegación por data-ir (otra pantalla) y data-accion
  document.addEventListener('click', (e) => {
    const ir = e.target.closest('[data-ir]');
    if (ir) { e.preventDefault(); return abrir(ir.dataset.ir); }
    const acc = e.target.closest('[data-accion]');
    if (acc && acc.dataset.accion === 'registro') return quieroEmpezar();
    if (acc && acc.dataset.accion === 'entrar') return abrir('entrar');
    // Sin WhatsApp: nombre y palabra clave, y crear la cuenta con las preguntas por voz
    if (acc && acc.dataset.accion === 'entrar-clave') return abrir('entrar-clave');
    if (acc && acc.dataset.accion === 'registro-clave') return usuario ? abrir('inicio') : abrir('entrar', { crear: true });
    if (acc && acc.dataset.accion === 'tengo-codigo') return tengoCodigo();
    // En la prueba gratis: activar la cuenta (código de su organización o pago), sin salir de la sesión
    if (acc && acc.dataset.accion === 'activar-cuenta') return abrir('sin-acceso', { estado: 'activar', nombre: primerNombre(usuario?.nombre || '') });
  });
  $('#dlg-codigo').addEventListener('click', (e) => { if (e.target.id === 'dlg-codigo') $('#dlg-codigo').close(); });
  $('#btn-volver').addEventListener('click', tocarVolver);
  // Al recargar o ir Atrás, el navegador no devuelve la vista a donde estaba: cada pantalla abre arriba
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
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
  document.addEventListener('input', formatearCelular);
  document.addEventListener('pointerdown', ondaAlTocar);
  $('#btn-detener').addEventListener('click', () => { callar(); setEstado(null); });
  $('#btn-cerrar-lectura').addEventListener('click', () => { lecturaCerrada = true; callar(); setEstado(null); });
  $('#btn-otra-vez').addEventListener('click', () => { if (ultimoTexto) hablar(ultimoTexto, { forzar: true }).catch(() => {}); });
  $('#btn-escuchar-joven').addEventListener('click', () => {
    const b = $('#btn-escuchar-joven');
    if (b.classList.contains('on')) { callar(); setEstado(null); return; }
    const t = textoDePantalla();
    if (t) { hablar(t, { forzar: true }).catch(() => {}); b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); }
  });
  seguirAltoLectura();
  document.querySelectorAll('[data-fs]').forEach(b => b.addEventListener('click', () => ponerTamano(Number(b.dataset.fs))));
  document.querySelectorAll('[data-letra-ciclo]').forEach(b => b.addEventListener('click', () => ponerTamano((tamanoLetra + 1) % ESCALAS.length)));
  $('#j-buscar').addEventListener('submit', (e) => { e.preventDefault(); pintarListaJovenes(); });
  $('#buscador').addEventListener('input', pintarListaJovenes);
  $('#buscador').addEventListener('change', () => { if (normal($('#buscador').value)) window.MEDICION?.evento($('#lista-jovenes .gcard') ? 'busqueda_con_resultado' : 'busqueda_sin_resultado'); });
  $('#j-temas').addEventListener('change', (e) => { filtroCategoria = e.target.value || 'todas'; pintarListaJovenes(); });
  $('#demo-fab').hidden = !MODO_DEMO;
  $('#demo-fab').addEventListener('click', alternarDemo);
  $('#e1-archivo').addEventListener('change', subirCurso);
  $('#demo-cerrar').addEventListener('click', cerrarDemo);
  $('#demo').addEventListener('click', (e) => { if (e.target.id === 'demo') cerrarDemo(); });
  document.addEventListener('keydown', teclado);

  pintarWhatsApp();
  traerPlanes();

  // La sesión se lee una sola vez, aquí (el recorrido siempre parte sin sesión)
  const enRecorrido = PARAMS.get('recorrido') === '1';
  if (!enRecorrido) {
    const guardada = leerSesion();
    if (guardada && guardada.nombre) { usuario = guardada; pintarBarraUsuario(); }
    window.MEDICION?.identidad(usuario);
  }
  // Al recargar, la persona sigue en la pantalla donde estaba (si se puede abrir sola)
  const previo = history.state && history.state.saberes ? history.state : null;
  pasoNavegador = previo ? previo.n : 0;
  pantallaActual = { id: 'bienvenida', args: {} };
  anotarNavegador('bienvenida', {}, false);
  irA('bienvenida');
  // /?pago=…: vuelve de la página de pago de Transbank
  const pago = PARAMS.get('pago');
  if (pago) {
    const url = new URL(location.href);
    url.searchParams.delete('pago');
    history.replaceState(history.state, '', url.toString());
    return volverDelPago(pago);
  }
  // /?guia=<id> (el link que llega por WhatsApp) abre esa guía directo. Con sesión, «atrás» sigue de largo a donde estaba (su hogar) sin pasar por la portada
  const idHistoria = PARAMS.get('historia');   // /?historia=<id> abre esa historia
  if (idHistoria) return abrir('historias', { id: idHistoria }, { desdeVolver: !!usuario });
  const idGuia = PARAMS.get('guia');
  if (idGuia) {
    traerGuias().then(guias => {
      const guia = guias.find(x => x.id === idGuia);
      // Un enlace viejo o mal copiado: se explica y se muestran las demás guías (antes caía en la portada sin decir nada)
      guia ? abrir('guia-joven', { guia }, { desdeVolver: !!usuario }) : abrir('jovenes', { aviso: 'Esa guía ya no está. Le muestro las otras guías.' }, { desdeVolver: !!usuario });
    });
    return;
  }
  // /?hogar=1 (viene de /hogar sin sesión): se entra y se sigue a la casa
  if (PARAMS.get('hogar') === '1') {
    const url = new URL(location.href);
    url.searchParams.delete('hogar');
    history.replaceState(history.state, '', url.toString());
    return abrir('hogar');
  }
  // /?codigo=LAREINA: invitación de una municipalidad, centro o club
  leerInvitacionDelLink();
  // /?empezar=1 (botón final del recorrido): Entrar con WhatsApp
  if (PARAMS.get('empezar') === '1') {
    const url = new URL(location.href);
    url.searchParams.delete('empezar');
    history.replaceState(history.state, '', url.toString());
    ejecutar(flujoBienvenida);
    return quieroEmpezar();
  }
  const alRecargar = previo && PANTALLAS[previo.saberes]?.recarga ? previo.saberes : null;
  if (alRecargar && alRecargar !== 'bienvenida') return abrir(alRecargar, alRecargar === 'entrar' ? { despues: previo.args?.despues } : {}, { desdeVolver: true });
  if (usuario && !enRecorrido && !previo) return abrir('inicio', {}, { desdeVolver: true });
  return ejecutar(flujoBienvenida);
}

init();
