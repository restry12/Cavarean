/* =========================================================
   SABERES · Preguntas de aprendizaje
   Pocas preguntas para saber si una guía sirve: antes de empezar, al terminar y unos días después.
   No es un examen: siempre se pueden saltar («Ahora no») y nunca se dice que algo está mal.
   Si la red falla o tarda, la página sigue como si no hubiera preguntas, sin ningún aviso.
   Usa cosas de app.js (usuario, generacion, cancelable, hablar, escuchar…) solo al llamarse:
   por eso se carga antes que app.js, que la usa al arrancar.
   ========================================================= */
'use strict';

window.PREGUNTAS = (() => {
  const TIEMPO_PEDIR = 4000;     // traer preguntas: más que esto, no hay preguntas
  const TIEMPO_ENVIAR = 15000;   // guardar una respuesta: nadie la espera
  const ESPERA = 1200;           // lo más que espera la persona por una pregunta que no ha llegado
  const SALTAR = 'saltar';

  const NIVELES = ['Nada', 'Un poco', 'Más o menos', 'Bastante', 'Mucho'];
  const CUANTO_SABE = '¿Cuánto sabe de esto?';
  const AHORA_NO = 'Ahora no';
  const NO_ENTENDI = 'No le entendí bien. Puede tocar la respuesta que prefiera.';

  let pedido = null;               // { clave, promesa }: preguntas pedidas con tiempo
  let tarjeta = null;              // la pregunta de Inicio que se puede responder por el micrófono de Inicio
  const respondidas = new Set();   // en esta visita: aunque el envío vaya en camino, no se repite

  /* ---------- Red: callada, sin avisos ni cierre de sesión (por eso no usa pedirApi) ---------- */
  async function pedir(metodo, url, body, tiempo) {
    const ctrl = new AbortController();
    const reloj = setTimeout(() => ctrl.abort(), tiempo);
    try {
      let datos;
      if (modoMock) datos = await window.MOCK.api(metodo, url, body, usuario);
      else {
        const headers = { Authorization: `Bearer ${usuario.token}` };
        if (body) headers['Content-Type'] = 'application/json';
        const res = await fetch(url, { method: metodo, headers, body: body ? JSON.stringify(body) : undefined, signal: ctrl.signal, keepalive: !!body });
        datos = res.ok ? await res.json() : null;
      }
      return datos && !datos.error ? datos : null;
    } catch (e) {
      return null;
    } finally {
      clearTimeout(reloj);
    }
  }
  const conLimite = (promesa, ms) => Promise.race([promesa, pausa(ms).then(() => null)]);

  const clave = (guiaId, momento) => `${usuario?.id}:${guiaId}:${momento}`;
  function enviar(guiaId, momento, datos) {
    respondidas.add(clave(guiaId, momento));
    return pedir('POST', '/api/responder-guia', Object.assign({ guiaId, momento }, datos), TIEMPO_ENVIAR);
  }

  /* ---------- A quién se le pregunta ---------- */
  const enRecorrido = () => PARAMS.get('recorrido') === '1' || recorridoActivo();
  const conPreguntas = () => !!usuario && usuario.medicion !== false && !enRecorrido();
  // Ni las lecciones de vida (no tienen pasos) ni la guía propia: quien la enseña ya sabe
  const sirve = (guia) => conPreguntas() && !!guia?.id && !guia.leccion && (guia.pasos || []).length > 0 && !esMia(guia);

  // Pide las preguntas con tiempo, para que estén listas cuando toquen
  function preparar(guia) {
    pedido = sirve(guia) ? { clave: clave(guia.id), promesa: pedir('POST', '/api/preguntas-guia', { guiaId: guia.id }, TIEMPO_PEDIR) } : null;
  }
  async function traer(guia, espera) {
    if (pedido?.clave !== clave(guia.id)) preparar(guia);
    const { promesa } = pedido || {};
    pedido = null;
    const r = await conLimite(promesa, espera);
    if (!r?.activas) return null;
    const falta = (momento) => !respondidas.has(clave(guia.id, momento));
    return { antes: !!r.antes && falta('antes'), despues: !!r.despues && falta('despues'), comprension: falta('comprension') ? validas(r.comprension) : [] };
  }
  const validas = (lista) => (Array.isArray(lista) ? lista : []).filter(q => q?.pregunta && Array.isArray(q.opciones) && q.opciones.length > 1);

  /* ---------- Entender lo que se dice ---------- */
  const NO_AHORA = /\b(ahora no|no ahora|mas tarde|despues|otro dia|otro rato|no quiero|prefiero no|saltar|saltemos|paso)\b/;
  const ORDINALES = [/\b(primer|primero|primera|uno|1)\b/, /\b(segundo|segunda|dos|2)\b/, /\b(tercer|tercero|tercera|tres|3)\b/, /\b(cuarto|cuarta|cuatro|4)\b/, /\b(quinto|quinta|cinco|5)\b/];
  // «la segunda», «la número dos»: solo si es una frase corta que nombra una sola
  function ordinal(n, total) {
    if (n.split(' ').length > 4) return null;
    if (/\bultim[ao]\b/.test(n)) return total - 1;
    const dichos = ORDINALES.slice(0, total).map((re, i) => (re.test(n) ? i : -1)).filter(i => i >= 0);
    return dichos.length === 1 ? dichos[0] : null;
  }

  function entenderNivel(t) {
    const n = normal(t);
    if (NO_AHORA.test(n)) return SALTAR;
    if (/\b(mas o menos|masomenos|regular|ni mucho ni poco|algo|la mitad)\b/.test(n)) return 3;
    if (/\b(no (se )?(mucho|tanto|harto)|poco|poca|poquito|poquita|un pelo)\b/.test(n)) return 2;
    if (/\b(nada|cero|ni idea|no se|no tengo idea|ninguna idea|nunca)\b/.test(n)) return 1;
    if (/\b(mucho|muchisimo|hartisimo|todo|de todo|experto|experta)\b/.test(n)) return 5;
    if (/\b(harto|harta|bastante|bien)\b/.test(n)) return 4;
    const i = ordinal(n, 5);
    return i === null ? null : i + 1;
  }

  function entenderPractica(t) {
    const n = normal(t);
    if (/\b(todavia no|aun no|no todavia)\b/.test(n)) return 0;
    if (NO_AHORA.test(n) || /^no,? gracias\b/.test(n)) return SALTAR;
    if (/\bno (le |te |lo )?entien/.test(n)) return null;
    if (/\b(me|nos) resulto\b/.test(n) && !/\bno (me|nos) resulto\b/.test(n)) return 1;   // «no tuve problemas, me resultó»
    if (/^(no|nop|tampoco|ya no)\b|\bmal\b|\bno (me )?(resulto|quedo|salio|pude|lo hice|he podido)\b/.test(n)) return 0;
    if (/^(si|claro|obvio|por supuesto|ya)\b|\b(me|nos) (resulto|quedo|quedaron|salio|salieron)\b|\b(lo hice|rico|rica|perfecto)\b/.test(n)) return 1;
    return null;
  }

  const palabras = (s) => new Set(normal(s).split(' ').filter(w => w.length > 3));
  function entenderOpcion(opciones, t) {
    const n = normal(t);
    if (/\bahora no\b/.test(n) || /\b(no se|no me acuerdo)\b/.test(n)) return SALTAR;
    const i = ordinal(n, opciones.length);
    if (i !== null) return i;
    // La opción que más palabras comparte con lo dicho, si es una sola
    const dichas = palabras(t);
    const puntos = opciones.map(o => [...palabras(o)].filter(w => dichas.has(w)).length);
    const mejor = Math.max(...puntos);
    const i2 = puntos.indexOf(mejor);
    // Una sola palabra en común no basta, salvo que la opción no tenga más
    if (mejor > 0 && puntos.filter(p => p === mejor).length === 1 && mejor >= Math.min(2, palabras(opciones[i2]).size)) return i2;
    return NO_AHORA.test(n) ? SALTAR : null;
  }

  // En Inicio la persona puede estar pidiendo cualquier otra cosa, y manda la primera respuesta: solo vale
  // lo que no deja dudas (la opción tal cual, «sí» o «no», «la segunda» o «ahora no»)
  function respuestaClara(opciones, t) {
    const n = normal(t).replace(/[.,;:!?¡¿]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (/^(ahora no|no gracias|mas tarde|otro dia)$/.test(n)) return SALTAR;
    const limpio = (o) => normal(o.texto).replace(/[.,;:!?¡¿]+/g, ' ').replace(/\s+/g, ' ').trim();
    const igual = opciones.find(o => limpio(o) === n) || (/^(si|no)$/.test(n) && opciones.find(o => limpio(o).startsWith('si ') === (n === 'si') && opciones.length === 2));
    if (igual) return igual.valor;
    // «sí, me quedó rico», «no lo hice»: solo en la pregunta de sí o no
    if (opciones.length === 2 && /^(si|no) (me|nos|lo hice|lo hicimos|pude|he podido)\b/.test(n)) return entenderPractica(t);
    const solo = n.replace(/^(la|el) /, '').replace(/^(numero|opcion|respuesta) /, '');
    const i = solo.includes(' ') || n === 'uno' ? null : ordinal(solo, opciones.length);
    return i === null ? null : opciones[i].valor;
  }

  /* ---------- La pregunta en pantalla ---------- */
  // Una caja por ronda. Al salir de la pantalla (cancelarTodo) se quita sola
  function crearCaja(clase = '') {
    const caja = el(`<div class="saber papel ${clase}" role="group" aria-labelledby="saber-t"></div>`);
    pendientes.add(() => caja.remove());
    return caja;
  }

  // Escribe la pregunta y espera un toque o una palabra. Resuelve el valor elegido o SALTAR.
  // voz: se lee y se escucha (Guía y ¡Lo logró!). Sin voz es una tarjeta: no interrumpe ni mueve la pantalla
  function preguntar(g, caja, { ceja, intro = '', pregunta, opciones, entender, nota = '', voz = false }) {
    const seguida = caja.contains(document.activeElement);   // viene de responder la anterior aquí mismo
    caja.innerHTML = `<p class="ceja">${esc(ceja)}</p>${intro ? `<p>${esc(intro)}</p>` : ''}
      <h2 class="t3" id="saber-t" tabindex="-1">${esc(pregunta)}</h2>
      <ul class="saber-opciones"></ul>
      <p class="saber-aviso" role="status"></p>
      ${nota ? `<p class="chico">${esc(nota)}</p>` : ''}`;
    const aviso = caja.querySelector('.saber-aviso');
    return cancelable((resolver) => {
      let hecho = false;
      const fin = (v) => {
        if (hecho) return;
        hecho = true;
        tarjeta = null;
        caja.querySelectorAll('.btn').forEach(b => b.setAttribute('aria-busy', 'true'));   // mientras llega lo que sigue
        if (voz) { soltarEsperaMic(); detenerEscucha(); callar(); setEstado(null); }
        resolver(v);
      };
      const oir = (t) => {
        const v = entender(t);
        if (v === null) aviso.textContent = NO_ENTENDI; else fin(v);
        return v !== null;
      };
      opciones.forEach(({ texto, valor }) => {
        const li = document.createElement('li');
        li.append(boton(texto, 'btn-s btn-md', () => fin(valor)));
        caja.querySelector('ul').append(li);
      });
      const no = el(`<li><button type="button" class="enlace saber-no">${AHORA_NO}</button></li>`);
      no.firstElementChild.onclick = () => fin(SALTAR);
      caja.querySelector('ul').append(no);
      if (voz || seguida) caja.querySelector('h2').focus({ preventScroll: true });
      if (!voz) { tarjeta = { caja, opciones, fin, dicho: `${intro} ${pregunta}`.trim() }; return; }
      // Que la pregunta entera quede a la vista, con «Ahora no» incluido
      caja.scrollIntoView({ block: caja.offsetHeight > innerHeight * .7 ? 'start' : 'nearest', behavior: 'instant' });
      (async () => {
        await hablar(`${pregunta} ${opciones.map(o => o.texto.replace(/[.\s]+$/, '')).join('. ')}.`);
        while (!hecho && g === generacion && micOk) {
          try {
            const t = await escuchar();
            if (hecho || g !== generacion) return;
            oir(t);
          } catch (e) { await pausa(300); }
        }
      })().catch(() => { /* se fue de la pantalla */ });
    });
  }

  const preguntarNivel = (g, caja, ceja, voz) => preguntar(g, caja, {
    ceja, nota: 'No es una prueba: así sabemos si la guía sirve.', pregunta: CUANTO_SABE, voz, entender: entenderNivel, opciones: NIVELES.map((texto, i) => ({ texto, valor: i + 1 }))
  });

  // Las preguntas sobre los pasos, de a una. Resuelve las respuestas, o SALTAR si no quiso seguir
  async function preguntarPasos(g, caja, preguntas, ceja, voz) {
    const respuestas = [];
    for (const q of preguntas) {
      const opcion = await preguntar(g, caja, { ceja, pregunta: q.pregunta, voz,
        opciones: q.opciones.map((texto, i) => ({ texto, valor: i })), entender: (t) => entenderOpcion(q.opciones, t) });
      if (opcion === SALTAR) return SALTAR;
      respuestas.push({ id: q.id, opcion });
    }
    return respuestas;
  }

  // Unas palabras de cierre en la misma caja. Se quedan ahí hasta que la persona cambie de pantalla
  function cerrarCon(caja, titulo, lista = '') {
    const enFoco = caja.contains(document.activeElement) || focoPerdido();
    caja.innerHTML = `<h2 class="t3" id="saber-t" tabindex="-1">${esc(titulo)}</h2>${lista}`;
    if (enFoco) caja.querySelector('h2').focus({ preventScroll: true });
    else anunciar(titulo);
  }

  // Cómo eran las respuestas. El servidor corrige; si no contesta a tiempo, solo se agradece
  function mostrarRespuestas(caja, preguntas, r) {
    const detalle = (Array.isArray(r?.detalle) ? r.detalle : []).map(d => {
      const q = preguntas.find(x => x.id === d.id);
      return q?.opciones[d.correcta] && { pregunta: q.pregunta, texto: q.opciones[d.correcta], acerto: !!d.acerto };
    }).filter(Boolean);
    if (!detalle.length) return cerrarCon(caja, 'Gracias por responder.');
    const todas = detalle.every(d => d.acerto);
    cerrarCon(caja, todas ? '¡Muy bien! Se acuerda de todo.' : 'Gracias por responder. Así va en la guía:',
      `<ul class="saber-detalle">${detalle.map(d => `<li><p class="chico">${esc(d.pregunta)}</p><p>${d.acerto ? `${icono('check', 22, 3)}Así es: ` : 'La respuesta es: '}<b>${esc(d.texto)}</b></p></li>`).join('')}</ul>`);
  }

  // Nada de esto puede cortar el flujo de la guía: solo pasa el aviso de que la persona se fue
  const sinRomper = (fn) => async (...args) => {
    try { return await fn(...args); } catch (e) {
      if (e === CANCELADO) throw e;
      console.warn('[SABERES] Preguntas:', e);
    }
  };
  // Las tarjetas no se esperan: tampoco avisan que la persona se fue
  const sinEsperar = (fn) => (...args) => fn(...args).catch(e => { if (e !== CANCELADO) console.warn('[SABERES] Preguntas:', e); });

  /* ---------- Antes de empezar ---------- */
  async function antes(g, guia) {
    if (!sirve(guia)) return;
    if (pantallaActual?.id === 'guia-joven') return antesTarjeta(g, guia);
    const faltan = await traer(guia, ESPERA);
    vigente(g);
    if (!faltan?.antes) return;
    // En el lugar de la tarjeta del paso, que vuelve apenas responde
    const paso = $('#guia .paso-card');
    const caja = crearCaja('saber--guia');
    paso.before(caja);
    paso.hidden = true;
    try {
      const v = await preguntarNivel(g, caja, 'Antes de empezar', true);
      enviar(guia.id, 'antes', v === SALTAR ? { saltar: true } : { valor: v });
    } finally {
      paso.hidden = false;
      caja.remove();
    }
  }

  // Todos los pasos juntos: una tarjeta arriba, que no obliga a nada
  const antesTarjeta = sinEsperar(async (g, guia) => {
    const faltan = await traer(guia, TIEMPO_PEDIR);
    // Si ya empezó a tocar, no se le mueve la pantalla
    if (g !== generacion || !faltan?.antes || tocoEnEstaPantalla) return;
    const caja = crearCaja();
    $('#j2-cuerpo').prepend(caja);
    const v = await preguntarNivel(g, caja, 'Antes de empezar', false);
    enviar(guia.id, 'antes', v === SALTAR ? { saltar: true } : { valor: v });
    cerrarCon(caja, v === SALTAR ? 'Está bien. Empiece cuando quiera.' : 'Gracias. Empiece cuando quiera.');
  });

  /* ---------- Al terminar: con el certificado ya entregado ---------- */
  async function despues(g, guia) {
    if (!sirve(guia)) return;
    respondidas.add(clave(guia.id, 'antes'));   // ya la terminó: si la repasa, «antes» no diría la verdad
    const enLogro = pantallaActual?.id === 'logro';
    const faltan = await traer(guia, enLogro ? ESPERA : TIEMPO_PEDIR);
    vigente(g);
    if (!faltan || (!faltan.despues && !faltan.comprension.length)) return;
    const caja = crearCaja();
    (enLogro ? $('#logro [data-controles]') : $('#j3-enviado > .controles')).before(caja);
    // «¿Quiere darle las gracias?» ya se respondió: no queda a la vista junto a otra pregunta
    const dice = $('#d3-texto');
    if (enLogro && /^¿/.test(dice.textContent)) { dice.hidden = true; pendientes.add(() => { dice.hidden = false; }); }
    const terminar = () => {
      caja.remove();
      if (enLogro && dice.hidden) { dice.hidden = false; dice.textContent = '¿Qué quiere hacer ahora?'; }
      cuidarFoco(enLogro ? tituloVisible() : $('#j3-ok'));
    };
    if (faltan.despues) {
      const v = await preguntarNivel(g, caja, 'Ahora que terminó', enLogro);
      enviar(guia.id, 'despues', v === SALTAR ? { saltar: true } : { valor: v });
      if (v === SALTAR) return terminar();   // «Ahora no» vale por toda la ronda
    }
    if (!faltan.comprension.length) return terminar();
    const respuestas = await preguntarPasos(g, caja, faltan.comprension, 'Para recordar la guía', enLogro);
    if (respuestas === SALTAR) { enviar(guia.id, 'comprension', { saltar: true }); return terminar(); }
    const r = await conLimite(enviar(guia.id, 'comprension', { respuestas }), TIEMPO_PEDIR);
    vigente(g);
    mostrarRespuestas(caja, faltan.comprension, r);
    if (enLogro) await hablar(caja.innerText.replace(/([^.!?:\s])\s*\n+/g, '$1. '));
  }

  /* ---------- En Inicio, unos días después: una sola tarjeta ---------- */
  const seguimiento = sinEsperar(async (g) => {
    if (!conPreguntas()) return;
    const p = (await pedir('GET', '/api/seguimiento', null, TIEMPO_PEDIR))?.pregunta;
    if (!p?.guiaId || g !== generacion || tocoEnEstaPantalla || respondidas.has(clave(p.guiaId, p.momento))) return;
    const intro = `Hace unos días terminó «${p.titulo}».`;
    const caja = crearCaja('saber--inicio');
    const poner = () => $('#inicio .inicio-grandes').after(caja);
    if (p.momento === 'practica') {
      poner();
      const v = await preguntar(g, caja, { ceja: 'Una pregunta', intro, pregunta: '¿Le resultó hacerlo en su casa?', entender: entenderPractica,
        opciones: [{ texto: 'Sí, me resultó', valor: 1 }, { texto: 'Todavía no', valor: 0 }] });
      enviar(p.guiaId, 'practica', v === SALTAR ? { saltar: true } : { valor: v });
      if (v === SALTAR) { caja.remove(); return cuidarFoco(tituloVisible()); }
      return cerrarCon(caja, v ? '¡Qué bueno! Gracias por contarme.' : 'No hay apuro. La guía queda aquí para cuando quiera.');
    }
    const preguntas = validas(p.preguntas);
    if (!/^recuerdo(7|30)$/.test(p.momento) || !preguntas.length) return;
    poner();
    const respuestas = await preguntarPasos(g, caja, preguntas, `¿Se acuerda de «${p.titulo}»?`, false);
    if (respuestas === SALTAR) { enviar(p.guiaId, p.momento, { saltar: true }); caja.remove(); return cuidarFoco(tituloVisible()); }
    const r = await conLimite(enviar(p.guiaId, p.momento, { respuestas }), TIEMPO_PEDIR);
    if (g === generacion) mostrarRespuestas(caja, preguntas, r);
  });

  const tarjetaViva = () => (tarjeta?.caja.isConnected ? tarjeta : null);
  return {
    preparar,
    antes: sinRomper(antes),
    despues: sinRomper(despues),
    seguimiento,
    // Lo que Inicio agrega a su saludo, para que la tarjeta no hable por su cuenta
    dicho: () => (tarjetaViva() ? ` También tengo una pregunta para usted. ${tarjeta.dicho}` : ''),
    // Lo dicho al micrófono de Inicio que no era del menú: ¿responde la tarjeta?
    oir: (t) => {
      const v = tarjetaViva() ? respuestaClara(tarjeta.opciones, t) : null;
      if (v === null) return false;
      tarjeta.fin(v);
      return true;
    }
  };
})();
