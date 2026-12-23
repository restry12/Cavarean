/* =========================================================
   SABERES · Recorrido automático («Ver cómo funciona»)
   Muestra solo, en poco más de un minuto, el camino real de la app:
   Rosa crea su cuenta con WhatsApp, enseña hablando, publica su guía,
   Tomás (con su cuenta) aprende con ella y a Rosa le llega el «gracias».
   Usa las mismas pantallas que una persona ve hoy. La tarjeta del recorrido
   es una franja fija abajo: nunca cambia de lugar.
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

// quien: con qué cuenta se ve la pantalla ('nadie' antes de crear la cuenta, 'rosa' o 'tomas')
const PASOS_RECORRIDO = [
  { id: 'bienvenida', segundos: 8, quien: 'nadie', titulo: 'Esto es SABERES', texto: 'Las personas mayores enseñan lo que saben, solo hablando. Y cualquiera aprende de ellas.',
    escena: async (c) => {
      await c.foco('.lp-h1');
      await c.espera(2200);
      await c.foco('#bienvenida .lp-botones');
      await c.tocar('#bienvenida .lp-botones [data-accion="registro"]', { hacerClic: true });
      await c.espera(300);
      c.dialogoEnVista();
      await c.foco('#antes');
      await c.espera(1400);
      await c.tocar('#antes-si');
    } },
  { id: 'entrar', segundos: 8, quien: 'nadie', abrir: () => abrir('entrar', { crear: true }),
    titulo: 'Rosa crea su cuenta con WhatsApp', texto: 'Toca el botón verde: WhatsApp se abre con el mensaje ya escrito y ella solo toca Enviar.',
    escena: async (c) => {
      await c.esperarQue(() => $('#wsp-abrir')?.getAttribute('href'));
      await c.foco('#entrar .cuenta-lista');
      await c.espera(1400);
      await c.foco('#wsp-abrir');
      await c.tocar('#wsp-abrir', { hacerClic: true });   // en el modo simulado no abre WhatsApp: queda esperando el mensaje
      // «Simular que envié el mensaje» es solo para probar la demo a mano: en el recorrido no se muestra
      [...document.querySelectorAll('#entrar button')].filter(b => b.textContent.includes('Simular')).forEach(b => { b.hidden = true; });
      await c.foco('#wsp-dice');
    } },
  { id: 'inicio', segundos: 6, quien: 'rosa', titulo: 'Listo: Rosa ya tiene su cuenta', texto: 'Su inicio le muestra todo a un toque: aprender, enseñar, sus guías y sus gracias.',
    escena: async (c) => {
      apagarGracias();
      await c.foco('#inicio-saludo');
      await c.espera(1400);
      apagarGracias();
      await c.foco('#inicio .grande[data-ir="ensenar"]');
      await c.tocar('#inicio .grande[data-ir="ensenar"]');
    } },
  { id: 'ensenar', segundos: 9, quien: 'rosa', titulo: 'Rosa cuenta su receta', texto: 'Toca el micrófono y explica su pan amasado, como se lo contaría a un nieto.',
    escena: async (c) => {
      await c.foco('#ensenar .grabadora-cabeza');
      await c.tocar('#e1-mic');
      c.grabar();
      await c.foco('#ensenar .grabadora');
      await c.dictar('#transcripcion', RELATO_DEMO.split('. ').slice(0, 4).join('. ') + '.', 95);
      await c.foco('#btn-terminar');
      await c.tocar('#btn-terminar');
    } },
  { id: 'ordenando', segundos: 5, quien: 'rosa', soloPantalla: true, titulo: 'SABERES ordena lo que dijo', texto: 'No inventa: cada paso de la guía sale de las palabras de Rosa.',
    escena: async (c) => {
      pintarTareas(0);
      await c.foco('#e2-tareas');
      for (let i = 1; i <= 4; i++) { await c.espera(800); pintarTareas(i); }
    } },
  { id: 'guia-creada', segundos: 8, quien: 'rosa', titulo: 'En segundos, una guía con su nombre', texto: 'Materiales, pasos y consejos. Ella la revisa y la publica.',
    escena: async (c) => {
      await c.foco('#guia-creada .e3-cabecera');
      await c.espera(1300);
      await c.foco('#e3-mats');
      await c.espera(1100);
      await c.foco(enCelular() ? '#e3-pasos li' : '#e3-pasos');   // en el celular la lista entera no cabe
      await c.espera(1200);
      await c.foco('#guia-creada .barra-acciones .btn-p');
      await c.tocar('#guia-creada .barra-acciones .btn-p');
    } },
  { id: 'publicada', segundos: 5, quien: 'rosa', titulo: 'Publicada', texto: 'La guía de Rosa ya está en SABERES para que otros aprendan de ella.',
    escena: async (c) => {
      await c.foco('#publicada .logro-texto');
      await c.espera(1600);
      await c.foco('#e4-tarjeta');
    } },
  { id: 'jovenes', segundos: 6, quien: 'tomas', titulo: 'Tomás busca qué aprender', texto: 'Con su cuenta, explora las guías de quienes ya lo vivieron.',
    escena: async (c) => {
      await c.foco('#j-buscar');
      await c.tocar('#buscador');
      await c.escribir('#buscador', 'pan amasado', { alEscribir: true });
      await c.espera(400);
      await c.foco('#lista-jovenes .gcard');
      await c.tocar('#lista-jovenes .gcard');
    } },
  { id: 'guia-joven', segundos: 7, quien: 'tomas', titulo: 'Tomás aprende paso a paso', texto: 'Sigue la guía de Rosa, y SABERES se la puede leer en voz alta.',
    escena: async (c) => {
      // En el celular la ficha de Rosa queda muy abajo: ahí se va directo a los pasos
      if (!enCelular()) { await c.foco('#j2-autor'); await c.espera(1200); }
      for (let i = 1; i <= 3; i++) {
        const sel = `#j2-pasos li:nth-child(${i}) .steprow`;
        await c.foco(sel);
        await c.tocar(sel, { hacerClic: true });
        await c.espera(400);
      }
    } },
  { id: 'gracias-joven', segundos: 6, quien: 'tomas', titulo: 'Tomás termina y le da las gracias', texto: 'Recibe su certificado y le agradece a Rosa con un toque.',
    escena: async (c) => {
      await c.foco('#j3-rapidos');
      await c.tocar('#j3-rapidos .chip', { hacerClic: true });
      await c.foco('#j3-enviar');
      await c.tocar('#j3-enviar');    // solo se ve el toque: no se emite un certificado de verdad
    } },
  { id: 'inicio', segundos: 6, quien: 'rosa', antes: () => { try { localStorage.removeItem(claveGraciasVisto()); } catch (e) { /* sin almacenamiento */ } },
    titulo: 'A Rosa le llega el «gracias»', texto: 'En su inicio se ilumina «Mis guías y gracias»: alguien aprendió con ella.',
    escena: async (c) => {
      await c.esperarQue(() => $('#c-atajo-gracias')?.classList.contains('atajo--nuevo'));
      await c.foco('#c-atajo-gracias');
      await c.espera(2000);
      await c.tocar('#c-atajo-gracias');
    } },
  { id: 'mis-guias', segundos: 8, quien: 'rosa', titulo: 'Y también por WhatsApp', texto: '«Tomás aprendió su pan amasado gracias a usted». Todo queda en Mis guías y gracias.',
    escena: async (c) => {
      await c.foco('#mis-guias .pill-oro');
      await c.espera(1600);
      await c.foco(enCelular() ? '#mg-celular .notificacion' : '#mg-celular');   // en el celular, solo el mensaje
    } }
];

// En el primer Inicio el atajo de gracias va apagado: se ilumina recién cuando Tomás le agradece
function apagarGracias() {
  $('#c-atajo-gracias')?.classList.remove('atajo--nuevo');
  const n = $('#c-gracias-nuevo');
  if (n) n.hidden = true;
}

// Tomás tiene su propia cuenta (hoy terminar una guía pide entrar); no se guarda en el aparato
const usuarioTomas = () => Object.assign(window.MOCK.usuarioDemo(), {
  id: 'u-tomas-recorrido', nombre: 'Tomás Rojas', comuna: 'La Florida', edad: 19, who: 'tomas', oficio: '', sueno: '',
  intereses: ['pan amasado'], saberes: [], telefono: '', ensenados: 0, leccion: false, bienvenida: 'Hola, Tomás.'
});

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
  // La franja del recorrido va siempre abajo: lo iluminado queda por encima de ella
  const t = recorrido.tarjeta && recorrido.tarjeta.getBoundingClientRect();
  if (t && t.height) abajo = t.top;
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
      foco.objetivo = e;
      foco.caja.classList.remove('rec-foco-llega');
      void foco.caja.offsetWidth;
      foco.caja.classList.add('rec-foco-llega');
      seguirFoco();
      if (acercar(e)) await esperarQuieto(espera);
      await espera(150);
    },
    // Espera (máx. 3 s) a que la pantalla esté lista: el enlace de WhatsApp, el atajo iluminado…
    async esperarQue(condicion) {
      for (let i = 0; i < 60 && !condicion(); i++) await espera(50);
    },
    // El aviso «Así se empieza» se abre como ventana modal, y eso dejaría el dedo y la franja detrás:
    // en el recorrido se muestra igual, pero como ventana normal
    dialogoEnVista() {
      const d = $('#antes');
      if (d && d.open && d.matches(':modal')) { d.close(); d.show(); }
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
      await c.foco('#registro [data-dicho]');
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
      $('#e1-estado').textContent = 'Grabando · le escucho';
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
      <div class="recorrido-barra" aria-hidden="true"><i id="rec-avance"></i></div>
      <div class="recorrido-cuerpo">
        <div aria-live="polite" class="recorrido-textos" id="rec-textos">
          <p class="recorrido-cuenta" id="rec-cuenta"></p>
          <p class="recorrido-titulo" id="rec-titulo"></p>
          <p class="recorrido-texto" id="rec-texto"></p>
        </div>
        <div class="recorrido-acciones">
          <div class="recorrido-botones" id="rec-botones"></div>
          <button type="button" class="recorrido-x" id="rec-salir" aria-label="Salir del recorrido">Salir</button>
        </div>
      </div>
    </section>`);
  $('#app').append(t);
  // Deja espacio al final de la página (y sube las barras pegadas abajo) para que nada quede detrás de la franja
  new ResizeObserver(() => document.documentElement.style.setProperty('--alto-recorrido', (t.offsetHeight + 24) + 'px')).observe(t);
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

// Lo que deja un paso no pasa al siguiente: el aviso abierto ni la entrada con WhatsApp a medias
function limpiarPaso() {
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  try { sessionStorage.removeItem('saberes-entrada'); } catch (e) { /* sin almacenamiento */ }
}

// Pone la cuenta del paso: nadie (antes de crearla), Rosa o Tomás
function ponerCuenta(quien) {
  const id = { rosa: 'u-rosa', tomas: 'u-tomas-recorrido' }[quien];
  if ((usuario?.id || null) === (id || null)) return;
  if (usuario) cerrarSesion();
  if (id) { usuario = quien === 'tomas' ? usuarioTomas() : window.MOCK.usuarioDemo(); pintarBarraUsuario(); }
}

// Abre la pantalla del paso. «Ordenando» se muestra sin su flujo: si no, saltaría sola a la guía.
async function abrirPaso(p) {
  limpiarPaso();
  ponerCuenta(p.quien);
  if (p.antes) p.antes();
  if (p.abrir) p.abrir();   // sin esperar: el flujo de Entrar queda abierto esperando el mensaje
  else if (p.soloPantalla) await ejecutar(async () => irAPantalla(p.id));
  else await irDemo(p.id);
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
  t.classList.remove('fin');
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
  limpiarPaso();
  const t = tarjetaRecorrido();
  t.classList.add('fin');
  $('#rec-cuenta').textContent = 'Fin del recorrido';
  $('#rec-avance').style.transition = 'none';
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
// empezar: abre «Así se empieza» en la portada limpia (el botón final del recorrido)
function salirRecorrido({ empezar = false } = {}) {
  recorrido.activo = false;
  clearTimeout(recorrido.reloj);
  quitarFoco();
  limpiarPaso();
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
