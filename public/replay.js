/* =========================================================
   SABERES · Recorrido automático («Ver cómo funciona»)
   Muestra solo, en poco más de un minuto, el camino completo de la demo:
   Rosa se registra, enseña hablando, se arma su guía, Tomás
   aprende con ella y a Rosa le llega el «gracias».
   Cada paso tiene una «escena»: un foco ilumina lo importante y un dedo
   toca, escribe y marca como lo haría una persona.
   Se abre con el botón de la portada o con /?recorrido=1 (para el QR).
   Siempre corre en modo simulado: no toca el backend ni manda WhatsApp.
   Necesita app.js (usa irDemo, modoMock, usuario, $ y el).
   ========================================================= */
'use strict';

const FIN_ESCENA = Symbol('fin-escena');
const SIN_MOVIMIENTO = matchMedia('(prefers-reduced-motion: reduce)').matches;
// Celular, celular de lado o tablet vertical: la tarjeta va abajo (o arriba) a todo el ancho, no en una esquina
const enCelular = () => innerWidth <= 700 || innerHeight <= 560 || (innerWidth <= 1100 && innerHeight > innerWidth);

const PASOS_RECORRIDO = [
  { id: 'bienvenida', segundos: 6, sinSesion: true, titulo: 'Esto es SABERES', texto: 'Las personas mayores enseñan lo que saben, solo hablando.',
    escena: async (c) => {
      await c.foco('.lp-h1');
      await c.espera(2400);
      await c.foco('#bienvenida .lp-botones');
      await c.tocar('#bienvenida [data-accion="registro"]');
    } },
  { id: 'registro', segundos: 9, sinSesion: true, titulo: 'Rosa se registra hablando', texto: 'SABERES le hace preguntas en voz alta y ella responde. No tiene que escribir nada.',
    escena: async (c) => {
      for (const respuesta of ['Rosa Muñoz', 'Puente Alto']) await c.responder(respuesta);
    } },
  { id: 'perfil', segundos: 7, antes: () => { estadoRegistro = { paso: 0, respuestas: {} }; },   // el perfil completo de Rosa
    titulo: 'Su perfil queda listo', texto: 'Con lo que contó, SABERES arma su perfil: quién es y qué sabe enseñar.',
    escena: async (c) => {
      await c.foco(enCelular() ? '#perfil [data-dato="nombre"]' : '#perfil .perfil-card');   // la tarjeta entera no cabe en el celular
      await c.espera(1600);
      for (const d of ['oficio', 'sueno', 'ensenar']) { await c.foco(`#perfil .dato-perfil[data-dato="${d}"]`); await c.espera(1200); }
    } },
  { id: 'ensenar', segundos: 9, titulo: 'Rosa cuenta su receta', texto: 'Toca el micrófono y explica su pan amasado, como se lo contaría a un nieto.',
    escena: async (c) => {
      await c.foco('#ensenar .grabadora-cabeza');
      await c.tocar('#e1-mic');
      c.grabar();
      await c.foco('#ensenar .grabadora');
      await c.dictar('#transcripcion', RELATO_DEMO.split('. ').slice(0, 4).join('. ') + '.', 95);
      await c.foco('#btn-terminar');
      await c.tocar('#btn-terminar');
    } },
  { id: 'ordenando', segundos: 5, soloPantalla: true, titulo: 'SABERES ordena lo que dijo', texto: 'No inventa: cada paso de la guía sale de las palabras de Rosa.',
    escena: async (c) => {
      pintarTareas(0);
      await c.foco('#e2-tareas');
      for (let i = 1; i <= 4; i++) { await c.espera(850); pintarTareas(i); }
    } },
  { id: 'guia-creada', segundos: 9.5, titulo: 'En segundos, una guía con su nombre', texto: 'Materiales, pasos y consejos, listos para que otros aprendan.',
    escena: async (c) => {
      // En el celular la cabecera entera (con el dibujo) no cabe: basta el título y la autora
      await c.foco(enCelular() ? '#guia-creada .e3-cabecera > div:last-child' : '#guia-creada .e3-cabecera');
      await c.espera(1500);
      await c.foco('#e3-mats');
      await c.espera(1300);
      await c.foco(enCelular() ? '#e3-pasos li' : '#e3-pasos');   // en el celular la lista entera no cabe
      await c.espera(1500);
      await c.foco('#guia-creada .barra-acciones .btn-p');
    } },
  { id: 'jovenes', segundos: 7, comoTomas: true, titulo: 'Tomás busca qué aprender', texto: 'Cualquier persona puede explorar las guías de quienes ya lo vivieron.',
    escena: async (c) => {
      await c.foco('#j-buscar');
      await c.tocar('#buscador');
      await c.escribir('#buscador', 'pan amasado', { alEscribir: true });
      await c.espera(500);
      await c.foco('#lista-jovenes .gcard');
      await c.tocar('#lista-jovenes .gcard');
    } },
  { id: 'guia-joven', segundos: 8, comoTomas: true, titulo: 'Tomás aprende paso a paso', texto: 'Sigue la guía de Rosa, y SABERES se la puede leer en voz alta.',
    escena: async (c) => {
      // En el celular la ficha de Rosa queda muy abajo: ahí se va directo a los pasos
      if (innerWidth > 700) { await c.foco('#j2-autor'); await c.espera(1400); }
      for (let i = 1; i <= 3; i++) {
        const sel = `#j2-pasos li:nth-child(${i}) .steprow`;
        await c.foco(sel);
        await c.tocar(sel, { hacerClic: true });
        await c.espera(500);
      }
    } },
  { id: 'gracias-joven', segundos: 7, comoTomas: true, titulo: 'Tomás le da las gracias', texto: 'Al terminar, toca un botón para agradecerle a Rosa.',
    escena: async (c) => {
      await c.foco('#j3-rapidos');
      await c.tocar('#j3-rapidos .chip', { hacerClic: true });
      const nombre = $('#nombre-joven');
      if (nombre && !nombre.readOnly) { await c.foco('#nombre-joven'); await c.escribir('#nombre-joven', 'Tomás', { alEscribir: true }); }
      await c.foco('#j3-enviar');
      await c.tocar('#j3-enviar');    // solo se ve el toque: no se emite un certificado de verdad
    } },
  { id: 'mis-guias', segundos: 8, abajo: true, titulo: 'A Rosa le llega el «gracias»', texto: 'Por WhatsApp: «Tomás aprendió su pan amasado gracias a usted».',
    escena: async (c) => {
      await c.foco('#mis-guias .pill-oro');
      await c.espera(1800);
      await c.foco(enCelular() ? '#mg-celular .notificacion' : '#mg-celular');   // en el celular, solo el mensaje
    } }
];

const recorrido = { activo: false, paso: 0, pausado: false, reloj: null, inicio: 0, restante: 0, total: 0, tarjeta: null, escena: 0 };

/* ---------- Foco (ilumina lo importante) y dedo (muestra qué se toca) ---------- */
const foco = { el: null, caja: null, objetivo: null, cuadro: 0, mueve: 0 };

function capasFoco() {
  if (foco.caja) return;
  foco.caja = el('<div class="rec-foco" aria-hidden="true" hidden></div>');
  foco.dedo = el('<div class="rec-dedo" aria-hidden="true" hidden></div>');
  document.body.append(foco.caja, foco.dedo);
}

function seguirFoco() {
  cancelAnimationFrame(foco.cuadro);
  const t = foco.objetivo;
  if (!t || !t.isConnected || !t.getClientRects().length) { foco.caja.hidden = true; return; }
  const r = t.getBoundingClientRect();
  const m = 10;
  // Sin salirse por los lados: en el celular hay cosas que ocupan todo el ancho
  const izq = Math.max(4, r.left - m), der = Math.min(innerWidth - 4, r.right + m);
  foco.caja.hidden = false;
  Object.assign(foco.caja.style, { top: (r.top - m) + 'px', left: izq + 'px', width: (der - izq) + 'px', height: (r.height + 2 * m) + 'px' });
  foco.cuadro = requestAnimationFrame(seguirFoco);
}

function quitarFoco() {
  cancelAnimationFrame(foco.cuadro);
  foco.objetivo = null;
  if (foco.caja) foco.caja.hidden = true;
  if (foco.dedo) foco.dedo.hidden = true;
}

// Zona de la pantalla que no tapan la barra de arriba ni la tarjeta del recorrido
function zonaLibre(r) {
  let arriba = 0;
  document.querySelectorAll('.topbar').forEach(b => { const r = b.getBoundingClientRect(); if (r.height && r.bottom > arriba) arriba = r.bottom; });
  let abajo = innerHeight;
  const t = recorrido.tarjeta && recorrido.tarjeta.getBoundingClientRect();
  // La tarjeta solo cuenta si está en la misma franja que lo iluminado (en el computador va en una esquina)
  if (t && t.height && r.right > t.left && r.left < t.right) {
    if (t.top > innerHeight / 2) abajo = t.top;
    else arriba = Math.max(arriba, t.bottom);
  }
  document.querySelectorAll('.barra-acciones, .barra-voz, .lectura').forEach(b => {
    const r = b.getBoundingClientRect();
    if (r.height && r.top < abajo && r.top > innerHeight / 2 && !b.contains(foco.objetivo)) abajo = r.top;
  });
  return { arriba: arriba + 12, abajo: abajo - 12 };
}

function seVe(e) { return e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'; }

// Baja o sube la página lo justo para que se vea lo iluminado
function acercar(e) {
  const r = e.getBoundingClientRect();
  const { arriba, abajo } = zonaLibre(r);
  if (r.top >= arriba && r.bottom <= abajo) return 0;
  const alto = abajo - arriba;
  const delta = r.height > alto ? r.top - arriba : (r.top + r.height / 2) - (arriba + alto / 2);
  window.scrollBy({ top: delta, behavior: SIN_MOVIMIENTO ? 'auto' : 'smooth' });
  return delta;
}

// Espera a que la página deje de moverse (así el dedo toca donde corresponde)
async function esperarQuieto(espera) {
  let antes = -1, quieto = 0;
  for (let i = 0; i < 30 && quieto < 3; i++) {
    await espera(50);
    quieto = scrollY === antes ? quieto + 1 : 0;
    antes = scrollY;
  }
}

// En el computador la tarjeta va arriba a la derecha; si tapa lo iluminado, se corre abajo a la izquierda
// En el celular va abajo; si lo iluminado está pegado abajo (ej. «Publicar mi guía»), sube arriba
function apartarTarjeta(e) {
  const t = recorrido.tarjeta;
  if (!t) return;
  const a = e.getBoundingClientRect(), b = t.getBoundingClientRect();
  const tapa = (r) => Math.max(0, Math.min(a.right, r.right) - Math.max(a.left, r.left)) * Math.max(0, Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top));
  if (enCelular()) {
    const abajo = { top: innerHeight - 10 - b.height, bottom: innerHeight - 10, left: 0, right: innerWidth };
    const arriba = { top: 10, bottom: 10 + b.height, left: 0, right: innerWidth };
    t.classList.toggle('arriba-movil', tapa(arriba) < tapa(abajo));
    return;
  }
  if (PASOS_RECORRIDO[recorrido.paso]?.abajo) return;
  const arriba = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--alto-barra')) || 150;
  const lugares = {
    arriba: { top: arriba + 16, bottom: arriba + 16 + b.height, left: innerWidth - 20 - b.width, right: innerWidth - 20 },
    abajo: { top: innerHeight - 20 - b.height, bottom: innerHeight - 20, left: 20, right: 20 + b.width }
  };
  t.classList.toggle('abajo', tapa(lugares.abajo) < tapa(lugares.arriba));
}

/* ---------- La escena de cada paso ---------- */
function crearEscena(token) {
  const vivo = () => recorrido.activo && recorrido.escena === token;
  const seguir = () => { if (!vivo()) throw FIN_ESCENA; };
  // Espera que respeta la pausa: si la persona pausa, la escena también se queda quieta
  const espera = async (ms) => {
    let pasado = 0;
    while (pasado < ms) {
      await new Promise(r => setTimeout(r, 50));
      seguir();
      if (!recorrido.pausado) pasado += 50;
    }
  };
  const buscar = (sel) => (typeof sel === 'string' ? [...document.querySelectorAll(sel)].find(seVe) : sel);

  const c = {
    espera,
    async foco(sel) {
      seguir();
      const e = buscar(sel);
      if (!e) return;
      capasFoco();
      foco.dedo.hidden = true;   // el dedo vuelve a aparecer cuando haya algo que tocar
      recorrido.tarjeta.classList.remove('arriba-movil');
      foco.objetivo = e;
      foco.caja.classList.remove('rec-foco-llega');
      void foco.caja.offsetWidth;
      foco.caja.classList.add('rec-foco-llega');
      seguirFoco();
      // Lo que está pegado abajo (la barra de «Publicar») no se mueve al bajar: la tarjeta se aparta altiro
      if (e.closest('.barra-acciones, .barra-voz')) { apartarTarjeta(e); window.scrollTo({ top: document.documentElement.scrollHeight, behavior: SIN_MOVIMIENTO ? 'auto' : 'smooth' }); }
      else {
        // En el computador la tarjeta elige su esquina antes de bajar; en el celular, después (va abajo salvo que tape)
        if (!enCelular()) apartarTarjeta(e);
        if (acercar(e)) await esperarQuieto(espera);
        await espera(150);
        if (enCelular()) apartarTarjeta(e);
      }
    },
    // El dedo va hasta el elemento y lo toca; con hacerClic, además lo presiona de verdad
    async tocar(sel, { hacerClic = false } = {}) {
      seguir();
      const e = buscar(sel);
      if (!e) return;
      capasFoco();
      const r = e.getBoundingClientRect();
      const d = foco.dedo;
      if (d.hidden) {
        Object.assign(d.style, { left: (r.left + r.width / 2 + 70) + 'px', top: (r.top + r.height / 2 + 90) + 'px' });
        d.hidden = false;
        void d.offsetWidth;
      }
      Object.assign(d.style, { left: (r.left + r.width / 2) + 'px', top: (r.top + r.height / 2) + 'px' });
      await espera(SIN_MOVIMIENTO ? 100 : 650);
      d.classList.remove('toca');
      void d.offsetWidth;
      d.classList.add('toca');
      e.classList.add('rec-tocado');
      setTimeout(() => e.classList.remove('rec-tocado'), 350);
      await espera(250);
      if (hacerClic) e.click();
      await espera(250);
    },
    // Escribe letra por letra, como si alguien tecleara
    async escribir(sel, texto, { alEscribir = false, ms = 70 } = {}) {
      const e = buscar(sel);
      if (!e) return;
      e.value = '';
      for (const letra of texto) {
        await espera(ms);
        e.value += letra;
        if (alEscribir) e.dispatchEvent(new Event('input', { bubbles: true }));
      }
    },
    // Va apareciendo de a palabras, como lo que se escucha por el micrófono
    async dictar(sel, texto, ms = 160) {
      const e = buscar(sel);
      if (!e) return;
      e.value = '';
      for (const palabra of texto.split(' ')) {
        await espera(ms);
        e.value = (e.value + ' ' + palabra).trim();
        e.scrollTop = e.scrollHeight;
      }
    },
    // Registro: SABERES pregunta, Rosa toca el micrófono, habla y se envía la respuesta
    async responder(respuesta) {
      await c.foco('#registro .bubble');
      await espera(900);
      const z = zonaActiva();
      if (!z) return;
      const mic = z.querySelector('[data-mic]');
      const campo = z.querySelector('[data-campo]');
      await c.tocar(mic);
      micEstado(mic, 'listening', 'Le escucho…');
      z.querySelector('[data-escribir-etiqueta]').textContent = 'Lo que diga aparece aquí:';
      await c.foco(z);
      await c.dictar(campo, respuesta, 230);
      micEstado(mic, 'done', 'Listo');
      await espera(450);
      seguir();
      z.querySelector('[data-escribir] button[type="submit"]').click();
      await espera(350);
    },
    // Solo el aspecto de «grabando» (el micrófono de verdad no se enciende)
    grabar() {
      micEstado($('#e1-mic'), 'rec');
      $('#e1-punto').hidden = false;
      $('#e1-estado').textContent = 'Grabando';
      $('#e1-onda').classList.add('live');
      $('#btn-pausa').innerHTML = `${icono('pause', 26)}<span>Pausar</span>`;
      $('#btn-terminar').disabled = false;
      let s = 0;
      const reloj = setInterval(() => {
        if (!vivo()) return clearInterval(reloj);
        if (recorrido.pausado) return;
        s++;
        $('#e1-tiempo').textContent = '00:' + (s < 10 ? '0' : '') + s;
      }, 1000);
    }
  };
  return c;
}

async function correrEscena(p, token) {
  if (!p.escena) return;
  try { await p.escena(crearEscena(token)); } catch (e) { if (e !== FIN_ESCENA) console.warn('[recorrido]', e); }
}

/* ---------- Tarjeta y avance ---------- */
function tarjetaRecorrido() {
  if (recorrido.tarjeta) return recorrido.tarjeta;
  const t = el(`
    <section class="recorrido" role="region" aria-label="Recorrido: cómo funciona SABERES">
      <div class="recorrido-cabeza">
        <span class="recorrido-cuenta" id="rec-cuenta"></span>
        <button type="button" class="recorrido-x" id="rec-salir" aria-label="Salir del recorrido">Salir</button>
      </div>
      <div class="recorrido-barra" aria-hidden="true"><i id="rec-avance"></i></div>
      <div aria-live="polite" class="recorrido-textos" id="rec-textos">
        <p class="recorrido-titulo" id="rec-titulo"></p>
        <p class="recorrido-texto" id="rec-texto"></p>
      </div>
      <div class="recorrido-botones" id="rec-botones"></div>
    </section>`);
  $('#app').append(t);
  // Deja espacio al final de la página para que lo de abajo pueda subir por encima de la tarjeta
  new ResizeObserver(() => document.documentElement.style.setProperty('--alto-recorrido', (t.offsetHeight + 30) + 'px')).observe(t);
  t.querySelector('#rec-salir').addEventListener('click', salirRecorrido);
  recorrido.tarjeta = t;
  return t;
}

function programarSiguiente(ms) {
  clearTimeout(recorrido.reloj);
  recorrido.inicio = Date.now();
  recorrido.restante = ms;
  const barra = $('#rec-avance');
  barra.style.transition = 'none';
  barra.style.width = (100 * (1 - ms / recorrido.total)) + '%';
  requestAnimationFrame(() => requestAnimationFrame(() => {
    barra.style.transition = `width ${ms}ms linear`;
    barra.style.width = '100%';
  }));
  recorrido.reloj = setTimeout(() => mostrarPaso(recorrido.paso + 1), ms);
}

function botonesPaso() {
  $('#rec-botones').innerHTML = '';
  $('#rec-botones').append(
    el(`<button type="button" class="btn btn-s btn-sm" id="rec-pausa">${recorrido.pausado ? 'Seguir' : 'Pausar'}</button>`),
    el(`<button type="button" class="btn btn-p btn-sm" id="rec-siguiente">Siguiente</button>`)
  );
  $('#rec-pausa').addEventListener('click', () => (recorrido.pausado ? seguirRecorrido() : pausarRecorrido()));
  $('#rec-siguiente').addEventListener('click', () => mostrarPaso(recorrido.paso + 1));
}

// Abre la pantalla del paso. «Ordenando» se muestra sin su flujo: si no, saltaría sola a la guía.
async function abrirPaso(p) {
  // Tomás no tiene la sesión de Rosa, y Rosa aún no la tiene antes de registrarse
  if ((p.comoTomas || p.sinSesion) && usuario) cerrarSesion();
  if (p.antes) p.antes();
  if (p.soloPantalla) {
    if (!usuario) { usuario = window.MOCK.usuarioDemo(); pintarBarraUsuario(); }
    await ejecutar(async () => irAPantalla(p.id));
  } else {
    await irDemo(p.id);
  }
}

async function mostrarPaso(i) {
  if (!recorrido.activo) return;
  if (i >= PASOS_RECORRIDO.length) return finRecorrido();
  recorrido.paso = i;
  const token = ++recorrido.escena;
  const p = PASOS_RECORRIDO[i];
  quitarFoco();
  clearTimeout(recorrido.reloj);
  const t = tarjetaRecorrido();
  t.classList.remove('fin', 'arriba-movil');
  t.classList.toggle('abajo', !!p.abajo);   // deja ver el celular con el WhatsApp
  $('#rec-cuenta').textContent = `Paso ${i + 1} de ${PASOS_RECORRIDO.length}`;
  $('#rec-titulo').textContent = p.titulo;
  $('#rec-texto').textContent = p.texto;
  const textos = $('#rec-textos');
  textos.classList.remove('rec-entra');
  void textos.offsetWidth;
  textos.classList.add('rec-entra');
  botonesPaso();
  await abrirPaso(p);
  if (token !== recorrido.escena) return;   // tocaron «Siguiente» otra vez mientras abría
  window.scrollTo({ top: 0 });
  recorrido.total = p.segundos * 1000;
  if (!recorrido.pausado) programarSiguiente(recorrido.total);
  else { recorrido.restante = recorrido.total; $('#rec-avance').style.transition = 'none'; $('#rec-avance').style.width = '0%'; }
  // Espera a que la pantalla nueva termine de pintarse antes de iluminar
  await new Promise(r => setTimeout(r, 350));
  correrEscena(p, token);
}

function pausarRecorrido() {
  if (!recorrido.activo || recorrido.pausado) return;
  recorrido.pausado = true;
  clearTimeout(recorrido.reloj);
  recorrido.restante = Math.max(800, recorrido.restante - (Date.now() - recorrido.inicio));
  const barra = $('#rec-avance');
  barra.style.width = getComputedStyle(barra).width;
  barra.style.transition = 'none';
  const b = $('#rec-pausa');
  if (b) b.textContent = 'Seguir';
}

function seguirRecorrido() {
  if (!recorrido.activo || !recorrido.pausado) return;
  recorrido.pausado = false;
  const b = $('#rec-pausa');
  if (b) b.textContent = 'Pausar';
  programarSiguiente(recorrido.restante);
}

function finRecorrido() {
  clearTimeout(recorrido.reloj);
  recorrido.escena++;
  quitarFoco();
  const t = tarjetaRecorrido();
  t.classList.remove('arriba-movil');
  t.classList.add('fin', 'abajo');
  $('#rec-cuenta').textContent = 'Fin del recorrido';
  $('#rec-avance').style.width = '100%';
  $('#rec-titulo').textContent = 'Ahora pruébelo usted';
  $('#rec-texto').textContent = 'Puede enseñar lo que sabe o aprender de quien ya lo vivió.';
  $('#rec-botones').innerHTML = '';
  $('#rec-botones').append(
    el('<button type="button" class="btn btn-s btn-sm" id="rec-otra">Ver de nuevo</button>'),
    el('<button type="button" class="btn btn-p btn-sm" id="rec-probar">Quiero empezar</button>')
  );
  $('#rec-otra').addEventListener('click', () => { recorrido.pausado = false; mostrarPaso(0); });
  $('#rec-probar').addEventListener('click', () => salirRecorrido({ empezar: true }));
  $('#rec-probar').focus();
}

// Salir deja la página limpia, como si recién se abriera (sin la cuenta de demo)
// empezar: abre «Antes de empezar» en la portada limpia (el botón final del recorrido)
function salirRecorrido({ empezar = false } = {}) {
  recorrido.activo = false;
  clearTimeout(recorrido.reloj);
  quitarFoco();
  location.href = location.pathname + (empezar ? '?empezar=1' : '');
}

function empezarRecorrido() {
  modoMock = true;            // nunca toca el backend real ni manda WhatsApp de verdad
  window.MOCK.sinDemora();    // sin la espera de red simulada: cada paso cambia al instante
  recorrido.activo = true;
  recorrido.pausado = false;
  document.body.classList.add('en-recorrido');
  tarjetaRecorrido();
  mostrarPaso(0);
}

// Si la persona toca la página durante el recorrido, se pausa para que pueda mirar con calma
document.addEventListener('pointerdown', (e) => {
  if (recorrido.activo && !recorrido.pausado && recorrido.tarjeta && !recorrido.tarjeta.contains(e.target)) pausarRecorrido();
}, true);

document.querySelectorAll('[data-recorrido]').forEach(b => b.addEventListener('click', () => {
  const url = new URL(location.href);
  url.search = '?recorrido=1';
  location.href = url.toString();
}));

if (new URLSearchParams(location.search).get('recorrido') === '1') {
  const intro = document.getElementById('intro');
  if (intro) intro.remove();
  document.documentElement.classList.remove('con-intro');
  setTimeout(empezarRecorrido, 300);
}
