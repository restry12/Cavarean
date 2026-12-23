/* =========================================================
   SABERES · Medición de uso
   Cuánto tiempo activo pasa la persona en cada pantalla, guía y paso, y qué historias escucha.
   Contrato y decisiones: docs/superpowers/specs/2026-12-22-trackers-design.md

   - Todo se suma aquí y se manda como total acumulado a /api/medir: repetir un envío no cuenta doble.
   - Nunca molesta: si algo falla, no se ve ni se oye nada y ninguna pantalla espera por esto.
   - Nunca guarda lo que la persona dice, escribe o busca.
   - Apagada con ?mock, ?demo y ?recorrido, y si la persona no quiere participar.
   Se carga antes que app.js: lee su estado (audioActual, reconActual…) recién al medir.
   También la usa la casa (/hogar), que es otra página: ir y volver es la misma visita.
   ========================================================= */
'use strict';

window.MEDICION = (() => {
  const LATIDO = 1000;                    // cada cuánto se suma
  const HUECO = 5000;                     // un latido más largo que esto no se cree (equipo dormido, reloj frenado): se bota
  const SIN_TOCAR = 60 * 1000;            // sin tocar nada, sigue activa hasta 60 s
  const VOZ_OLVIDADA = 15 * 60 * 1000;    // voz del navegador o micrófono pegados sin que nadie toque: deja de contar
  const VISITA_NUEVA = 30 * 60 * 1000;    // tras 30 min sin actividad empieza otra visita
  const PRIMER_ENVIO = 3 * 1000;          // para el servidor la visita empieza cuando llega el primero: va luego
  const CADA_ENVIO = 30 * 1000;
  const ESPERA_FALLA = 60 * 1000, ESPERA_MAX = 15 * 60 * 1000;
  const TOPE_CUERPO = 60000;              // fetch con keepalive admite 64 KB
  const TOPE_MS = 12 * 60 * 60 * 1000;
  const MAX_PANTALLAS = 40, MAX_LISTA = 30, MAX_PASOS = 60;
  const DE_PASO = 'saberes-visita';       // en esta pestaña: la visita, al pasar entre la página y la casa
  const NO_PARTICIPA = 'saberes-medicion';   // «no»: en este aparato alguien la apagó; vale también sin sesión

  const params = new URLSearchParams(location.search);
  const SIMULADA = params.get('mock') === '1' || params.has('demo') || params.has('recorrido');

  // Las variables de app.js no existen hasta que carga (y leerlas antes lanza un error)
  const leer = (fn) => { try { return fn(); } catch (e) { return undefined; } };
  const seguro = (fn) => (...a) => { try { return fn(...a); } catch (e) { /* medir nunca interrumpe a la persona */ } };
  const ahora = () => performance.now();   // no cambia si alguien mueve la hora del aparato
  const entero = (ms) => Math.min(TOPE_MS, Math.round(ms));

  function uuid() {
    const c = window.crypto;
    if (c?.randomUUID) return c.randomUUID();   // no existe sin https ni en navegadores antiguos
    const b = c?.getRandomValues ? c.getRandomValues(new Uint8Array(16)) : Uint8Array.from({ length: 16 }, () => Math.random() * 256);
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
    return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-');
  }

  function aparato() {
    if (!matchMedia('(pointer: coarse)').matches) return 'computador';
    return Math.min(screen.width, screen.height) < 600 ? 'celular' : 'tablet';
  }

  // Por dónde llegó: el enlace que tocó o la página de donde viene. De esa página se guarda solo el tipo, no la dirección
  const deDonde = () => {
    const fuente = (params.get('utm_source') || '').toLowerCase();
    const campana = (params.get('utm_campaign') || '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 40) || null;
    let sitio = '';
    try { sitio = document.referrer ? new URL(document.referrer).hostname.toLowerCase() : ''; } catch (e) { /* sin página anterior */ }
    const tipo = (x) => (/whatsapp|^wa\.me$/.test(x) ? 'whatsapp'
      : /(^|\.)(facebook|instagram|tiktok|youtube|linkedin|twitter|threads)(\.|$)|^(t\.co|x\.com|fb|ig)$/.test(x) ? 'redes'
        : /(^|\.)(google|bing|duckduckgo|yahoo|ecosia)(\.|$)/.test(x) ? 'buscador' : '');
    const origen = params.has('codigo') ? 'convenio' : fuente ? tipo(fuente) || 'campana'
      : params.has('guia') || params.has('historia') ? 'compartido'
        : !sitio || sitio === location.hostname || /(^|\.)transbank\.cl$/.test(sitio) ? 'directo' : tipo(sitio) || 'otro';
    return { origen, campana };
  };

  /* ---------- Estado ---------- */
  // Dónde está la persona: sigue valiendo aunque empiece otra visita
  let enPantalla = '', enGuia = null, enPaso = 0;   // enGuia: { id, total, sesion }
  // version sube con cada cambio; ok = hasta qué versión recibió el servidor (cada guía, paso, etc. lleva la suya)
  let visita = Object.assign(visitaNueva(null, null), leer(deDonde));
  let apagada = false;
  let porSaber = leer(() => localStorage.getItem(NO_PARTICIPA)) === 'no';   // alguien la apagó aquí: hasta saber quién es, no se mide
  let epoca = 0;                          // sube al cambiar de persona: un audio de la anterior no se le anota a la nueva
  let reloj = null, visible = !document.hidden;
  let marca = ahora(), marcaFecha = Date.now();
  let toque = visible ? marca : -Infinity;            // abrir la página cuenta como un toque
  let actividad = marca, actividadFecha = marcaFecha;
  let ignorarScroll = 0;
  let ultimoEnvio = marca, noAntes = 0, fallas = 0;

  function visitaNueva(dueno, token) {
    return { id: uuid(), dueno, token, aparato: aparato(), origen: 'directo', campana: null, voz: false, activoMs: 0, pantallas: {},
      guias: [], historias: [], eventos: [], version: 0, ok: 0, enviando: 0, enviandoDesde: 0 };
  }
  const empezarVisita = (dueno, token) => { visita = visitaNueva(dueno, token); ultimoEnvio = ahora(); };
  const cambio = (...cosas) => { visita.version++; cosas.forEach((x) => { x.v = visita.version; }); };
  const detenida = () => SIMULADA || apagada || porSaber || !!leer(() => modoMock);

  /* ---------- ¿Está activa? ---------- */
  const suena = (a) => !!a && !a.paused && !a.ended && a.readyState > 2;
  const enPagina = [document.getElementsByTagName('audio'), document.getElementsByTagName('video')];   // colecciones vivas
  const suenaAudio = () => suena(leer(() => audioActual?.audio)) || suena(leer(() => historiaSonando?.audio))
    || enPagina.some((lista) => Array.prototype.some.call(lista, (a) => !a.muted && suena(a)));
  const hablaNavegador = () => 'speechSynthesis' in window && speechSynthesis.speaking && !speechSynthesis.paused;
  const escucha = () => !!leer(() => reconActual) || !!leer(() => grabando) || leer(() => grabadoraArchivo?.state) === 'recording';

  function estaActiva(t) {
    const quieta = t - toque;
    const voz = escucha() || hablaNavegador();
    if ((voz && quieta < VOZ_OLVIDADA) || suena(leer(() => audioActual?.audio))) {
      if (!visita.voz) { visita.voz = true; cambio(); }
      return true;
    }
    return quieta < SIN_TOCAR || suenaAudio();
  }

  // Hubo actividad: si la última fue hace más de 30 min, esta ya es otra visita (de la misma persona)
  function anotarActividad(t) {
    const f = Date.now(), sin = Math.max(t - actividad, f - actividadFecha);
    actividad = t;                        // antes de enviar(), que vuelve a medir
    actividadFecha = f;
    if (sin <= VISITA_NUEVA) return;
    enviar();
    empezarVisita(visita.dueno, visita.token);
  }

  /* ---------- Sumar tiempo ---------- */
  function medir() {
    const t = ahora(), f = Date.now(), dt = t - marca;
    const hueco = dt > HUECO || Math.abs(f - marcaFecha - dt) > HUECO;   // se durmió el equipo o cambió la hora
    if (hueco && toque <= marca) toque = -Infinity;                     // al despertar, espera a que toque algo
    marca = t;
    marcaFecha = f;
    if (detenida() || !visible || !estaActiva(t)) return;
    anotarActividad(t);
    if (hueco || dt <= 0) return;
    visita.activoMs += dt;
    if (enPantalla) {
      const p = visita.pantallas, n = Object.keys(p).length;
      const cual = enPantalla in p || n < MAX_PANTALLAS - 1 ? enPantalla : 'otras';
      p[cual] = (p[cual] || 0) + dt;
    }
    const s = sesionGuia();
    if (s) {
      s.activoMs += dt;
      const paso = pasoDe(s);
      if (paso) paso.activoMs += dt;
      cambio(s, ...(paso ? [paso] : []));
    } else cambio();
  }

  function latido() {
    medir();
    quizasEnviar();
  }

  function andar() {
    clearInterval(reloj);
    reloj = visible ? setInterval(seguro(latido), LATIDO) : null;   // escondida no gasta batería
  }

  /* ---------- Guías ---------- */
  // La sesión de la guía abierta. Volver a una guía que no terminó sigue la misma sesión
  function sesionGuia() {
    if (!enGuia) return null;
    if (enGuia.sesion && visita.guias.includes(enGuia.sesion)) return enGuia.sesion;
    let s = visita.guias.find((x) => x.guiaId === enGuia.id && !x.terminada);
    if (!s && visita.guias.length < MAX_LISTA) {
      s = { id: uuid(), guiaId: enGuia.id, activoMs: 0, pasosTotal: enGuia.total, pasoMax: enPaso, ayudas: 0, terminada: false, pasos: {}, v: 0, ok: 0 };
      visita.guias.push(s);
      cambio(s);
    }
    enGuia.sesion = s || null;
    return enGuia.sesion;
  }
  function pasoDe(s) {
    if (enPaso && !s.pasos[enPaso]) s.pasos[enPaso] = { activoMs: 0, ayudas: 0, v: 0, ok: 0 };
    return enPaso ? s.pasos[enPaso] : null;
  }
  const numero = (n) => Math.max(0, Math.min(MAX_PASOS, Math.floor(Number(n)) || 0));

  function guia(g) {
    medir();
    enPaso = 0;
    enGuia = g?.id ? { id: String(g.id), total: numero(g.pasos?.length), sesion: null } : null;
    if (!detenida()) sesionGuia();
  }

  function paso(n, total) {
    medir();
    enPaso = numero(n);
    if (!enGuia) return;
    if (total) enGuia.total = numero(total);
    const s = detenida() ? null : sesionGuia();
    if (!s) return;
    s.pasosTotal = enGuia.total;
    s.pasoMax = Math.max(s.pasoMax, enPaso);
    cambio(s);
  }

  // enPasoActual = false: preguntó por la guía entera, no por el paso en que va
  function ayuda(enPasoActual = true) {
    medir();
    const s = detenida() ? null : sesionGuia();
    if (!s) return;
    s.ayudas++;
    const p = enPasoActual ? pasoDe(s) : null;
    if (p) p.ayudas++;
    cambio(s, ...(p ? [p] : []));
  }

  function terminada() {
    medir();
    const s = detenida() ? null : sesionGuia();
    if (!s || s.terminada) return;
    s.terminada = true;
    s.pasoMax = Math.max(s.pasoMax, s.pasosTotal);
    enPaso = 0;                           // lo que siga mirando es tiempo de la guía, no del último paso
    cambio(s);
  }

  /* ---------- Pantallas ---------- */
  function pantalla(id) {
    medir();
    if (!/^[a-z-]{1,40}$/.test(id)) return;
    enPantalla = id;
    enGuia = null;                        // quien abre una guía llama después a guia()
    enPaso = 0;
    ignorarScroll = marca + 1000;         // la página sube sola al cambiar de pantalla: eso no es la persona
  }

  /* ---------- Historias ---------- */
  // Cuenta lo que de verdad sonó (también con la pantalla apagada). Adelantar la barra no suma.
  function historia(h, audio) {
    if (SIMULADA || !h?.id || !audio) return;
    let pos = null, cuando = 0, mia = -1, s = null;
    const contar = () => {
      const p = audio.currentTime, t = ahora();
      const antes = pos, van = (t - cuando) / 1000 * (audio.playbackRate || 1);
      pos = audio.seeking ? null : p;
      cuando = t;
      if (antes === null || pos === null || mia !== epoca || detenida()) return;
      const d = p - antes;
      if (d <= 0 || d > van * 1.25 + 0.5) return;   // más de lo que alcanzó a sonar: fue un salto
      anotarActividad(t);
      if (!visita.historias.includes(s)) s = sesionHistoria(String(h.id));
      if (!s) return;
      const total = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : Number(h.segundos) || 0;
      s.escuchadoMs += d * 1000 / (audio.playbackRate || 1);
      if (total) s.hastaPct = Math.max(s.hastaPct, Math.min(100, Math.round(p / total * 100)));
      cambio(s);
      if (!visible) quizasEnviar();
    };
    const oir = (evento, fn) => audio.addEventListener(evento, seguro(fn));
    oir('play', () => { mia = epoca; pos = audio.seeking ? null : audio.currentTime; cuando = ahora(); });
    oir('timeupdate', () => { if (!audio.paused || audio.ended) contar(); });
    oir('seeking', () => { pos = null; });
    ['pause', 'ended'].forEach((e) => oir(e, () => { contar(); pos = null; }));
  }

  // Cerrar y volver a abrir una historia a medias sigue la misma; si ya la oyó entera, es otra vez
  function sesionHistoria(id) {
    let s = visita.historias.find((x) => x.historiaId === id && x.hastaPct < 95);
    if (!s && visita.historias.length < MAX_LISTA) {
      s = { id: uuid(), historiaId: id, escuchadoMs: 0, hastaPct: 0, v: 0, ok: 0 };
      visita.historias.push(s);
    }
    return s || null;
  }

  /* ---------- Eventos ---------- */
  function evento(tipo) {
    medir();
    if (detenida() || visita.eventos.length >= MAX_LISTA) return;
    const hubo = (t) => visita.eventos.some((e) => e.tipo === t);
    // El registro y los tropiezos, una vez por visita; empezar a enseñar, una vez hasta que publique
    if (/^(registro_|limite_gratis|microfono_fallo|sin_conexion)/.test(tipo) && hubo(tipo)) return;
    if (tipo === 'ensenar_empezado' && visita.eventos.filter((e) => /^ensenar_/.test(e.tipo)).pop()?.tipo === tipo) return;
    const e = { id: uuid(), tipo, v: 0, ok: 0 };
    visita.eventos.push(e);
    cambio(e);
  }

  /* ---------- Quién es ---------- */
  function identidad(u) {
    if (SIMULADA || leer(() => modoMock)) return;
    medir();
    porSaber = false;
    const dueno = u ? String(u.id || u.token || 'sin-id') : null, token = u?.token || null;
    if (visita.dueno === dueno) visita.token = token;
    else if (!visita.dueno) {             // entró: la visita que traía sin cuenta pasa a ser suya
      visita.dueno = dueno;
      visita.token = token;
      if (visita.version) cambio();
    } else {
      // Salió o entró otra persona. Lo de antes solo se manda con el token de antes, y solo si sigue sirviendo:
      // al salir ya no sirve (por eso app.js llama a enviar() antes de cerrar la sesión)
      if (dueno) enviar();
      epoca++;
      enGuia = null;
      enPaso = 0;
      empezarVisita(dueno, token);
    }
    // Lo apagó en otro aparato: aquí también vale cuando salga de su cuenta
    if (u?.medicion === false) leer(() => localStorage.setItem(NO_PARTICIPA, 'no'));
    apagar(u ? u.medicion === false : leer(() => localStorage.getItem(NO_PARTICIPA)) === 'no');
  }

  /* ---------- Ir a la casa y volver ---------- */
  // /hogar es otra página. La visita la acompaña en la pestaña, sin el token, para que siga siendo una sola
  const EN_CASA = /^\/hogar(\/|$)/.test(location.pathname);
  // Al volver con «atrás» desde la casa, app.js recarga la página al tiro: la visita también pasa por esa recarga
  let deVuelta = '';                      // 'espera' lo que dejó la casa, o ya la 'tomó'
  function dejarVisita() {
    if (deVuelta === 'espera') return;    // lo que dejó la casa sigue ahí para la página recargada
    sessionStorage.removeItem(DE_PASO);
    if (detenida() || !visita.version) return;
    sessionStorage.setItem(DE_PASO, JSON.stringify({ casa: EN_CASA || deVuelta === 'tomó', sin: Date.now() - actividadFecha, dejada: Date.now(),
      visita: { ...visita, token: null, enviando: 0 } }));
  }
  // alVolver: el navegador mostró esta misma página como estaba; solo sirve si es la misma visita de antes
  function tomarVisita(alVolver, intentos = 0) {
    const d = leer(() => JSON.parse(sessionStorage.getItem(DE_PASO)));
    // Al volver con «atrás», lo que dejó la casa puede llegar a esta página un momento después de mostrarse
    if (!d) { if (intentos) setTimeout(seguro(() => tomarVisita(alVolver, intentos - 1)), 150); return; }
    sessionStorage.removeItem(DE_PASO);
    const sin = d.sin + Math.max(0, Date.now() - d.dejada);
    if (!(d.casa || EN_CASA) || !(sin <= VISITA_NUEVA)) return;
    if (alVolver && (d.visita.id !== visita.id || d.visita.dueno !== visita.dueno)) return;
    visita = { ...d.visita, token: alVolver ? visita.token : null };
    if (alVolver) deVuelta = 'tomó';
  }

  function volver() {
    deVuelta = 'espera';
    setTimeout(() => { deVuelta = ''; }, 2000);
    tomarVisita(true, 6);
  }

  function apagar(si) {
    if (apagada === si) return;
    apagada = si;
    epoca++;
    if (enGuia) enGuia.sesion = null;
    empezarVisita(visita.dueno, visita.token);   // lo que no se mandó se bota; al volver, parte de cero
  }

  function activa(si) {
    medir();
    leer(() => (si ? localStorage.removeItem(NO_PARTICIPA) : localStorage.setItem(NO_PARTICIPA, 'no')));
    apagar(!si);
  }

  /* ---------- Mandar ---------- */
  // Va todo con su total: así un envío perdido o recortado se corrige solo con el siguiente. Si no cabe
  // (muchísimas guías en una visita), solo lo que cambió desde lo último que recibió el servidor
  function armar(v) {
    let soloNuevo = false, { guias, historias, eventos } = v;
    const elegidas = (lista) => lista.filter((x) => !soloNuevo || x.v > x.ok);
    const pasosDe = (s) => Object.entries(s.pasos).filter(([, p]) => !soloNuevo || p.v > p.ok);
    const pantallas = {};
    Object.entries(v.pantallas).forEach(([k, ms]) => { if (entero(ms)) pantallas[k] = entero(ms); });
    const texto = () => JSON.stringify({
      visita: { id: v.id, aparato: v.aparato, origen: v.origen, campana: v.campana, letra: Number(document.body.dataset.letra) || 0, voz: v.voz,
        vozLenta: !!leer(() => velocidadVoz < VOZ_NORMAL), activoMs: entero(v.activoMs) },
      pantallas,
      guias: guias.map((s) => ({ id: s.id, guiaId: s.guiaId, activoMs: entero(s.activoMs), pasosTotal: s.pasosTotal, pasoMax: s.pasoMax,
        ayudas: s.ayudas, terminada: s.terminada,
        pasos: Object.fromEntries(pasosDe(s).map(([n, p]) => [n, { activoMs: entero(p.activoMs), ayudas: p.ayudas }])) })),
      historias: historias.map((s) => ({ id: s.id, historiaId: s.historiaId, escuchadoMs: entero(s.escuchadoMs), hastaPct: s.hastaPct })),
      eventos: eventos.map((e) => ({ id: e.id, tipo: e.tipo }))
    });
    let cuerpo = texto(), entera = true;
    if (cuerpo.length > TOPE_CUERPO) {
      soloNuevo = true;
      [guias, historias, eventos] = [guias, historias, eventos].map(elegidas);
      cuerpo = texto();
    }
    while (cuerpo.length > TOPE_CUERPO && guias.length) { guias.pop(); entera = false; cuerpo = texto(); }   // el resto va en el próximo
    const van = [...guias, ...guias.flatMap((s) => pasosDe(s).map(([, p]) => p)), ...historias, ...eventos];
    if (entera) van.push(v);
    return { cuerpo, van };
  }

  function enviar() {
    medir();
    const v = visita, t = ahora();
    if (detenida() || v.version <= v.ok || t < noAntes || navigator.onLine === false) return;
    if (v.enviando === v.version && t - v.enviandoDesde < CADA_ENVIO) return;   // eso mismo ya va en camino
    const version = v.version, { cuerpo, van } = armar(v);
    v.enviando = version;
    v.enviandoDesde = ultimoEnvio = t;
    const headers = { 'Content-Type': 'application/json' };
    if (v.token) headers.Authorization = `Bearer ${v.token}`;
    // keepalive: alcanza a salir aunque se cierre la página (sendBeacon no puede llevar el token)
    fetch('/api/medir', { method: 'POST', headers, body: cuerpo, keepalive: true }).then((r) => {
      if (!r.ok) return fallo(r.headers.get('Retry-After'));
      van.forEach((x) => { x.ok = Math.max(x.ok, version); });
      fallas = 0;
    }).catch(() => fallo()).then(() => { if (v.enviando === version) v.enviando = 0; });
  }

  // Sin internet, límite o servidor caído: espera cada vez más (1, 2, 4… hasta 15 min)
  function fallo(segundos) {
    const pedida = (Number(segundos) || 0) * 1000;
    noAntes = ahora() + Math.min(ESPERA_MAX, Math.max(pedida, ESPERA_FALLA * 2 ** Math.min(fallas++, 4)));
  }

  function quizasEnviar() {
    const espera = visita.enviandoDesde ? CADA_ENVIO : PRIMER_ENVIO;
    if (ahora() - ultimoEnvio >= espera && !visita.enviando) enviar();
    else if (visita.enviando && ahora() - visita.enviandoDesde >= CADA_ENVIO) visita.enviando = 0;   // nunca respondió
  }

  /* ---------- Arranque ---------- */
  const tocar = () => { toque = ahora(); };
  let puntero = '';
  // Al esconderse, primero se suma lo que se vio; al volver, se parte de nuevo
  function mostrar(si) {
    if (si === visible) return;
    medir();
    visible = si;
    if (si) { marca = ahora(); marcaFecha = Date.now(); tocar(); } else enviar();   // volver a la página es un toque
    andar();
  }

  if (!SIMULADA) {
    const oir = (donde, eventos, fn) => eventos.forEach((e) => donde.addEventListener(e, fn, { passive: true, capture: true }));
    oir(document, ['pointerdown', 'click', 'keydown', 'wheel', 'touchmove', 'input'], tocar);
    // Al cambiar la página bajo un mouse quieto, algunos navegadores avisan un movimiento que no hubo
    oir(document, ['pointermove'], (e) => { const p = e.screenX + ',' + e.screenY; if (p !== puntero) { puntero = p; tocar(); } });
    oir(document, ['scroll'], () => { if (ahora() > ignorarScroll) tocar(); });
    oir(document, ['visibilitychange'], seguro(() => mostrar(!document.hidden)));
    // La apagó en la página de privacidad, en otra pestaña
    window.addEventListener('storage', seguro((e) => { if (e.key === NO_PARTICIPA && !visita.dueno) { medir(); apagar(e.newValue === 'no'); } }));
    window.addEventListener('pagehide', seguro(() => { mostrar(false); enviar(); dejarVisita(); }));
    window.addEventListener('pageshow', seguro((e) => { if (e.persisted) volver(); mostrar(!document.hidden); }));   // volvió con Atrás, sin recargar
    leer(() => tomarVisita(false));
    andar();
  }

  return Object.fromEntries(Object.entries({ pantalla, guia, paso, ayuda, terminada, historia, evento, identidad, activa, enviar })
    .map(([k, fn]) => [k, seguro(fn)]));
})();
