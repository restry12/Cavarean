// Prueba las preguntas de compañía (public/compania.js) en un Chrome sin ventana.
//
//   npm run probar-compania
//   SOLO=permiso npm run probar-compania         solo los grupos con ese nombre
//   FOTOS=/una/carpeta npm run probar-compania   además guarda una foto de cada pantalla
//
// La página real (con la CSP de vercel.json) contra una API de mentira local; y el modo simulado (?mock=1).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { J, check, clic, clicTexto, contiene, correr, en, falla, pasos, sleep } from './chrome.mjs';

// Un archivo de public/, y nada de afuera (ni con «%2e%2e/»)
function dentroDePublica(ruta) {
  const raiz = resolve(PUBLICA), archivo = resolve(raiz, '.' + (ruta === '/' ? '/index.html' : decodeURIComponent(ruta)));
  if (!archivo.startsWith(raiz + sep)) throw new Error('fuera de public/');
  return archivo;
}
process.setMaxListeners(0);
const FOTOS = process.env.FOTOS;
if (FOTOS) mkdirSync(FOTOS, { recursive: true });
async function foto(p, nombre) {
  if (!FOTOS) return true;
  await sleep(250);
  const { result: { cssContentSize: t } } = await p.send('Page.getLayoutMetrics');
  const r = await p.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: t.width, height: t.height, scale: 1 } });
  writeFileSync(join(FOTOS, nombre + '.png'), Buffer.from(r.result.data, 'base64'));
  return true;
}

/* ---------- La página y una API de mentira ---------- */
const PUBLICA = fileURLToPath(new URL('../../public/', import.meta.url));
const CABECERAS = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8')).headers.find(h => h.source === '/(.*)').headers
  .filter(h => h.key !== 'Strict-Transport-Security');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
let puerto = 3312;
const servidores = [];

// estado: lo que contesta GET /api/bienestar · responder: { 'POST /api/…': (dar, cuerpo, req) => … } para cambiar una respuesta
// cambiar: { '/app.js': (texto) => texto }
async function levantar({ estado = {}, responder = {}, cambiar = {} } = {}) {
  const pedidos = [];
  const actual = { participa: false, mostrar: null, conAcompana: false, ...estado };
  const servidor = createServer(async (req, res) => {
    const ruta = req.url.split('?')[0];
    const dar = (codigo, datos) => { res.writeHead(codigo, { 'Content-Type': 'application/json' }); res.end(J(datos)); };
    if (ruta.startsWith('/api/')) {
      let texto = '';
      for await (const parte of req) texto += parte;
      const cuerpo = texto ? JSON.parse(texto) : null, cual = `${req.method} ${ruta}`;
      if (ruta.startsWith('/api/bienestar')) pedidos.push({ cual, cuerpo, url: req.url, token: req.headers.authorization });
      if (responder[cual]) return responder[cual](dar, cuerpo, req);
      if (cual === 'GET /api/bienestar') return dar(200, actual);
      if (cual === 'POST /api/bienestar-permiso') { actual.participa = cuerpo.respuesta === 'si'; actual.mostrar = actual.participa ? 'preguntas' : null; return dar(200, { ok: true, participa: actual.participa }); }
      if (cual === 'POST /api/bienestar') { actual.mostrar = null; return dar(200, cuerpo.saltar ? { ok: true } : { ok: true, apoyoPrimero: cuerpo.faltaCompania + cuerpo.dejadoDeLado + cuerpo.lejos >= 6 }); }
      if (['/api/guias', '/api/gracias', '/api/historias'].includes(ruta)) return dar(200, []);
      if (ruta === '/api/cuenta') return dar(200, { id: 'u-ana', nombre: 'Ana Pérez' });
      if (ruta === '/api/entrar') return dar(200, { id: 'u-ana', nombre: 'Ana Pérez', token: 't-ana', estadoAcceso: 'activo', condiciones: '2026-12' });
      if (ruta === '/api/salir') return dar(200, { ok: true });
      return dar(404, { error: 'Ruta no encontrada.' });
    }
    try {
      let archivo = readFileSync(dentroDePublica(ruta));
      if (cambiar[ruta]) archivo = cambiar[ruta](archivo.toString());
      CABECERAS.forEach(({ key, value }) => res.setHeader(key, value));
      res.writeHead(200, { 'Content-Type': TIPOS[extname(ruta) || '.html'] || 'application/octet-stream' });
      res.end(archivo);
    } catch { res.writeHead(404).end(); }
  });
  // El primer puerto libre desde el 3312
  for (;;) {
    const libre = await new Promise(ok => { servidor.once('error', () => ok(false)).listen(puerto++, '127.0.0.1', () => ok(true)); });
    if (libre) break;
  }
  servidores.push(servidor);
  return { base: `http://localhost:${servidor.address().port}`, pedidos, enviados: () => pedidos.filter(x => x.cual.startsWith('POST')) };
}

/* ---------- Pasos de una persona ---------- */
const CAJA = '#inicio :is(.compania, .compania-paso)';
async function comoAna(p, { sesion = {}, ruta = '/', letra = 0, pantalla = 'inicio' } = {}) {
  await p.send('Page.navigate', { url: p.base + '/privacidad.html' });   // mismo origen, sin la app
  await p.hasta(`location.pathname === '/privacidad.html' && document.readyState === 'complete'`);
  await p.v(`localStorage.clear(); sessionStorage.clear(); sessionStorage.setItem('saberes-intro', '1'); localStorage.setItem('saberes-letra', '${letra}');
    localStorage.setItem('saberes-sesion', JSON.stringify(${J({ id: 'u-ana', nombre: 'Ana Pérez', token: 't-ana', condiciones: '2026-12', ...sesion })})); true`);
  await p.ir(ruta, { listo: false });
  if (!await p.hasta(`__t.P() === 'inicio' && !!document.querySelector('#c-escribir').onsubmit`, 6000)) throw new Error('no abrió Mi inicio');
  if (pantalla !== 'inicio') { await p.v(`void abrir(${J(pantalla)})`); await p.hasta(`__t.P() === ${J(pantalla)}`); }
}
const hayTarjeta = async (p, texto, ms = 3000) => (await p.hasta(`__t.ve(document.querySelector('#inicio .compania')) && __t.txt('#inicio .compania').includes(${J(texto)})`, ms)) ? true
  : falla(`la tarjeta «${texto}»`, `«${await p.v(`__t.txt(${J(CAJA)})`)}»`);
const sinTarjeta = async (p, ms = 1200) => { await sleep(ms); return (await p.v(`!!document.querySelector(${J(CAJA)})`)) ? `apareció «${await p.v(`__t.txt(${J(CAJA)})`)}»` : true; };
const hayPregunta = async (p, n, texto) => {
  if (!await p.hasta(`__t.txt('#compania-n') === ${J(n)} && __t.txt('#compania-t').includes(${J(texto)})`)) return falla(`${n}: ${texto}`, await p.v(`__t.txt(${J(CAJA)})`));
  await sleep(450);   // un toque muy seguido no cuenta
  return true;
};
const titulo = async (p, texto) => { const r = await contiene(p, '#compania-t', texto); await sleep(450); return r; };
const es = (nombre, real, esperado) => (J(real) === J(esperado) ? true : falla(`${nombre} ${J(esperado)}`, J(real)));
const foco = async (p, sel) => (await p.v(`document.activeElement.matches(${J(sel)})`)) ? true : falla(`el foco en ${sel}`, await p.v(`document.activeElement.outerHTML.slice(0, 80)`));
const inicioCompleto = async (p) => (await p.v(`['.inicio-cabeza', '.inicio-grandes', '.atajos', '.barra-voz'].every(s => __t.ve(document.querySelector('#inicio ' + s))) && !document.querySelector('.compania-paso')`)) ? true : 'Inicio no volvió entero';
const callada = async (p) => es('lo leído en voz alta', await p.v('window.__dicho || []'), []);
const espiarVoz = (p) => p.v(`window.__dicho = []; window.__decir = decir; decir = (t) => { __dicho.push(t); return new Promise(() => {}); }; true`);
// Nada de lo respondido queda en el navegador
const sinRastro = async (p) => {
  const todo = await p.v(`JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), location.href, history.state, document.cookie])`);
  return /faltaCompania|dejadoDeLado|lejos|acompana|bienestar|menudo|apoyoPrimero/.test(todo) ? `quedó guardado: ${todo}` : true;
};
// Todo cabe, se toca y se lee
// soloLoPropio: en Configuración, con A++ a 360 px, «Tamaño de la letra» ya se salía 13 px antes de esta opción
const cabe = async (p, soloLoPropio = false) => {
  const m = await p.v(`(() => {
    const malos = [], ancho = document.documentElement.clientWidth;
    if (!${soloLoPropio} && document.documentElement.scrollWidth > ancho) malos.push('la página se desborda: ' + document.documentElement.scrollWidth);
    for (const e of document.querySelectorAll(':is(.compania, .compania-paso, .aj-compania) :is(h1, h2, p, button, a, label, span)')) {
      if (!__t.ve(e)) continue;
      const r = e.getBoundingClientRect(), t = e.innerText.trim().slice(0, 30);
      if (r.left < 0 || r.right > ancho + 1 || e.scrollWidth > e.clientWidth + 2 && e.clientWidth) malos.push('se sale: ' + t);
      if (e.matches('button, a') && r.height < 48) malos.push('menos de 48 px: ' + t);
      if (t && parseFloat(getComputedStyle(e).fontSize) < 18) malos.push('letra bajo 18 px: ' + t);
    }
    if (document.querySelectorAll('.compania-paso .btn-p').length > 1) malos.push('más de un botón principal');
    return malos;
  })()`);
  return m.length ? m.join(' · ') : true;
};

const GRUPOS = [];
const grupo = (nombre, api, fn, opciones = {}) => GRUPOS.push({ nombre, fn: (p) => fn(p, api), opciones: { base: api?.base, ...opciones } });
const FRECUENCIA = '¿Con qué frecuencia siente que ';

/* ---------- El camino entero ---------- */
async function camino(p, api, sufijo, letra) {
  await comoAna(p, { letra });
  await espiarVoz(p);
  await check('El permiso aparece en Inicio con su texto completo, sin quitar el foco ni hablar', () => pasos(
    () => hayTarjeta(p, '¿Nos deja preguntarle cómo se ha sentido de compañía? Son 3 preguntas cortas, una vez al mes. Sus respuestas no las ve nadie con su nombre: solo sirven para saber si SABERES acompaña a las personas. Puede dejarlo cuando quiera, y borramos sus respuestas.'),
    () => foco(p, '#inicio-saludo'), async () => es('scroll', await p.v('scrollY'), 0), () => callada(p), () => cabe(p), () => foto(p, `permiso-${sufijo}`),
    async () => es('envíos', api.enviados().length, 0)));
  await check('«Sí, acepto»: pregunta 1 de 3, sola en la pantalla', () => pasos(
    () => clicTexto(p, 'Sí, acepto'), () => hayPregunta(p, 'Pregunta 1 de 3', FRECUENCIA + 'le falta compañía?'),
    async () => es('envío', api.enviados().map(x => x.cuerpo), [{ respuesta: 'si' }]), () => foco(p, '#compania-t'),
    async () => (await p.v(`__t.ve(document.querySelector('#inicio .atajos')) || [...document.querySelectorAll('.mic')].some(visible)`)) ? 'sigue a la vista lo demás de Inicio' : true,
    () => callada(p), () => cabe(p), () => foto(p, `pregunta-${sufijo}`)));
  await check('«Escuchar» la lee solo al tocarlo, y se calla al avanzar', () => pasos(
    () => clic(p, '.compania-pie [aria-label="Escuchar la pregunta"]'), async () => (await p.hasta(`__dicho.length > 0`)) ? true : 'no leyó nada',
    async () => es('leído', await p.v(`ultimoTexto`), '¿Con qué frecuencia siente que le falta compañía? Casi nunca. A veces. A menudo.'),
    () => foto(p, `escuchar-${sufijo}`),
    () => clicTexto(p, 'A menudo'), () => hayPregunta(p, 'Pregunta 2 de 3', FRECUENCIA + 'lo dejan de lado?'),
    async () => (await p.v(`__t.ve(document.querySelector('#subtitulos'))`)) ? falla('la barra de lectura cerrada', await p.v(`JSON.stringify([ultimoTexto, document.querySelector('#subtitulos').innerText, document.querySelector('#subtitulos').dataset.estado])`)) : true));
  await check('También se calla lo que leía el «Escuchar» de la barra', () => pasos(
    () => clic(p, '[data-escuchar-pagina]'), async () => (await p.hasta(`/^Pregunta 2 de 3/.test(ultimoTexto)`)) ? true : 'no leyó la pantalla',
    () => clicTexto(p, 'A veces'), () => hayPregunta(p, 'Pregunta 3 de 3', 'lejos'), async () => es('barra', await p.v(`[ultimoTexto, __t.ve(document.querySelector('#subtitulos'))]`), ['', false]),
    () => clicTexto(p, 'Pregunta anterior'), () => hayPregunta(p, 'Pregunta 2 de 3', 'lado')));
  await check('Volver una pregunta: muestra lo elegido y se puede cambiar', () => pasos(
    () => clicTexto(p, 'Pregunta anterior'), () => hayPregunta(p, 'Pregunta 1 de 3', 'le falta compañía'),
    async () => es('elegida', await p.v(`[...document.querySelectorAll('.compania-opciones [aria-pressed="true"]')].map(b => b.innerText.trim())`), ['A menudo']), () => foto(p, `volver-${sufijo}`),
    () => clicTexto(p, 'Casi nunca'), () => hayPregunta(p, 'Pregunta 2 de 3', 'lo dejan de lado'), () => clicTexto(p, 'A veces'),
    () => hayPregunta(p, 'Pregunta 3 de 3', FRECUENCIA + 'está lejos de los demás?'), () => clicTexto(p, 'Casi nunca'),
    () => titulo(p, 'Esas eran las preguntas'), () => cabe(p), () => foto(p, `guardar-${sufijo}`),
    async () => es('envíos hasta aquí', api.enviados().length, 1)));
  await check('Al guardar: un solo envío, y el cierre con las historias primero', () => pasos(
    () => clicTexto(p, 'Guardar mis respuestas'), () => titulo(p, 'Gracias por su tiempo'),
    async () => es('envío', api.enviados().slice(1).map(x => x.cuerpo), [{ faltaCompania: 1, dejadoDeLado: 2, lejos: 1 }]),
    async () => es('orden', await p.v(`[...document.querySelectorAll('[data-bloque]')].map(b => b.dataset.bloque)`), ['historias', 'telefonos']),
    async () => es('teléfonos', await p.v(`[...document.querySelectorAll('.compania-paso a')].map(a => [a.getAttribute('href'), a.href, a.innerText.trim()])`),
      [['tel:800400035', 'tel:800400035', 'Llamar al 800 400 035'], ['tel:*4141', 'tel:*4141', 'Llamar al *4141']]),
    () => foco(p, '#compania-t'), () => cabe(p), () => sinRastro(p), () => foto(p, `cierre-${sufijo}`)));
  await check('«Volver a mi inicio» deja Inicio como estaba, y no se insiste', () => pasos(
    () => clicTexto(p, 'Volver a mi inicio'), () => inicioCompleto(p), () => foco(p, '#inicio-saludo'),
    async () => { await p.v(`__t.escribir('#c-in', 'quiero enseñar'); __t.enviar('#c-escribir')`); return true; }, () => en(p, 'ensenar'),
    async () => { await p.v(`void abrir('inicio')`); return true; }, () => en(p, 'inicio'), () => sinTarjeta(p)));
}
grupo('Permiso y camino entero en computador', await levantar({ estado: { mostrar: 'permiso' } }), (p, api) => camino(p, api, 'computador', 0));
grupo('Permiso y camino entero en celular con A++', await levantar({ estado: { mostrar: 'permiso' } }), (p, api) => camino(p, api, 'celular', 2), { ancho: 360, alto: 740 });

/* ---------- Las otras respuestas al permiso ---------- */
grupo('Permiso: «No, gracias» sin poder guardarlo', await levantar({ estado: { mostrar: 'permiso' }, responder: { 'POST /api/bienestar-permiso': (dar) => dar(500, { error: 'No.' }) } }), async (p) => {
  await comoAna(p);
  await check('No promete lo que no quedó guardado', () => pasos(() => hayTarjeta(p, '¿Nos deja'), () => clicTexto(p, 'No, gracias'), () => hayTarjeta(p, 'Está bien. Siga con lo que quiera.'),
    async () => (await p.v(`!/volveremos/.test(__t.txt('#inicio .compania'))`)) ? true : 'lo prometió'));
});
for (const [boton, respuesta] of [['Ahora no', 'ahora-no'], ['No, gracias', 'no']]) {
  grupo(`Permiso: «${boton}»`, await levantar({ estado: { mostrar: 'permiso' } }), async (p, api) => {
    await comoAna(p);
    await check(`Manda «${respuesta}», no pregunta nada y no vuelve a aparecer`, () => pasos(
      () => hayTarjeta(p, '¿Nos deja'), () => clicTexto(p, boton), async () => { await sleep(300); return es('envío', api.enviados().map(x => [x.cual, x.cuerpo]), [['POST /api/bienestar-permiso', { respuesta }]]); },
      () => (respuesta === 'no' ? pasos(() => hayTarjeta(p, 'puede activarlo en Configuración'), () => foto(p, 'permiso-no')) : pasos(() => sinTarjeta(p, 0), () => foco(p, '#inicio-saludo'))),
      () => inicioCompleto(p), async () => { await p.v(`void abrir('aprender')`); await en(p, 'aprender'); await p.v(`void abrir('inicio')`); return true; }, () => en(p, 'inicio'), () => sinTarjeta(p)));
  });
}

/* ---------- La invitación del mes, con la cuarta pregunta ---------- */
async function conCuarta(p, api, sufijo, letra) {
  await comoAna(p, { letra });
  await check('Cuatro preguntas, y con 6 o más los teléfonos van primero', () => pasos(
    () => hayTarjeta(p, 'Son 4 preguntas cortas'), () => cabe(p), () => foto(p, `invitacion-${sufijo}`), () => clicTexto(p, 'Responder las preguntas'),
    () => hayPregunta(p, 'Pregunta 1 de 4', 'le falta compañía'), () => clicTexto(p, 'A menudo'), () => hayPregunta(p, 'Pregunta 2 de 4', 'lo dejan de lado'), () => clicTexto(p, 'A veces'),
    () => hayPregunta(p, 'Pregunta 3 de 4', 'está lejos'), () => clicTexto(p, 'A menudo'), () => hayPregunta(p, 'Pregunta 4 de 4', '¿SABERES le ha ayudado a sentir más compañía?'),
    () => cabe(p), () => foto(p, `cuarta-${sufijo}`), () => clicTexto(p, 'Un poco'), () => titulo(p, 'Esas eran'), async () => es('envíos hasta aquí', api.enviados().length, 0), () => clicTexto(p, 'Guardar mis respuestas'),
    () => titulo(p, 'Gracias por su tiempo'), async () => es('envío', api.enviados().map(x => [x.cual, x.url, x.token, x.cuerpo]), [['POST /api/bienestar', '/api/bienestar', 'Bearer t-ana', { faltaCompania: 3, dejadoDeLado: 2, lejos: 3, acompana: 2 }]]),
    async () => es('orden', await p.v(`[...document.querySelectorAll('[data-bloque]')].map(b => b.dataset.bloque)`), ['telefonos', 'historias']), () => cabe(p), () => sinRastro(p), () => foto(p, `cierre-apoyo-${sufijo}`)));
  await check('El cierre lleva a las Historias y no deja nada pegado', () => pasos(
    () => clicTexto(p, 'Escuchar una historia'), () => en(p, 'historias'), async () => { await p.v(`void abrir('inicio')`); return true; }, () => en(p, 'inicio'), () => inicioCompleto(p), () => sinTarjeta(p, 600)));
}
const conPreguntas = (mas = {}) => levantar({ estado: { participa: true, mostrar: 'preguntas' }, ...mas });
grupo('Cuarta pregunta en computador', await levantar({ estado: { participa: true, mostrar: 'preguntas', conAcompana: true } }), (p, api) => conCuarta(p, api, 'computador', 0));
grupo('Cuarta pregunta en celular con A++', await levantar({ estado: { participa: true, mostrar: 'preguntas', conAcompana: true } }), (p, api) => conCuarta(p, api, 'celular', 2), { ancho: 360, alto: 740 });

/* ---------- Dejarlo a la mitad ---------- */
grupo('Dejarlo a la mitad', await conPreguntas(), async (p, api) => {
  const empezar = () => pasos(() => hayTarjeta(p, 'Son 3 preguntas'), () => clicTexto(p, 'Responder las preguntas'), () => hayPregunta(p, 'Pregunta 1 de 3', 'le falta'), () => clicTexto(p, 'A menudo'), () => hayPregunta(p, 'Pregunta 2 de 3', 'de lado'));
  await comoAna(p);
  await check('Irse por el menú, con Atrás o recargando no manda nada ni deja rastro', () => pasos(
    empezar, async () => { await p.v(`__t.clic('.nav-app [data-ir="aprender"]')`); return true; }, () => en(p, 'aprender'), () => sinRastro(p),
    async () => { await p.v(`history.back()`); return true; }, () => en(p, 'inicio'), () => inicioCompleto(p),
    async () => { await p.v(`void abrir('aprender')`); await en(p, 'aprender'); await p.v(`void abrir('inicio')`); return true; }, () => en(p, 'inicio'),
    empezar, async () => { await p.v(`history.back()`); return true; }, () => en(p, 'aprender'), () => sinRastro(p),
    async () => { await p.v(`void abrir('inicio')`); return true; }, () => en(p, 'inicio'), () => inicioCompleto(p),
    empezar, async () => { await p.recargar().catch(() => {}); return true; }, () => en(p, 'inicio'), () => sinRastro(p),
    async () => es('envíos', api.enviados().length, 0)));
  await check('Un toque doble no responde dos preguntas', () => pasos(
    () => hayTarjeta(p, 'Son 3 preguntas'), () => clicTexto(p, 'Responder las preguntas'), () => hayPregunta(p, 'Pregunta 1 de 3', 'le falta'),
    async () => { await p.v(`__t.clicTexto('A veces'); __t.clicTexto('A veces'); true`); return hayPregunta(p, 'Pregunta 2 de 3', 'de lado'); }));
  await check('«Ahora no» a la mitad: solo avisa que se saltó, sin respuestas', () => pasos(
    () => clicTexto(p, 'Ahora no'), () => inicioCompleto(p), () => foco(p, '#inicio-saludo'), async () => { await sleep(200); return es('envío', api.enviados().map(x => x.cuerpo), [{ saltar: true }]); }));
});

/* ---------- Fallas ---------- */
const FALLAS = [
  ['403', (dar) => dar(403, { error: 'No.' })], ['403 sin pago (no saca a nadie)', (dar) => dar(403, { error: 'No.', sinPago: true })], ['404', (dar) => dar(404, { error: 'No.' })], ['409', (dar) => dar(409, { error: 'No.' })],
  ['401 (no cierra la sesión)', (dar) => dar(401, { error: 'No.' })], ['500', (dar) => dar(500, { error: 'No.' })], ['conexión cortada', (_, __, req) => req.socket.destroy()], ['no es JSON', (dar) => dar(200, 'hola')]
];
const tranquila = async (p) => (await p.v(`__t.P() === 'inicio' && !!usuario && !__t.ve(document.querySelector('#aviso-conexion'))`)) ? true : 'mostró un aviso, cerró la sesión o cambió de pantalla';
for (const [nombre, romper] of FALLAS) {
  const ver = await levantar({ responder: { 'GET /api/bienestar': romper } });
  grupo(`Falla ${nombre}: al revisar`, ver, async (p, api) => {
    await comoAna(p);
    await check('Inicio sigue igual, sin tarjeta ni avisos', () => pasos(() => sinTarjeta(p, 900), () => inicioCompleto(p), () => tranquila(p), () => (api.pedidos.length ? true : 'no lo pidió')));
  });
  grupo(`Falla ${nombre}: al aceptar`, await levantar({ estado: { mostrar: 'permiso' }, responder: { 'POST /api/bienestar-permiso': romper } }), async (p) => {
    await comoAna(p);
    await check('La tarjeta se va en silencio', () => pasos(() => hayTarjeta(p, '¿Nos deja'), () => clicTexto(p, 'Sí, acepto'), () => sinTarjeta(p, 500), () => inicioCompleto(p), () => tranquila(p)));
  });
  grupo(`Falla ${nombre}: al guardar`, await conPreguntas({ responder: { 'POST /api/bienestar': romper } }), async (p) => {
    await comoAna(p);
    await check('Lo dice con calma, y los teléfonos quedan a la vista y primero', () => pasos(
      () => hayTarjeta(p, 'Son 3'), () => clicTexto(p, 'Responder las preguntas'), () => hayPregunta(p, 'Pregunta 1 de 3', 'falta'), () => clicTexto(p, 'Casi nunca'), () => hayPregunta(p, 'Pregunta 2 de 3', 'lado'), () => clicTexto(p, 'Casi nunca'),
      () => hayPregunta(p, 'Pregunta 3 de 3', 'lejos'), () => clicTexto(p, 'Casi nunca'), () => titulo(p, 'Esas eran'), () => clicTexto(p, 'Guardar mis respuestas'), () => titulo(p, 'Gracias por su tiempo'),
      () => contiene(p, '#compania-x', 'Esta vez no pudimos guardar sus respuestas.'), async () => es('orden', await p.v(`[...document.querySelectorAll('[data-bloque]')].map(b => b.dataset.bloque)`), ['telefonos', 'historias']),
      () => tranquila(p), () => sinRastro(p), () => (nombre === '500' ? foto(p, 'cierre-sin-guardar') : true)));
  });
}
grupo('Respuesta que llega tarde', await levantar({ estado: { mostrar: 'permiso' }, responder: { 'GET /api/bienestar': (dar) => setTimeout(() => dar(200, { participa: false, mostrar: 'permiso', conAcompana: false }), 900) } }), async (p) => {
  await comoAna(p);
  await check('No aparece si la persona ya se fue a otra pantalla', () => pasos(async () => { await p.v(`void abrir('aprender')`); return true; }, () => en(p, 'aprender'), async () => { await sleep(1300); return (await p.v(`!!document.querySelector('.compania')`)) ? 'apareció' : true; }));
  await check('Ni mueve Inicio si la persona ya empezó a tocar', () => pasos(async () => { await p.v(`void abrir('inicio')`); await en(p, 'inicio'); await p.v(`document.querySelector('#c-in').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); true`); return true; }, () => sinTarjeta(p, 1400)));
});

/* ---------- A quién no se le pregunta ---------- */
const sinPedir = (api) => es('pedidos', api.pedidos.length, 0);
grupo('Aparato compartido', await levantar({ estado: { mostrar: 'permiso' } }), async (p, api) => {
  await p.ir('/', { listo: false });
  await check('Al entrar marcando «Este aparato lo usan otras personas», ni se pide ni se pregunta, tampoco al recargar', () => pasos(
    async () => { await p.v(`document.querySelector('[data-compartido]').checked = true; iniciarSesion({ id: 'u-ana', nombre: 'Ana Pérez', token: 't-ana', estadoAcceso: 'activo', condiciones: '2026-12' }); void abrir('inicio'); true`); return true; },
    () => en(p, 'inicio'), () => sinTarjeta(p), async () => { await p.recargar().catch(() => {}); return true; }, () => en(p, 'inicio'), () => sinTarjeta(p), () => sinPedir(api)));
  await check('Configuración tampoco la ofrece ahí', () => pasos(async () => { await p.v(`void abrir('ajustes')`); return true; }, () => en(p, 'ajustes'),
    async () => { await sleep(600); return (await p.v(`__t.ve(document.querySelector('#aj-compania'))`)) ? 'la ofrece' : true; }));
  await comoAna(p);
  await check('En un aparato propio, sí', () => hayTarjeta(p, '¿Nos deja'));
});
grupo('Condiciones con la sesión vencida', await levantar({ responder: { 'POST /api/condiciones': (dar) => dar(401, { error: 'Su sesión se cerró. Por favor, entre de nuevo.' }) } }), async (p) => {
  const pedir = async () => {
    await p.v(`usuario.condiciones = null; void abrir('inicio'); true`);
    return (await p.hasta(`document.querySelector('#dlg-condiciones').open && !!document.querySelector('#dlg-condiciones-form').onsubmit`, 3000)) ? true : 'no pidió aceptar las condiciones';
  };
  const seguir = async () => { await p.v(`__t.clic('#dlg-condiciones-acepto'); __t.enviar('#dlg-condiciones-form'); true`); return true; };
  const cerrado = async () => (await p.hasta(`!document.querySelector('#dlg-condiciones').open`, 3000)) ? true : 'el aviso quedó abierto encima de la entrada';
  await comoAna(p);
  await check('Al aceptar, el aviso se cierra y la lleva a entrar de nuevo', () => pasos(pedir, seguir, () => en(p, 'entrar'), cerrado));
  await comoAna(p);
  await check('Igual si la sesión ya se había cerrado con el aviso abierto', () => pasos(pedir,
    async () => { await p.v(`cerrarSesion(); void abrir('entrar'); true`); return true; }, seguir, () => en(p, 'entrar'), cerrado));
});
grupo('Compartido según el servidor', await levantar({ estado: { mostrar: 'permiso', compartido: true } }), async (p) => {
  await comoAna(p);
  await check('Si el servidor dice que la sesión es compartida, no se pregunta', () => sinTarjeta(p));
});
grupo('Sin sesión', await levantar({ estado: { mostrar: 'permiso' } }), async (p, api) => {
  await p.ir('/', { listo: false });
  await check('Ni la portada ni Inicio preguntan', () => pasos(() => en(p, 'bienvenida'), async () => { await p.v(`void window.COMPANIA.tarjeta(generacion); void window.COMPANIA.ajuste(document.querySelector('#aj-compania')); true`); return true; }, () => sinTarjeta(p, 700), () => sinPedir(api)));
});
grupo('Recorrido', await levantar(), async (p) => {
  await p.ir('/?recorrido=1', { listo: false });
  await check('El recorrido completo no muestra ni pide nada', async () => {
    await p.hasta(`typeof PASOS_RECORRIDO !== 'undefined'`);
    await p.v(`window.__pedidas = []; window.__api = MOCK.api; MOCK.api = (m, u, ...r) => { if (/bienestar/.test(u)) __pedidas.push(u); return __api(m, u, ...r); }; window.__vista = false; new MutationObserver(() => { if (document.querySelector('.compania, .compania-paso')) __vista = true; }).observe(document.body, { childList: true, subtree: true }); true`);
    const n = await p.v(`PASOS_RECORRIDO.length`);
    for (let i = 0; i < n; i++) { await sleep(1300); await p.v(`__t.clic('#rec-siguiente')`); }
    if (!await p.v(`__t.txt('#rec-cuenta').includes('Fin del recorrido')`)) return falla('el fin del recorrido', await p.v(`__t.txt('#rec-cuenta')`));
    return es('nada', await p.v(`[__vista, __pedidas]`), [false, []]);
  });
});

/* ---------- Una sola pregunta a la vez en Inicio ---------- */
// PREGUNTAS de mentira, con la forma de preguntas.js: la promesa termina cuando la persona responde la tarjeta
const falsaPreguntas = (muestra, ms) => (t) => `${t}
Object.assign(window.PREGUNTAS, { dicho: () => '', oir: () => false, seguimiento: async (g) => { await new Promise(r => setTimeout(r, ${ms})); if (!${muestra} || g !== generacion) return;
  const c = document.createElement('div'); c.className = 'saber papel'; c.textContent = 'Pregunta de aprendizaje'; document.querySelector('#inicio .inicio-grandes').after(c); window.__otra = c;
  await new Promise(r => { window.__responder = () => { c.remove(); r(); }; }); } });`;
const GANCHO = 'window.COMPANIA?.tarjeta(g, otraTarjeta);';
const juntos = (t) => { if (!t.includes(GANCHO)) throw new Error('cambió el enganche de Inicio'); return t; };
const sueltos = (t) => juntos(t).replace(GANCHO, 'window.COMPANIA?.tarjeta(g);');
for (const [como, app, espera] of [['con su promesa', juntos, 2500], ['sin su promesa', sueltos, 7000]]) {
  grupo(`Con pregunta de aprendizaje, ${como}`, await levantar({ estado: { mostrar: 'permiso' }, cambiar: { '/app.js': app, '/preguntas.js': falsaPreguntas(true, 700) } }), async (p) => {
    await comoAna(p);
    await check('Solo se ve la otra, también después de responderla', () => pasos(async () => (await p.hasta(`!!window.__otra`, 3000)) ? true : 'no salió la otra', () => sinTarjeta(p, 500), async () => { await p.v(`__responder()`); return true; }, () => sinTarjeta(p, espera === 7000 ? 5000 : 800)));
  });
  grupo(`Sin pregunta de aprendizaje, ${como}`, await levantar({ estado: { mostrar: 'permiso' }, cambiar: { '/app.js': app, '/preguntas.js': falsaPreguntas(false, 700) } }), async (p) => {
    await comoAna(p);
    await check('Espera a que la otra termine, y aparece', () => pasos(() => sinTarjeta(p, 100), () => hayTarjeta(p, '¿Nos deja', espera)));
  });
}

/* ---------- Configuración ---------- */
async function configuracion(p, api, sufijo, letra) {
  await comoAna(p, { letra, pantalla: 'ajustes' });
  const enc = () => p.v(`document.querySelector('#compania-aj').checked`);
  await check('Apagada, con el texto completo del permiso y su nombre', () => pasos(
    () => contiene(p, '#aj-compania', 'Preguntarme una vez al mes cómo me siento de compañía Son 3 preguntas cortas, una vez al mes. Sus respuestas no las ve nadie con su nombre: solo sirven para saber si SABERES acompaña a las personas. Puede dejarlo cuando quiera, y borramos sus respuestas.'),
    async () => es('encendida', await enc(), false), () => cabe(p, true), () => foto(p, `ajuste-${sufijo}`)));
  await check('Encenderla es dar el permiso; apagarla lo retira', () => pasos(
    async () => { await p.v(`__t.clic('#compania-aj')`); return true; }, () => contiene(p, '#compania-aj-dice', 'Se lo preguntaremos una vez al mes'), async () => es('encendida', await enc(), true),
    async () => es('envío', api.enviados().map(x => x.cuerpo), [{ respuesta: 'si' }]), async () => { await p.v(`document.querySelector('#aj-compania').scrollIntoView({ block: 'center' })`); return foto(p, `ajuste-encendido-${sufijo}`); },
    async () => { await p.v(`__t.clic('#compania-aj')`); return true; }, () => contiene(p, '#compania-aj-dice', 'borramos sus respuestas'), async () => es('encendida', await enc(), false),
    async () => es('envíos', api.enviados().map(x => x.cuerpo), [{ respuesta: 'si' }, { respuesta: 'no' }]), () => sinRastro(p)));
}
grupo('Configuración en computador', await levantar(), (p, api) => configuracion(p, api, 'computador', 0));
grupo('Configuración en celular con A++', await levantar(), (p, api) => configuracion(p, api, 'celular', 2), { ancho: 360, alto: 740 });
grupo('Configuración: falla al cambiar', await levantar({ estado: { participa: true }, responder: { 'POST /api/bienestar-permiso': (dar) => dar(500, { error: 'No.' }) } }), async (p) => {
  await comoAna(p, { pantalla: 'ajustes' });
  await check('Vuelve a como estaba y lo dice', () => pasos(() => contiene(p, '#aj-compania', 'Preguntarme'), async () => { await p.v(`__t.clic('#compania-aj')`); return true; },
    () => contiene(p, '#compania-aj-dice', 'No pudimos guardar el cambio'), async () => es('encendida', await p.v(`document.querySelector('#compania-aj').checked`), true)));
});
grupo('Configuración: sin respuesta', await levantar({ responder: { 'GET /api/bienestar': (dar) => dar(500, { error: 'No.' }) } }), async (p) => {
  await comoAna(p, { pantalla: 'ajustes' });
  await check('Se ve apagada para tocar, y dice por qué', () => pasos(() => contiene(p, '#compania-aj-dice', 'No pudimos revisar esta opción'), async () => es('desactivada', await p.v(`document.querySelector('#compania-aj').disabled`), true)));
});
grupo('Configuración: backend sin esta parte', await levantar({ responder: { 'GET /api/bienestar': (dar) => dar(404, { error: 'No.' }) } }), async (p) => {
  await comoAna(p, { pantalla: 'ajustes' });
  await check('No se ofrece', async () => { await sleep(700); return (await p.v(`__t.ve(document.querySelector('#aj-compania'))`)) ? 'se ve' : true; });
});

/* ---------- Modo simulado ---------- */
grupo('Modo simulado', await levantar(), async (p) => {
  const certificado = [{ id: 'c-1', codigo: 'SAB-1', guiaId: 'g-videollamada', usuarioId: 'u-rosa', propietarioClave: 'usuario:u-rosa', aprendiz: 'Rosa Muñoz', cursoTitulo: 'Videollamada', autor: 'Tomás', emitidoEn: new Date().toISOString() }];
  const rosa = async (certificados) => {
    await p.ir('/?mock=1');
    await p.v(`localStorage.clear(); localStorage.setItem('saberes-sesion', JSON.stringify(Object.assign(MOCK.usuarioDemo(), { token: 'simulado-u-rosa' }))); localStorage.setItem('saberes-mock-certificados', ${J(J(certificados))}); true`);
    await p.send('Page.navigate', { url: 'about:blank' });
    await p.ir('/?mock=1');
    return en(p, 'inicio');
  };
  const API = (m, u, b) => p.v(`MOCK.api(${J(m)}, ${J(u)}, ${J(b || null)}, usuario)`);
  await check('Sin ninguna guía terminada no se invita', () => pasos(() => rosa([]), () => sinTarjeta(p, 900)));
  await check('Con una terminada: permiso, preguntas y cierre; no guarda las respuestas', () => pasos(
    () => rosa(certificado), () => hayTarjeta(p, '¿Nos deja'), () => clicTexto(p, 'Sí, acepto'), () => hayPregunta(p, 'Pregunta 1 de 3', 'falta'), () => clicTexto(p, 'A veces'), () => hayPregunta(p, 'Pregunta 2 de 3', 'lado'), () => clicTexto(p, 'A veces'),
    () => hayPregunta(p, 'Pregunta 3 de 3', 'lejos'), () => clicTexto(p, 'A veces'), () => titulo(p, 'Esas eran'), () => clicTexto(p, 'Guardar mis respuestas'), () => titulo(p, 'Gracias por su tiempo'), () => contiene(p, '[data-bloque]', 'Para hablar con alguien'),
    async () => { const t = await p.v(`localStorage.getItem('saberes-mock-bienestar')`); return /falta|lado|lejos|acompana|puntaje/i.test(t) ? `guardó ${t}` : true; }));
  await check('Responde con las mismas formas que el contrato', () => pasos(
    async () => es('GET', await API('GET', '/api/bienestar'), { participa: true, conAcompana: true, mostrar: null }),
    async () => es('repetir', Object.keys(await API('POST', '/api/bienestar', { faltaCompania: 1, dejadoDeLado: 1, lejos: 1 })), ['error']),
    async () => es('retirar', await API('POST', '/api/bienestar-permiso', { respuesta: 'no' }), { ok: true, participa: false }),
    async () => es('GET', await API('GET', '/api/bienestar'), { participa: false, conAcompana: false, mostrar: null }),
    async () => es('sin permiso', Object.keys(await API('POST', '/api/bienestar', { faltaCompania: 1, dejadoDeLado: 1, lejos: 1 })), ['error'])));
});

const salida = await correr(GRUPOS, { base: 'http://localhost:3312' });
servidores.forEach(s => { s.closeAllConnections(); s.close(); });
process.exit(salida);
