/* =========================================================
   SABERES · Mi libro
   Lo que la persona enseñó y contó, en un libro para imprimir o guardar en PDF.
   Las mismas piezas se reparten dos veces: en páginas para leer en pantalla y en hojas carta.
   Se carga antes que app.js y usa sus funciones ($, el, esc, icono, get…) recién al llamarse.
   ========================================================= */
'use strict';

ICONOS.imprimir = { f: 'none', d: '<path d="M7 9V3h10v6M7 18H4.5A1.5 1.5 0 0 1 3 16.5V11a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5.5a1.5 1.5 0 0 1-1.5 1.5H17"></path><path d="M7 14h10v7H7z"></path>' };

const LIBRO_DOBLE = 640;           // desde este ancho el libro se ve abierto, con dos páginas
let libroHecho = null;             // { libro, paginas, hojas, vista, doble } del libro en pantalla
const claveLibro = () => `saberes-libro:${usuario.id}`;

/* ---------- 1 · Qué va en el libro: solo lo propio y solo lo publicado ---------- */
// Por id y no por nombre: dos personas pueden llamarse igual
const esDeSuLibro = (x) => x.autorId === usuario.id && x.estado !== 'borrador' && x.estado !== 'en revisión';

function armarLibro({ guias, historias, lecciones, cuenta }) {
  const pn = primerNombre(usuario.nombre);
  // Llegan de la más nueva a la más antigua; el libro cuenta desde el principio
  const suyas = (lista) => lista.filter(esDeSuLibro).reverse();
  const misGuias = suyas(guias);
  return {
    autor: usuario.nombre,
    comuna: cuenta?.mostrarDatos ? cuenta.comuna || '' : '',
    fecha: new Date().toLocaleDateString('es-CL', { month: 'long', year: 'numeric', timeZone: 'America/Santiago' }),
    anio: new Date().toLocaleDateString('es-CL', { year: 'numeric', timeZone: 'America/Santiago' }),
    aprendieron: misGuias.reduce((s, x) => s + (Number(x.aprendieron) || 0), 0),
    capitulos: [
      ...misGuias.map(x => capituloGuia(x, pn)),
      ...suyas(historias).map(x => capituloHistoria(x, pn)),
      ...suyas(lecciones).map(capituloLeccion)
    ]
  };
}

// Cada capítulo es una lista de piezas { html, pegado }. Una pieza no se corta entre dos páginas,
// salvo su [data-parte] cuando es tan larga que no cabe. pegado: no puede quedar sola al final de una página.
const pieza = (html, pegado = false) => ({ html, pegado });
const subtitulo = (t) => pieza(`<h3 class="lb-sub">${t}</h3>`, true);
const parrafo = (t, clase = '') => pieza(`<p class="lb-p ${clase}" data-parte>${esc(t)}</p>`);
const lista = (a) => (a || []).map(x => String(x ?? '').trim()).filter(Boolean);
const apertura = (nombreIcono, tono, que, titulo, datos = '') => pieza(`<header class="lb-abre">
    <p class="lb-que"><span class="lb-ico tono-${tono}">${icono(nombreIcono, 26)}</span>${esc(que)}</p>
    <h2 class="lb-titulo">${esc(titulo)}</h2>
    ${datos ? `<p class="lb-datos">${esc(datos)}</p>` : ''}
  </header>`, true);

function capituloGuia(x, pn) {
  const titulos = x.titulos || [], pasos = lista(x.pasos), mats = lista(x.materiales);
  const piezas = [apertura(iconoGuia(x), TONOS[x.categoria] || 'cocina', `Guía · ${cat(x).nombre}`, x.titulo,
    [x.duracion, x.rinde && `Rinde ${x.rinde}`].filter(Boolean).join(' · '))];
  if (ilustracionDe(x) === 'pan') piezas.push(pieza(`<div class="lb-dibujo">${ilustracion('pan')}</div>`, true));
  if (mats.length) {
    piezas.push(subtitulo('Lo que se necesita'));
    // De a dos por línea en la hoja carta; en pantalla, una debajo de otra
    for (let i = 0; i < mats.length; i += 2) piezas.push(pieza(`<ul class="lb-mats">${mats.slice(i, i + 2).map(m => `<li>${esc(m)}</li>`).join('')}</ul>`, i === 0 && mats.length > 2));
  }
  if (pasos.length) {
    piezas.push(subtitulo('Cómo se hace'));
    pasos.forEach((p, i) => piezas.push(pieza(`<div class="lb-paso"><span class="lb-num">${i + 1}</span><div>${titulos[i] ? `<h4>${esc(titulos[i])}</h4>` : ''}<p data-parte>${esc(p)}</p></div></div>`)));
  }
  const notas = (titulo, textos, clase, nombreIcono) => {
    if (!textos.length) return;
    piezas.push(subtitulo(titulo));
    textos.forEach(t => piezas.push(pieza(`<div class="lb-nota ${clase}">${icono(nombreIcono, 24)}<p data-parte>${esc(t)}</p></div>`)));
  };
  notas(`Los consejos de ${esc(pn)}`, lista(x.consejos), 'lb-consejo', 'bulb');
  notas('Tenga cuidado', lista(x.advertencias), 'lb-cuidado', 'alert');
  if (x.media?.url) piezas.push(escucharEnCasa(`Escuche a ${pn} explicarlo`, 'guia', x.id));
  return { titulo: x.titulo, tipo: 'Guía', icono: iconoGuia(x), piezas };
}

function capituloHistoria(h, pn) {
  const piezas = [apertura('audifonos', 'vida', 'Historia', h.titulo)];
  if (h.resumen) piezas.push(pieza(`<p class="lb-entrada">${esc(h.resumen)}</p>`, true));
  enParrafos(h.texto).forEach((t, i) => piezas.push(parrafo(t, i ? 'lb-corrido' : '')));
  if (h.audio) piezas.push(escucharEnCasa(`Escúchela con la voz de ${pn}`, 'historia', h.id));
  return { titulo: h.titulo, tipo: 'Historia', icono: 'audifonos', piezas };
}

function capituloLeccion(l) {
  const piezas = [apertura('quote', 'vida', 'Lección de vida', l.titulo)];
  [['Lo que pasó', l.situacion || l.resumen], ['Lo que hice', l.hice], ['Lo que aprendí', l.aprendi]].forEach(([t, x]) => {
    if (x) piezas.push(subtitulo(t), parrafo(x));
  });
  if (l.consejo) piezas.push(pieza(`<div class="lb-frase"><h3>Mi consejo</h3><p data-parte>${esc(l.consejo)}</p></div>`));
  return { titulo: l.titulo, tipo: 'Lección de vida', icono: 'quote', piezas };
}

// Una historia hablada llega en un solo bloque: se separa en párrafos sin cambiar ninguna palabra
function enParrafos(texto) {
  return String(texto || '').split(/\n+/).flatMap(bloque => {
    const parrafos = [''];
    for (const frase of bloque.trim().split(/(?<=[.!?…])\s+/)) {
      const ultimo = parrafos.length - 1;
      if (parrafos[ultimo].length > 320) parrafos.push(frase);
      else parrafos[ultimo] += (parrafos[ultimo] ? ' ' : '') + frase;
    }
    return parrafos;
  }).filter(Boolean);
}

// La dirección pública del sitio (la misma de la vista previa al compartir), no la de una prueba local
const direccionPublica = () => $('meta[property="og:url"]').content;
function escucharEnCasa(titulo, que, id) {
  const url = `${direccionPublica()}?${que}=${encodeURIComponent(id)}`;
  return pieza(`<div class="lb-audio">${codigoQR(url)}<div>
      <p class="lb-audio-t">${esc(titulo)}</p>
      <p>Apunte aquí la cámara del celular, o escriba:</p>
      <p class="lb-link">${esc(url.replace(/^https?:\/\//, ''))}</p>
      <p>Se escucha con una cuenta de SABERES.</p>
    </div></div>`);
}

/* ---------- 2 · Repartir las piezas en páginas ---------- */
// El hilo de lana: entra por la izquierda y sale por la derecha a la misma altura, de una página a la otra
const HILO = '<svg class="lb-hilo" viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 20C70 20 90 32 150 30S250 8 300 11S360 20 400 20"></path></svg>';
// La foto y el hilo van en el mismo dibujo: aunque la foto se recorte, el hilo sale siempre del ovillo
const FOTO_PORTADA = `<svg class="lb-foto" viewBox="0 0 1100 1376" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Unas manos mayores le pasan un ovillo de lana a unas manos de niño">
    <image href="/fotos/manos-lana.webp" width="1100" height="1376"></image>
    <path d="M548 742C520 860 380 850 330 940S420 1110 540 1060S610 900 500 930S470 1130 700 1120S960 1010 1100 1050"></path></svg>`;
const HILO_FINAL = `<span class="lb-hilo-final"><svg class="lb-hilo" viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 20C90 20 130 34 220 31S340 24 400 20"></path></svg>${icono('yarn', 72, 1.3)}</span>`;

const desborda = (cuerpo) => cuerpo.scrollHeight > cuerpo.clientHeight + 1;

// Corta el [data-parte] de una pieza donde se acaba la página. → la pieza con lo que sigue, o null si no conviene cortar
function cortarTexto(nodo, cuerpo, obligado) {
  const p = nodo.matches('[data-parte]') ? nodo : nodo.querySelector('[data-parte]');
  if (!p) return null;
  const trozos = p.textContent.match(/\S{1,40}\s*/g) || [];
  let cabe = 0, tope = trozos.length;
  while (cabe < tope) {
    const medio = Math.ceil((cabe + tope) / 2);
    p.textContent = trozos.slice(0, medio).join('');
    if (desborda(cuerpo)) tope = medio - 1; else cabe = medio;
  }
  // Ni dos palabras sueltas al final de una página, ni al comienzo de la otra
  if (trozos.length - cabe < 8) cabe = Math.max(obligado ? 1 : 0, trozos.length - 8);
  if (cabe < (obligado ? 1 : 14) || cabe >= trozos.length) { p.textContent = trozos.join(''); return null; }
  p.textContent = trozos.slice(0, cabe).join('').trimEnd();
  const sigue = nodo.cloneNode(true);
  (sigue.matches('[data-parte]') ? sigue : sigue.querySelector('[data-parte]')).textContent = trozos.slice(cabe).join('');
  sigue.classList.add('lb-sigue');
  return sigue;
}

function portada(titulo, { autor, comuna, anio }) {
  const largo = titulo.length > 44 ? 'lb-largo' : titulo.length > 24 ? 'lb-medio' : '';
  return `${FOTO_PORTADA}
    <div class="lb-portada-texto">
      <h2 class="lb-portada-t ${largo}">${esc(titulo)}</h2>
      <p class="lb-portada-a">${esc(autor)}</p>
      <p class="lb-portada-l">${esc([comuna, anio].filter(Boolean).join(' · '))}</p>
    </div>`;
}

// Llena «caja» con las páginas del libro. La caja tiene que estar en la página (aunque no se vea): aquí se mide.
function componer(caja, libro, { titulo, dedicatoria }) {
  caja.replaceChildren();
  const hojas = [];
  const nueva = (clase, contenido, capitulo = null) => {
    const h = el(`<section class="lb-hoja ${clase}">${contenido}</section>`);
    h.dataset.capitulo = capitulo ?? '';
    // Las páginas ya llenas se esconden mientras se arma: si no, cada medida las calcula todas de nuevo
    if (hojas.length) hojas.at(-1).hidden = true;
    caja.append(h);
    hojas.push(h);
    return h;
  };
  const interior = (clase, capitulo, cabeza = '') => nueva(clase, `${cabeza ? `<p class="lb-corona">${esc(cabeza)}</p>` : ''}<div class="lb-cuerpo"></div><div class="lb-pie">${HILO}<span class="lb-pagina"></span></div>`, capitulo).querySelector('.lb-cuerpo');

  const repartir = (piezas, clase, capitulo = null, cabeza = '') => {
    let cuerpo = interior(clase, capitulo);
    const otra = () => { cuerpo = interior(clase, capitulo, cabeza); };
    for (const { html, pegado } of piezas) {
      let nodo = el(html);
      if (pegado) nodo.dataset.pegado = '';
      cuerpo.append(nodo);
      while (nodo && desborda(cuerpo)) {
        const sola = cuerpo.children.length === 1;
        const esTexto = nodo.classList.contains('lb-p');
        let sigue = esTexto || sola ? cortarTexto(nodo, cuerpo, sola) : null;
        if (!sigue && !sola) {
          // No cabe: pasa entera a la página siguiente, con los títulos que la anuncian
          const pasan = [nodo];
          while (pasan[0].previousElementSibling?.hasAttribute('data-pegado')) pasan.unshift(pasan[0].previousElementSibling);
          // Los títulos llenan la página: se corta aquí mismo, o pasa la pieza sola (con su subtítulo, si algo queda antes)
          if (!pasan[0].previousElementSibling && !(sigue = cortarTexto(nodo, cuerpo, pasan.length === 2))) {
            const conSubtitulo = pasan.length > 2 && pasan.at(-2).matches('.lb-sub');
            pasan.splice(0, pasan.length - (conSubtitulo ? 2 : 1));
          }
          if (!sigue) {
            otra();
            cuerpo.append(...pasan);
            continue;
          }
        }
        if (!sigue) { nodo.classList.add('lb-apretada'); break; }
        otra();
        cuerpo.append(sigue);
        nodo = sigue;
      }
    }
  };

  nueva('lb-portada', portada(titulo, libro));
  if (dedicatoria) repartir([pieza(`<p class="lb-p lb-dedicada" data-parte>${esc(dedicatoria)}</p>`)], 'lb-dedica');

  repartir([pieza('<h2 class="lb-titulo lb-indice-t">En este libro</h2>', true),
    ...libro.capitulos.map((c, i) => pieza(`<button type="button" class="lb-linea" data-va="${i}">${icono(c.icono, 24)}<span class="lb-linea-t">${esc(c.titulo)}<small>${esc(c.tipo)}</small></span><span class="lb-linea-n">000</span></button>`))], 'lb-indice');

  libro.capitulos.forEach((c, i) => repartir(c.piezas, '', i, c.titulo));

  const pn = primerNombre(libro.autor), n = libro.aprendieron;
  nueva('lb-cierre', `<img src="/fotos/huerto-900.webp" alt="Un hombre mayor y un joven miran juntos un árbol del huerto" width="900" height="600">
    <div class="lb-cuerpo">
      ${n ? `<p class="lb-cifra">${n.toLocaleString('es-CL')}</p><p class="lb-cierre-t">${n === 1 ? 'persona ya aprendió' : 'personas ya aprendieron'} con ${esc(pn)}.</p>`
        : `<p class="lb-cierre-t">Usted es de las primeras personas en leer a ${esc(pn)}.</p>`}
      <p class="lb-cierre-p">${libro.capitulos.some(c => c.tipo === 'Guía') ? 'Elija una guía de este libro y hágala en familia.' : 'Cuéntele a alguien de la familia lo que leyó aquí.'}</p>
      <p class="lb-colofon">Hecho en SABERES · ${esc(new URL(direccionPublica()).host)} · ${esc(libro.fecha)}</p>
    </div>
    ${HILO_FINAL}`);

  hojas.forEach((h, i) => {
    h.hidden = false;
    const num = h.querySelector('.lb-pagina');
    if (num) num.textContent = i + 1;
  });
  caja.querySelectorAll('[data-va]').forEach(b => {
    const n = hojas.findIndex(h => h.dataset.capitulo === b.dataset.va);
    b.dataset.pagina = n;
    b.querySelector('.lb-linea-n').textContent = n + 1;
  });
  return hojas;
}

/* ---------- 3 · El libro en pantalla: abrirlo y pasar las páginas ---------- */
// Vista = lo que se ve de una vez. Abierto: la portada sola y después de a dos; en el celular, de a una.
const vistaDe = (pagina, doble) => doble ? Math.ceil(pagina / 2) : pagina;
const paginasDe = (vista, doble) => !doble ? [vista] : vista === 0 ? [null, 0] : [vista * 2 - 1, vista * 2];

const hojasGirando = [];
function mostrarVista(vista, animar = false) {
  const { paginas, doble, vista: antes } = libroHecho;
  const ultima = vistaDe(paginas.length - 1, doble);
  vista = Math.max(0, Math.min(ultima, vista));
  const caja = $('#lb-libro');
  hojasGirando.splice(0).forEach(terminar => terminar());   // tocó de nuevo antes de que terminara de girar
  libroHecho.vista = vista;
  const [izq, der] = paginasDe(vista, doble);
  caja.dataset.vista = vista === 0 ? 'cerrado' : 'abierto';
  caja.classList.toggle('sin-derecha', doble && !paginas[der]);
  // El canto: cuántas hojas quedan a cada lado
  caja.style.setProperty('--canto-izq', `${Math.min(10, vista * 2)}px`);
  caja.style.setProperty('--canto-der', `${Math.min(10, (ultima - vista) * 2)}px`);
  paginas.forEach((p, i) => { p.hidden = i !== izq && i !== der; });

  const vistas = [izq, der].filter(i => paginas[i]).map(i => i + 1);
  $('#lb-donde').textContent = vista === 0 ? 'La portada' : `${vistas.length > 1 ? `Páginas ${vistas.join(' y ')}` : `Página ${vistas[0]}`} de ${paginas.length}`;
  $('#lb-antes').disabled = vista === 0;
  $('#lb-despues span').textContent = vista === 0 ? 'Abrir el libro' : vista === ultima ? 'Volver a la portada' : 'Siguiente';
  if (animar && vista !== antes && !sinMovimiento.matches) girarHoja(antes, vista);
}

// Una hoja de verdad: la página de la derecha gira sobre el lomo y por detrás trae la siguiente
function girarHoja(desde, hasta) {
  const { paginas, doble } = libroHecho;
  const adelante = hasta > desde;
  const mover = (pagina, clase, cuadros, ms = 760) => {
    if (!pagina) return;
    const estaba = pagina.hidden;
    pagina.hidden = false;
    pagina.classList.add(clase);
    pagina.inert = estaba;
    const a = pagina.animate(cuadros, { duration: ms, easing: 'cubic-bezier(.45, .05, .25, 1)', fill: 'both' });
    const terminar = () => { a.cancel(); pagina.classList.remove(clase); pagina.inert = false; if (estaba) pagina.hidden = true; };
    hojasGirando.push(terminar);
    a.onfinish = () => { const i = hojasGirando.indexOf(terminar); if (i >= 0) hojasGirando.splice(i, 1)[0](); };
  };
  const giro = (de, a) => [{ transform: `rotateY(${de}deg)` }, { transform: `rotateY(${a}deg)` }];
  if (!doble) return adelante ? mover(paginas[desde], 'lb-gira', giro(0, -105), 620) : mover(paginas[hasta], 'lb-gira', giro(-105, 0), 620);
  const [izqA, derA] = paginasDe(desde, true), [izqB, derB] = paginasDe(hasta, true);
  // Debajo se queda quieta la página vieja hasta que la hoja la tapa
  mover(paginas[adelante ? izqA : derA], 'lb-debajo', [{ opacity: 1 }, { opacity: 1 }]);
  mover(paginas[adelante ? derA : izqA], 'lb-gira', giro(0, adelante ? -180 : 180));
  mover(paginas[adelante ? izqB : derB], 'lb-gira', giro(adelante ? 180 : -180, 0));
}

/* ---------- 4 · Imprimir ---------- */
// La hoja carta sin márgenes del navegador: los márgenes ya vienen dentro de cada página del libro
const HOJA_CARTA = Object.assign(document.createElement('style'), { textContent: '@page { size: letter; margin: 0; }' });
let tituloPestana = '';
function alImprimir() {
  const libroVisible = !!libroHecho && visible($('#lb-mirar'));
  document.documentElement.classList.toggle('imprime-libro', libroVisible);
  if (!libroVisible) return HOJA_CARTA.remove();
  libroHecho.alDia();
  document.head.append(HOJA_CARTA);
  tituloPestana ||= document.title;
  document.title = libroHecho.arreglos().titulo;   // así se llama el archivo PDF
}
function trasImprimir() {
  document.documentElement.classList.remove('imprime-libro');
  HOJA_CARTA.remove();
  if (tituloPestana) document.title = tituloPestana;
  tituloPestana = '';
}
window.addEventListener('beforeprint', alImprimir);
window.addEventListener('afterprint', trasImprimir);

function comoGuardarPdf() {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'Para guardarlo como PDF, toque el botón, después «Compartir» y elija «Guardar en Archivos».';
  if (/Android/.test(ua)) return 'Para guardarlo como PDF, toque el botón y, donde sale la impresora, elija «Guardar como PDF».';
  return 'En la ventana que se abre, elija su impresora o «Guardar como PDF».';
}

/* ---------- 5 · Dedicatoria hablada: se agrega a lo que ya está escrito ---------- */
function prepararDictado(g, campo, alCambiar) {
  const mic = $('#lb-mic');
  const REPOSO = 'O dígala: toque el micrófono';
  mic.innerHTML = MIC_INTERIOR;
  mic.hidden = !SR;
  const listo = (texto) => { micEstado(mic, 'idle', SR ? texto : ''); mic.setAttribute('aria-label', 'Decir la dedicatoria con su voz'); };
  listo(REPOSO);
  mic.onclick = async () => {
    if (mic.classList.contains('listening')) return reconActual?.stop();
    const antes = campo.value.trim();
    const juntar = (t) => { campo.value = `${antes} ${antes ? t : mayus(t)}`.trim().slice(0, campo.maxLength); };
    micEstado(mic, 'listening', 'Le escucho. Toque al terminar');
    try {
      const dicho = await escucharAhora({ continuo: true, onParcial: juntar });
      if (g !== generacion) return;
      juntar(dicho);
      alCambiar();
      listo('Listo. Puede corregirla arriba');
    } catch (e) {
      if (g !== generacion) return;
      campo.value = antes;
      listo(micOk ? 'No le escuché bien. Toque otra vez' : 'No pude usar el micrófono. Escríbala arriba');
    }
  };
}

/* ---------- La pantalla ---------- */
async function flujoMiLibro(g) {
  if (!requiereUsuario()) return;
  const dice = $('#lb-dice'), vacio = $('#lb-vacio');
  libroHecho = null;
  $('#lb-mirar').hidden = $('#lb-arreglos').hidden = true;
  vacio.replaceChildren();
  dice.textContent = 'Estoy juntando lo que usted enseñó y contó…';

  const [guias, historias, lecciones, cuenta] = await pensar(Promise.all([
    get('/api/guias'), get('/api/historias'), get('/api/lecciones'), get('/api/cuenta')]));
  vigente(g);
  // Si algo no llegó, se dice: un libro incompleto parecería que se perdieron sus historias
  if (![guias, historias, lecciones].every(Array.isArray)) {
    dice.textContent = [guias, historias, lecciones].find(x => x?.error)?.error || SIN_CONEXION;
    vacio.append(boton('Intentar de nuevo', 'btn-p', () => abrir('mi-libro'), 'repeat'));
    return;
  }
  const porDefecto = `Los saberes de ${primerNombre(usuario.nombre)}`;
  const libro = armarLibro({ guias, historias, lecciones, cuenta });
  if (!libro.capitulos.length) {
    const esperando = [...guias, ...historias].some(x => x.autorId === usuario.id && x.estado === 'en revisión');
    dice.textContent = esperando
      ? 'Lo que contó está en revisión. Apenas se publique, será la primera página de su libro.'
      : 'Todavía está en blanco, y no hay apuro. Enseñe algo que sabe hacer: esa será la primera página.';
    vacio.append(boton('Enseñar algo', 'btn-p', () => abrir('ensenar'), 'mic'),
      el(`<div class="lb-libro lb-tapa" aria-hidden="true"><div class="lb-hoja lb-portada">${portada(porDefecto, libro)}</div></div>`));
    return hablar(dice.textContent);
  }

  dice.textContent = 'Lo que usted enseñó y contó, para regalar a su familia.';
  $('#lb-mirar').hidden = $('#lb-arreglos').hidden = false;
  // Las páginas se miden con la letra de verdad
  await Promise.all(['400 18px', '600 18px', '700 18px', 'italic 400 18px'].map(f => document.fonts.load(`${f} "Atkinson Hyperlegible Next"`).catch(() => {})));
  vigente(g);

  const titulo = $('#lb-titulo'), dedicatoria = $('#lb-dedicatoria');
  let guardado = {};
  try { guardado = JSON.parse(leerLocal(claveLibro())) || {}; } catch (e) { /* nada guardado */ }
  titulo.value = guardado.titulo || porDefecto;
  dedicatoria.value = guardado.dedicatoria || '';
  $('#lb-como').textContent = comoGuardarPdf();

  const arreglos = () => ({ titulo: titulo.value.trim() || porDefecto, dedicatoria: dedicatoria.value.trim() });
  let reloj = null;
  const rehacer = () => {
    clearTimeout(reloj);
    reloj = null;
    const doble = $('#lb-escena').clientWidth >= LIBRO_DOBLE;
    const abierta = libroHecho && paginaAbierta();
    $('#lb-libro').classList.toggle('doble', doble);
    const paginas = componer($('#lb-libro'), libro, arreglos());
    // El papel no depende de la letra ni del ancho de la pantalla: se rearma solo si cambió lo escrito
    const escrito = JSON.stringify(arreglos());
    const hojas = libroHecho?.escrito === escrito ? libroHecho.hojas : componer($('#lb-papel'), libro, arreglos());
    libroHecho = { libro, paginas, hojas, escrito, doble, vista: 0, arreglos, alDia: () => { if (reloj) rehacer(); } };
    // Sigue abierto en el mismo capítulo, aunque ahora esté en otra página
    let i = 0;
    if (abierta) i = abierta.capitulo === '' ? Math.min(abierta.pagina, paginas.length - 1) : paginas.findIndex(p => p.dataset.capitulo === abierta.capitulo);
    mostrarVista(vistaDe(i, doble));
    $('#lb-hojas').textContent = `Son ${hojas.length} hojas tamaño carta.`;
  };
  const paginaAbierta = () => {
    const pagina = paginasDe(libroHecho.vista, libroHecho.doble).find(i => libroHecho.paginas[i]);
    return { pagina, capitulo: libroHecho.paginas[pagina].dataset.capitulo };
  };
  const cambio = () => {
    guardarLocal(claveLibro(), JSON.stringify({ titulo: titulo.value.trim(), dedicatoria: dedicatoria.value.trim() }));
    clearTimeout(reloj);
    reloj = setTimeout(rehacer, 350);
  };
  titulo.oninput = dedicatoria.oninput = cambio;
  prepararDictado(g, dedicatoria, cambio);
  rehacer();

  const pasar = (n) => {
    const ultima = vistaDe(libroHecho.paginas.length - 1, libroHecho.doble);
    mostrarVista(libroHecho.vista + n > ultima ? 0 : libroHecho.vista + n, true);
  };
  $('#lb-antes').onclick = () => pasar(-1);
  $('#lb-despues').onclick = () => pasar(1);
  $('#lb-libro').onclick = (e) => {
    const linea = e.target.closest('[data-va]');
    if (linea) mostrarVista(vistaDe(Number(linea.dataset.pagina), libroHecho.doble), true);
  };
  $('#mi-libro').onkeydown = (e) => {
    if (e.target.matches('input, textarea') || !libroHecho) return;
    if (e.key === 'ArrowRight' && !$('#lb-despues').disabled) pasar(1);
    else if (e.key === 'ArrowLeft') pasar(-1);
  };
  $('#lb-imprimir').onclick = () => { callar(); window.print(); };

  // Otra letra (A, A+, A++) u otro ancho: las páginas se reparten de nuevo (ancho 0: se está imprimiendo)
  let medida = $('#lb-escena').clientWidth;
  const alMedir = new ResizeObserver(() => {
    if (g !== generacion) return alMedir.disconnect();
    const ahora = $('#lb-escena').clientWidth;
    if (ahora && ahora !== medida) { medida = ahora; rehacer(); }
  });
  alMedir.observe($('#lb-escena'));
  const alCambiarLetra = new MutationObserver(() => (g === generacion ? rehacer() : alCambiarLetra.disconnect()));
  alCambiarLetra.observe(document.body, { attributeFilter: ['data-letra'] });

  await hablar(dice.textContent);
}

/* ---------- Código QR (bytes, corrección M, versiones 1 a 6), hecho aquí mismo ---------- */
// Por versión: bytes de corrección por bloque y largo de cada bloque de datos
const QR_VERSIONES = [[10, [16]], [16, [28]], [26, [44]], [18, [32, 32]], [24, [43, 43]], [16, [27, 27, 27, 27]]];

function correccionQR(datos, grado) {
  const por = (a, b) => { let r = 0; for (let i = 7; i >= 0; i--) r = (r << 1) ^ ((r >>> 7) * 0x11D) ^ (((b >>> i) & 1) * a); return r; };
  const divisor = Array(grado).fill(0);
  divisor[grado - 1] = 1;
  for (let i = 0, raiz = 1; i < grado; i++, raiz = por(raiz, 2)) {
    for (let j = 0; j < grado; j++) divisor[j] = por(divisor[j], raiz) ^ (divisor[j + 1] || 0);
  }
  const resto = Array(grado).fill(0);
  for (const b of datos) {
    const factor = b ^ resto.shift();
    resto.push(0);
    divisor.forEach((d, i) => { resto[i] ^= por(d, factor); });
  }
  return resto;
}

function codigoQR(texto) {
  const bytes = [...new TextEncoder().encode(texto)];
  const v = QR_VERSIONES.findIndex(([, bloques]) => bytes.length + 2 <= bloques.reduce((s, n) => s + n));
  if (v < 0) return '';   // no cabe: queda solo la dirección escrita
  const [grado, largos] = QR_VERSIONES[v];
  // Datos: modo «bytes», largo, texto, y relleno hasta completar
  const bits = [0, 1, 0, 0];
  const agregar = (n) => { for (let i = 7; i >= 0; i--) bits.push((n >>> i) & 1); };
  agregar(bytes.length);
  bytes.forEach(agregar);
  bits.push(0, 0, 0, 0);
  const datos = [];
  for (let i = 0; i < bits.length; i += 8) datos.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let r = 0xEC; datos.length < largos.reduce((s, n) => s + n); r ^= 0xEC ^ 0x11) datos.push(r);
  const bloques = largos.map(n => datos.splice(0, n)), extras = bloques.map(b => correccionQR(b, grado));
  const mensaje = [];
  for (const grupo of [bloques, extras]) grupo[0].forEach((_, i) => grupo.forEach(b => mensaje.push(b[i])));

  // El dibujo: las tres esquinas, la guía chica, las líneas de puntos y el formato (corrección M, máscara 0)
  const n = 21 + v * 4;
  const m = Array.from({ length: n }, () => Array(n).fill(null));
  const poner = (x, y, negro) => { if (m[y]?.[x] !== undefined) m[y][x] = negro; };
  const cuadrado = (cx, cy, radio, anillos) => {
    for (let y = -radio; y <= radio; y++) for (let x = -radio; x <= radio; x++) poner(cx + x, cy + y, anillos.includes(Math.max(Math.abs(x), Math.abs(y))));
  };
  for (let i = 0; i < n; i++) { poner(6, i, i % 2 === 0); poner(i, 6, i % 2 === 0); }
  [[3, 3], [n - 4, 3], [3, n - 4]].forEach(([x, y]) => cuadrado(x, y, 4, [0, 1, 3]));
  if (v) cuadrado(n - 7, n - 7, 2, [0, 2]);
  const formato = (i) => ((0x5412 >>> i) & 1) === 1;
  for (let i = 0; i < 15; i++) {
    if (i < 6) poner(8, i, formato(i)); else if (i < 8) poner(8, i + 1, formato(i)); else poner(i === 8 ? 7 : 14 - i, 8, formato(i));
    if (i < 8) poner(n - 1 - i, 8, formato(i)); else poner(8, n - 15 + i, formato(i));
  }
  poner(8, n - 8, true);

  // Los datos, en zigzag desde abajo a la derecha
  let k = 0;
  for (let col = n - 1; col >= 1; col -= 2) {
    if (col === 6) col = 5;
    for (let j = 0; j < n; j++) for (const x of [col, col - 1]) {
      const y = ((col + 1) & 2) === 0 ? n - 1 - j : j;
      if (m[y][x] !== null) continue;
      const bit = ((mensaje[k >>> 3] ?? 0) >>> (7 - (k & 7))) & 1;
      k++;
      m[y][x] = (bit === 1) !== ((x + y) % 2 === 0);
    }
  }
  const trazo = m.flatMap((fila, y) => fila.map((negro, x) => negro ? `M${x + 4} ${y + 4}h1v1h-1z` : '')).join('');
  return `<svg class="lb-qr" viewBox="0 0 ${n + 8} ${n + 8}" role="img" aria-label="Código para abrir el audio con la cámara del celular" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n + 8}v${n + 8}H0z"></path><path fill="#000" d="${trazo}"></path></svg>`;
}
