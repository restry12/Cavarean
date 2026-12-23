/* =========================================================
   SABERES · Compañía
   Una vez al mes, y solo a quien lo aceptó, tres preguntas sobre cómo se ha sentido de compañía.
   No es un examen ni un diagnóstico, y nadie ve las respuestas de una persona (docs, «Medir la soledad»).
   · Las respuestas viven solo en la memoria de esta función: nunca en el navegador, la dirección ni la consola.
   · Nada se manda hasta tocar «Guardar mis respuestas». Irse a la mitad no manda nada.
   · Nada se lee en voz alta solo (puede haber alguien cerca): para eso está «Escuchar».
   Usa cosas de app.js (usuario, generacion, pendientes, hablar…) solo al llamarse.
   ========================================================= */
'use strict';

window.COMPANIA = (() => {
  const TIEMPO_PEDIR = 6000, TIEMPO_ENVIAR = 10000;
  const ESPERA_OTRA = 4500;   // lo que puede tardar en aparecer la pregunta de aprendizaje (PREGUNTAS.seguimiento)
  const DOBLE_TOQUE = 400;    // un toque doble no responde también la pregunta que sigue

  const PERMISO = '¿Nos deja preguntarle cómo se ha sentido de compañía?';
  const PERMISO_TEXTO = 'Son 3 preguntas cortas, una vez al mes. Sus respuestas no las ve nadie con su nombre: solo sirven para saber si SABERES acompaña a las personas. Puede dejarlo cuando quiera, y borramos sus respuestas.';
  const FRECUENCIA = ['Casi nunca', 'A veces', 'A menudo'];
  const PREGUNTAS_MES = [
    { clave: 'faltaCompania', texto: '¿Con qué frecuencia siente que le falta compañía?', opciones: FRECUENCIA },
    { clave: 'dejadoDeLado', texto: '¿Con qué frecuencia siente que lo dejan de lado?', opciones: FRECUENCIA },
    { clave: 'lejos', texto: '¿Con qué frecuencia siente que está lejos de los demás?', opciones: FRECUENCIA }
  ];
  const PREGUNTA_ACOMPANA = { clave: 'acompana', texto: '¿SABERES le ha ayudado a sentir más compañía?', opciones: ['Nada', 'Un poco', 'Mucho'] };

  const decididas = new Set();   // personas que ya contestaron la tarjeta en esta visita: no se insiste

  /* ---------- Red: callada, sin avisos ni cierre de sesión (por eso no usa pedirApi) ---------- */
  // → { estado, datos }; estado 0 = no hubo respuesta
  async function pedir(metodo, url, body, tiempo) {
    const ctrl = new AbortController();
    const reloj = setTimeout(() => ctrl.abort(), tiempo);
    try {
      if (modoMock) {
        const datos = await window.MOCK.api(metodo, url, body, usuario);
        return datos && !datos.error ? { estado: 200, datos } : { estado: 400, datos: null };
      }
      const headers = { Authorization: `Bearer ${usuario.token}` };
      if (body) headers['Content-Type'] = 'application/json';
      const res = await fetch(url, { method: metodo, headers, body: body ? JSON.stringify(body) : undefined, signal: ctrl.signal, keepalive: !!body });
      return { estado: res.status, datos: res.ok ? await res.json() : null };
    } catch (e) {
      return { estado: 0, datos: null };   // sin console: el pedido puede llevar respuestas
    } finally {
      clearTimeout(reloj);
    }
  }

  /* ---------- A quién ---------- */
  const enRecorrido = () => PARAMS.get('recorrido') === '1' || recorridoActivo();
  // Lo que se marcó al entrar (app.js lo guarda en la sesión) o, si el servidor lo dice, lo que él sabe
  const compartido = (datos) => !!(usuario?.compartido || datos?.compartido);

  // ¿Inicio ya muestra (o mostró) la pregunta de aprendizaje? Nunca dos preguntas a la vez.
  // otra: la promesa de PREGUNTAS.seguimiento(g). Sin ella se espera lo que esa pregunta puede tardar.
  async function hayOtra(g, otra) {
    if (!window.PREGUNTAS?.seguimiento) return false;
    let lista = false;
    if (otra?.then) otra.then(() => { lista = true; }, () => { lista = true; });
    const limite = otra?.then ? Infinity : Date.now() + ESPERA_OTRA;
    while (g === generacion) {
      if (document.querySelector('#inicio .saber')) return true;
      if (lista || Date.now() > limite) return false;
      await pausa(100);
    }
    return true;   // ya se fue de Inicio
  }

  /* ---------- Voz: solo si la persona toca «Escuchar» ---------- */
  let leyendo = '';
  function leer(texto) {
    leyendo = texto;
    hablar(texto, { forzar: true }).then(() => { if (leyendo === texto) callarse(); }).catch(() => { /* se fue */ });
  }
  function callarse() {
    if (!leyendo) return;
    const mio = ultimoTexto === leyendo;
    leyendo = '';
    if (!mio) return;      // SABERES ya está diciendo otra cosa
    callar();
    ultimoTexto = '';      // y la barra de abajo no lo deja escrito
    setEstado(null);
  }
  const botonEscuchar = (texto) => {
    const b = boton('Escuchar', 'btn-s btn-md', () => leer(texto), 'speaker');
    b.setAttribute('aria-label', 'Escuchar la pregunta');
    return b;
  };

  /* ---------- La tarjeta de Inicio ---------- */
  async function tarjeta(g, otra) {
    try {
      if (!usuario || enRecorrido() || compartido() || decididas.has(usuario.id)) return;
      const quien = usuario.id;
      const [r, ocupado] = await Promise.all([pedir('GET', '/api/bienestar', null, TIEMPO_PEDIR), hayOtra(g, otra)]);
      const d = r.datos;
      // Si ya empezó a tocar, no se le mueve la pantalla: será otro día
      if (g !== generacion || usuario?.id !== quien || ocupado || tocoEnEstaPantalla || compartido(d)) return;
      if (d?.mostrar === 'permiso') pintarPermiso(g, !!d.conAcompana);
      else if (d?.mostrar === 'preguntas') pintarInvitacion(g, !!d.conAcompana);
    } catch (e) { /* Inicio sigue igual */ }
  }

  // La caja se quita sola al salir de la pantalla (cancelarTodo)
  function crearCaja(titulo, texto) {
    const caja = el(`<section class="compania papel" aria-labelledby="compania-t">
      <h2 class="t3" id="compania-t" tabindex="-1">${esc(titulo)}</h2>
      <p>${esc(texto)}</p>
      <div class="compania-botones"></div></section>`);
    const quitar = () => { pendientes.delete(quitar); callarse(); caja.remove(); };
    pendientes.add(quitar);
    $('#inicio .inicio-grandes').after(caja);
    return { caja, quitar, botones: caja.querySelector('.compania-botones') };
  }
  const alInicio = () => cuidarFoco($('#inicio-saludo'));

  function pintarPermiso(g, conAcompana) {
    const { caja, quitar, botones } = crearCaja(PERMISO, PERMISO_TEXTO);
    let hecho = false;
    const responder = (respuesta) => {
      if (hecho) return null;
      hecho = true;
      decididas.add(usuario.id);
      callarse();
      return pedir('POST', '/api/bienestar-permiso', { respuesta }, TIEMPO_ENVIAR);
    };
    // Las tres respuestas se ven igual: ninguna empuja a aceptar
    botones.append(
      boton('Sí, acepto', 'btn-s btn-md', async () => {
        const envio = responder('si');
        if (!envio) return;
        botones.querySelectorAll('.btn').forEach(b => b.setAttribute('aria-busy', 'true'));
        const r = await envio;
        if (g !== generacion) return;
        quitar();
        if (r.datos?.participa) preguntar(g, conAcompana); else alInicio();
      }),
      boton('Ahora no', 'btn-s btn-md', () => { if (responder('ahora-no')) { quitar(); alInicio(); } }),
      boton('No, gracias', 'btn-s btn-md', async () => {
        const envio = responder('no');
        if (!envio) return;
        botones.querySelectorAll('.btn').forEach(b => b.setAttribute('aria-busy', 'true'));
        const r = await envio;
        if (g !== generacion) return;
        // Solo se promete si quedó guardado
        caja.innerHTML = `<p id="compania-t" tabindex="-1">${r.datos?.ok ? 'Está bien, no se lo volveremos a preguntar. Si cambia de idea, puede activarlo en Configuración.' : 'Está bien. Siga con lo que quiera.'}</p>`;
        caja.firstElementChild.focus({ preventScroll: true });
      }),
      botonEscuchar(`${PERMISO} ${PERMISO_TEXTO}`));
  }

  function pintarInvitacion(g, conAcompana) {
    const titulo = '¿Cómo se ha sentido de compañía?';
    const texto = `Son ${conAcompana ? 4 : 3} preguntas cortas, una vez al mes. Sus respuestas no las ve nadie con su nombre.`;
    const { quitar, botones } = crearCaja(titulo, texto);
    botones.append(
      boton('Responder las preguntas', 'btn-s btn-md', () => { quitar(); preguntar(g, conAcompana); }),
      boton('Ahora no', 'btn-s btn-md', () => { saltar(); quitar(); alInicio(); }),
      botonEscuchar(`${titulo} ${texto}`));
  }
  function saltar() {
    decididas.add(usuario.id);
    pedir('POST', '/api/bienestar', { saltar: true }, TIEMPO_ENVIAR);
  }

  /* ---------- Las preguntas: de a una, con Inicio guardado mientras tanto ---------- */
  function preguntar(g, conAcompana) {
    if (g !== generacion) return;
    const preguntas = conAcompana ? [...PREGUNTAS_MES, PREGUNTA_ACOMPANA] : PREGUNTAS_MES;
    const respuestas = {};   // solo aquí
    let enviando = false;

    // Que no quede nada de Inicio escuchando ni a la vista (con hidden: la barra espaciadora no toca su micrófono)
    detenerEscucha();
    const zona = $('#inicio > .caja');
    const guardados = [...zona.children].filter(e => !e.hidden);
    guardados.forEach(e => { e.hidden = true; });
    const caja = el('<section class="compania-paso" aria-labelledby="compania-t"></section>');
    zona.append(caja);
    const quitar = () => {
      pendientes.delete(quitar);
      leyendo = '';
      callar();
      ultimoTexto = '';
      caja.remove();
      guardados.forEach(e => { e.hidden = false; });
    };
    pendientes.add(quitar);   // salir a otra pantalla: se olvida todo y no se manda nada

    const volverAInicio = () => {
      quitar();
      setEstado(null);
      window.scrollTo({ top: 0, behavior: 'instant' });
      $('#inicio-saludo').focus({ preventScroll: true });
    };
    // Una pantalla nueva dentro de la caja: arriba y con el foco en su título
    function pintar(html) {
      leyendo = '';
      callar();   // también lo que leía el «Escuchar» de la barra: ya es otra pregunta
      ultimoTexto = '';
      setEstado(null);
      caja.innerHTML = html;
      window.scrollTo({ top: 0, behavior: 'instant' });
      caja.querySelector('h1').focus({ preventScroll: true });
    }
    const pie = (i, ...antes) => {
      const p = el('<div class="compania-botones compania-pie"></div>');
      p.append(...antes, boton('Ahora no', 'btn-s btn-md', () => { if (!enviando) { saltar(); volverAInicio(); } }));
      if (i > 0) p.append(boton('Pregunta anterior', 'btn-s btn-md', () => { if (!enviando) paso(i - 1); }, 'back'));
      return p;
    };

    function paso(i) {
      if (i === preguntas.length) return confirmar();
      const q = preguntas[i];
      const desde = performance.now();
      pintar(`<p class="ceja" id="compania-n">Pregunta ${i + 1} de ${preguntas.length}</p>
        <h1 class="t1" id="compania-t" tabindex="-1" aria-describedby="compania-n">${esc(q.texto)}</h1>
        <ul class="compania-opciones"></ul>
        <p class="chico">No hay respuestas buenas ni malas.</p>`);
      q.opciones.forEach((texto, k) => {
        const elegida = respuestas[q.clave] === k + 1;   // al volver atrás se ve lo que había elegido
        const b = boton(texto, 'btn-s', () => {
          if (performance.now() - desde < DOBLE_TOQUE) return;
          respuestas[q.clave] = k + 1;
          paso(i + 1);
        }, elegida ? 'check' : null);
        b.setAttribute('aria-pressed', String(elegida));
        const li = document.createElement('li');
        li.append(b);
        caja.querySelector('ul').append(li);
      });
      caja.append(pie(i, botonEscuchar(`${q.texto} ${q.opciones.join('. ')}.`)));
    }

    function confirmar() {
      const desde = performance.now();
      pintar(`<h1 class="t1" id="compania-t" tabindex="-1">Esas eran las preguntas</h1>
        <p class="lead">Puede guardar sus respuestas, o volver atrás si quiere cambiar alguna.</p>
        <p class="compania-estado" role="status"></p>`);
      const p = pie(preguntas.length);
      p.prepend(boton('Guardar mis respuestas', 'btn-p', async () => {
        if (enviando || performance.now() - desde < DOBLE_TOQUE) return;
        enviando = true;
        decididas.add(usuario.id);
        caja.querySelectorAll('.btn').forEach(b => b.setAttribute('aria-busy', 'true'));
        caja.querySelector('.compania-estado').textContent = 'Un momento, por favor…';
        const { datos } = await pedir('POST', '/api/bienestar', respuestas, TIEMPO_ENVIAR);
        if (g !== generacion) return;
        Object.keys(respuestas).forEach(k => delete respuestas[k]);
        cierre(datos?.ok === true, datos?.apoyoPrimero !== false);
      }));
      caja.append(p);
    }

    /* El cierre es el mismo para todos. Solo cambia el orden, y no se dice por qué.
       Si no se pudo guardar, no se sabe: los teléfonos van primero. */
    function cierre(guardado, apoyoPrimero) {
      const telefonos = `<section class="compania-bloque papel" data-bloque="telefonos" aria-labelledby="compania-tel">
          <h2 class="t3" id="compania-tel">Para hablar con alguien</h2>
          <div class="compania-fono"><p><b>Fono Mayor de SENAMA</b><br>Gratis, de lunes a viernes, de 9 a 18 horas.</p>
            <a class="btn btn-s" href="tel:800400035">Llamar al 800 400 035</a></div>
          <div class="compania-fono"><p><b>Si lo está pasando muy mal</b><br>Gratis, a toda hora, desde un celular.</p>
            <a class="btn btn-s" href="tel:*4141">Llamar al *4141</a></div>
          <p class="chico">Si el botón no abre la llamada, marque el número en su teléfono.</p>
        </section>`;
      const historias = `<section class="compania-bloque papel" data-bloque="historias" aria-labelledby="compania-hist">
          <h2 class="t3" id="compania-hist">Aquí en SABERES</h2>
          <p>Hay historias de otras personas para escuchar, y un lugar para contar las suyas.</p>
          <div class="compania-botones"><button type="button" class="btn btn-s" data-ir="historias"><span>Escuchar una historia</span></button>
            <button type="button" class="btn btn-s" data-ir="contar-historia"><span>Contar una historia</span></button></div>
        </section>`;
      pintar(`<h1 class="t1" id="compania-t" tabindex="-1" aria-describedby="compania-x">Gracias por su tiempo</h1>
        <p class="lead" id="compania-x">${guardado ? '' : 'Esta vez no pudimos guardar sus respuestas. No tiene que hacer nada. '}Le dejamos estas opciones, por si quiere un rato de compañía.</p>
        <div class="compania-bloques">${apoyoPrimero ? telefonos + historias : historias + telefonos}</div>
        <div class="compania-botones"></div>`);
      caja.lastElementChild.append(boton('Volver a mi inicio', 'btn-p', volverAInicio));
    }

    paso(0);
  }

  /* ---------- Configuración: un permiso aparte, apagado mientras no lo acepte ---------- */
  async function ajuste(contenedor) {
    if (!contenedor) return;
    contenedor.hidden = true;
    contenedor.innerHTML = '';
    if (!usuario || enRecorrido()) return;
    const g = generacion;
    const { estado, datos } = await pedir('GET', '/api/bienestar', null, TIEMPO_PEDIR);
    if (g !== generacion || !usuario) return;
    if ([401, 403, 404].includes(estado)) return;                 // aquí no existe esta opción
    if (compartido(datos) && !datos?.participa) return;           // en un aparato de varios solo se puede apagar
    contenedor.innerHTML = `<h2 class="aj-grupo-t" id="compania-aj-t">Compañía</h2>
      <div class="aj-lista"><label class="aj-fila">
        <span class="aj-txt"><span class="aj-t" id="compania-aj-n">Preguntarme una vez al mes cómo me siento de compañía</span>
          <span class="aj-x" id="compania-aj-x">${esc(PERMISO_TEXTO)} Si lo apaga aquí, se borran todas.</span></span>
        <input type="checkbox" role="switch" class="aj-interruptor" id="compania-aj" aria-labelledby="compania-aj-n" aria-describedby="compania-aj-x">
      </label></div>
      <p class="compania-estado" id="compania-aj-dice" role="status"></p>`;
    contenedor.hidden = false;
    const control = contenedor.querySelector('input'), dice = contenedor.querySelector('.compania-estado');
    if (!datos) {
      control.disabled = true;
      dice.textContent = 'No pudimos revisar esta opción. Vuelva a entrar a Configuración en un rato.';
      return;
    }
    control.checked = !!datos.participa;
    control.onchange = async () => {
      const valor = control.checked;
      control.disabled = true;   // un cambio a la vez
      dice.textContent = 'Un momento, por favor…';
      const r = await pedir('POST', '/api/bienestar-permiso', { respuesta: valor ? 'si' : 'no' }, TIEMPO_ENVIAR);
      if (g !== generacion || !usuario) return;
      control.disabled = false;
      cuidarFoco(control);
      if (r.datos?.ok !== true) {
        control.checked = !valor;
        dice.textContent = 'No pudimos guardar el cambio. Intente de nuevo.';
        return;
      }
      control.checked = !!r.datos.participa;
      if (valor) decididas.delete(usuario.id); else decididas.add(usuario.id);
      dice.textContent = valor ? 'Listo. Se lo preguntaremos una vez al mes, en su inicio.' : 'Listo: no se lo preguntaremos más, y borramos sus respuestas.';
    };
  }

  return { tarjeta, ajuste };
})();
