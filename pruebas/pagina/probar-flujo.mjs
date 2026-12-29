// Prueba cada botón y enlace de SABERES como lo haría una persona, en un Chrome sin ventana.
//
//   npm run probar-flujo
//   SOLO=portada npm run probar-flujo            solo los grupos con ese nombre
//   BASE=http://localhost:4317 npm run probar-flujo   contra una página ya levantada
//
// Cada grupo abre un Chrome nuevo con un perfil vacío (sin sesión ni datos guardados),
// con «reducir movimiento» activado y en modo simulado (?mock=1). Sale con código 1 si algo falla.
import { J, barra, check, clic, clicTexto, contiene, correr, en, falla, pasos, servirPagina, siVe, sleep } from './chrome.mjs';

async function dialogoAbierto(p, abierto = true) {
  if (await p.hasta(`document.querySelector('#antes').open === ${abierto}`, 2000)) return true;
  return falla(`el aviso ${abierto ? 'abierto' : 'cerrado'}`, abierto ? 'no se abrió' : 'sigue abierto');
}

// La portada como la ve alguien que llega por primera vez: sin sesión ni nada guardado
async function portada(p) {
  await p.v(`location.protocol.startsWith('http') && (localStorage.clear(), sessionStorage.clear())`);
  await p.send('Page.navigate', { url: 'about:blank' });   // ir a la misma dirección es recargar: guarda la pantalla
  await p.ir('/?mock=1');
  if (!await p.hasta(`__t.P() === 'bienvenida' && !!document.querySelector('#destacadas .gcard')`, 5000)) throw new Error('no cargó la portada');
}

// Entrar sin WhatsApp (respaldo): nombre y palabra clave
async function escribirEntrar(p, nombre, clave) {
  if (!await p.hasta(`__t.P() === 'entrar-clave' && !!document.querySelector('#entrar-clave [data-escribir]').onsubmit`)) throw new Error('no abrió Entrar sin WhatsApp');
  await p.v(`__t.escribir('#campo-zona-0', ${J(nombre)}); __t.enviar('#entrar-clave [data-escribir]')`);
  if (!await p.hasta(`/clave\\?/.test(__t.txt('#entrar-dice')) && !!document.querySelector('#entrar-clave [data-escribir]').onsubmit`)) throw new Error('no pidió la palabra clave');
  await p.v(`__t.escribir('#campo-zona-0', ${J(clave)}); __t.enviar('#entrar-clave [data-escribir]')`);
}

// Con WhatsApp: escribe en el paso que se pide y toca el botón
async function pasoWsp(p, paso, texto) {
  if (!await p.hasta(`__t.P() === 'entrar' && __t.txt('#wsp-num').startsWith(${J(`Paso ${paso} de`)}) && __t.ve(document.querySelector('#wsp-form')) && !!document.querySelector('#wsp-form').onsubmit`, 3000)) {
    throw new Error(`no llegó al paso ${paso} (dice «${await p.v(`__t.txt('#wsp-num')`)}» en ${await p.P()})`);
  }
  await p.v(`__t.escribir('#wsp-campo', ${J(texto)}); __t.enviar('#wsp-form')`);
}

// El paso del botón verde: listo cuando ya tiene el enlace a WhatsApp
async function pasoMensaje(p, crear) {
  if (crear !== undefined) await p.v(`void abrir('entrar', { crear: ${crear} })`);
  if (!await p.hasta(`__t.P() === 'entrar' && !!document.querySelector('#wsp-abrir').getAttribute('href')`, 4000)) throw new Error('no llegó al paso del mensaje');
}

// «¿No se abrió WhatsApp? Pídame un código» aparece después de tocar el botón verde
async function elegirCodigo(p, crear) {
  await pasoMensaje(p, crear);
  await p.v(`__t.clic('#wsp-abrir')`);
  const r = await clicTexto(p, 'Pídame un código');
  if (r !== true) throw new Error(r);
}

// La Rosa de demo tiene el WhatsApp 9 1111 1111; en el modo simulado el código es 123456
async function entrarConWhatsapp(p) {
  await elegirCodigo(p);
  await pasoWsp(p, 1, '9 1111 1111');
  await pasoWsp(p, 2, '123456');
}

// Cuenta nueva: «Antes de seguir, lo importante» pide marcar «Leí y acepto» (una vez por versión)
async function aceptarCondiciones(p) {
  if (!await p.hasta(`document.querySelector('#dlg-condiciones').open && !!document.querySelector('#dlg-condiciones-form').onsubmit`, 3000)) throw new Error('no pidió aceptar las condiciones');
  await p.v(`__t.clic('#dlg-condiciones-acepto'); __t.enviar('#dlg-condiciones-form')`);
  if (!await p.hasta(`!document.querySelector('#dlg-condiciones').open`, 3000)) throw new Error('no se cerró al aceptar las condiciones');
}

async function crearCuentaDeJuana(p) {
  await elegirCodigo(p);
  await pasoWsp(p, 1, '9 8765 4321');
  await pasoWsp(p, 2, '123456');
  await pasoWsp(p, 3, 'Juana Prueba');
  await pasoWsp(p, 4, 'Maipú');
  await pasoWsp(p, 5, 'Tejer');
  await aceptarCondiciones(p);
}

async function entrarComoRosa(p) {
  await p.v(`void abrir('entrar', { crear: false })`);
  await entrarConWhatsapp(p);
  if (!await p.hasta(`__t.P() === 'inicio' && __t.txt('#inicio-saludo').includes('Rosa')`, 4000)) throw new Error('no llegó a Mi inicio como Rosa');
}

const menuPerfil = (p, que) => pasos(() => clic(p, '#btn-perfil'), () => siVe(p, '#menu-perfil'), () => clic(p, `[data-perfil="${que}"]`));

// Las preguntas de aprendizaje se prueban en probar-preguntas.mjs: aquí se saltan con «Ahora no», si las hay
async function ahoraNo(p, antes = 'true') {
  await p.hasta(`__t.ve(document.querySelector('.pantalla:not([hidden]) [data-controles] .btn-p')) || !!document.querySelector('.saber')`, 2500);
  await p.v(antes);
  if (await p.hasta(`__t.ve(document.querySelector('.saber-no'))`, 1500)) await p.v(`__t.clic('.saber-no')`);
}

async function irAInicio(p) {
  await p.v(`__t.clic('.nav-app [data-ir="inicio"]') || void abrir('inicio')`);
  if (!await p.hasta(`__t.P() === 'inicio' && !!document.querySelector('#c-escribir').onsubmit`, 4000)) throw new Error('no volvió a Mi inicio');
}

/* =========================================================
   Grupos de checks
   ========================================================= */
const PUBLICAS = ['bienvenida', 'entrar', 'entrar-clave', 'registro', 'jovenes', 'guia-joven'];
const TODAS = ['bienvenida', 'entrar', 'registro', 'perfil', 'transicion', 'inicio', 'aprender', 'guia', 'logro', 'ensenar', 'ordenando',
  'guia-creada', 'publicada', 'leccion', 'plan', 'ajustes', 'mis-guias', 'mis-cursos', 'certificados', 'jovenes', 'guia-joven', 'gracias-joven', 'experiencia',
  'historias', 'contar-historia', 'preguntar-autor', 'contestar', 'mi-libro'];
const GRUPOS = [];
const grupo = (nombre, fn, opciones) => GRUPOS.push({ nombre, fn, opciones });

grupo('Estáticos', async (p) => {
  await portada(p);
  await check('1 · Cada enlace «#…» lleva a algo que existe', async () => {
    const malos = await p.v(`[...document.querySelectorAll('a[href^="#"]')].map(a => a.getAttribute('href')).filter(h => h.length > 1 && !document.getElementById(h.slice(1)))`);
    return malos.length ? falla('que todos existan', 'no existen: ' + malos.join(', ')) : true;
  });
  await check('2 · Cada [data-ir] apunta a una pantalla', async () => {
    const malos = await p.v(`[...new Set([...document.querySelectorAll('[data-ir]')].map(b => b.dataset.ir))].filter(id => !PANTALLAS[id])`);
    return malos.length ? falla('pantallas existentes', 'no existen: ' + malos.join(', ')) : true;
  });
  await check('3 · Cada [data-ir-a] apunta a algo que existe', async () => {
    const malos = await p.v(`[...document.querySelectorAll('[data-ir-a]')].map(b => b.dataset.irA).filter(id => !document.getElementById(id))`);
    return malos.length ? falla('destinos existentes', 'no existen: ' + malos.join(', ')) : true;
  });
  await check('26 · El aviso de conexión existe en la página', async () =>
    (await p.v(`!!document.getElementById('aviso-conexion')`)) ? true : falla('#aviso-conexion en el HTML', 'no está'));

  const barrer = async (ids) => {
    const sinSalida = [];
    for (const id of ids) {
      await p.v(`irDemo(${J(id)})`);
      await p.hasta(`__t.P() === ${J(id)}`, 1500);
      if (!await p.hasta(`!!__t.salida()`, 2500)) sinSalida.push(`${id} (quedó en ${await p.P()})`);
    }
    return sinSalida;
  };
  await check('6a · Sin sesión, toda pantalla tiene una salida a la vista', async () => {
    const malas = await barrer(PUBLICAS);
    return malas.length ? falla('Volver, una barra o botones', 'sin salida en: ' + malas.join(', ')) : true;
  });
  await check('6b · Con sesión, toda pantalla tiene una salida a la vista', async () => {
    await portada(p);
    await entrarComoRosa(p);
    const malas = await barrer(TODAS);
    return malas.length ? falla('Volver, una barra o botones', 'sin salida en: ' + malas.join(', ')) : true;
  });
});

// Dos celulares, con las tres letras: qué cuenta como «no se lee» está en __t.ilegible (chrome.mjs)
const seLee = async (p, ids) => {
  const problemas = new Map();   // problema → dónde pasa
  // Sin transiciones: la letra nueva bajaría de caja en caja, un cuadro por cada una, y se mediría a medio camino
  await p.v(`(() => { const s = new CSSStyleSheet(); s.replaceSync('*, *::before, *::after { transition: none !important; animation: none !important; }'); document.adoptedStyleSheets = [s]; })()`);
  for (const id of ids) {
    await p.v(`ponerTamano(0); irDemo(${J(id)})`);
    if (!await p.hasta(`__t.P() === ${J(id)}`, 1500)) problemas.set(`no abrió ${id}`, [`quedó en ${await p.P()}`]);
    await p.v('__t.quieta()');
    for (const [ancho, alto] of [[360, 740], [390, 844]]) {
      await p.send('Emulation.clearDeviceMetricsOverride');   // si algo se salió, el celular alejó la página: se parte de nuevo
      await p.send('Emulation.setDeviceMetricsOverride', { width: ancho, height: alto, deviceScaleFactor: 1, mobile: true });
      for (const letra of [0, 1, 2]) {
        for (const malo of await p.v(`(async () => { ponerTamano(${letra}); await __t.quieta(1); return __t.ilegible(); })()`)) {
          problemas.set(malo, [...problemas.get(malo) || [], `${id} ${ancho} ${['A', 'A+', 'A++'][letra]}`]);
        }
      }
    }
  }
  const lineas = [...problemas].map(([malo, donde]) => `${malo} (${donde.slice(0, 3).join(', ')}${donde.length > 3 ? ` y ${donde.length - 3} más` : ''})`);
  return lineas.length ? `no se lee:\n             ${lineas.slice(0, 25).join('\n             ')}${lineas.length > 25 ? `\n             … y ${lineas.length - 25} problemas más` : ''}` : true;
};
const CELULAR = { ancho: 390, alto: 844 };

grupo('Celular con sesión', async (p) => {
  await portada(p);
  await entrarComoRosa(p);
  await check('6d · En el celular, con sesión, nada queda encimado, cortado ni tapado', () => seLee(p, TODAS.filter(id => !['entrar', 'registro'].includes(id))));
}, CELULAR);

grupo('Celular sin sesión', async (p) => {
  await portada(p);
  await check('6c · En el celular, sin sesión, nada queda encimado, cortado ni tapado', () => seLee(p, PUBLICAS));
}, CELULAR);

grupo('Portada sin sesión', async (p) => {
  await portada(p);
  const EMPEZAR = ['.lp-botones', '.lp-frase', '.lp-planes', '.lp-cierre'].map(s => `#bienvenida ${s} [data-accion="registro"]`).concat('.barra-empezar');
  await check('7 · Cada botón de empezar abre «Así se empieza»', async () => {
    for (const sel of EMPEZAR) {
      const r = await pasos(() => clic(p, sel), () => dialogoAbierto(p), () => contiene(p, '#antes-t', 'Así se empieza'),
        () => clicTexto(p, 'Ahora no'), () => dialogoAbierto(p, false));
      if (r !== true) return `${sel}: ${r}`;
    }
  });
  await check('8 · «Ahora no», Esc y tocar fuera cierran el aviso y dejan en la portada', async () => {
    for (const cerrar of [() => clicTexto(p, 'Ahora no'), () => p.tecla('Escape'), () => clic(p, '#antes')]) {
      const r = await pasos(() => clic(p, EMPEZAR[0]), () => dialogoAbierto(p), async () => { await cerrar(); return true; },
        () => dialogoAbierto(p, false), () => en(p, 'bienvenida'));
      if (r !== true) return r;
    }
  });
  await check('9 · «Crear mi cuenta» y «Ya tengo cuenta» abren cada uno su camino', () => pasos(
    () => clic(p, EMPEZAR[0]), () => clicTexto(p, 'Crear mi cuenta'), () => en(p, 'entrar'), () => contiene(p, '#wsp-q', 'Crear su cuenta'),
    () => clic(p, '#btn-marca'), () => en(p, 'bienvenida'),
    () => clic(p, EMPEZAR[0]), () => clicTexto(p, 'Ya tengo cuenta'), () => en(p, 'entrar'), () => contiene(p, '#wsp-q', 'Iniciar sesión')));
  await check('9b · Cerrar y reabrir el aviso al tiro no deja muerto «Ya tengo cuenta»', async () => {
    await p.v(`abrir('bienvenida')`);
    await p.v(`(async () => { quieroEmpezar(); document.querySelector('#antes').close(); quieroEmpezar(); await new Promise(r => setTimeout(r, 200)); })()`);
    return pasos(() => dialogoAbierto(p), () => clicTexto(p, 'Ya tengo cuenta'), () => en(p, 'entrar'), () => contiene(p, '#wsp-q', 'Iniciar sesión'));
  });
  await portada(p);
  await check('23a · Los botones de crear cuenta dicen «Quiero empezar» (en los planes, «Probar gratis»)', async () => {
    const dicen = await p.v(`[...document.querySelectorAll('#bienvenida [data-accion="registro"]')].map(b => b.innerText.replace(/\\s+/g, ' ').trim() + (b.closest('.lp-planes') ? ' (planes)' : ''))`);
    dicen.push(await p.v(`document.querySelector('.barra-empezar .hide-m')?.innerText.trim()`));
    const malos = dicen.filter(t => !['Quiero empezar', 'Probar gratis (planes)'].includes(t));
    return malos.length ? falla('«Quiero empezar» o «Probar gratis»', 'dicen: ' + malos.join(' | ')) : true;
  });
  await check('23b · Todo lo que lleva a Explorar guías se llama «Explorar guías»', async () => {
    const malos = await p.v(`[...document.querySelectorAll('[data-ir="jovenes"]')].map(b => (b.querySelector(".atajo-t") || b).textContent.replace(/\\s+/g, ' ').trim()).filter(t => !/^Explorar( guías)?$/.test(t))`);
    return malos.length ? falla('«Explorar guías»', 'dicen: ' + malos.join(' | ')) : true;
  });
  await check('23c · El logo sin sesión dice que va a la portada', async () => {
    const a = await p.v(`document.querySelector('#btn-marca').getAttribute('aria-label')`);
    return /portada/i.test(a) ? true : falla('un aria-label con «portada»', `«${a}»`);
  });
  await check('11 · «Explorar guías» (portada, guías y cierre) abre Explorar con su barra', async () => {
    for (const sel of ['.lp-botones [data-ir="jovenes"]', '#guias [data-ir="jovenes"]', '.lp-cierre [data-ir="jovenes"]']) {
      const r = await pasos(() => clic(p, sel), () => en(p, 'jovenes'), () => barra(p, 'joven'),
        () => clic(p, '#btn-marca-joven'), () => en(p, 'bienvenida'));
      if (r !== true) return `${sel}: ${r}`;
    }
  });
  await check('37a · Logo de la barra de Explorar sin sesión lleva a la portada', () => pasos(
    () => clic(p, '.lp-botones [data-ir="jovenes"]'), () => en(p, 'jovenes'),
    () => clic(p, '#btn-marca-joven'), () => en(p, 'bienvenida')));
  await check('12 · «Cómo funciona» y «Guías» bajan a su sección sin salir de la portada', async () => {
    for (const ancla of ['como', 'guias']) {
      await p.v(`scrollTo(0, 0)`);
      const r = await pasos(() => clic(p, `.nav-landing a[href="#${ancla}"]`),
        // El título de la sección queda a la vista, bajo la barra fija y en la mitad de arriba
        async () => (await p.hasta(`(() => { const t = document.querySelector('#${ancla} h2').getBoundingClientRect().top; return t >= document.querySelector('#barra-mayor').getBoundingClientRect().bottom && t <= innerHeight / 2; })()`, 3000))
          ? true : falla(`el título de #${ancla} bajo la barra, en la mitad de arriba`, `top ${await p.v(`Math.round(document.querySelector('#${ancla} h2').getBoundingClientRect().top)`)}`),
        () => en(p, 'bienvenida'));
      if (r !== true) return `#${ancla}: ${r}`;
    }
  });
  await check('27b · Atrás después de «Cómo funciona» no saca de la portada', async () => {
    await p.v(`history.back()`);
    await sleep(500);
    return pasos(() => en(p, 'bienvenida'), async () => (await p.v(`location.href.startsWith(${J(p.base)})`)) ? true : falla('seguir en SABERES', 'salió del sitio'));
  });
  await portada(p);
  await check('13 · «Iniciar sesión» (barra y pie) abre la entrada de un toque, sin aviso', async () => {
    for (const sel of ['.nav-landing [data-accion="entrar"]', '#btn-tengo-cuenta']) {
      const r = await pasos(() => clic(p, sel), () => en(p, 'entrar', 1500),
        async () => (await p.v(`document.querySelector('#antes').open`)) ? 'quedó abierto un aviso' : true);
      if (r !== true) { await p.v(`document.querySelector('#antes').open && document.querySelector('#antes').close()`); return `${sel}: ${r}`; }
      await p.v(`__t.clic('#btn-marca')`);
      await p.hasta(`__t.P() === 'bienvenida'`);
    }
  });
  await check('23d · Entrar se llama igual en toda la portada: «Iniciar sesión»', async () => {
    const malos = await p.v(`[...document.querySelectorAll('.nav-landing [data-accion="entrar"], #bienvenida [data-accion="entrar"]')].map(b => b.innerText.trim()).filter(t => t !== 'Iniciar sesión')`);
    return malos.length ? falla('«Iniciar sesión»', malos.join(' | ')) : true;
  });
  await check('14 · Una guía destacada abre esa guía', () => pasos(
    () => clic(p, '#destacadas .gcard'), () => en(p, 'guia-joven'),
    async () => (await p.v(`__t.txt('#j2-titulo')`)) ? true : 'el título de la guía quedó vacío'));
  await portada(p);
  await check('15 · El logo en la portada sube al comienzo', async () => {
    await p.v(`scrollTo(0, 1500)`);
    await sleep(200);
    await clic(p, '#btn-marca');
    return (await p.hasta(`scrollY === 0`, 3000)) ? true : falla('scrollY 0', `scrollY ${await p.v('scrollY')}`);
  });
  await check('36a · «Quiero enseñar» (barra de Explorar) sin sesión explica cómo se empieza', () => pasos(
    () => clic(p, '.lp-botones [data-ir="jovenes"]'), () => en(p, 'jovenes'),
    () => clic(p, '#btn-soy-mayor'), () => dialogoAbierto(p), () => contiene(p, '#antes-t', 'Así se empieza')));
  await check('41 · El enlace a una guía (?guia=) la abre, y Volver lleva a la portada', async () => {
    await p.ir('/?mock=1&guia=g-pan-amasado');
    return pasos(() => en(p, 'guia-joven'), () => clic(p, '#btn-volver'), () => en(p, 'bienvenida'));
  });
  await portada(p);
  await check('16 · «Ver cómo funciona» abre el recorrido en el paso 1', async () => {
    await p.v(`__t.clic('[data-recorrido]')`);
    await sleep(400);
    await p.esperarCarga(false);
    return pasos(
      async () => (await p.v(`location.search.includes('recorrido=1')`)) ? true : falla('?recorrido=1', await p.v('location.search')),
      async () => (await p.hasta(`!!document.querySelector('.recorrido')`)) ? true : 'no apareció la tarjeta del recorrido',
      () => contiene(p, '#rec-cuenta', 'Paso 1 de 12'));
  });
});

grupo('Entrar', async (p) => {
  await portada(p);
  await check('M1 · El botón verde abre WhatsApp con el mensaje listo; al llegar, Mi inicio', async () => {
    await pasoMensaje(p, false);
    const href = await p.v(`document.querySelector('#wsp-abrir').href`);
    if (!/^https:\/\/wa\.me\/\d+\?text=Hola%20SABERES%2C%20quiero%20entrar%20\(c%C3%B3digo%20\d{6}\)$/.test(href)) return falla('un enlace wa.me con el mensaje y el código', href);
    return pasos(() => contiene(p, '#wsp-num', 'Paso 1 de 2'), () => siVe(p, '#wsp-form', false),
      () => clic(p, '#wsp-abrir'), () => contiene(p, '#wsp-dice', 'Toque Enviar en WhatsApp y vuelva aquí'),
      () => clicTexto(p, 'Simular que envié el mensaje'), () => en(p, 'inicio', 6000), () => contiene(p, '#inicio-saludo', 'Rosa'));
  });
  await portada(p);
  await check('M2 · Volver a «Iniciar sesión» sin haber tocado el botón verde no dice que está esperando', async () => {
    await pasoMensaje(p, false);
    await p.v(`void abrir('bienvenida')`);
    await pasoMensaje(p, false);
    return contiene(p, '#wsp-dice', 'Toque el botón verde');
  });
  await check('M3 · Si ya tocó el botón verde, salir y volver sigue esperando ese mismo mensaje', async () => {
    await p.v(`__t.clic('#wsp-abrir')`);
    const antes = await p.v(`document.querySelector('#wsp-abrir').href`);
    await p.v(`void abrir('bienvenida')`);
    await pasoMensaje(p, false);
    return pasos(() => contiene(p, '#wsp-dice', 'Yo le espero'),
      async () => (await p.v(`document.querySelector('#wsp-abrir').href`)) === antes ? true : 'pidió un mensaje nuevo');
  });
  await portada(p);
  await check('M4 · «¿Primera vez? Crear una cuenta» y «¿Ya tiene cuenta? Iniciar sesión» cambian de camino', async () => {
    await pasoMensaje(p, false);
    return pasos(() => clicTexto(p, 'Crear una cuenta'), () => contiene(p, '#wsp-q', 'Crear su cuenta'),
      () => clicTexto(p, 'Iniciar sesión'), () => contiene(p, '#wsp-q', 'Iniciar sesión'));
  });
  await check('W4 · Número que no sirve: lo dice y se queda en el paso 1', async () => {
    await elegirCodigo(p, false);
    await pasoWsp(p, 1, '1234');
    return pasos(() => contiene(p, '#wsp-error', 'son 8 después del +56 9'), () => contiene(p, '#wsp-num', 'Paso 1 de 2'));
  });
  await check('W3 · Código equivocado: lo dice y deja escribirlo de nuevo; «Pedir otro código» espera', async () => {
    await elegirCodigo(p, false);
    await pasoWsp(p, 1, '9 1111 1111');
    await pasoWsp(p, 2, '000000');
    return pasos(() => contiene(p, '#wsp-error', 'no es el que le mandé'), () => contiene(p, '#wsp-num', 'Paso 2 de 2'),
      async () => (await p.v(`document.querySelector('[data-wsp="otro"]').disabled`)) ? true : '«Pedir otro código» no espera los 45 s');
  });
  await check('W2 · Número con cuenta: el código lleva directo a Mi inicio', async () => {
    await portada(p);
    await elegirCodigo(p, false);
    await pasoWsp(p, 1, '9 1111 1111');
    await pasoWsp(p, 2, '123456');
    return pasos(() => en(p, 'inicio', 3000), () => contiene(p, '#inicio-saludo', 'Rosa'));
  });
});

grupo('Entrar sin WhatsApp', async (p) => {
  await portada(p);
  await check('17 · Nombre y palabra clave llevan directo a Mi inicio, sin otro toque', async () => {
    await pasoMensaje(p, false);
    const r = await pasos(() => clicTexto(p, 'Entrar con mi nombre y palabra clave'), () => en(p, 'entrar-clave'), () => contiene(p, '#entrar-q', 'Su nombre'));
    if (r !== true) return r;
    await escribirEntrar(p, 'Rosa', 'copihue');
    return pasos(() => en(p, 'inicio', 3000), () => contiene(p, '#inicio-saludo', 'Rosa'));
  });
  await check('23e · Con sesión, el logo dice que va a su inicio', async () => {
    const a = await p.v(`document.querySelector('#btn-marca').getAttribute('aria-label')`);
    return /inicio/i.test(a) && !/portada/i.test(a) ? true : falla('un aria-label con «inicio»', `«${a}»`);
  });
  await portada(p);
  await check('18 · Palabra clave equivocada: deja intentar de nuevo o pedir ayuda, y la ayuda ofrece WhatsApp', async () => {
    await p.v(`void abrir('entrar-clave')`);
    await escribirEntrar(p, 'Rosa', 'xxx');
    return pasos(async () => (await p.hasta(`__t.hayTexto('Intentar de nuevo')`)) ? true : 'no ofreció «Intentar de nuevo»',
      () => clicTexto(p, 'Olvidé mi palabra clave'), () => contiene(p, '#entrar-q', '¿Olvidó su palabra clave?'),
      () => clicTexto(p, 'Entrar con WhatsApp'), () => en(p, 'entrar'));
  });
});

grupo('Crear cuenta con WhatsApp', async (p) => {
  await portada(p);
  await check('W1 · Número nuevo → código → nombre, comuna y qué enseña → pide aceptar las condiciones', async () => {
    await elegirCodigo(p, true);
    await pasoWsp(p, 1, '9 8765 4321');
    const r = await pasos(() => contiene(p, '#wsp-dice', '+56 9 8765 4321'), () => contiene(p, '#wsp-nota', '123456'),
      async () => (await p.v(`document.querySelector('#wsp-campo').getAttribute('autocomplete')`)) === 'one-time-code' ? true : 'el campo del código no es one-time-code');
    if (r !== true) return r;
    await pasoWsp(p, 2, '123456');
    await pasoWsp(p, 3, 'Juana Prueba');
    await pasoWsp(p, 4, 'Maipú');
    await pasoWsp(p, 5, 'Tejer');
    if (!await p.hasta(`document.querySelector('#dlg-condiciones').open && !!document.querySelector('#dlg-condiciones-form').onsubmit`, 3000)) return 'no pidió aceptar las condiciones';
    return true;
  });
  await check('C1 · Las condiciones: lo importante en corto, con enlaces a las condiciones y a la privacidad', () => pasos(
    () => contiene(p, '#dlg-condiciones-lista', 'su nombre y su voz'), () => contiene(p, '#dlg-condiciones-lista', 'no se devuelve'),
    async () => (await p.v(`[...document.querySelectorAll('.condiciones-casilla a')].map(a => a.getAttribute('href')).join(' ')`)) === '/legal.html /privacidad.html' ? true : 'faltan los enlaces')
  );
  await check('C2 · «Seguir» sin marcar la casilla explica qué falta y no deja pasar', async () => {
    await p.v(`__t.enviar('#dlg-condiciones-form')`);
    return pasos(() => siVe(p, '#dlg-condiciones-error'), () => contiene(p, '#dlg-condiciones-error', 'marque la casilla'),
      async () => (await p.v(`document.querySelector('#dlg-condiciones').open`)) ? true : 'se cerró sin aceptar');
  });
  await check('C3 · Esc no la cierra: hay que aceptar o salir', async () => {
    await p.v(`document.querySelector('#dlg-condiciones').dispatchEvent(new Event('cancel', { cancelable: true }))`);
    return (await p.v(`document.querySelector('#dlg-condiciones').open`)) ? true : 'se cerró con Esc';
  });
  await check('C4 · Marcar «Leí y acepto» y «Seguir» lleva a Mi inicio', async () => {
    await p.v(`__t.clic('#dlg-condiciones-acepto'); __t.enviar('#dlg-condiciones-form')`);
    return pasos(async () => (await p.hasta(`!document.querySelector('#dlg-condiciones').open`, 3000)) ? true : 'no se cerró',
      () => en(p, 'inicio', 3000), () => contiene(p, '#inicio-saludo', 'Juana'));
  });
  await check('26b · Recién creada la cuenta, recargar no la saca ni vuelve a pedir las condiciones', async () => {
    await p.recargar();
    return pasos(() => en(p, 'inicio', 3000), () => barra(p, 'app'), () => contiene(p, '#barra-hola', 'Juana'),
      async () => (await p.v(`document.querySelector('#dlg-condiciones').open`)) ? 'volvió a pedir las condiciones' : true);
  });
});

grupo('Registro por voz', async (p) => {
  await portada(p);
  const PREGUNTAS = 5;
  const pregunta = (n) => contiene(p, '#reg-num', `Pregunta ${n} de ${PREGUNTAS}`);
  const responder = async (texto, siguiente) => {
    await p.hasta(`!!document.querySelector('#registro [data-escribir]').onsubmit`, 3000);
    await p.v(`__t.escribir('#campo-zona-1', ${J(texto)}); __t.enviar('#registro [data-escribir]')`);
    if (!siguiente) return;
    const r = await pregunta(siguiente);
    if (r !== true) throw new Error(r);
  };
  await check('11 · Lo que se dice con el micrófono no pide «¿Está bien?» (nombre)', async () => {
    await pasoMensaje(p, true);
    const r = await pasos(() => clicTexto(p, 'Crear mi cuenta sin WhatsApp'), () => en(p, 'registro'), () => pregunta(1));
    if (r !== true) return r;
    await p.hasta(`!!document.querySelector('#registro [data-escribir]').onsubmit`);
    await p.v(`__t.voz(['Rosa Prueba']); __t.clic('#registro [data-mic]')`);
    return pregunta(2);
  });
  await check('8 · El micrófono no aparenta escuchar si nadie lo tocó', async () => {
    const r = await p.v(`({ clase: document.querySelector('#registro [data-mic]').className, etiqueta: __t.txt('#registro [data-mic-etiqueta]') })`);
    return /listening/.test(r.clase) ? falla('micrófono en reposo', `«${r.clase}» · «${r.etiqueta}»`) : true;
  });
  await check('11b · El teléfono sí se confirma si se dijo con el micrófono', async () => {
    await responder('Maipú', 3);
    await responder('Pan amasado', 4);
    await p.v(`__t.voz(['nueve ocho siete seis cinco cuatro tres dos uno']); __t.clic('#registro [data-mic]')`);
    const r = await pasos(() => clicTexto(p, 'Sí, está bien'), () => pregunta(5));
    await p.v(`__t.voz([])`);
    return r;
  });
  await check('20 · Volver en el registro retrocede una pregunta, y Atrás también', () => pasos(
    () => clic(p, '#btn-volver'), () => pregunta(4),
    async () => { await responder('no tengo', 5); return true; },
    async () => { await p.v('history.back()'); return pregunta(4); },
    async () => { await responder('no tengo', 5); return true; }));
  await check('20b · El logo a mitad del registro no borra lo respondido', async () => {
    const r = await pasos(() => clic(p, '#btn-marca'), () => en(p, 'bienvenida'));
    if (r !== true) return r;
    await pasoMensaje(p, true);
    return pasos(() => clicTexto(p, 'Crear mi cuenta sin WhatsApp'), () => en(p, 'registro'), () => pregunta(5));
  });
  await check('17 · El perfil del registro no tiene «Volver» (tiene «Cambiar»)', async () => {
    await responder('margarita');
    return pasos(() => en(p, 'perfil'), () => siVe(p, '#fila-volver', false));
  });
  await check('Registro · «Todo correcto» crea la cuenta, pide aceptar las condiciones y «Ir a mi inicio» lleva a Mi inicio', () => pasos(
    () => clicTexto(p, 'Todo correcto'), () => en(p, 'transicion'),
    () => clicTexto(p, 'Ir a mi inicio'), () => en(p, 'inicio'),
    async () => { await aceptarCondiciones(p); return true; }, () => contiene(p, '#inicio-saludo', 'Rosa')));
});

grupo('Inicio con sesión', async (p) => {
  await portada(p);
  await entrarComoRosa(p);
  await check('19 · Cada tarjeta y fila del inicio abre su pantalla', async () => {
    for (const id of ['aprender', 'ensenar', 'mis-guias', 'mis-cursos', 'historias', 'mi-historia', 'jovenes', 'perfil']) {
      await irAInicio(p);
      // «Mi sueño» vive dentro de Mi espacio
      const r = await pasos(() => clic(p, `#inicio [data-ir="${id}"]`), () => en(p, id === 'mi-historia' ? 'mis-cursos' : id));
      if (r !== true) return `${id}: ${r}`;
    }
    await irAInicio(p);
    if (await p.v(`__t.ve(document.querySelector('.inicio-gracias-ver'))`)) {
      const r = await pasos(() => clic(p, '.inicio-gracias-ver'), () => en(p, 'mis-guias'));
      if (r !== true) return 'Ver sus gracias: ' + r;
    }
  });
  await check('14b · «También puede» tiene 5 atajos, con «Explorar guías» e «Historias»', async () => {
    await irAInicio(p);
    const filas = await p.v(`[...document.querySelectorAll('#inicio .atajo')].map(b => b.querySelector(".atajo-t").innerText.trim())`);
    return filas.length === 5 && filas.includes('Explorar guías') && filas.includes('Historias') ? true : falla('5 atajos con «Explorar guías» e «Historias»', filas.join(' | '));
  });
  await check('20 · Las pestañas de la barra abren su pantalla y la marcan', async () => {
    for (const id of ['inicio', 'aprender', 'ensenar', 'historias', 'mis-cursos']) {
      const r = await pasos(() => clic(p, `.nav-app [data-ir="${id}"]`), () => en(p, id),
        async () => (await p.v(`document.querySelector('.nav-app [data-ir="${id}"]').getAttribute('aria-current')`)) === 'page' ? true : 'sin aria-current="page"');
      if (r !== true) return `${id}: ${r}`;
    }
  });
  await check('20b · Con sesión la barra es un panel a la izquierda (escritorio) y pestañas abajo (celular)', async () => {
    const medir = () => p.v(`(() => { const b = document.querySelector('#barra-mayor').getBoundingClientRect(), n = document.querySelector('.nav-app').getBoundingClientRect(), v = document.querySelector('#fila-volver');
      return { izq: Math.round(b.left), ancho: Math.round(b.width), alto: Math.round(b.height), abajo: Math.round(n.bottom), vh: innerHeight, sw: document.documentElement.scrollWidth, vw: innerWidth,
        pestanas: [...document.querySelectorAll('.nav-app [data-ir]')].filter(__t.ve).length, marcada: document.querySelector('.nav-app [aria-current="page"]')?.dataset.ir || null }; })()`);
    const ventana = (w, h) => p.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 }).then(() => sleep(300));
    const e = await medir();
    if (!(e.izq <= 16 && e.ancho <= 280 && e.alto > e.vh * .8 && e.pestanas === 5 && e.sw <= e.vw)) return falla('un panel a la izquierda, alto, con 5 pestañas y sin desborde', J(e));
    await ventana(390, 844);
    const c = await medir();
    await ventana(1280, 900);
    return c.abajo === c.vh && c.pestanas === 5 && c.sw <= c.vw && c.marcada === e.marcada ? true : falla('5 pestañas pegadas abajo, la misma marcada y sin desborde', J(c));
  });
  await check('14c · «Mi hogar» abre la casa, con lo suyo adentro', async () => {
    const abrio = await clic(p, '#inicio [data-ir="hogar"]');
    if (abrio !== true) return abrio;
    // Aquí Chrome corre sin tarjeta gráfica: se revisa la lista, que muestra lo mismo que la casa
    if (!await p.hasta(`location.pathname === '/hogar/' && location.search === '?mock=1'`, 5000)) return falla('abrir /hogar/', await p.v('location.href'));
    await p.ir('/hogar/?mock=1&lista');
    if (!await p.hasta(`document.querySelectorAll('#lista li').length === 10`, 8000)) return falla('10 cosas en la lista', await p.v(`document.querySelector('#lista')?.innerText.slice(0, 200)`));
    const gracias = await p.v(`document.querySelector('#lista').innerText.includes('¡Gracias a Elena aprendiste a hacer mermelada de mora!')`);
    await p.ir('/?mock=1');
    return gracias ? en(p, 'inicio') : falla('agradecer a quien enseñó', 'no lo dice');
  });
  await check('23f · La barra tiene 5 pestañas y el atajo «Mi sueño» abre su camino en Mi espacio', async () => {
    const tabs = await p.v(`[...document.querySelectorAll('.nav-app [data-ir]')].map(b => b.innerText.replace(/\\s+/g, ' ').trim())`);
    if (tabs.join('|') !== 'Inicio|Aprender|Enseñar|Historias|Mi espacio') return falla('Inicio, Aprender, Enseñar, Historias, Mi espacio', tabs.join(', '));
    await irAInicio(p);
    return pasos(() => clic(p, '#inicio .atajo[data-ir="mi-historia"]'), () => en(p, 'mis-cursos'), () => siVe(p, '#mc-camino'),
      async () => (await p.v(`document.querySelector('.nav-app [data-ir="mis-cursos"]').getAttribute('aria-current')`)) === 'page' ? true : 'Mi espacio no queda marcada');
  });
  await check('14d · «quiero ver mi hogar» abre la casa; «aprender a ordenar mi casa» busca una guía', async () => {
    const r = await p.v(`[interpretarMenu('Quiero ver mi hogar.')?.id, interpretarMenu('Llévame a mi casa, por favor.')?.id, interpretarMenu('quiero aprender a ordenar mi casa')?.id].join()`);
    return r === 'hogar,hogar,aprender' ? true : falla('hogar,hogar,aprender', r);
  });
  const decir = async (frase) => {
    await irAInicio(p);
    await p.v(`__t.escribir('#c-in', ${J(frase)}); __t.enviar('#c-escribir')`);
  };
  await check('21a · Lo escrito en el inicio lleva a su pantalla', async () => {
    for (const [frase, id] of [['aprender', 'aprender'], ['quiero enseñar', 'ensenar'], ['mi sueño', 'mis-cursos'], ['mi espacio', 'mis-cursos'], ['mis cursos', 'mis-cursos'], ['mis gracias', 'mis-guias']]) {
      await decir(frase);
      const r = await en(p, id);
      if (r !== true) return `«${frase}»: ${r}`;
    }
  });
  await check('21b · «mis certificados» abre Mis certificados con la barra de la app y Volver', async () => {
    await decir('mis certificados');
    return pasos(() => en(p, 'certificados'), () => barra(p, 'app'), () => siVe(p, '#fila-volver'));
  });
  await check('21c · «quiero aprender pan amasado» busca la guía', async () => {
    await decir('quiero aprender pan amasado');
    return pasos(() => en(p, 'aprender'), () => contiene(p, '#d1-dice', 'Encontré'));
  });
  await check('8b · Con botones a la vista, el micrófono queda en reposo y lo dice', async () => {
    await p.hasta(`__t.hayTexto('Sí, empecemos')`, 2000);
    const r = await p.v(`({ clase: document.querySelector('#aprender [data-mic]').className, etiqueta: __t.txt('#aprender [data-mic-etiqueta]') })`);
    return !/listening/.test(r.clase) && /toque el micrófono/i.test(r.etiqueta) ? true : falla('micrófono en reposo con «Toque el micrófono…»', `«${r.clase}» · «${r.etiqueta}»`);
  });
  await check('21d · «quiero aprender a tejer» no pierde el tema', async () => {
    await decir('quiero aprender a tejer');
    return pasos(() => en(p, 'aprender'),
      async () => (await p.hasta(`!/^(Dígamelo|Déjeme)/.test(__t.txt('#d1-dice'))`, 3000)) ? true : falla('que busque «tejer»', `dice «${await p.v(`__t.txt('#d1-dice')`)}»`));
  });
  await check('21e · Si no entiende lo escrito, lo dice en pantalla', async () => {
    await decir('hola');
    await sleep(300);
    return pasos(() => en(p, 'inicio'), () => contiene(p, '#c-voz-linea', 'entendí'));
  });
  await check('22 · Menú de perfil: abre y «Mis certificados» usa la barra de la app', () => pasos(
    () => clic(p, '#btn-perfil'), () => siVe(p, '#menu-perfil'),
    () => clic(p, '[data-perfil="certificados"]'), () => en(p, 'certificados'), () => barra(p, 'app')));
  await check('23 · El logo con sesión lleva a Mi inicio', async () => {
    await p.v(`__t.clic('.nav-app [data-ir="mis-cursos"]')`);
    await p.hasta(`__t.P() === 'mis-cursos'`);
    return pasos(() => clic(p, '#btn-marca'), () => en(p, 'inicio'));
  });
  await check('23b · La portada con sesión ofrece «Ir a mi inicio» y no cierra la sesión', async () => {
    await p.v(`void abrir('bienvenida')`);
    return pasos(() => en(p, 'bienvenida'),
      () => siVe(p, '.nav-landing [data-accion="entrar"]', false),
      async () => (await p.hasta(`__t.hayTexto('Ir a mi inicio')`, 1500)) ? true : 'no hay «Ir a mi inicio»',
      () => clic(p, '#bienvenida .lp-botones [data-accion="registro"]'),
      async () => (await p.v(`document.querySelector('#antes').open`)) ? 'abrió «Antes de empezar» (crearía otra cuenta)' : true,
      () => en(p, 'inicio'), () => contiene(p, '#inicio-saludo', 'Rosa'));
  });
  await check('24 · Mi perfil: «Listo» vuelve a Mi inicio', async () => {
    await irAInicio(p);
    return pasos(() => clic(p, '#btn-perfil'), () => clic(p, '[data-perfil="perfil"]'), () => en(p, 'perfil'),
      async () => (await p.hasta(`__t.ve(document.querySelector('#perfil [data-controles] .btn-p'))`)) ? true : 'sin botón principal',
      () => clic(p, '#perfil [data-controles] .btn-p'), () => en(p, 'inicio'));
  });
  await check('25 · Un cambio en Mi perfil queda guardado', async () => {
    await irAInicio(p);
    return pasos(() => clic(p, '#btn-perfil'), () => clic(p, '[data-perfil="perfil"]'), () => en(p, 'perfil'),
      () => clic(p, '#perfil [data-editar="comuna"]'),
      async () => { await p.v(`__t.escribir('#editar-comuna', 'Maipú'); __t.enviar('#perfil .editar-dato')`); return true; },
      () => contiene(p, '#perfil-comuna', 'Maipú'),
      async () => (await p.hasta(`__t.ve(document.querySelector('#perfil [data-controles] .btn-p'))`)) ? true : 'sin botón principal',
      () => clic(p, '#perfil [data-controles] .btn-p'), () => en(p, 'inicio'),
      () => clic(p, '#btn-perfil'), () => clic(p, '[data-perfil="perfil"]'), () => en(p, 'perfil'),
      () => contiene(p, '#perfil-comuna', 'Maipú'));
  });
  await check('26 · Recargar con sesión deja a la persona donde estaba, con su sesión', async () => {
    await p.v(`__t.clic('.nav-app [data-ir="mis-cursos"]')`);
    await p.hasta(`__t.P() === 'mis-cursos'`);
    await p.recargar();
    return pasos(async () => (await p.hasta(`__t.B() === 'app'`, 3000)) ? true : falla('seguir con sesión', `barra «${await p.v('__t.B()')}» en «${await p.P()}»`),
      () => en(p, 'mis-cursos'), () => contiene(p, '#barra-hola', 'Rosa'));
  });
  await check('27 · Las migas y Atrás del navegador devuelven a Mi espacio', async () => {
    await irAInicio(p);
    return pasos(() => clic(p, '#inicio [data-ir="mis-cursos"]'), () => en(p, 'mis-cursos'),
      () => clic(p, '#mc-t-aprendio'), () => en(p, 'certificados'),
      () => clic(p, '#migas [data-ir="mis-cursos"]'), () => en(p, 'mis-cursos'),
      () => clic(p, '#mc-t-aprendio'), () => en(p, 'certificados'),
      async () => { await p.v('history.back()'); return en(p, 'mis-cursos'); });
  });
  await check('22a · «Cerrar sesión» pregunta antes, y «No, seguir aquí» no saca a nadie', async () => {
    await irAInicio(p);
    return pasos(() => menuPerfil(p, 'salir'), () => dialogoAbierto(p), () => clicTexto(p, 'No, seguir aquí'),
      () => dialogoAbierto(p, false), () => en(p, 'inicio'), () => barra(p, 'app'));
  });
  await check('22b · Cerrar sesión la olvida, también al recargar', () => pasos(
    () => menuPerfil(p, 'salir'), () => clicTexto(p, 'Sí, cerrar sesión'), () => en(p, 'bienvenida'),
    () => barra(p, 'landing'),
    async () => (await p.v(`!!localStorage.getItem('saberes-sesion')`)) ? 'quedó la sesión guardada' : true,
    async () => { await p.recargar(); return en(p, 'bienvenida'); },
    () => siVe(p, '.nav-landing [data-accion="entrar"]')));
});

grupo('Aprender con sesión', async (p) => {
  await portada(p);
  await entrarComoRosa(p);
  await check('40b · Mis certificados vacío con sesión: «Elegir algo para aprender» abre Aprender', () => pasos(
    () => clic(p, '#btn-perfil'), () => clic(p, '[data-perfil="certificados"]'), () => en(p, 'certificados'),
    async () => (await p.hasta(`!!document.querySelector('.cert-vacio .btn-p')`)) ? true : 'no se ve el certificado vacío',
    () => clic(p, '.cert-vacio .btn-p'), () => en(p, 'aprender')));
  const terminarGuia = async () => {
    await p.v(`__t.clic('.nav-app [data-ir="aprender"]')`);
    await p.hasta(`__t.P() === 'aprender' && !!document.querySelector('#sugerencias .gcard')`);
    await p.v(`__t.clic('#sugerencias .gcard')`);
    if (!await p.hasta(`__t.P() === 'guia'`)) throw new Error('no abrió la guía');
    await ahoraNo(p, `__t.clic('#guia [data-controles] .btn-p')`);   // después de los materiales, «¿Cuánto sabe de esto?»
    for (let i = 0; i < 20 && await p.P() === 'guia'; i++) {
      await p.hasta(`__t.ve(document.querySelector('#guia [data-controles] .btn-p'))`, 2000);
      await p.v(`__t.clic('#guia [data-controles] .btn-p')`);
      await sleep(120);
    }
    if (!await p.hasta(`__t.P() === 'logro'`, 3000)) throw new Error('no llegó a «¡Lo logró!»');
    if (await p.hasta(`__t.hayTexto('No, gracias')`, 2500)) await p.v(`__t.clicTexto('No, gracias')`);
    await ahoraNo(p);
  };
  await check('28 · Guía hasta «¡Lo logró!»: sin Volver, y Atrás no repite la guía', async () => {
    await terminarGuia();
    return pasos(() => siVe(p, '#fila-volver', false),
      () => clicTexto(p, 'Ver mis certificados'), () => en(p, 'certificados'),
      async () => { await p.v('history.back()'); await sleep(400); const id = await p.P(); return ['guia', 'logro'].includes(id) ? falla('no volver a la guía ni al logro', `volvió a «${id}»`) : true; });
  });
  await check('28b · «Volver a mi inicio» desde «¡Lo logró!»', async () => {
    await terminarGuia();
    return pasos(() => clicTexto(p, 'Volver a mi inicio'), () => en(p, 'inicio'));
  });
  await check('14 · Aprender tiene «Explorar guías» y lleva a Explorar con la barra de la app', () => pasos(
    () => clic(p, '.nav-app [data-ir="aprender"]'), () => en(p, 'aprender'),
    () => clic(p, '#aprender [data-ir="jovenes"]'), () => en(p, 'jovenes'), () => barra(p, 'app'), () => siVe(p, '#fila-volver')));
  await check('30 · Mi espacio: las tres tarjetas dicen su cifra y abren su pantalla', async () => {
    for (const [id, destino] of [['aprendio', 'certificados'], ['enseno', 'mis-guias'], ['sigue', 'aprender']]) {
      const r = await pasos(() => clic(p, '.nav-app [data-ir="mis-cursos"]'), () => en(p, 'mis-cursos'),
        async () => (await p.hasta(`/^[1-9]/.test(__t.txt('#mc-n-${id}'))`)) ? true : `${id}: la cifra dice «${await p.v(`__t.txt('#mc-n-${id}')`)}»`,
        () => clic(p, `#mc-t-${id}`), () => en(p, destino));
      if (r !== true) return r;
    }
  });
  await check('15 · Su propia guía se abre como la ven otros (sin certificarse)', () => pasos(
    () => clic(p, '.nav-app [data-ir="mis-cursos"]'), () => en(p, 'mis-cursos'),
    () => clic(p, '#mc-t-enseno'), () => en(p, 'mis-guias'),
    () => clicTexto(p, 'Ver guía'), () => en(p, 'guia-joven'),
    () => contiene(p, '#j2-resulto', 'Esta es su guía'), () => barra(p, 'app')));
});

grupo('Enseñar con sesión', async (p) => {
  await portada(p);
  await entrarComoRosa(p);
  const RELATO = 'Primero se pone la harina en el mesón y se hace un hoyito al medio. Después la manteca tibia y el agua de a poquito. Se amasa harto, unos diez minutos.';
  const abrirEnsenar = async () => {
    await p.v(`__t.clic('.nav-app [data-ir="ensenar"]')`);
    if (!await p.hasta(`__t.P() === 'ensenar' && !!document.querySelector('#btn-terminar').onclick`)) throw new Error('no abrió Enseñar');
  };
  const dictar = async (texto) => {
    await p.v(`__t.escribir('#transcripcion', ${J(texto)})`);
    await p.hasta(`!document.querySelector('#btn-terminar').disabled`, 1500);
    await p.v(`__t.clic('#btn-terminar')`);
  };
  // Publicar por primera vez pide permiso para mostrar sus datos; después ya no
  const publicar = () => pasos(
    async () => (await p.hasta(`__t.ve(document.querySelector('#guia-creada .barra-acciones .btn-p'))`)) ? true : 'sin «Publicar mi guía»',
    () => clicTexto(p, 'Publicar mi guía'));
  await check('31a · La primera vez pide permiso, y «Ahora no publicar» no publica', async () => {
    await abrirEnsenar();
    await dictar(RELATO);
    return pasos(() => en(p, 'guia-creada', 8000), publicar,
      () => clicTexto(p, 'Ahora no publicar'), () => en(p, 'guia-creada'), () => contiene(p, '#guia-creada', 'quedó guardada sin publicar'));
  });
  await check('31 · Grabar, ordenar y publicar; «publicada» sin Volver y Atrás no vuelve al borrador', async () => {
    await abrirEnsenar();
    await dictar(RELATO);
    return pasos(() => en(p, 'ordenando'), () => en(p, 'guia-creada', 8000),
      publicar, () => clicTexto(p, 'Solo mi nombre'), () => en(p, 'publicada'),
      () => siVe(p, '#fila-volver', false),
      () => clicTexto(p, 'Ver cómo la ven'), () => en(p, 'guia-joven'), () => barra(p, 'app'),
      async () => { await p.v('history.back()'); await sleep(400); return (await p.P()) === 'guia-creada' ? 'Atrás volvió al borrador ya publicado' : true; },
      async () => { await p.v('history.back()'); await sleep(400); return (await p.P()) === 'guia-creada' ? 'Atrás volvió al borrador ya publicado' : true; });
  });
  await check('32 · Un relato muy corto se conserva y se avisa en pantalla', async () => {
    await abrirEnsenar();
    await dictar('pan con harina');
    await sleep(400);
    return pasos(() => en(p, 'ensenar'),
      async () => (await p.v(`document.querySelector('#transcripcion').value`)).includes('pan con harina') ? true : 'se borró lo que escribió',
      async () => (await p.v(`__t.txt('#ensenar').includes('No alcancé')`)) ? true : 'no hay un aviso a la vista');
  });
  await check('33 · «Corregir lo que dije» vuelve a Enseñar con su relato', async () => {
    await abrirEnsenar();
    await dictar(RELATO);
    return pasos(() => en(p, 'guia-creada', 8000), () => clicTexto(p, 'Corregir lo que dije'), () => en(p, 'ensenar'),
      async () => (await p.hasta(`document.querySelector('#transcripcion').value.includes('harina en el mesón')`, 2000)) ? true : falla('el relato escrito', `«${(await p.v(`document.querySelector('#transcripcion').value`)).slice(0, 60)}»`));
  });
  await check('7d · Si publicar falla, se ve un aviso y se puede reintentar', async () => {
    await abrirEnsenar();
    await dictar(RELATO);
    return pasos(() => en(p, 'guia-creada', 8000),
      async () => { await p.hasta(`__t.ve(document.querySelector('#guia-creada .barra-acciones .btn-p'))`); await p.v(`__t.fallar('POST /api/publicar')`); return true; },
      () => clic(p, '#guia-creada .barra-acciones .btn-p'),
      async () => (await p.hasta(`__t.ve(document.querySelector('#guia-creada .aviso-error'))`, 2500)) ? true : 'no se ve ningún aviso',
      () => clicTexto(p, 'Publicar mi guía'), () => en(p, 'publicada'));
  });
  await check('16 · Si ordenar falla: se ve el aviso y «Sí, grabar de nuevo» conserva el relato', async () => {
    await abrirEnsenar();
    await p.v(`__t.fallar('POST /api/ensenar')`);
    await dictar(RELATO);
    return pasos(() => en(p, 'ordenando'),
      async () => (await p.hasta(`__t.hayTexto('Sí, grabar de nuevo')`, 6000)) ? true : 'no ofreció grabar de nuevo',
      async () => (await p.v(`__t.ve(document.querySelector('#ordenando .aviso-error'))`)) ? true : 'no se ve ningún aviso',
      () => clicTexto(p, 'Sí, grabar de nuevo'), () => en(p, 'ensenar'),
      async () => (await p.hasta(`document.querySelector('#transcripcion').value.includes('harina en el mesón')`, 2000)) ? true : 'se borró el relato');
  });
  const contarLeccion = async () => {
    await irAInicio(p);
    await p.v(`__t.clic('#inicio .atajo[data-ir="mi-historia"]')`);
    await p.hasta(`__t.P() === 'mis-cursos' && document.querySelector('#f1-sig-boton').dataset.ir === 'leccion'`);
    await p.v(`__t.clic('#f1-sig-boton')`);
    if (!await p.hasta(`__t.P() === 'leccion' && !!document.querySelector('#leccion [data-escribir]').onsubmit`)) throw new Error('no abrió la lección');
    await p.v(`__t.escribir('#campo-zona-3', 'Me quedé sin trabajo a los 50. Aprendí a coser. Nunca es tarde para empezar.'); __t.enviar('#leccion [data-escribir]')`);
    if (!await p.hasta(`__t.ve(document.querySelector('#f2-resultado'))`)) throw new Error('no ordenó la lección');
  };
  await check('7c · Si compartir la lección falla, se queda y ofrece «Intentar de nuevo»', async () => {
    await contarLeccion();
    await p.v(`__t.fallar('POST /api/publicar-leccion')`);
    return pasos(() => clicTexto(p, 'Compartir con quienes viven lo mismo'),
      async () => (await p.hasta(`__t.hayTexto('Intentar de nuevo')`, 2500)) ? true : falla('«Intentar de nuevo»', `quedó en «${await p.P()}»`),
      () => en(p, 'leccion'));
  });
  await check('34 · Mi sueño → lección → compartir → «Ver cómo la ven» (barra de la app)', async () => {
    await contarLeccion();
    return pasos(() => clicTexto(p, 'Compartir con quienes viven lo mismo'),
      () => clicTexto(p, 'Ver cómo la ven'), () => en(p, 'experiencia'), () => barra(p, 'app'));
  });
  await check('34b · Una lección también pide permiso la primera vez, y «Ahora no publicar» no la comparte', async () => {
    await contarLeccion();
    await p.v('usuario.consentimiento = false');
    return pasos(() => clicTexto(p, 'Compartir con quienes viven lo mismo'), () => contiene(p, '#leccion', 'su edad y su comuna'),
      () => clicTexto(p, 'Ahora no publicar'), () => contiene(p, '#leccion', 'no se compartió'),
      () => clicTexto(p, 'Compartir con quienes viven lo mismo'), () => clicTexto(p, 'Solo mi nombre'),
      () => clicTexto(p, 'Ver cómo la ven'), () => en(p, 'experiencia'));
  });
  await check('36b · «Quiero enseñar» de la barra de Explorar con sesión abre Enseñar', async () => {
    await p.v(`document.querySelector('#btn-soy-mayor').click()`);
    return en(p, 'ensenar');
  });
  await check('37b · El logo de la barra de Explorar con sesión lleva a Mi inicio', async () => {
    await p.v(`document.querySelector('#btn-marca-joven').click()`);
    return en(p, 'inicio');
  });
});

grupo('Historias', async (p) => {
  const sinDesborde = async (id) => {
    const malos = [];
    for (const [w, h] of [[390, 844], [1440, 900]]) {
      await p.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 });
      await sleep(300);
      const sw = await p.v('document.documentElement.scrollWidth');
      if (sw > w) malos.push(`${id} a ${w}: ${sw} px de ancho`);
    }
    return malos.length ? falla('nada más ancho que la pantalla', malos.join(' · ')) : true;
  };
  await portada(p);
  await check('50 · Sin sesión, Historias pide entrar y después sigue ahí', async () => {
    await p.v(`void abrir('historias')`);
    const r = await en(p, 'entrar');
    if (r !== true) return r;
    await entrarConWhatsapp(p);
    return en(p, 'historias');
  });
  await check('52 · Con sesión, la pestaña Historias abre la lista y queda marcada', () => pasos(
    () => clic(p, '.nav-app [data-ir="historias"]'), () => en(p, 'historias'), () => barra(p, 'app'),
    async () => (await p.v(`document.querySelector('.nav-app [data-ir="historias"]').getAttribute('aria-current')`)) === 'page' ? true : 'sin aria-current="page"',
    async () => (await p.hasta(`__t.ve(document.querySelector('#hist-lista .hist-card .hist-card-escuchar'))`)) ? true : 'no se ven historias con «Escuchar»'));
  await check('52b · Una historia se abre en grande, con su reproductor, y «Cerrar» la cierra', () => pasos(
    () => clic(p, '#hist-lista .hist-card'),
    async () => (await p.hasta(`document.querySelector('#dlg-historia').open && __t.ve(document.querySelector('#dlg-historia .hist-play'))`)) ? true : 'la historia no se abrió en grande',
    () => clic(p, '#dlg-historia .hist-dlg-cerrar'),
    async () => (await p.hasta(`!document.querySelector('#dlg-historia').open`)) ? true : 'la ventana no se cerró'));
  await check('52c · El buscador de Historias avisa si no hay resultados y al borrarlo vuelven todas', () => pasos(
    async () => { await p.v(`__t.escribir('#hist-buscador', 'zzzz')`); return contiene(p, '#hist-lista', 'No encontré'); },
    async () => { await p.v(`__t.escribir('#hist-buscador', '')`); return (await p.hasta(`document.querySelectorAll('#hist-lista .hist-card').length > 0`)) ? true : 'al borrar la búsqueda no vuelven las historias'; }));
  await check('53 · Historias sin desborde a 390 y 1440 (con sesión)', () => sinDesborde('historias'));
  await check('54 · «Contar una historia» abre Contar con el micrófono a la vista y tocable', async () => {
    await p.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    return pasos(() => clic(p, '#hist-contar'), () => en(p, 'contar-historia'),
      () => siVe(p, '#h2-mic'),
      async () => {
        const m = await p.v(`(() => { const b = document.querySelector('#h2-mic'), r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { w: Math.round(r.width), svg: !!b.querySelector('svg'), toca: !!e && b.contains(e), fondo: getComputedStyle(b).backgroundColor }; })()`);
        return m.w >= 64 && m.svg && m.toca && m.fondo !== 'rgba(0, 0, 0, 0)' ? true : falla('un micrófono de 64 px o más, con ícono, que recibe el toque', J(m));
      },
      () => siVe(p, '#h2-grabar'), () => contiene(p, '#h2-grabar', 'Empezar a grabar'));
  });
  await check('54b · Una historia pide permiso la primera vez, sin otros botones que confundan', async () => {
    // Sin micrófono en la prueba: la grabación es de mentira
    await p.v(`usuario.consentimiento = false; window.__grabar = grabarHistoria; grabarHistoria = async () => ({ archivo: new Blob(['x']), segundos: 5 }); void abrir('inicio')`);
    await en(p, 'inicio');
    await p.v(`void abrir('contar-historia')`);
    const r = await pasos(async () => (await p.hasta(`__t.ve(document.querySelector('#h2-publicar'))`)) ? true : 'no llegó a «Así quedó su historia»',
      () => clic(p, '#h2-publicar'), () => contiene(p, '#h2-permiso', 'su nombre y su voz'), () => siVe(p, '#h2-publicar', false),
      () => clicTexto(p, 'Ahora no publicar'), () => contiene(p, '#h2-aviso2', 'no se publicó'), () => siVe(p, '#h2-publicar'),
      () => clic(p, '#h2-publicar'), () => clicTexto(p, 'Solo mi nombre'),
      async () => (await p.hasta(`__t.ve(document.querySelector('#h2-parte-fin'))`)) ? true : 'no llegó a «Historia enviada»');
    await p.v(`grabarHistoria = window.__grabar; void abrir('contar-historia')`);
    return r;
  });
  await check('55 · Contar sin desborde a 390 y 1440', () => sinDesborde('contar-historia'));
}, { ancho: 1440, alto: 900 });

// El detalle (páginas, PDF, código QR, letra grande) se prueba en probar-libro.mjs
grupo('Mi libro', async (p) => {
  await portada(p);
  await entrarComoRosa(p);
  await check('60 · Desde Mi espacio se abre el libro, con lo que Rosa enseñó', () => pasos(
    () => clic(p, '.nav-app [data-ir="mis-cursos"]'), () => en(p, 'mis-cursos'), () => clicTexto(p, 'Hacer mi libro'), () => en(p, 'mi-libro'),
    async () => await p.hasta('!!libroHecho') || 'no se armó el libro',
    () => clic(p, '#lb-despues'), () => contiene(p, '#lb-donde', 'Páginas 2 y 3'), () => contiene(p, '#lb-libro', 'Pan amasado')));
  await check('60b · «Imprimir o guardar» llama a la impresora', () => pasos(
    () => p.v(`window.__imprimio = false; window.print = () => { window.__imprimio = true; }; true`), () => clic(p, '#lb-imprimir'),
    async () => (await p.v('window.__imprimio')) || 'no llamó a imprimir'));
  await check('60c · Las migas devuelven a Mi espacio', () => pasos(() => clic(p, '#migas [data-ir="mis-cursos"]'), () => en(p, 'mis-cursos')));
});

grupo('Explorar sin sesión', async (p) => {
  await portada(p);
  const abrirExplorar = async () => {
    await p.v(`void abrir('jovenes')`);
    if (!await p.hasta(`__t.P() === 'jovenes' && !!document.querySelector('#lista-jovenes .gcard')`)) throw new Error('no abrió Explorar');
  };
  const completar = async (id) => {
    await abrirExplorar();
    await p.v(`__t.clic('#lista-jovenes .gcard[data-id="${id}"]')`);
    return pasos(() => en(p, 'guia-joven'),
      async () => { await p.v(`document.querySelectorAll('#j2-pasos .steprow').forEach(b => b.click())`); return true; },
      async () => (await p.hasta(`!document.querySelector('#j2-gracias').disabled`, 1500)) ? true : 'el botón final sigue deshabilitado',
      () => clic(p, '#j2-gracias'));
  };
  await check('35 · Sin sesión la barra ofrece Explorar e Iniciar sesión, y las dos funcionan', async () => {
    await abrirExplorar();
    return pasos(() => barra(p, 'joven'),
      async () => { const n = await p.v(`[...document.querySelectorAll('.nav-joven button')].filter(__t.ve).length`); return n === 2 ? true : falla('2 botones', `${n}`); },
      () => clic(p, '.nav-joven [data-accion="entrar"]'), () => en(p, 'entrar'));
  });
  await check('38 · Buscar y elegir un tema filtran la lista', async () => {
    await abrirExplorar();
    const total = await p.v(`document.querySelectorAll('#lista-jovenes .gcard').length`);
    await p.v(`__t.escribir('#buscador', 'quiero aprender a hacer pan')`);
    const titulos = await p.v(`[...document.querySelectorAll('#lista-jovenes .gcard')].map(c => c.innerText)`);
    if (!titulos.length || titulos.length >= total || !titulos.some(t => /pan/i.test(t))) return falla('menos guías, y de pan', J(titulos).slice(0, 160));
    await p.v(`__t.escribir('#buscador', '')`);
    const tema = await p.v(`(() => { const s = document.querySelector('#j-temas'); s.value = s.options[1].value; s.dispatchEvent(new Event('change', { bubbles: true })); return s.options[1].textContent; })()`);
    const n = await p.v(`document.querySelectorAll('#lista-jovenes .gcard').length`);
    await p.v(`(() => { const s = document.querySelector('#j-temas'); s.value = 'todas'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    return tema.includes(`(${n})`) ? true : falla(`tantas guías como dice «${tema}»`, `${n}`);
  });
  await check('42 · Sin sesión, las pantallas de la cuenta piden entrar y lo dicen', async () => {
    for (const id of ['inicio', 'aprender', 'ensenar', 'mi-historia', 'leccion', 'mis-guias', 'mis-cursos', 'mi-libro', 'certificados', 'experiencia', 'historias', 'plan', 'ajustes']) {
      await p.v(`void abrir(${J(id)})`);
      const r = await pasos(() => en(p, 'entrar'), async () => /\bentre\b/i.test(await p.v(`__t.txt('#wsp-dice')`)) ? true : falla('un aviso «… entre …»', `«${await p.v(`__t.txt('#wsp-dice')`)}»`));
      if (r !== true) return `${id}: ${r}`;
    }
  });
  await check('27c · El aviso «¡Nuevo curso!» se puede cerrar', async () => {
    await abrirExplorar();
    await p.v(`anunciarNuevas([{ id: 'g-pan-amasado', titulo: 'Prueba', autor: 'Rosa' }])`);
    const boton = `[...document.querySelectorAll('button')].find(b => /cerrar/i.test(b.getAttribute('aria-label') || '') && b.closest('[class*="aviso-nuevo"]'))`;
    if (!await p.v(`!!${boton}`)) return 'el aviso no tiene botón para cerrar';
    await p.v(`${boton}.click()`);
    await sleep(200);
    return pasos(async () => (await p.v(`!!document.querySelector('.aviso-nuevo')`)) ? 'no se cerró' : true, () => en(p, 'jovenes'));
  });
  await check('39 · Terminar una guía sin sesión: pide entrar y sigue justo en «dar las gracias»', async () => {
    const r = await pasos(() => completar('g-pan-amasado'), () => en(p, 'entrar'));   // la guía de muestra
    if (r !== true) return r;
    await crearCuentaDeJuana(p);
    return pasos(() => en(p, 'gracias-joven'), () => clic(p, '#j3-enviar'), () => siVe(p, '#j3-enviado'),
      () => clic(p, '#j3-enviado [data-ir="experiencia"]'), () => en(p, 'experiencia'));
  });
  await check('39b · El certificado de esa guía queda en Mis certificados', async () => {
    await p.v(`void abrir('certificados')`);
    return pasos(() => en(p, 'certificados'), async () => (await p.hasta(`document.querySelectorAll('#lista-certificados > *').length > 0 && !document.querySelector('.cert-vacio')`)) ? true : 'no aparece el certificado');
  });
  await check('25 · Una lección de vida no promete certificado', async () => {
    await abrirExplorar();
    await p.v(`__t.clic('#lista-jovenes .gcard[data-id="g-leccion-hector"]')`);
    return pasos(() => en(p, 'guia-joven'), () => contiene(p, '#j2-gracias', 'Dar las gracias'),
      async () => /certificado/i.test(await p.v(`__t.txt('#j2-gracias')`)) ? falla('sin «certificado»', `«${await p.v(`__t.txt('#j2-gracias')`)}»`) : true);
  });
  await check('36 · Sin cuenta, una guía que no es la de muestra explica cómo seguir', async () => {
    await portada(p);
    await abrirExplorar();
    await p.v(`__t.clic('#lista-jovenes .gcard[data-id="g-huerto"]')`);
    return pasos(() => en(p, 'guia-joven'), () => contiene(p, '.j2-bloqueada', 'es para personas con cuenta'),
      () => clic(p, '.j2-bloqueada [data-accion="registro"]'), () => dialogoAbierto(p));
  });
  await check('29b · «Ocultar» existe solo en la demo, y se puede deshacer', async () => {
    await abrirExplorar();
    if (await p.v(`!!document.querySelector('.btn-ocultar')`)) return 'se ve «Ocultar» fuera de la demo';
    await p.ir('/?mock=1&demo=1');
    await abrirExplorar();
    const cuantas = () => p.v(`document.querySelectorAll('#lista-jovenes .gcard').length`);
    const antes = await cuantas();
    await p.v(`__t.clic('.btn-ocultar')`);
    if (await cuantas() !== antes - 1) return falla(`${antes - 1} guías`, `${await cuantas()}`);
    const r = await clicTexto(p, 'Deshacer');
    return r !== true ? r : await cuantas() === antes ? true : falla(`${antes} guías otra vez`, `${await cuantas()}`);
  });
});

// Una persona pregunta, la autora contesta y la respuesta queda en la guía. Todo en la misma página: el modo simulado no guarda al recargar.
grupo('Preguntarle al autor', async (p) => {
  const abrirGuia = (id = 'g-pan-amasado', pantalla = 'guia-joven') =>
    p.v(`(async () => { const guia = (await traerGuias()).find(x => x.id === ${J(id)}); void abrir(${J(pantalla)}, { guia }); })()`);
  const mandar = async (pantalla, texto) => {
    if (!await p.hasta(`__t.P() === ${J(pantalla)} && !!__t.q('#${pantalla} [data-escribir]')?.onsubmit`)) return `no se puede escribir en «${pantalla}»`;
    await p.v(`__t.escribir('#${pantalla} [data-campo]', ${J(texto)}); __t.enviar('#${pantalla} [data-escribir]')`);
    return true;
  };
  const cerrarSesion = () => pasos(() => menuPerfil(p, 'salir'), () => clicTexto(p, 'Sí, cerrar sesión'), () => en(p, 'bienvenida'));

  await portada(p);
  await check('P1 · Sin sesión, «Preguntarle a Rosa» pide entrar', async () => {
    await abrirGuia();
    return pasos(() => en(p, 'guia-joven'), () => contiene(p, '#preg-respondidas', 'Javiera preguntó'), () => clicTexto(p, 'Preguntarle a Rosa'), () => en(p, 'entrar'));
  });
  await portada(p);
  await p.v(`void abrir('entrar', { crear: true })`);
  await crearCuentaDeJuana(p);
  await en(p, 'inicio');
  await check('P2 · Una guía del Equipo SABERES no ofrece preguntarle a nadie', async () => {
    const id = await p.v(`traerGuias().then(gs => gs.find(x => /^equipo/i.test(x.autor))?.id || null)`);
    if (!id) return 'no hay una guía del equipo en el modo simulado';
    await abrirGuia(id);
    await en(p, 'guia-joven');
    await sleep(400);
    return (await p.v(`!!document.querySelector('#j2-autor .preg-pedir')`)) ? 'ofrece preguntar' : true;
  });
  await check('P2b · Si el backend todavía no sabe de preguntas, el paso a paso no ofrece preguntar', async () => {
    await p.v(`window.__api = MOCK.api; MOCK.api = (m, url, ...x) => url === '/api/mis-preguntas' ? Promise.resolve({ error: 'Ruta no encontrada.' }) : __api(m, url, ...x); true`);
    await abrirGuia('g-pan-amasado', 'guia');
    await en(p, 'guia');
    await sleep(400);
    const sobra = await p.v(`!document.querySelector('#g-preguntar').hidden`);
    await p.v(`MOCK.api = __api; void abrir('inicio'); true`);
    await en(p, 'inicio');
    return sobra ? 'ofrece preguntar' : true;
  });
  await check('P3 · Desde el paso a paso se le pregunta a la autora; un teléfono no pasa y se explica por qué', async () => {
    await abrirGuia('g-pan-amasado', 'guia');
    return pasos(() => en(p, 'guia'), () => clicTexto(p, 'Preguntarle a Rosa'), () => en(p, 'preguntar-autor'),
      () => contiene(p, '#pa-lead', 'no una máquina'),
      () => mandar('preguntar-autor', 'Llámeme al 9 8765 4321 y me explica'),
      () => contiene(p, '#preguntar-autor .col-pregunta', 'Por su seguridad'));
  });
  await check('P4 · Quitando el dato, la pregunta llega y la guía dice que está esperando', async () => {
    await p.v(`__t.escribir('#preguntar-autor [data-campo]', '¿Se puede congelar la masa?')`);
    return pasos(() => clicTexto(p, 'Mandarla de nuevo'), () => contiene(p, '#pa-listo-t', 'le llegó a Rosa'),
      () => clicTexto(p, 'Volver a la guía'), () => en(p, 'guia-joven'), () => contiene(p, '.preg-mia', '¿Se puede congelar la masa?'),
      async () => (await p.v(`__t.txt('.preg-pedir').includes('Ya le llegó a Rosa')`)) ? true : 'no dice que está esperando');
  });
  await check('P5 · La autora ve en Mi inicio la pregunta más antigua y abre Contestar', async () => {
    const r = await cerrarSesion();
    if (r !== true) return r;
    await entrarComoRosa(p);
    return pasos(() => contiene(p, '#inicio-preguntas', 'Tomás le pregunta por «Pan amasado»'), () => contiene(p, '#inicio-preguntas', 'Hay 2 preguntas'),
      () => clicTexto(p, 'Contestar la pregunta'), () => en(p, 'contestar'), () => contiene(p, '#ct-pregunta', 'harina integral'));
  });
  await check('P6 · «Prefiero no contestar» no publica nada y ofrece la siguiente', () => pasos(
    () => clicTexto(p, 'Prefiero no contestar'), () => contiene(p, '#ct-listo-t', 'no tiene que contestar todo'),
    () => clicTexto(p, 'Ver la siguiente pregunta'), () => contiene(p, '#ct-pregunta', 'congelar la masa')));
  await check('P7 · Tampoco pasa un teléfono en la respuesta; sin él, queda contestada', () => pasos(
    () => mandar('contestar', 'Escríbame al +56 9 8765 4321'), () => contiene(p, '#contestar .col-pregunta', 'Por su seguridad'),
    async () => { await p.v(`__t.escribir('#contestar [data-campo]', 'Sí, hasta un mes. Sáquela la noche antes.')`); return true; },
    () => clicTexto(p, 'Mandarla de nuevo'), () => contiene(p, '#ct-listo-t', 'Juana ya puede ver su respuesta'),
    () => clicTexto(p, 'inicio'), () => en(p, 'inicio'),
    async () => (await p.hasta(`document.querySelector('#inicio-preguntas').hidden`)) ? true : 'el aviso sigue en Mi inicio'));
  await check('P8 · La respuesta queda en la guía para cualquiera, y la que no se contestó no aparece', async () => {
    const r = await cerrarSesion();
    if (r !== true) return r;
    await abrirGuia();
    return pasos(() => en(p, 'guia-joven'), () => contiene(p, '#preg-respondidas', 'Juana preguntó: ¿Se puede congelar la masa?'),
      () => contiene(p, '#preg-respondidas', 'Rosa Muñoz: Sí, hasta un mes.'),
      async () => (await p.v(`__t.txt('#preg-respondidas').includes('harina integral')`)) ? 'publicó la que no se contestó' : true);
  });
});

// WhatsApp: sin número (como hoy) y con número (se cambia la constante al servir app.js)
grupo('WhatsApp sin número', async (p) => {
  await portada(p);
  await check('22a · Sin número: la portada no promete WhatsApp todavía', async () => {
    const t = await p.v(`({ h1: __t.txt('.lp-h1'), panel: __t.txt('.lp-panel-wa'), cierre: __t.txt('.lp-cierre'), preg: document.querySelector('#preguntas').textContent })`);
    if (!t.h1.includes('Enseñe lo que sabe, solo hablando.')) return falla('el título «Enseñe lo que sabe, solo hablando.»', `«${t.h1}»`);
    for (const [k, v] of [['panel', t.panel], ['cierre', t.cierre], ['preguntas', t.preg]]) if (!/muy pronto por WhatsApp/i.test(v)) return falla(`«muy pronto por WhatsApp» en ${k}`, `«${v.replace(/\s+/g, ' ').slice(0, 120)}»`);
  });
});

grupo('WhatsApp con número', async (p) => {
  await portada(p);
  await check('22b · Con número: la portada lo muestra con su enlace', async () => {
    const t = await p.v(`({ h1: __t.txt('.lp-h1'), enlaces: [...document.querySelectorAll('#bienvenida a[href^="https://wa.me/"]')].map(a => a.closest('.lp-panel-wa, .lp-cierre, #preguntas')?.className || a.closest('section')?.id || '') })`);
    if (!t.h1.includes('Enseñe con un audio por WhatsApp.')) return falla('el título «Enseñe con un audio por WhatsApp.»', `«${t.h1}»`);
    const panel = t.enlaces.some(c => /lp-panel-wa/.test(c)), cierre = t.enlaces.some(c => /lp-cierre/.test(c));
    return panel && cierre ? true : falla('enlaces wa.me en el panel y el cierre', `enlaces en: ${t.enlaces.join(', ') || 'ninguna parte'}`);
  });
}, { alResponder: (js) => js.replace(/const WHATSAPP_NUMERO = null;/, "const WHATSAPP_NUMERO = '56912345678';") });

grupo('Recorrido', async (p) => {
  const SELECTORES = {
    bienvenida: ['.lp-h1', '#bienvenida .lp-botones', '#bienvenida [data-accion="registro"]'],
    entrar: ['#entrar .cuenta-lista', '#wsp-abrir', '#wsp-dice'],
    inicio: ['#inicio-saludo', '#inicio .grande[data-ir="ensenar"]', '#c-atajo-gracias'],
    publicada: ['#publicada .logro-texto', '#e4-tarjeta'],
    ensenar: ['#ensenar .grabadora-cabeza', '#e1-mic', '#ensenar .grabadora', '#transcripcion', '#btn-terminar'],
    ordenando: ['#e2-tareas'],
    'guia-creada': ['#guia-creada .e3-cabecera', '#e3-mats', '#e3-pasos', '#e3-pasos li', '#guia-creada .barra-acciones .btn-p'],
    jovenes: ['#j-buscar', '#buscador', '#lista-jovenes .gcard'],
    'guia-joven': ['#j2-autor', '#j2-pasos li:nth-child(1) .steprow', '#j2-pasos li:nth-child(3) .steprow'],
    'gracias-joven': ['#j3-rapidos', '#j3-rapidos .chip', '#j3-enviar'],
    'mis-guias': ['#mis-guias .pill-oro', '#mg-celular', '#mg-celular .notificacion']
  };
  await p.ir('/?recorrido=1', { listo: false });
  await check('43 · Cada paso del recorrido muestra su pantalla real, con la cuenta que corresponde, y la franja no se mueve', async () => {
    await p.hasta(`typeof PASOS_RECORRIDO !== 'undefined'`);
    const pasosRec = await p.v(`PASOS_RECORRIDO.map(x => ({ id: x.id, quien: x.quien }))`);
    const problemas = [];
    let lugar = null;
    for (let i = 0; i < pasosRec.length; i++) {
      const { id, quien } = pasosRec[i];
      if (!await p.hasta(`__t.P() === ${J(id)} && __t.txt('#rec-cuenta').includes(${J(`Paso ${i + 1} de`)})`, 4000)) problemas.push(`paso ${i + 1}: se esperaba «${id}», quedó en «${await p.P()}»`);
      await sleep(1500);
      const faltan = await p.v(`${J(SELECTORES[id] || [])}.filter(s => !__t.ve(document.querySelector(s)))`);
      if (faltan.length) problemas.push(`paso ${i + 1} (${id}) no se ve: ${faltan.join(', ')}`);
      // Rosa antes de crear la cuenta no tiene sesión; después, la de Rosa; Tomás, la suya
      const nombre = await p.v(`usuario ? usuario.nombre : null`);
      const esperado = { nadie: null, rosa: 'Rosa', tomas: 'Tomás' }[quien];
      if (esperado === null ? nombre !== null : !String(nombre || '').startsWith(esperado)) problemas.push(`paso ${i + 1} (${id}): cuenta «${nombre}», se esperaba «${esperado}»`);
      const r = await p.v(`(() => { const r = document.querySelector('.recorrido').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.bottom)].join(','); })()`);
      // La franja va en el mismo lugar en todas las pantallas de la app (la portada no tiene menú lateral)
      if (id !== 'bienvenida' && id !== 'entrar') { if (lugar && r !== lugar) problemas.push(`paso ${i + 1}: la franja se movió (${lugar} → ${r})`); lugar = r; }
      await p.v(`__t.clic('#rec-siguiente')`);
    }
    return problemas.length ? problemas.join(' · ') : true;
  });
  await check('44 · Fin del recorrido: «Ver de nuevo» vuelve al paso 1 y el registro parte sin sesión', () => pasos(
    () => contiene(p, '#rec-cuenta', 'Fin del recorrido'),
    () => clic(p, '#rec-otra'), () => contiene(p, '#rec-cuenta', 'Paso 1 de 12'), () => en(p, 'bienvenida'),
    () => clic(p, '#rec-siguiente'), () => en(p, 'entrar'), () => contiene(p, '#wsp-q', 'Crear su cuenta'),
    async () => (await p.v(`!usuario`)) ? true : 'quedó una sesión abierta antes de crear la cuenta'));
  await check('44b · «Salir» del recorrido deja la portada limpia', async () => {
    await p.v(`__t.clic('#rec-salir')`);
    await sleep(500);
    await p.esperarCarga(false);
    return pasos(async () => (await p.v('location.search')) === '' ? true : falla('una dirección sin «?…»', await p.v('location.search')), () => en(p, 'bienvenida'));
  });
  await check('45 · El botón final del recorrido explica cómo se empieza', async () => {
    await p.ir('/?recorrido=1', { listo: false });
    await p.hasta(`!!document.querySelector('#rec-siguiente')`);
    const total = await p.v(`PASOS_RECORRIDO.length`);
    for (let i = 0; i < total; i++) { await p.v(`__t.clic('#rec-siguiente')`); await sleep(250); }
    if (!await p.hasta(`!!document.querySelector('#rec-probar')`, 3000)) return 'no llegó al final';
    await p.v(`__t.clic('#rec-probar')`);
    await sleep(500);
    await p.esperarCarga(false);
    return pasos(() => dialogoAbierto(p), () => contiene(p, '#antes-t', 'Así se empieza'));
  });
});

const { base, cerrar } = await servirPagina();
const salida = await correr(GRUPOS, { base });
cerrar();
process.exit(salida);
