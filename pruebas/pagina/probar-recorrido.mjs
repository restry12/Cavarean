// El recorrido completo, como lo hacen dos personas de verdad: la página en Chrome, el backend y Postgres reales.
// Solo son de mentira la IA (backend/test/ia-falsa.js) y WhatsApp: el mensaje llega al webhook firmado como lo manda Zavu.
//   PRUEBA_DATABASE_URL=postgres://postgres@localhost:5432/saberes_prueba npm run probar-recorrido
// La base tiene que ser local. Cada corrida crea sus propias cuentas: se puede repetir sin borrar nada.
import { spawn, spawnSync } from 'node:child_process';
import { createHmac, randomInt, randomUUID } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { J, Pagina, check, clic, clicTexto, contiene, correr, en, falla, pasos, puertoLibre, servirPagina, sleep } from './chrome.mjs';

const BD = process.env.PRUEBA_DATABASE_URL || '';
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(BD)) {
  console.error('Falta PRUEBA_DATABASE_URL, y tiene que ser una base local (…@localhost:5432/…).');
  process.exit(1);
}
const BACKEND = join(dirname(fileURLToPath(import.meta.url)), '../../backend');
const SECRETO = 'whsec_prueba_recorrido', ADMIN_CLAVE = 'clave-de-prueba-del-panel-local-123';
const letras = Array.from({ length: 6 }, () => 'abcdefghijklmnopqrstuvwxyz'[randomInt(26)]).join('');
const mayus = (t) => t[0].toUpperCase() + t.slice(1);
const ROSA = { nombre: `Rosa ${mayus(letras)}`, tel: `+569${randomInt(1e7, 1e8)}` };
// Nombre distinto en cada corrida: la palabra clave se compara con la de todos los que se llaman igual
const TOMAS = { nombre: `${mayus(letras)} Soto`, clave: `volantin${letras}` };

const IP = `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;

/* ---------- Backend, IA de mentira y WhatsApp ---------- */
const hijos = new Set();
process.once('exit', () => hijos.forEach(h => h.kill()));
let salida = '';
function lanzar(archivo, args, env = {}) {
  const h = spawn(process.execPath, [join(BACKEND, archivo), ...args], {
    cwd: mkdtempSync(join(tmpdir(), 'saberes-recorrido-')),   // sin ningún .env con llaves de verdad
    env: { PATH: process.env.PATH, ...env }, stdio: ['ignore', 'pipe', 'pipe']
  });
  h.stdout.on('data', d => { salida += d; });
  h.stderr.on('data', d => { salida += d; });
  hijos.add(h);
  return h;
}
async function responde(url) {
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(url)).ok) return; } catch { /* aún no */ }
    await sleep(100);
  }
  throw new Error(`no arrancó ${url}\n${salida.slice(-1500)}`);
}
const [puertoIA, puertoAPI] = [await puertoLibre(), await puertoLibre()];
const API = `http://localhost:${puertoAPI}`;
// Como en producción hoy: plan Gratis (sin ACCESO_LIBRE ni PAGO_TARJETA)
const prenderBackend = async () => {
  const h = lanzar('src/servidor.js', [], {
    DATABASE_URL: BD, PGSSL: 'disable', PORT: String(puertoAPI), NODE_ENV: 'test', URL_BACKEND: API, URL_PUBLICA: 'https://saberes.prueba',
    OPENROUTER_API_KEY: 'prueba', OPENROUTER_URL: `http://localhost:${puertoIA}/v1`, ZAVU_WEBHOOK_SECRET: SECRETO, WHATSAPP_NUMERO: '+56 9 2222 3333', ADMIN_CLAVE
  });
  await responde(`${API}/salud`);
  return h;
};
const apagar = (h) => new Promise(r => { h.once('exit', r); hijos.delete(h); h.kill(); });

// La persona toca Enviar en su WhatsApp. Devuelve lo que SABERES le contesta (sale en la consola: no hay llave de Zavu)
async function whatsapp(tel, text) {
  const desde = salida.length, cuerpo = J({ type: 'message.inbound', data: { channel: 'whatsapp', from: tel, messageType: 'text', text, messageId: randomUUID() } });
  const t = Math.floor(Date.now() / 1000), firma = createHmac('sha256', SECRETO).update(`${t}.${cuerpo}`).digest('hex');
  const r = await fetch(`${API}/webhooks/zavu`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Zavu-Signature': `t=${t},v2=${firma}` }, body: cuerpo });
  if (r.status !== 200) throw new Error(`el webhook respondió ${r.status}`);
  return loQueDijo(`[zavu → ${tel}] `, desde);
}
// Sin llave de Zavu, el backend escribe en la consola lo que mandaría
async function loQueDijo(marca, desde = 0, ms = 5000) {
  for (const fin = Date.now() + ms; Date.now() < fin; await sleep(100)) {
    const k = salida.indexOf(marca, desde);
    if (k >= 0) return salida.slice(k + marca.length).split('\n[')[0];
  }
  return '';
}

/* ---------- Lo que hace una persona ---------- */
const irPor = (p, id) => clic(p, `.nav-app [data-ir="${id}"]`);
const tieneHref = `document.querySelector('#wsp-abrir').getAttribute('href')`;
// Con el mouse de verdad: Chrome lo exige para que suene un audio, y un botón tapado o apagado no responde
async function tocar(p, sel) {
  if (!await p.hasta(`__t.ve(document.querySelector(${J(sel)}))`)) return `no se ve «${sel}»`;
  await p.v(`document.querySelector(${J(sel)}).scrollIntoView({ block: 'center', behavior: 'instant' })`);
  // Quieto: las ventanas entran con una animación
  let x, y;
  for (let antes = '', i = 0; i < 40; i++, await sleep(80)) {
    [x, y] = await p.v(`(() => { const r = document.querySelector(${J(sel)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
    if (antes === `${x},${y}`) break;
    antes = `${x},${y}`;
  }
  for (const type of ['mousePressed', 'mouseReleased']) await p.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  return true;
}
// Cuenta nueva: antes de seguir pide aceptar las condiciones. Se marca la casilla y se toca «Seguir», como una persona
async function aceptarCondiciones(p) {
  if (!await p.hasta(`document.querySelector('#dlg-condiciones').open && !!document.querySelector('#dlg-condiciones-form').onsubmit`, 6000)) return 'no pidió aceptar las condiciones';
  for (const sel of ['#dlg-condiciones-acepto', '#dlg-condiciones-si']) { const r = await tocar(p, sel); if (r !== true) return r; }
  return (await p.hasta(`!document.querySelector('#dlg-condiciones').open`, 6000)) ? true : `no se cerró al aceptar las condiciones: «${await p.v(`__t.txt('#dlg-condiciones-error') + ' · marcada=' + document.querySelector('#dlg-condiciones-acepto').checked`)}»`;
}
async function entrarPorWhatsapp(p, tel) {
  if (!await p.hasta(`__t.P() === 'entrar' && !!${tieneHref}`, 6000)) return `el botón verde no quedó listo (${await p.P()}: «${await p.v(`__t.txt('#wsp-dice')`)}»)`;
  await clic(p, '#wsp-abrir');
  const texto = new URL(await p.v(tieneHref)).searchParams.get('text');
  const contesta = await whatsapp(tel, texto);
  return /^✅/.test(contesta) ? true : falla('que WhatsApp conteste ✅', `«${contesta.slice(0, 120)}»`);
}
async function llenarWsp(p, campo, valor) {
  if (!await p.hasta(`__t.ve(document.querySelector('#wsp-form')) && document.querySelector('#wsp-form').dataset.campo === ${J(campo)} && !!document.querySelector('#wsp-form').onsubmit`, 8000)) {
    return `no preguntó «${campo}» (está en ${await p.P()}: «${await p.v(`__t.txt('#wsp-dice')`)}»)`;
  }
  await p.v(`__t.escribir('#wsp-campo', ${J(valor)}); __t.enviar('#wsp-form')`);
  return true;
}
async function responderRegistro(p, n, valor) {
  const r = await contiene(p, '#reg-num', `Pregunta ${n} de 5`, 6000);
  if (r !== true) return r;
  await p.hasta(`!!document.querySelector('#registro [data-escribir]').onsubmit`);
  await p.v(`__t.escribir('#registro [data-campo]', ${J(valor)}); __t.enviar('#registro [data-escribir]')`);
  return true;
}
async function ensenar(p, relato) {
  return pasos(() => irPor(p, 'ensenar'),
    async () => (await p.hasta(`__t.P() === 'ensenar' && !!document.querySelector('#btn-terminar').onclick`, 6000)) ? true : `no abrió Enseñar (${await p.P()})`,
    async () => { await p.v(`__t.escribir('#transcripcion', ${J(relato)})`); return (await p.hasta(`!document.querySelector('#btn-terminar').disabled`)) ? true : '«Terminé» sigue apagado'; },
    () => clic(p, '#btn-terminar'), () => en(p, 'guia-creada', 20000));
}
const abrirGuia = (p, titulo) => pasos(
  async () => { await p.v(`void abrir('jovenes')`); return (await p.hasta(`!!document.querySelector('#lista-jovenes .gcard')`, 6000)) ? true : 'no cargó la lista de guías'; },
  async () => { await p.v(`__t.escribir('#buscador', ${J(titulo)})`); return (await p.hasta(`[...document.querySelectorAll('#lista-jovenes .gcard')].some(c => c.innerText.includes(${J(titulo)}))`)) ? true : `«${titulo}» no está en Explorar`; },
  async () => { await p.v(`__t.clic([...document.querySelectorAll('#lista-jovenes .gcard')].find(c => c.innerText.includes(${J(titulo)})))`); return en(p, 'guia-joven'); });

const GUIA = `Mote de ${letras}`, DELICADA = `Enchufe de ${letras}`;
const RELATO = `${GUIA} con huesillo. Se remojan los huesillos en agua fría toda la noche. Después se cuecen a fuego bajo con azúcar y canela. Al final se sirve bien helado con el mote cocido.`;
const RELATO_DELICADO = `${DELICADA} quemado. Para cambiar el enchufe primero se corta la electricidad de la casa. Después se sacan los tornillos con cuidado. Al final se conectan los cables al enchufe nuevo.`;
const GRACIAS = 'Me quedó rico y lo hice para mi familia.';

/* ---------- El recorrido ---------- */
let base, backend;
const grupos = [{ nombre: 'Recorrido', opciones: { banderas: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }, fn: async (rosa) => {
  // Cada corrida sale de su propia IP: el backend cuenta las entradas por hora de cada una
  const conIP = async (p) => { await p.send('Network.enable'); await p.send('Network.setExtraHTTPHeaders', { headers: { 'X-Forwarded-For': IP } }); return p; };
  await conIP(rosa);
  const abrir = async (quien) => conIP(await Pagina.abrir(quien, { base }));
  // Cada paso necesita el anterior: si uno falla, se corta ahí y se dice cuál fue
  const paso = async (nombre, ...lista) => {
    let r;
    await check(nombre, async () => (r = await pasos(...lista)));
    if (r !== true) throw new Error(`cortado en «${nombre}»`);
  };
  await rosa.ir('/', { listo: false });
  await paso('1 · Rosa crea su cuenta mandando un WhatsApp',
    () => clic(rosa, '.lp-botones [data-accion="registro"]'), () => clicTexto(rosa, 'Crear mi cuenta'), () => en(rosa, 'entrar'),
    () => entrarPorWhatsapp(rosa, ROSA.tel),
    () => llenarWsp(rosa, 'nombre', ROSA.nombre), () => llenarWsp(rosa, 'comuna', 'Maipú'), () => llenarWsp(rosa, 'ensenar', 'Cocinar'),
    () => en(rosa, 'inicio', 8000), () => aceptarCondiciones(rosa), () => contiene(rosa, '#inicio-saludo', 'Rosa'));
  await paso('2 · Al recargar sigue adentro', async () => { await rosa.recargar(); return true; },
    () => en(rosa, 'inicio', 6000), () => contiene(rosa, '#inicio-saludo', 'Rosa'));
  await paso('3 · Rosa cuenta una guía, da su permiso y la publica', () => ensenar(rosa, RELATO),
    () => clicTexto(rosa, 'Publicar mi guía', 8000), () => clicTexto(rosa, 'Solo mi nombre'), () => en(rosa, 'publicada', 8000),
    () => contiene(rosa, '#e4-titulo', 'ya está disponible'));

  const tomas = await abrir('Tomás');
  try {
    await tomas.ir('/', { listo: false });
    await paso('4 · Tomás, sin cuenta, ve la guía de Rosa en Explorar, pero no sus pasos', () => abrirGuia(tomas, GUIA),
      () => contiene(tomas, '.j2-bloqueada', 'es para personas con cuenta'), async () => { await tomas.v('window.__vista = pantallaActual.args.guia; 1'); return true; });
    await paso('5 · Tomás crea su cuenta sin WhatsApp',
      () => clic(tomas, '.j2-bloqueada [data-accion="registro"]'), () => clicTexto(tomas, 'Crear mi cuenta'),
      () => clicTexto(tomas, 'Crear mi cuenta sin WhatsApp', 6000), () => en(tomas, 'registro'),
      () => responderRegistro(tomas, 1, TOMAS.nombre), () => responderRegistro(tomas, 2, 'Ñuñoa'), () => responderRegistro(tomas, 3, 'Andar en bicicleta'),
      () => responderRegistro(tomas, 4, 'no tengo'), () => responderRegistro(tomas, 5, TOMAS.clave),
      () => en(tomas, 'perfil', 6000), () => clicTexto(tomas, 'Todo correcto'), async () => (await tomas.hasta(`__t.P() === 'transicion'`, 8000)) ? true : `no creó la cuenta: «${await tomas.v(`ultimoTexto`)}»`,
      () => clicTexto(tomas, 'Ir a mi inicio'), () => en(tomas, 'inicio', 6000), () => aceptarCondiciones(tomas));
    await paso('5b · La guía que vio sin cuenta ahora se abre con sus pasos', async () => { await tomas.v(`void abrir('guia-joven', { guia: __vista })`); return en(tomas, 'guia-joven'); },
      async () => (await tomas.hasta(`document.querySelectorAll('#j2-pasos .steprow').length >= 3`, 6000)) ? true : `se abrió vacía: «${await tomas.v(`__t.txt('#j2-cuerpo').slice(0, 120)`)}»`);
    await paso('6 · Tomás aprende la guía completa y recibe su certificado', () => abrirGuia(tomas, GUIA),
      async () => (await tomas.hasta(`document.querySelectorAll('#j2-pasos .steprow').length >= 3`, 6000)) ? true : 'la guía se abrió sin sus pasos',
      async () => { await tomas.v(`document.querySelectorAll('#j2-pasos .steprow').forEach(b => __t.clic(b))`); return (await tomas.hasta(`!document.querySelector('#j2-gracias').disabled`)) ? true : 'el botón final sigue apagado'; },
      () => clic(tomas, '#j2-gracias'), () => en(tomas, 'gracias-joven'),
      async () => { await tomas.v(`__t.escribir('#j3-msg', ${J(GRACIAS)})`); return clic(tomas, '#j3-enviar'); },
      async () => (await tomas.hasta(`__t.ve(document.querySelector('#j3-enviado'))`, 8000)) ? true : 'no confirmó las gracias',
      async () => { await tomas.v(`void abrir('certificados')`); return contiene(tomas, '#lista-certificados', GUIA, 6000); });
    await paso('7 · Sale el aviso para Rosa: quién aprendió, qué guía y qué le dijo', async () => {
      const m = await loQueDijo('[aviso] simulado: ');
      return [ROSA.nombre.split(' ')[0], TOMAS.nombre, GUIA, GRACIAS].every(x => m.includes(x)) ? true : falla('el aviso con Tomás, la guía y sus gracias', `«${m.slice(0, 200)}»`);
    });
    await paso('7b · En Inicio, la casa de los dos avisa que hay algo nuevo',
      async () => { await tomas.v(`void abrir('inicio')`); return contiene(tomas, '#c-hogar', 'Hay algo nuevo en su casa', 6000); }, () => contiene(tomas, '#c-hogar-nuevo', '1'),
      async () => { await rosa.v(`void abrir('inicio')`); return contiene(rosa, '#c-hogar', 'Hay algo nuevo en su casa', 6000); }, () => contiene(rosa, '#c-hogar-nuevo', '1'));
    await paso('8 · Rosa ve quién aprendió y sus gracias', async () => { await rosa.recargar(); return irPor(rosa, 'mis-cursos'); },
      () => en(rosa, 'mis-cursos'), () => clic(rosa, '#mc-t-enseno'), () => en(rosa, 'mis-guias'),
      () => contiene(rosa, '#contador-texto', '1 persona aprendió', 6000), () => contiene(rosa, '#mg-muro', GRACIAS));
    // El servidor demora 3 s en decir cuántas le quedan: el botón igual tiene que responder al primer toque
    await rosa.v(`(() => { const f = window.fetch; window.fetch = async (u, o) => { if (String(u).includes('/api/cuenta')) await new Promise(r => setTimeout(r, 3000)); return f(u, o); }; })()`);
    await paso('9 · Rosa graba una historia con su voz y la publica', () => irPor(rosa, 'historias'), () => en(rosa, 'historias'),
      () => clic(rosa, '#hist-contar'), () => en(rosa, 'contar-historia'), () => tocar(rosa, '#h2-grabar'), 
      async () => (await rosa.hasta(`document.querySelector('#h2-tiempo').textContent >= '0:06'`, 20000)) ? true : `el reloj no avanza: ${await rosa.v(`__t.txt('#h2-tiempo') + ' ' + __t.txt('#h2-estado') + ' ' + __t.txt('#h2-aviso')`)}`,
      () => clic(rosa, '#h2-terminar'),
      async () => (await rosa.hasta(`__t.ve(document.querySelector('#h2-publicar'))`, 25000)) ? true : `no llegó a la revisión: «${await rosa.v(`__t.txt('#h2-aviso')`)}»`,
      async () => { await rosa.v(`__t.escribir('#h2-titulo', ${J('El brasero ' + letras)})`); return clic(rosa, '#h2-publicar'); },
      async () => (await rosa.hasta(`__t.ve(document.querySelector('#h2-parte-fin'))`, 8000)) ? true : `no la publicó: «${await rosa.v(`__t.txt('#h2-aviso2')`)}»`);
    await paso('10 · Tomás encuentra la historia, el audio suena y le da «Me gusta»', () => irPor(tomas, 'historias'), () => en(tomas, 'historias'),
      async () => { await tomas.v(`__t.escribir('#hist-buscador', ${J(letras)})`); return contiene(tomas, '#hist-lista', `El brasero ${letras}`); },
      () => clic(tomas, '#hist-lista .hist-card'), () => tocar(tomas, '#dlg-historia .hist-play'),
      () => contiene(tomas, '#dlg-historia .hist-play-txt', 'Pausar', 5000), () => clic(tomas, '#dlg-historia .hist-corazon'),
      () => contiene(tomas, '#dlg-historia .hist-corazon-txt', 'Le gustó'));
  } finally { await tomas.cerrar(); }

  await paso('11 · Una guía de electricidad no se publica sola: queda en revisión', () => ensenar(rosa, RELATO_DELICADO),
    () => clicTexto(rosa, 'Publicar mi guía', 8000), () => en(rosa, 'publicada', 8000), () => contiene(rosa, '#e4-titulo', 'en revisión'));
  const equipo = await abrir('Equipo');
  try {
    await equipo.send('Page.navigate', { url: `${base}/admin.html` });
    await paso('12 · El equipo la aprueba en el panel', async () => (await equipo.hasta(`document.readyState === 'complete' && !!document.querySelector('#clave') && !!window.__t`, 6000)) ? true : 'no abrió el panel',
      async () => { await equipo.v(`__t.escribir('#clave', ${J(ADMIN_CLAVE)}); __t.enviar('#form-entrar')`); return (await equipo.hasta(`[...document.querySelectorAll('#items button, #items li')].some(x => x.innerText.includes(${J(DELICADA)}))`, 6000)) ? true : `la guía no está en Pendiente: «${await equipo.v(`document.body.innerText.replace(/\\s+/g, ' ').slice(0, 200)`)}»`; },
      async () => { await equipo.v(`__t.clic([...document.querySelectorAll('#items button')].find(x => x.innerText.includes(${J(DELICADA)})))`); return contiene(equipo, '#detalle', DELICADA); },
      () => clic(equipo, '#detalle .acciones .btn-p'),
      async () => (await equipo.hasta(`![...document.querySelectorAll('#items li')].some(x => x.innerText.includes(${J(DELICADA)}))`, 6000)) ? true : 'sigue en Pendiente');
  } finally { await equipo.cerrar(); }
  await paso('13 · Aprobada, ya se ve en Explorar', async () => { await rosa.recargar(); return true; }, () => abrirGuia(rosa, DELICADA));

  await paso('14 · Si el servidor se cae, la página lo dice y al volver sigue sola', async () => { await apagar(backend); await rosa.v(`void abrir('historias')`); return true; },
    async () => (await rosa.hasta(`/conexión|servidor|internet|despertando/i.test(document.body.innerText)`, 8000)) ? true : 'no avisó',
    async () => { backend = await prenderBackend(); return true; },
    async () => (await rosa.hasta(`document.querySelectorAll('#hist-lista .hist-card, #hist-mias .hist-card').length > 0`, 25000)) ? true : `no se recuperó: «${await rosa.v(`__t.txt('#hist-lista')`)}»`);
  await paso('15 · Rosa cierra su sesión y vuelve a entrar con el mismo WhatsApp', () => clic(rosa, '#btn-perfil'), () => clic(rosa, '[data-perfil="salir"]'),
    () => clicTexto(rosa, 'Sí, cerrar sesión'), () => en(rosa, 'bienvenida', 6000), () => clic(rosa, '.nav-landing [data-accion="entrar"]'),
    () => entrarPorWhatsapp(rosa, ROSA.tel), () => en(rosa, 'inicio', 10000), () => contiene(rosa, '#inicio-saludo', 'Rosa'));
} }];

const migrar = spawnSync(process.execPath, [join(BACKEND, 'scripts/migrar.js'), '--semilla'], { cwd: tmpdir(), env: { PATH: process.env.PATH, DATABASE_URL: BD, PGSSL: 'disable' }, encoding: 'utf8' });
if (migrar.status) { console.error(migrar.stdout + migrar.stderr); process.exit(1); }
lanzar('test/ia-falsa.js', [String(puertoIA)]);
backend = await prenderBackend();
const pagina = await servirPagina({ SABERES_API: API, SABERES_PROXY_KEY: '' });
base = pagina.base;
const codigo = await correr(grupos, { base });
if (codigo) console.log(`\n--- Lo último que dijo el backend ---\n${salida.slice(-2500)}`);
pagina.cerrar();
process.exit(codigo);
