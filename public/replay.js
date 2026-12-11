/* =========================================================
   SABERES · Recorrido automático («Ver cómo funciona»)
   Muestra solo, en un minuto, el camino completo de la demo:
   Rosa se registra, enseña hablando, se arma su guía, Tomás
   aprende con ella y a Rosa le llega el «gracias».
   Se abre con el botón de la portada o con /?recorrido=1 (para el QR).
   Siempre corre en modo simulado: no toca el backend ni manda WhatsApp.
   Necesita app.js (usa irDemo, modoMock, $ y el).
   ========================================================= */
'use strict';

const PASOS_RECORRIDO = [
  { id: 'bienvenida', titulo: 'Esto es SABERES', texto: 'Las personas mayores enseñan lo que saben, solo hablando.' },
  { id: 'registro', titulo: 'Rosa se registra hablando', texto: 'SABERES le hace preguntas en voz alta y ella responde. No tiene que escribir nada.' },
  { id: 'perfil', titulo: 'Su perfil queda listo', texto: 'Con lo que contó, SABERES arma su perfil: quién es y qué sabe enseñar.' },
  { id: 'ensenar', titulo: 'Rosa cuenta su receta', texto: 'Toca el micrófono y explica su pan amasado, como se lo contaría a un nieto.' },
  { id: 'ordenando', titulo: 'SABERES ordena lo que dijo', texto: 'No inventa: cada paso de la guía sale de las palabras de Rosa.' },
  { id: 'guia-creada', titulo: 'En segundos, una guía con su nombre', texto: 'Materiales, pasos y consejos, listos para que otros aprendan.' },
  { id: 'jovenes', titulo: 'Tomás busca qué aprender', texto: 'Cualquier persona puede explorar las guías de quienes ya lo vivieron.' },
  { id: 'guia-joven', titulo: 'Tomás aprende paso a paso', texto: 'Sigue la guía de Rosa, y SABERES se la puede leer en voz alta.' },
  { id: 'gracias-joven', titulo: 'Tomás le da las gracias', texto: 'Al terminar, toca un botón para agradecerle a Rosa.' },
  { id: 'mis-guias', titulo: 'A Rosa le llega el «gracias»', texto: 'Por WhatsApp: «Tomás aprendió su pan amasado gracias a usted».', abajo: true }
];
const SEGUNDOS_POR_PASO = 6.5;

const recorrido = { activo: false, paso: 0, pausado: false, reloj: null, inicio: 0, restante: 0, tarjeta: null };

function tarjetaRecorrido() {
  if (recorrido.tarjeta) return recorrido.tarjeta;
  const t = el(`
    <section class="recorrido" role="region" aria-label="Recorrido: cómo funciona SABERES">
      <div class="recorrido-cabeza">
        <span class="recorrido-cuenta" id="rec-cuenta"></span>
        <button type="button" class="recorrido-x" id="rec-salir" aria-label="Salir del recorrido">Salir</button>
      </div>
      <div class="recorrido-barra" aria-hidden="true"><i id="rec-avance"></i></div>
      <div aria-live="polite">
        <p class="recorrido-titulo" id="rec-titulo"></p>
        <p class="recorrido-texto" id="rec-texto"></p>
      </div>
      <div class="recorrido-botones" id="rec-botones">
        <button type="button" class="btn btn-s btn-sm" id="rec-pausa">Pausar</button>
        <button type="button" class="btn btn-p btn-sm" id="rec-siguiente">Siguiente</button>
      </div>
    </section>`);
  $('#app').append(t);
  t.querySelector('#rec-salir').addEventListener('click', salirRecorrido);
  t.querySelector('#rec-pausa').addEventListener('click', () => (recorrido.pausado ? seguirRecorrido() : pausarRecorrido()));
  t.querySelector('#rec-siguiente').addEventListener('click', () => mostrarPaso(recorrido.paso + 1));
  recorrido.tarjeta = t;
  return t;
}

function programarSiguiente(ms) {
  clearTimeout(recorrido.reloj);
  recorrido.inicio = Date.now();
  recorrido.restante = ms;
  const barra = $('#rec-avance');
  barra.style.transition = 'none';
  barra.style.width = (100 * (1 - ms / (SEGUNDOS_POR_PASO * 1000))) + '%';
  requestAnimationFrame(() => requestAnimationFrame(() => {
    barra.style.transition = `width ${ms}ms linear`;
    barra.style.width = '100%';
  }));
  recorrido.reloj = setTimeout(() => mostrarPaso(recorrido.paso + 1), ms);
}

async function mostrarPaso(i) {
  if (!recorrido.activo) return;
  if (i >= PASOS_RECORRIDO.length) return finRecorrido();
  recorrido.paso = i;
  const p = PASOS_RECORRIDO[i];
  tarjetaRecorrido().classList.remove('fin');
  recorrido.tarjeta.classList.toggle('abajo', !!p.abajo);   // deja ver el celular con el WhatsApp
  $('#rec-cuenta').textContent = `Paso ${i + 1} de ${PASOS_RECORRIDO.length}`;
  $('#rec-titulo').textContent = p.titulo;
  $('#rec-texto').textContent = p.texto;
  $('#rec-botones').innerHTML = '';
  $('#rec-botones').append(
    el(`<button type="button" class="btn btn-s btn-sm" id="rec-pausa">${recorrido.pausado ? 'Seguir' : 'Pausar'}</button>`),
    el(`<button type="button" class="btn btn-p btn-sm" id="rec-siguiente">Siguiente</button>`)
  );
  $('#rec-pausa').addEventListener('click', () => (recorrido.pausado ? seguirRecorrido() : pausarRecorrido()));
  $('#rec-siguiente').addEventListener('click', () => mostrarPaso(recorrido.paso + 1));
  await irDemo(p.id);
  // En el celular, el WhatsApp de Rosa queda más abajo: se baja hasta verlo
  const celular = p.abajo && document.getElementById('mg-celular-titulo');
  if (celular && innerWidth <= 700) setTimeout(() => celular.scrollIntoView({ behavior: 'smooth', block: 'start' }), 600);
  else window.scrollTo({ top: 0 });
  if (!recorrido.pausado) programarSiguiente(SEGUNDOS_POR_PASO * 1000);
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
  const t = tarjetaRecorrido();
  t.classList.add('fin', 'abajo');
  $('#rec-cuenta').textContent = 'Fin del recorrido';
  $('#rec-avance').style.width = '100%';
  $('#rec-titulo').textContent = 'Ahora pruébelo usted';
  $('#rec-texto').textContent = 'Puede enseñar lo que sabe o aprender de quien ya lo vivió.';
  $('#rec-botones').innerHTML = '';
  $('#rec-botones').append(
    el('<button type="button" class="btn btn-s btn-sm" id="rec-otra">Ver de nuevo</button>'),
    el('<button type="button" class="btn btn-p btn-sm" id="rec-probar">Probar SABERES</button>')
  );
  $('#rec-otra').addEventListener('click', () => { recorrido.pausado = false; mostrarPaso(0); });
  $('#rec-probar').addEventListener('click', salirRecorrido);
  $('#rec-probar').focus();
}

// Salir deja la página limpia, como si recién se abriera (sin la cuenta de demo)
function salirRecorrido() {
  recorrido.activo = false;
  clearTimeout(recorrido.reloj);
  location.href = location.pathname;
}

function empezarRecorrido() {
  modoMock = true;            // nunca toca el backend real ni manda WhatsApp de verdad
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
