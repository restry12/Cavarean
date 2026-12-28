/* =========================================================
   SABERES · Historias
   Audios libres de personas mayores, para escuchar como un podcast, con «me gusta».
   Se carga antes que app.js y usa sus funciones ($, el, esc, icono, hablar…) recién al llamarse.
   ========================================================= */
'use strict';

ICONOS.audifonos = { f: 'none', d: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"></path><rect x="3" y="14" width="4.5" height="7" rx="1.8"></rect><rect x="16.5" y="14" width="4.5" height="7" rx="1.8"></rect>' };

const HISTORIA_MAX_SEG = 600;                       // 10 minutos (el backend usa el mismo tope)
const HISTORIA_MAX_BYTES = 4 * 1024 * 1024;         // Vercel no deja pasar archivos más grandes
let historiaSonando = null;                         // { audio, pintar }
let soltarGrabadora = null;                         // apaga el micrófono al salir de la pantalla

const minSeg = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const textoMinutos = (s) => s < 60 ? 'menos de 1 minuto' : Math.round(s / 60) === 1 ? '1 minuto' : `${Math.round(s / 60)} minutos`;
const textoMeGusta = (n) => n === 1 ? 'A 1 persona le gusta' : `A ${n} personas les gusta`;

// La llama callar() (app.js): nunca suenan dos cosas a la vez
function pausarHistoria() { if (historiaSonando) historiaSonando.audio.pause(); }

/* ---------- Reproductor ---------- */
function reproductorHistoria(h) {
  const caja = el(`<div class="hist-reproductor">
      <button type="button" class="hist-play"><span class="hist-play-ico"></span><span class="hist-play-txt"></span></button>
      <div class="hist-linea">
        <input type="range" class="hist-barra" min="0" max="100" step="1" value="0" aria-label="Avance de la historia">
        <div class="hist-tiempos"><span class="hist-va">0:00</span><button type="button" class="hist-atras">${icono('repeat', 18)}Retroceder 10 segundos</button><span class="hist-total"></span></div>
      </div>
      <p class="hist-error" role="status" hidden></p>
    </div>`);
  const $c = (s) => caja.querySelector(s);
  const play = $c('.hist-play'), barra = $c('.hist-barra');
  let audio = null;
  const total = () => (audio && Number.isFinite(audio.duration) ? audio.duration : h.segundos) || 0;
  const pintar = () => {
    const suena = !!audio && !audio.paused && !audio.ended;
    const va = audio ? audio.currentTime : 0;
    $c('.hist-play-ico').innerHTML = icono(suena ? 'pause' : 'play', 34);
    $c('.hist-play-txt').textContent = suena ? 'Pausar' : va > 0 && !audio.ended ? 'Seguir' : 'Escuchar';
    play.setAttribute('aria-label', `${$c('.hist-play-txt').textContent} «${h.titulo}»`);
    barra.max = Math.max(1, Math.round(total()));
    barra.value = Math.round(va);
    barra.style.setProperty('--va', (total() ? va / total() * 100 : 0) + '%');
    barra.setAttribute('aria-valuetext', `${minSeg(va)} de ${minSeg(total())}`);
    $c('.hist-va').textContent = minSeg(va);
    $c('.hist-total').textContent = minSeg(total());
    $c('.hist-atras').style.visibility = va > 0 ? 'visible' : 'hidden';
    caja.classList.toggle('sonando', suena);
  };
  const preparar = () => {
    if (audio) return;
    audio = new Audio(h.audio);
    audio.preload = 'auto';
    window.MEDICION?.historia(h, audio);
    ['play', 'pause', 'ended', 'timeupdate', 'loadedmetadata', 'durationchange'].forEach(ev => audio.addEventListener(ev, pintar));
    audio.addEventListener('error', () => {
      const p = $c('.hist-error');
      p.textContent = 'No pude abrir el audio. Revise que haya internet y vuelva a tocar «Escuchar».';
      p.hidden = false;
      audio = null;
      pintar();
    });
  };
  play.onclick = () => {
    $c('.hist-error').hidden = true;
    // Las historias de ejemplo no tienen grabación: las lee SABERES
    if (!h.audio) { hablar(`${h.titulo}. ${h.texto}`, { forzar: true }).catch(() => {}); return; }
    preparar();
    if (!audio.paused) return audio.pause();
    callar();                       // corta lo que SABERES estaba leyendo y cualquier otra historia
    setEstado(null);
    historiaSonando = { audio };
    audio.play().catch(() => pintar());
  };
  barra.oninput = () => { if (!h.audio) return; preparar(); audio.currentTime = Number(barra.value); pintar(); };
  $c('.hist-atras').onclick = () => { if (audio) { audio.currentTime = Math.max(0, audio.currentTime - 10); pintar(); } };
  if (!h.audio) $c('.hist-linea').hidden = true;
  pintar();
  return caja;
}

/* ---------- Me gusta: uno por persona, se puede quitar ---------- */
const LLAVE_GUSTA = 'saberes-historias-me-gusta';
const gustanLocal = () => { try { return JSON.parse(leerLocal(LLAVE_GUSTA)) || []; } catch (e) { return []; } };
const leGusta = (h) => usuario ? !!h.leGusta : gustanLocal().includes(h.id);

function botonMeGusta(h) {
  const b = el('<button type="button" class="hist-corazon"><span class="hist-corazon-ico"></span><span class="hist-corazon-txt"></span><span class="hist-corazon-n"></span></button>');
  let si = leGusta(h), ocupado = false;
  const pintar = () => {
    b.classList.toggle('on', si);
    b.setAttribute('aria-pressed', String(si));
    b.setAttribute('aria-label', `Me gusta «${h.titulo}». ${textoMeGusta(h.meGusta)}`);
    b.querySelector('.hist-corazon-ico').innerHTML = icono('heart', 30);
    b.querySelector('.hist-corazon-txt').textContent = si ? 'Le gustó' : 'Me gusta';
    b.querySelector('.hist-corazon-n').textContent = h.meGusta;
  };
  b.onclick = async () => {
    if (ocupado) return;
    ocupado = true;
    const antes = { si, n: h.meGusta };
    si = !si;
    h.meGusta = Math.max(0, h.meGusta + (si ? 1 : -1));   // se ve al tiro; si falla, vuelve atrás
    pintar();
    const r = await post('/api/me-gusta', { historiaId: h.id, propietarioClave: claveCertificados(), gusta: si });
    ocupado = false;
    if (!r?.ok) {
      si = antes.si;
      h.meGusta = antes.n;
      pintar();
      const aviso = r?.error || 'No pude guardar su me gusta. Inténtelo de nuevo.';
      anunciar(aviso);
      hablar(aviso).catch(() => {});
      return;
    }
    h.meGusta = r.meGusta;
    h.leGusta = si;
    if (!usuario) guardarLocal(LLAVE_GUSTA, JSON.stringify(si ? [...new Set([...gustanLocal(), h.id])] : gustanLocal().filter(x => x !== h.id)));
    pintar();
    anunciar(si ? `${primerNombre(h.autor)} sabrá que su historia gustó.` : 'Quité su me gusta.');
  };
  pintar();
  return b;
}

/* ---------- Tarjeta: compacta; al tocarla la historia se abre en grande ---------- */
const lineaAutor = (h) => `${esc(h.autor)}${h.edad ? ', ' + h.edad : ''}${h.comuna ? ' · ' + esc(h.comuna) : ''}`;
const etiquetaHistoria = (h) => h.estado === 'en revisión' ? '<span class="leccion-nueva hist-espera">En revisión</span>' : h.nueva ? '<span class="leccion-nueva">Nueva</span>' : '';

function tarjetaHistoria(h, alBorrar) {
  const t = el(`<button type="button" class="hist-card" id="${esc(h.id)}">
      <span class="hist-cabeza">
        ${avatar(h, 76)}
        <span class="hist-quien">
          ${etiquetaHistoria(h)}
          <span class="hist-titulo">${esc(h.titulo)}</span>
          <span class="hist-autor">${lineaAutor(h)}</span>
        </span>
      </span>
      ${h.resumen ? `<span class="hist-resumen">${esc(h.resumen)}</span>` : ''}
      <span class="hist-card-pie">
        <span class="hist-card-escuchar">${icono('play', 26)}Escuchar${h.segundos ? ` · ${textoMinutos(h.segundos)}` : ''}</span>
        <span class="hist-card-gusta"><span class="hist-corazon-ico">${icono('heart', 24)}</span><span class="hist-card-n">${h.meGusta}</span><span class="sr-only">me gusta</span></span>
      </span>
    </button>`);
  t.onclick = () => abrirHistoria(h, t, alBorrar);
  return t;
}

// Al cerrar la ventana, lo que suena se detiene y la tarjeta muestra los me gusta al día
function cerrarHistoria() {
  const d = $('#dlg-historia');
  if (d?.open) d.close();
}

function abrirHistoria(h, tarjeta, alBorrar) {
  const d = $('#dlg-historia');
  if (!d || typeof d.showModal !== 'function') return;
  const mia = !!usuario && h.autorId === usuario.id;
  const enRevision = h.estado === 'en revisión';
  const caja = $('#dlg-historia-caja');
  caja.innerHTML = `
    <button type="button" class="pildora hist-dlg-cerrar">${icono('x', 22)}Cerrar</button>
    <div class="hist-dlg-cabeza">
      ${avatar(h, 104)}
      <div class="hist-quien">
        ${etiquetaHistoria(h)}
        <h2 class="t2" id="dlg-historia-t">${esc(h.titulo)}</h2>
        <p class="hist-autor">${lineaAutor(h)}${h.segundos ? ' · ' + textoMinutos(h.segundos) : ''}</p>
      </div>
    </div>
    ${h.aviso ? `<p class="hist-aviso">${esc(h.aviso)}</p>` : ''}
    <div class="hist-dlg-reproductor"></div>
    <div class="hist-pie"></div>
    ${h.texto ? `<section class="hist-dlg-texto" aria-labelledby="dlg-historia-leer"><h3 class="ceja" id="dlg-historia-leer">La historia</h3><p>${esc(h.texto)}</p></section>` : ''}`;
  caja.querySelector('.hist-dlg-reproductor').replaceWith(reproductorHistoria(h));
  caja.querySelector('.hist-dlg-cerrar').onclick = cerrarHistoria;
  const pie = caja.querySelector('.hist-pie');
  if (!mia) pie.append(botonMeGusta(h));
  else {
    if (!enRevision) pie.append(el(`<p class="hist-mia">${icono('heart', 26)}${h.meGusta ? textoMeGusta(h.meGusta) : 'Todavía sin me gusta'}</p>`));
    const borrar = el('<button type="button" class="btn btn-s btn-sm hist-borrar">Borrar</button>');
    borrar.onclick = () => { cerrarHistoria(); borrarHistoria(h, tarjeta, alBorrar); };
    pie.append(borrar);
  }
  // Atrás del navegador con la historia abierta: se cierra la ventana (solo mientras está abierta)
  window.addEventListener('popstate', cerrarHistoria);
  d.onclose = () => {
    window.removeEventListener('popstate', cerrarHistoria);
    callar();   // corta la historia y también la lectura en voz alta
    const n = tarjeta?.querySelector('.hist-card-n');
    if (n) n.textContent = h.meGusta;
    if (tarjeta?.isConnected && !tarjeta.hidden) tarjeta.focus({ preventScroll: true });
  };
  // Tocar fuera de la ventana también la cierra
  d.onclick = (e) => { if (e.target === d) cerrarHistoria(); };
  d.showModal();
  caja.scrollTop = 0;
  d.scrollTop = 0;
  caja.querySelector('.hist-play')?.focus();
}

// Borrar: la historia se esconde y por 10 segundos se puede deshacer; recién ahí se borra de verdad
function borrarHistoria(h, t, alBorrar) {
  pausarHistoria();
  const aviso = el(`<div class="hist-deshacer" role="status"><span>Borró «${esc(h.titulo)}».</span><button type="button" class="btn btn-p btn-sm">Deshacer</button></div>`);
  t.hidden = true;
  t.after(aviso);
  anunciar('Borró su historia. Si fue un error, toque «Deshacer» en los próximos 10 segundos.');
  const reloj = setTimeout(async () => {
    const r = await post('/api/borrar-historia', { id: h.id });
    aviso.remove();
    if (r?.ok) return alBorrar();
    t.hidden = false;
    hablar(r?.error || 'No pude borrarla. Inténtelo de nuevo.').catch(() => {});
  }, 10000);
  aviso.querySelector('button').onclick = () => { clearTimeout(reloj); aviso.remove(); t.hidden = false; t.focus(); anunciar('Listo, su historia sigue ahí.'); };
  aviso.querySelector('button').focus();
}


/* ---------- H1 · Escuchar ---------- */
async function flujoHistorias(g, { id } = {}) {
  cerrarHistoria();
  pintarJovenUsuario();
  $('#hist-contar').onclick = () => (usuario ? abrir('contar-historia') : avisarAntes('registro'));
  const lista = $('#hist-lista'), mias = $('#hist-mias'), buscador = $('#hist-buscador');
  buscador.value = '';   // antes de cargar: lo que escriba mientras espera no se le borra
  const r = await pensar(get('/api/historias'));
  vigente(g);
  if (!Array.isArray(r)) {
    $('#hist-mias-caja').hidden = true;
    $('#hist-cuenta').textContent = '';
    lista.innerHTML = '';
    const caja = el(`<div class="vacio hist-vacio"><p>${esc(r?.error || SIN_CONEXION)}</p></div>`);
    caja.append(boton('Intentar de nuevo', 'btn-p btn-md', () => abrir('historias'), 'repeat'));
    lista.append(caja);
    return;
  }
  let todas = r;
  // Busca en el título, quién la cuenta, la comuna, el resumen y el texto (sin importar tildes)
  const calza = (h) => {
    const palabras = normal(buscador.value).split(' ').filter(p => p.length > 1);
    if (!palabras.length) return true;
    const donde = normal([h.titulo, h.autor, h.comuna, h.resumen, h.texto].filter(Boolean).join(' '));
    return palabras.every(p => donde.includes(p));
  };
  const pintar = () => {
    const propias = todas.filter(h => usuario && h.autorId === usuario.id);
    // Igual que las guías: primero las nuevas y después las más queridas
    const otras = todas.filter(h => !propias.includes(h)).sort((a, b) => !!b.nueva - !!a.nueva || b.meGusta - a.meGusta);
    const buscando = !!buscador.value.trim();
    const hallas = otras.filter(calza);
    const tarjeta = (h) => tarjetaHistoria(h, () => {
      todas = todas.filter(x => x !== h);
      pintar();
      anunciar('Su historia se borró.');
      cuidarFoco(tituloVisible());
    });
    $('#hist-mias-caja').hidden = !propias.length || buscando;
    mias.replaceChildren(...propias.map(tarjeta));
    const n = (k) => k === 1 ? '1 historia' : k + ' historias';
    $('#hist-cuenta').textContent = buscando ? `${n(hallas.length)} con «${buscador.value.trim()}»` : otras.length ? `${n(otras.length)} · las nuevas y las más queridas primero` : '';
    lista.replaceChildren(...hallas.map(tarjeta));
    if (buscando && !hallas.length) {
      const caja = el(`<div class="vacio hist-vacio"><p>No encontré historias con «${esc(buscador.value.trim())}». Pruebe con otra palabra.</p></div>`);
      caja.append(boton('Ver todas las historias', 'btn-s btn-md', () => { buscador.value = ''; pintar(); buscador.focus(); }));
      lista.append(caja);
    } else if (!otras.length) lista.append(el(`<div class="vacio hist-vacio"><p>${propias.length ? 'Todavía no hay historias de otras personas.' : 'Todavía no hay historias. ¿Se anima a contar la primera?'}</p></div>`));
  };
  buscador.oninput = pintar;
  buscador.onchange = () => { if (normal(buscador.value)) window.MEDICION?.evento(lista.querySelector('.hist-card') ? 'busqueda_con_resultado' : 'busqueda_sin_resultado'); };
  $('#hist-buscar').onsubmit = (e) => { e.preventDefault(); pintar(); anunciar($('#hist-cuenta').textContent); };
  pintar();
  if (!id) return;
  // Llegó con el link de WhatsApp: directo a esa historia, abierta en grande
  const h = todas.find(x => x.id === id);
  const t = document.getElementById(id);
  if (!h || !t) return void hablar('Esa historia ya no está disponible, pero puede escuchar estas otras.').catch(() => {});
  t.scrollIntoView({ block: 'center', behavior: 'instant' });
  abrirHistoria(h, t, () => { todas = todas.filter(x => x !== h); pintar(); });
}

/* ---------- H2 · Contar ---------- */
const TIPOS_GRABACION = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];
const puedeGrabar = () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);

// Graba la voz de verdad (no solo el dictado). → { archivo, segundos }, grabado o elegido del celular
function grabarHistoria(g) {
  const mic = $('#h2-mic'), btnG = $('#h2-grabar'), btnT = $('#h2-terminar'), btnR = $('#h2-reiniciar'), aviso = $('#h2-aviso'), subir = $('#h2-archivo');
  let rec = null, flujo = null, trozos = [], bytes = 0, segundos = 0, lleno = false, pidiendo = false;
  const estado = () => (rec ? rec.state : 'inactive');
  const decirAviso = (t) => { aviso.textContent = t; aviso.hidden = !t; if (t) anunciar(t); };
  const pintar = () => {
    const graba = estado() === 'recording';
    micEstado(mic, graba ? 'rec' : 'idle');
    $('#h2-tiempo').textContent = minSeg(segundos);
    $('#h2-estado').textContent = graba ? 'Grabando' : lleno ? 'Llegó al máximo' : rec ? 'En pausa' : 'Listo para grabar';
    btnG.hidden = lleno || !puedeGrabar();
    btnG.innerHTML = graba ? `${icono('pause', 26)}<span>Pausar</span>` : `${icono('mic', 26)}<span>${rec ? 'Seguir grabando' : 'Empezar a grabar'}</span>`;
    btnT.hidden = !rec;
    btnR.hidden = !rec || graba;
    $('#h2-subir-caja').hidden = $('#h2-subir-m').hidden = !!rec;
  };
  const apagar = () => {
    clearInterval(relojGrabacion);
    grabando = false;
    flujo?.getTracks().forEach(t => t.stop());
    flujo = null;
  };
  const pausar = () => {
    if (estado() === 'recording') rec.pause();
    clearInterval(relojGrabacion);
    grabando = false;
    setEstado(null);
    pintar();
  };
  const tope = () => {
    lleno = true;
    pausar();
    decirAviso('Llegó al largo máximo. Toque «Terminé» y la escuchamos juntos.');
  };
  const correr = () => {
    grabando = true;
    clearInterval(relojGrabacion);
    relojGrabacion = setInterval(() => { segundos++; $('#h2-tiempo').textContent = minSeg(segundos); if (segundos >= HISTORIA_MAX_SEG) tope(); }, 1000);
    setEstado('escuchando');
    pintar();
  };
  const tocar = async () => {
    if (lleno || pidiendo) return;
    if (estado() === 'recording') return pausar();
    callar();
    decirAviso('');
    if (rec) { rec.resume(); return correr(); }
    pidiendo = true;
    try {
      const f = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
      if (g !== generacion) return f.getTracks().forEach(t => t.stop());   // se fue mientras daba el permiso
      flujo = f;
      const mimeType = TIPOS_GRABACION.find(t => MediaRecorder.isTypeSupported(t));
      rec = new MediaRecorder(f, { ...(mimeType && { mimeType }), audioBitsPerSecond: 48000 });
      rec.ondataavailable = (e) => {
        trozos.push(e.data);
        bytes += e.data.size;
        if (bytes > HISTORIA_MAX_BYTES * 0.95 && !lleno) tope();   // algunos iPhone graban más pesado de lo pedido
      };
      // Se cortó el micrófono (una llamada, se desconectó): lo grabado se conserva
      f.getAudioTracks()[0].onended = () => { if (!lleno && rec) { lleno = true; pausar(); decirAviso('El micrófono se cortó, pero guardé lo que alcanzó a contar. Toque «Terminé».'); } };
      rec.start(1000);
      correr();
    } catch (e) {
      console.warn('[SABERES] grabar historia:', e.name);
      window.VIGIA?.mic(e.name);
      window.MEDICION?.evento('microfono_fallo');
      rec = null;
      apagar();
      pintar();
      decirAviso('No pude usar el micrófono. Revise que le haya dado permiso a la página, o suba un audio que ya tenga grabado.');
    } finally { pidiendo = false; }
  };

  return cancelable((resolver) => {
    soltarGrabadora = () => {
      if (rec) { rec.ondataavailable = rec.onstop = null; if (estado() !== 'inactive') rec.stop(); }
      apagar();
      soltarGrabadora = null;
    };
    mic.onclick = btnG.onclick = tocar;
    btnR.onclick = () => abrir('contar-historia', {}, { desdeVolver: true });
    btnT.onclick = () => {
      if (segundos < 5) { pausar(); return decirAviso('Es muy cortita. Siga contando y, cuando acabe, toque «Terminé».'); }
      btnT.disabled = true;
      const entregar = () => {
        const tipo = rec.mimeType || 'audio/webm';
        soltarGrabadora();
        resolver({ archivo: new File(trozos, /mp4/.test(tipo) ? 'historia.m4a' : /ogg/.test(tipo) ? 'historia.ogg' : 'historia.webm', { type: tipo.split(';')[0] }), segundos });
      };
      if (estado() === 'inactive') return entregar();
      rec.onstop = entregar;
      rec.stop();
    };
    subir.onchange = () => {
      const archivo = subir.files[0];
      subir.value = '';
      if (!archivo) return;
      if (archivo.size > HISTORIA_MAX_BYTES && !modoMock) return decirAviso('Ese audio es muy pesado para subirlo aquí. ¿Me la cuenta grabando en esta misma página?');
      soltarGrabadora();
      resolver({ archivo, segundos: 0 });
    };
    btnT.disabled = false;
    decirAviso(puedeGrabar() ? '' : 'Este navegador no puede grabar. Suba un audio que ya tenga grabado.');
    mic.hidden = !puedeGrabar();
    pintar();
  });
}

function mostrarParteHistoria(id) {
  ['h2-parte-grabar', 'h2-parte-espera', 'h2-parte-lista', 'h2-parte-fin'].forEach(x => { $('#' + x).hidden = x !== id; });
  window.scrollTo({ top: 0, behavior: 'instant' });
  $(`#${id} [tabindex="-1"]`)?.focus({ preventScroll: true });
}

async function flujoContarHistoria(g) {
  if (!requiereUsuario()) return;
  mostrarParteHistoria('h2-parte-grabar');
  hablar('Cuénteme una historia. Puede ser un recuerdo, una anécdota o lo que quiera. Otras personas van a escuchar su voz, tal como usted la cuente.').catch(() => {});
  let h = null;
  while (!h) {
    const { archivo, segundos } = await grabarHistoria(g);
    mostrarParteHistoria('h2-parte-espera');
    try {
      if (modoMock) {
        h = await window.MOCK.api('POST', '/api/subir-historia', { audio: URL.createObjectURL(archivo), segundos }, usuario);
      } else {
        const datos = new FormData();
        datos.append('archivo', archivo);
        h = await cancelable((ok, mal) => { enviarArchivo(datos, () => {}, '/api/subir-historia').then(ok, mal); });
      }
      vigente(g);
      if (!h || h.error || !h.id) throw Object.assign(new Error(h?.error || 'sin historia'), { paraPersona: h?.error, politica: h?.politica });
    } catch (e) {
      if (e === CANCELADO || g !== generacion) throw CANCELADO;
      console.warn('[SABERES] subir historia:', e.message);
      h = null;
      mostrarParteHistoria('h2-parte-grabar');
      const aviso = e.paraPersona || SIN_CONEXION;
      // grabarHistoria() parte borrando el aviso: se muestra apenas queda lista
      setTimeout(() => { if (g === generacion) { $('#h2-aviso').textContent = aviso; $('#h2-aviso').hidden = false; } }, 0);
      anunciar(aviso);
      hablar(aviso).catch(() => {});
    }
  }

  // Escucharla, ponerle el nombre que quiera y publicarla
  const titulo = $('#h2-titulo'), publicar = $('#h2-publicar'), otra = $('#h2-otra'), aviso2 = $('#h2-aviso2');
  titulo.value = h.titulo;
  $('#h2-reproductor').replaceChildren(reproductorHistoria(h));
  $('#h2-revision').hidden = !h.aviso;
  $('#h2-revision').textContent = h.aviso || '';
  $('#h2-texto').textContent = h.texto;
  aviso2.hidden = true;
  $('#h2-permiso').replaceChildren();
  $('#h2-publicar').parentElement.hidden = false;
  mostrarParteHistoria('h2-parte-lista');
  hablar(`Así quedó su historia. Le puse «${h.titulo}». Puede cambiarle el nombre, escucharla y publicarla.${h.aviso ? ' ' + h.aviso : ''}`).catch(() => {});
  let r = null;
  while (!r?.ok) {
    publicar.disabled = otra.disabled = false;
    const que = await cancelable((resolver) => { publicar.onclick = () => resolver('publicar'); otra.onclick = () => resolver('otra'); });
    publicar.disabled = otra.disabled = true;
    callar();
    if (que === 'otra') {
      post('/api/borrar-historia', { id: h.id }).catch(() => {});
      return abrir('contar-historia', {}, { desdeVolver: true });
    }
    // Mientras pregunta por el permiso, solo están los botones de esa pregunta
    const fila = publicar.parentElement;
    fila.hidden = !usuario.consentimiento;
    r = await publicarConPermiso(g, '/api/publicar-historia', { id: h.id, titulo: titulo.value.trim() }, 'Su historia se va a mostrar en SABERES con su nombre y su voz.');
    fila.hidden = false;
    if (r === 'ahora no') {
      aviso2.textContent = 'Su historia no se publicó. Si cambia de idea, toque «Publicar mi historia».';
      aviso2.hidden = false;
      publicar.focus();
      continue;
    }
    if (!r?.ok) {
      aviso2.textContent = r?.error || 'No pude publicarla. Inténtelo de nuevo.';
      aviso2.hidden = false;
      hablar(aviso2.textContent).catch(() => {});
    }
  }
  const espera = r.estado === 'en revisión';
  $('#h2-fin-titulo').textContent = espera ? 'Recibimos su historia.' : 'Su historia ya se puede escuchar.';
  $('#h2-fin-texto').textContent = espera ? 'Apenas una persona del equipo la apruebe, quedará en Historias.'
    : usuario.telefono ? 'Le avisaremos por WhatsApp cuando a alguien le guste.' : 'En Historias verá a cuántas personas les gusta.';
  $('#h2-fin-tarjeta').innerHTML = `<div class="gcard gcard-grande tono-vida">
      <span class="gcard-arriba"><span class="etq">${espera ? 'En revisión' : 'Publicada hoy'}</span><span class="etq">Historia</span></span>
      <span class="gcard-t">${esc(titulo.value.trim() || h.titulo)}</span>
      <span class="gcard-pie"><span class="gcard-autor">${esc(usuario.nombre)}<span>${h.segundos ? textoMinutos(h.segundos) : 'Con su voz'}</span></span><span class="flecha-circ">${icono('audifonos', 26)}</span></span>
    </div>`;
  mostrarParteHistoria('h2-parte-fin');
  await hablar(`${$('#h2-fin-titulo').textContent} ${$('#h2-fin-texto').textContent} ¡Gracias por contarla, ${primerNombre(usuario.nombre)}!`);
}
