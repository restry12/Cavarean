// Prueba cada botón y enlace de SABERES como lo haría una persona, en un Chrome sin ventana.
// Sin dependencias: habla con Chrome por el protocolo de depuración (CDP) por WebSocket.
//
//   npm run probar-flujo
//   BASE=http://localhost:4317 CHROME="/ruta/a/chrome" SOLO=portada npm run probar-flujo
//
// Cada grupo abre un Chrome nuevo con un perfil vacío (sin sesión ni datos guardados),
// con «reducir movimiento» activado y en modo simulado (?mock=1). Sale con código 1 si algo falla.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = (process.env.BASE || 'http://localhost:4317').replace(/\/$/, '');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SOLO = (process.env.SOLO || '').toLowerCase();
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const J = JSON.stringify;

/* ---------- Ayudas que se inyectan en la página antes de que cargue ---------- */
const AYUDAS = `(() => {
  const t = window.__t = {
    viol: null,
    P: () => document.querySelector('.pantalla:not([hidden])')?.id || null,
    B: () => document.body.dataset.barra,
    ve: (e) => !!e && e.isConnected && !e.closest('[hidden]') && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden',
    q: (sel) => { const todos = [...document.querySelectorAll(sel)]; return todos.find(t.ve) || todos[0] || null; },
    clic: (sel) => { const e = typeof sel === 'string' ? t.q(sel) : sel; if (!e) return false; e.click(); return true; },
    escribir: (sel, v) => { const e = t.q(sel); if (!e) return false; e.focus(); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); return true; },
    enviar: (sel) => { const f = t.q(sel); const b = f && f.querySelector('button[type="submit"]'); if (!b) return false; b.click(); return true; },
    txt: (sel) => (t.q(sel)?.innerText || '').replace(/\\s+/g, ' ').trim(),
    botones: () => [...document.querySelectorAll('button, a')].filter(t.ve),
    conTexto: (texto) => t.botones().find(b => b.innerText.replace(/\\s+/g, ' ').trim().includes(texto)) || null,
    clicTexto: (texto) => t.clic(t.conTexto(texto)),
    hayTexto: (texto) => !!t.conTexto(texto),
    salida: () => {
      if (t.ve(document.querySelector('#fila-volver'))) return 'Volver';
      for (const s of ['.nav-app', '.nav-joven', '.nav-landing']) {
        const n = document.querySelector(s);
        if (t.ve(n) && [...n.querySelectorAll('button, a')].some(t.ve)) return s;
      }
      const sec = document.querySelector('.pantalla:not([hidden])');
      if (sec && [...sec.querySelectorAll('[data-controles] button')].some(t.ve)) return 'botones';
      return null;
    },
    // Voz falsa: al tocar el micrófono, «se escucha» la siguiente frase de la cola
    voz: (frases) => {
      window.__voz = frases.slice();
      escuchar = (o = {}) => esperarToqueMic().then(() => {
        const f = window.__voz.shift();
        if (!f) return new Promise(() => {});
        if (o.onParcial) o.onParcial(f);
        return f;
      });
    },
    // Hace fallar una ruta del modo simulado (una vez)
    fallar: (ruta) => {
      const api = window.MOCK.api;
      window.MOCK.api = (m, url, ...r) => {
        if (m + ' ' + url === ruta) { window.MOCK.api = api; return Promise.resolve({ error: 'Falla de prueba.' }); }
        return api(m, url, ...r);
      };
    }
  };
  setInterval(() => {
    if (t.viol || !document.querySelector('.pantalla')) return;
    const vis = [...document.querySelectorAll('.pantalla:not([hidden])')].map(s => s.id);
    if (vis.length !== 1) t.viol = vis.length + ' pantallas visibles (' + vis.join(', ') + ') en ' + location.href;
  }, 100);
})();`;

/* ---------- Chrome por CDP ---------- */
let puerto = 9400 + (process.pid % 300);
const excepciones = [];
const violaciones = [];

class Pagina {
  static async abrir(grupo, { ancho = 1280, alto = 900, alResponder = null } = {}) {
    const port = puerto++;
    const perfil = mkdtempSync(join(tmpdir(), 'probar-flujo-'));
    const proc = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--mute-audio', '--no-first-run',
      '--no-default-browser-check', '--disable-extensions', `--remote-debugging-port=${port}`, `--user-data-dir=${perfil}`,
      `--window-size=${ancho},${alto}`, 'about:blank'], { stdio: 'ignore' });
    let target;
    for (let i = 0; i < 100 && !target; i++) {
      try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch { /* aún no */ }
      if (!target) await sleep(100);
    }
    if (!target) throw new Error('Chrome no arrancó: ' + CHROME);
    const p = new Pagina(grupo, proc, perfil, new WebSocket(target.webSocketDebuggerUrl));
    await new Promise(r => p.ws.addEventListener('open', r));
    await p.send('Emulation.setDeviceMetricsOverride', { width: ancho, height: alto, deviceScaleFactor: 1, mobile: ancho < 700 });
    await p.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await p.send('Page.enable');
    await p.send('Runtime.enable');
    await p.send('Page.addScriptToEvaluateOnNewDocument', { source: AYUDAS });
    if (alResponder) {
      p.alResponder = alResponder;
      await p.send('Fetch.enable', { patterns: [{ urlPattern: '*app.js*', requestStage: 'Response' }] });
    }
    return p;
  }

  constructor(grupo, proc, perfil, ws) {
    Object.assign(this, { grupo, proc, perfil, ws, id: 0, pend: new Map() });
    ws.addEventListener('message', (e) => {
      const m = JSON.parse(e.data);
      if (this.pend.has(m.id)) { this.pend.get(m.id)(m); this.pend.delete(m.id); return; }
      if (m.method === 'Runtime.exceptionThrown') {
        const d = m.params.exceptionDetails;
        excepciones.push(`[${this.grupo}] ${(d.exception?.description || d.text).split('\n')[0]}`);
      }
      if (m.method === 'Fetch.requestPaused') this.responder(m.params);
    });
  }

  send(method, params = {}) {
    return new Promise(r => { const i = ++this.id; this.pend.set(i, r); this.ws.send(J({ id: i, method, params })); });
  }

  async responder({ requestId }) {
    const cuerpo = await this.send('Fetch.getResponseBody', { requestId });
    const texto = cuerpo.result.base64Encoded ? Buffer.from(cuerpo.result.body, 'base64').toString() : cuerpo.result.body;
    await this.send('Fetch.fulfillRequest', { requestId, responseCode: 200,
      responseHeaders: [{ name: 'Content-Type', value: 'application/javascript; charset=utf-8' }],
      body: Buffer.from(this.alResponder(texto)).toString('base64') });
  }

  async v(expr) {
    // Un flujo que espera a la persona nunca resuelve: a los 10 s se corta en vez de colgar todo
    const r = await Promise.race([this.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }),
      sleep(10000).then(() => { throw new Error('la página no respondió en 10 s: ' + expr.slice(0, 60)); })]);
    if (r.result?.exceptionDetails) throw new Error('en la página: ' + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text).split('\n')[0]);
    return r.result?.result?.value;
  }

  // Espera hasta que la expresión sea verdadera (o se acabe el tiempo). Devuelve si se cumplió.
  async hasta(expr, ms = 4000) {
    const fin = Date.now() + ms;
    while (true) {
      try { if (await this.v(expr)) return true; } catch { /* la página está cambiando */ }
      if (Date.now() > fin) return false;
      await sleep(60);
    }
  }

  async anotarViolacion() {
    try { const v = await this.v('window.__t && __t.viol'); if (v) violaciones.push(`[${this.grupo}] ${v}`); } catch { /* sin página */ }
  }

  async ir(ruta, { listo = true } = {}) {
    await this.anotarViolacion();
    await this.send('Page.navigate', { url: BASE + ruta });
    await this.esperarCarga(listo);
  }

  async recargar() {
    await this.anotarViolacion();
    await this.send('Page.reload');
    await this.esperarCarga(true);
  }

  async esperarCarga(listo) {
    await sleep(150);
    await this.hasta(`document.readyState === 'complete' && typeof abrir === 'function' && !!window.__t`, 8000);
    if (listo) await this.v(`window.MOCK && MOCK.sinDemora(); true`);
    await sleep(150);
  }

  async tecla(key, code = key, vk = 27) {
    await this.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk });
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk });
  }

  async cerrar() {
    await this.anotarViolacion();
    try { this.ws.close(); } catch { /* ya cerrado */ }
    this.proc.kill();
    await sleep(100);
    try { rmSync(this.perfil, { recursive: true, force: true }); } catch { /* Chrome aún lo usa */ }
  }

  P() { return this.v('__t.P()'); }
}

/* ---------- Resultados ---------- */
const resultados = [];
let grupoActual = '';

async function check(nombre, fn) {
  let r;
  try { r = await fn(); } catch (e) { r = 'el script no pudo seguir: ' + (e.message || e); }
  const ok = r === true || r === undefined;
  resultados.push({ grupo: grupoActual, nombre, ok, detalle: ok ? '' : String(r) });
  console.log(`  ${ok ? 'PASA ' : 'FALLA'}  ${nombre}${ok ? '' : '\n           ' + r}`);
}

const falla = (esperado, paso) => `se esperaba ${esperado}; pasó ${paso}`;

// ¿Llegó a la pantalla? Si no, dice dónde quedó
async function en(p, id, ms = 4000) {
  if (await p.hasta(`__t.P() === ${J(id)}`, ms)) return true;
  return falla(`la pantalla «${id}»`, `quedó en «${await p.P()}»`);
}

// Corre varios pasos; el primero que falla corta y se informa
async function pasos(...lista) {
  for (const paso of lista) {
    const r = await paso();
    if (r !== true && r !== undefined) return r;
  }
  return true;
}

async function clic(p, sel) {
  if (!await p.v(`__t.clic(${J(sel)})`)) return `no encontré «${sel}»`;
  return true;
}

async function clicTexto(p, texto, ms = 4000) {
  if (!await p.hasta(`__t.hayTexto(${J(texto)})`, ms)) {
    const hay = await p.v(`__t.botones().filter(b => b.closest('.pantalla:not([hidden]), dialog[open]')).map(b => b.innerText.replace(/\\s+/g, ' ').trim()).filter(Boolean).slice(0, 8).join(' | ')`);
    return `no apareció el botón «${texto}» (botones a la vista: ${hay || 'ninguno'})`;
  }
  await p.v(`__t.clicTexto(${J(texto)})`);
  return true;
}

async function siVe(p, sel, esperado = true) {
  const ve = await p.v(`__t.ve(document.querySelector(${J(sel)}))`);
  return ve === esperado ? true : falla(`«${sel}» ${esperado ? 'visible' : 'oculto'}`, ve ? 'se ve' : 'no se ve');
}

async function barra(p, esperada) {
  const b = await p.v('__t.B()');
  return b === esperada ? true : falla(`la barra «${esperada}»`, `barra «${b}»`);
}

async function contiene(p, sel, texto, ms = 3000) {
  if (await p.hasta(`__t.txt(${J(sel)}).includes(${J(texto)})`, ms)) return true;
  return falla(`que «${sel}» diga «${texto}»`, `dice «${(await p.v(`__t.txt(${J(sel)})`)).slice(0, 140)}»`);
}

async function dialogoAbierto(p, abierto = true) {
  if (await p.hasta(`document.querySelector('#antes').open === ${abierto}`, 2000)) return true;
  return falla(`el aviso ${abierto ? 'abierto' : 'cerrado'}`, abierto ? 'no se abrió' : 'sigue abierto');
}

async function portada(p) {
  // Al recargar, la app vuelve a la pantalla donde estaba (history.state) y retoma una entrada pendiente
  // (sessionStorage), a propósito: se borran las dos para que cada check parta de la portada limpia
  await p.v(`(() => { try { sessionStorage.removeItem('saberes-entrada'); history.replaceState(null, ''); } catch (e) {} return true; })()`).catch(() => {});
  await p.ir('/?mock=1');
  await p.hasta(`__t.P() === 'bienvenida' && !!document.querySelector('#destacadas .gcard')`, 5000);
}

// Entrar sin WhatsApp (respaldo): nombre y palabra clave
async function escribirEntrar(p, nombre, clave) {
  if (!await p.hasta(`__t.P() === 'entrar-clave' && !!document.querySelector('#entrar-clave [data-escribir]').onsubmit`)) throw new Error('no abrió Entrar sin WhatsApp');
  await p.v(`__t.escribir('#campo-zona-0', ${J(nombre)}); __t.enviar('#entrar-clave [data-escribir]')`);
  if (!await p.hasta(`/clave\\?/.test(__t.txt('#entrar-dice')) && !!document.querySelector('#entrar-clave [data-escribir]').onsubmit`)) throw new Error('no pidió la palabra clave');
  await p.v(`__t.escribir('#campo-zona-0', ${J(clave)}); __t.enviar('#entrar-clave [data-escribir]')`);
}

// Entrar con WhatsApp: escribe en el paso que se pide (número, código o nombre) y toca el botón
async function pasoWsp(p, paso, texto) {
  // Entrar tiene 2 pasos (número y código); crear la cuenta, 5 (más nombre, comuna y qué enseña)
  if (!await p.hasta(`__t.P() === 'entrar' && __t.txt('#wsp-num').startsWith(${J(`Paso ${paso} de `)}) && !!document.querySelector('#wsp-form').onsubmit`, 3000)) {
    throw new Error(`no llegó al paso ${paso} de Entrar con WhatsApp (dice «${await p.v(`__t.txt('#wsp-num')`)}» en ${await p.P()})`);
  }
  await p.v(`__t.escribir('#wsp-campo', ${J(texto)}); __t.enviar('#wsp-form')`);
}

// Entrar con WhatsApp abre en el paso del mensaje. «Pídame un código» aparece recién después de tocar
// el botón verde (por si WhatsApp no se abrió); en el modo simulado el botón no abre WhatsApp
async function elegirCodigo(p) {
  if (!await p.hasta(`__t.P() === 'entrar' && !!document.querySelector('#wsp-abrir').getAttribute('href')`, 4000)) throw new Error('no llegó al paso del mensaje');
  await clic(p, '#wsp-abrir');
  const r = await clicTexto(p, 'Pídame un código');
  if (r !== true) throw new Error(r);
}

// La Rosa de demo tiene el WhatsApp 9 1111 1111; en el modo simulado el código es 123456
async function entrarConWhatsapp(p, numero = '9 1111 1111', nombre = '') {
  await elegirCodigo(p);
  await pasoWsp(p, 1, numero);
  await pasoWsp(p, 2, '123456');
  if (nombre) await pasoWsp(p, 3, nombre);
}

async function entrarComoRosa(p) {
  await p.v(`void abrir('entrar')`);
  await entrarConWhatsapp(p);
  if (!await p.hasta(`__t.P() === 'inicio' && __t.txt('#inicio-saludo').includes('Rosa')`, 4000)) throw new Error('no llegó a Mi inicio como Rosa');
}

// El aviso «Así se empieza» (prueba gratis y precio) lo abre cualquier botón de crear cuenta de la portada
async function abrirAviso(p) {
  if (await p.P() !== 'bienvenida') await portada(p);
  await p.v(`__t.clic('.barra-empezar')`);
  return dialogoAbierto(p);
}

// Crear la cuenta sin WhatsApp: Crear su cuenta → «Crear mi cuenta sin WhatsApp» → las preguntas por voz
async function abrirRegistro(p) {
  await p.v(`void abrir('entrar', { crear: true })`);
  if (!await p.hasta(`__t.P() === 'entrar' && __t.hayTexto('Crear mi cuenta sin WhatsApp')`, 4000)) throw new Error('no abrió Crear su cuenta');
  await p.v(`__t.clicTexto('Crear mi cuenta sin WhatsApp')`);
}

// Cerrar sesión: menú de la persona → «Cerrar sesión» → confirmar «Sí, cerrar sesión»
async function salir(p) {
  await p.v(`__t.clic('#btn-perfil'); __t.clic('[data-perfil="salir"]')`);
  if (await p.hasta(`document.querySelector('#antes').open`, 2000)) await p.v(`__t.clic('#antes-si')`);
}

async function irAInicio(p) {
  await p.v(`__t.clic('.nav-app [data-ir="inicio"]') || void abrir('inicio')`);
  if (!await p.hasta(`__t.P() === 'inicio' && !!document.querySelector('#c-escribir').onsubmit`, 4000)) throw new Error('no volvió a Mi inicio');
}

/* =========================================================
   Grupos de checks
   ========================================================= */
const GRUPOS = [];
const grupo = (nombre, fn, opciones) => GRUPOS.push({ nombre, fn, opciones });

grupo('Estáticos', async (p) => {
  await portada(p);
  await check('1 · Cada enlace «#…» lleva a algo que existe', async () => {
    const malos = await p.v(`[...document.querySelectorAll('a[href^="#"]')].map(a => a.getAttribute('href')).filter(h => h.length > 1 && !document.getElementById(h.slice(1)))`);
    return malos.length ? falla('que todos existan', 'no existen: ' + malos.join(', ')) : true;
  });
  await check('2 · Cada [data-ir] apunta a una pantalla (o a una que la app redirige, como «mi-historia» → Mi espacio)', async () => {
    const malos = await p.v(`[...new Set([...document.querySelectorAll('[data-ir]')].map(b => b.dataset.ir))].filter(id => !document.querySelector('section.pantalla#' + CSS.escape(id)) && !(typeof PANTALLAS !== 'undefined' && PANTALLAS[id]))`);
    return malos.length ? falla('pantallas existentes', 'no existen: ' + malos.join(', ')) : true;
  });
  await check('3 · Cada [data-ir-a] apunta a algo que existe', async () => {
    const malos = await p.v(`[...document.querySelectorAll('[data-ir-a]')].map(b => b.dataset.irA).filter(id => !document.getElementById(id))`);
    return malos.length ? falla('destinos existentes', 'no existen: ' + malos.join(', ')) : true;
  });
  await check('26 · El aviso de conexión existe en la página', async () =>
    (await p.v(`!!document.getElementById('aviso-conexion')`)) ? true : falla('#aviso-conexion en el HTML', 'no está'));

  const PUBLICAS = ['bienvenida', 'entrar', 'entrar-clave', 'registro', 'jovenes', 'guia-joven', 'gracias-joven', 'certificados', 'experiencia', 'historias'];
  const TODAS = ['bienvenida', 'entrar', 'registro', 'perfil', 'transicion', 'inicio', 'aprender', 'guia', 'logro', 'ensenar', 'ordenando',
    'guia-creada', 'publicada', 'mi-historia', 'leccion', 'mis-guias', 'mis-cursos', 'certificados', 'jovenes', 'guia-joven', 'gracias-joven', 'experiencia',
    'historias', 'contar-historia'];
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

grupo('Portada sin sesión', async (p) => {
  await portada(p);
  await check('7 · «Quiero empezar» abre «Así se empieza» y «Crear mi cuenta» lleva a Crear su cuenta', () => pasos(
    () => clic(p, '#bienvenida .lp-botones [data-accion="registro"]'),
    () => dialogoAbierto(p), () => contiene(p, '#antes-t', 'Así se empieza'),
    () => clic(p, '#antes-si'), () => dialogoAbierto(p, false),
    () => en(p, 'entrar'), () => contiene(p, '#wsp-q', 'Crear su cuenta')));
  await portada(p);
  await check('8 · «Ahora no», Esc y tocar fuera cierran «Así se empieza» sin salir de la portada', () => pasos(
    () => abrirAviso(p), () => clic(p, '#antes-otro'), () => dialogoAbierto(p, false), () => en(p, 'bienvenida'),
    () => abrirAviso(p), async () => { await p.tecla('Escape'); return dialogoAbierto(p, false); },
    () => abrirAviso(p), () => clic(p, '#antes'), () => dialogoAbierto(p, false), () => en(p, 'bienvenida')));
  await check('9 · «Ya tengo cuenta: iniciar sesión» del aviso lleva a Iniciar sesión', () => pasos(
    () => abrirAviso(p), () => clic(p, '#antes-no'), () => dialogoAbierto(p, false), () => en(p, 'entrar'),
    () => contiene(p, '#wsp-q', 'Iniciar sesión')));
  await portada(p);
  await check('10 · Cada botón de crear cuenta abre «Así se empieza»', async () => {
    for (const sel of ['.lp-frase [data-accion="registro"]', '#lp-prueba [data-accion="registro"]', '.lp-cierre [data-accion="registro"]', '.barra-empezar']) {
      const r = await pasos(() => clic(p, sel), () => dialogoAbierto(p), () => contiene(p, '#antes-t', 'Así se empieza'),
        () => clic(p, '#antes-otro'), () => dialogoAbierto(p, false), () => en(p, 'bienvenida'));
      if (r !== true) return `${sel}: ${r}`;
    }
  });
  await check('23a · Los botones de crear cuenta dicen «Quiero empezar» (el del plan de prueba, «Probar gratis»)', async () => {
    const malos = await p.v(`[...document.querySelectorAll('#bienvenida [data-accion="registro"]')].filter(b => !b.closest('#lp-prueba')).map(b => (b.querySelector('.solo-sin-sesion') || b).textContent.replace(/\\s+/g, ' ').trim()).filter(t => t !== 'Quiero empezar')`);
    const prueba = await p.v(`(() => { const b = document.querySelector('#lp-prueba [data-accion="registro"]'); return b && (b.querySelector('.solo-sin-sesion') || b).textContent.trim(); })()`);
    if (prueba !== 'Probar gratis') malos.push('plan de prueba: ' + prueba);
    const barraTxt = await p.v(`document.querySelector('.barra-empezar .hide-m')?.innerText.trim()`);
    if (barraTxt !== 'Quiero empezar') malos.push('barra: ' + barraTxt);
    return malos.length ? falla('«Quiero empezar»', 'dicen: ' + malos.join(' | ')) : true;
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
    // Al volver a la portada la app la sube arriba: se espera a que termine para no cortar el desplazamiento suave
    await p.hasta(`__t.P() === 'bienvenida'`);
    await sleep(800);
    for (const ancla of ['como', 'guias']) {
      await p.v(`scrollTo(0, 0)`);
      await sleep(200);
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
    return pasos(() => en(p, 'bienvenida'), async () => (await p.v(`location.href.startsWith(${J(BASE)})`)) ? true : falla('seguir en SABERES', 'salió del sitio'));
  });
  await portada(p);
  await check('13 · «Entrar» (barra y pie) abre Entrar de un toque, sin aviso', async () => {
    for (const sel of ['.nav-landing [data-accion="entrar"]', '#btn-tengo-cuenta']) {
      const r = await pasos(() => clic(p, sel), () => en(p, 'entrar', 1500),
        async () => (await p.v(`document.querySelector('#antes').open`)) ? 'quedó abierto un aviso' : true);
      if (r !== true) { await p.v(`document.querySelector('#antes').open && document.querySelector('#antes').close()`); return `${sel}: ${r}`; }
      await p.v(`__t.clic('#btn-marca')`);
      await p.hasta(`__t.P() === 'bienvenida'`);
    }
  });
  await check('23d · El pie dice «Iniciar sesión», igual que la barra', async () => {
    const t = await p.v(`document.querySelector('#btn-tengo-cuenta').innerText.trim()`);
    return t === 'Iniciar sesión' ? true : falla('«Iniciar sesión»', `«${t}»`);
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
  await check('36a · «Quiero enseñar» (barra de Explorar) sin sesión abre «Así se empieza»', () => pasos(
    () => clic(p, '.lp-botones [data-ir="jovenes"]'), () => en(p, 'jovenes'),
    () => clic(p, '#btn-soy-mayor'), () => dialogoAbierto(p), () => contiene(p, '#antes-t', 'Así se empieza'),
    () => clic(p, '#antes-otro'), () => dialogoAbierto(p, false)));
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
      () => contiene(p, '#rec-cuenta', 'Paso 1 de 10'));
  });
});

grupo('Entrar', async (p) => {
  await portada(p);
  await check('M1 · «Entrar con WhatsApp»: el botón abre WhatsApp con el mensaje listo; al llegar, Mi inicio', async () => {
    await p.v(`void abrir('entrar')`);
    if (!await p.hasta(`!!document.querySelector('#wsp-abrir').getAttribute('href')`, 4000)) return 'el botón no recibió el enlace a WhatsApp';
    const href = await p.v(`document.querySelector('#wsp-abrir').href`);
    if (!/^https:\/\/wa\.me\/\d+\?text=Hola%20SABERES%2C%20quiero%20entrar%20\(c%C3%B3digo%20\d{6}\)$/.test(href)) return falla('un enlace wa.me con el mensaje y el código', href);
    return pasos(() => contiene(p, '#wsp-num', 'Paso 1 de 2'), () => siVe(p, '#wsp-form', false),
      () => clic(p, '#wsp-abrir'), () => contiene(p, '#wsp-dice', 'Toque Enviar en WhatsApp y vuelva aquí'),
      () => clicTexto(p, 'Simular que envié el mensaje'), () => en(p, 'inicio', 6000), () => contiene(p, '#inicio-saludo', 'Rosa'));
  });
  await portada(p);
  await salir(p);
  await p.hasta(`__t.P() === 'bienvenida'`);
  await check('M2 · «Pídame un código» lleva al número (paso 1 de 2)', async () => {
    await p.v(`void abrir('entrar')`);
    await elegirCodigo(p);
    return pasos(() => contiene(p, '#wsp-num', 'Paso 1 de 2'), () => contiene(p, '#wsp-etiqueta', 'Su número de WhatsApp'), () => siVe(p, '#wsp-abrir', false));
  });
  await check('M3 · «Entrar con mi nombre y palabra clave» desde el paso del mensaje abre esa forma', async () => {
    await p.v(`void abrir('entrar')`);
    if (!await p.hasta(`!!document.querySelector('#wsp-abrir').getAttribute('href')`, 4000)) return 'no llegó al paso del mensaje';
    return pasos(() => clicTexto(p, 'Entrar con mi nombre y palabra clave'), () => en(p, 'entrar-clave'), () => contiene(p, '#entrar-q', 'Su nombre'));
  });
  await check('W1 · Número nuevo → código → nombre, comuna y qué enseña → Mi inicio', async () => {
    await p.v(`void abrir('entrar')`);
    await elegirCodigo(p);
    await pasoWsp(p, 1, '9 8765 4321');
    const r = await pasos(() => contiene(p, '#wsp-dice', '+56 9 8765 4321'), () => contiene(p, '#wsp-nota', '123456'),
      async () => (await p.v(`document.querySelector('#wsp-campo').getAttribute('autocomplete')`)) === 'one-time-code' ? true : 'el campo del código no es one-time-code');
    if (r !== true) return r;
    await pasoWsp(p, 2, '123456');
    await pasoWsp(p, 3, 'Juana Prueba');
    await pasoWsp(p, 4, 'La Florida');
    await pasoWsp(p, 5, 'Hacer pan amasado');
    return pasos(() => en(p, 'inicio', 3000), () => contiene(p, '#inicio-saludo', 'Juana'));
  });
  await portada(p);
  await salir(p);
  await p.hasta(`__t.P() === 'bienvenida'`);
  await check('W2 · Número con cuenta → Mi inicio directo, sin pedir el nombre', async () => {
    await p.v(`void abrir('entrar')`);
    await entrarConWhatsapp(p);
    return pasos(() => en(p, 'inicio', 3000), () => contiene(p, '#inicio-saludo', 'Rosa'));
  });
  await portada(p);
  await salir(p);
  await p.hasta(`__t.P() === 'bienvenida'`);
  await check('W3 · Código equivocado: lo dice y deja escribirlo de nuevo; «Pedir otro código» espera', async () => {
    await p.v(`void abrir('entrar')`);
    await elegirCodigo(p);
    await pasoWsp(p, 1, '9 1111 1111');
    await pasoWsp(p, 2, '000000');
    return pasos(() => contiene(p, '#wsp-error', 'no es el que le mandé'), () => contiene(p, '#wsp-num', 'Paso 2 de 2'),
      async () => (await p.v(`document.querySelector('[data-wsp="otro"]').disabled`)) ? true : '«Pedir otro código» no espera los 45 s');
  });
  await check('W4 · Número que no sirve: lo dice y se queda en el paso 1', async () => {
    await p.v(`void abrir('entrar')`);
    await elegirCodigo(p);
    await pasoWsp(p, 1, '1234');
    return pasos(() => contiene(p, '#wsp-error', 'son 8 después del +56 9'), () => contiene(p, '#wsp-num', 'Paso 1 de 2'));
  });
  await check('W5 · «Entrar con mi nombre y palabra clave» abre esa forma', () => pasos(
    () => clicTexto(p, 'Entrar con mi nombre y palabra clave'), () => en(p, 'entrar-clave'), () => contiene(p, '#entrar-q', 'Su nombre')));
  await portada(p);
  await check('17 · Sin WhatsApp: nombre y palabra clave llevan directo a Mi inicio, sin otro toque', async () => {
    await p.v(`void abrir('entrar-clave')`);
    await escribirEntrar(p, 'Rosa', 'copihue');
    return pasos(() => en(p, 'inicio', 3000), () => contiene(p, '#inicio-saludo', 'Rosa'));
  });
  await check('23e · Con sesión, el logo dice que va a su inicio', async () => {
    const a = await p.v(`document.querySelector('#btn-marca').getAttribute('aria-label')`);
    return /inicio/i.test(a) && !/portada/i.test(a) ? true : falla('un aria-label con «inicio»', `«${a}»`);
  });
  await portada(p);
  await salir(p);
  await p.hasta(`__t.P() === 'bienvenida'`);
  await check('18 · Palabra clave equivocada: «Intentar de nuevo» u «Olvidé mi palabra clave»', async () => {
    await p.v(`void abrir('entrar-clave')`);
    await escribirEntrar(p, 'Rosa', 'xxx');
    return pasos(async () => (await p.hasta(`__t.hayTexto('Olvidé mi palabra clave')`)) ? true : 'no ofreció «Olvidé mi palabra clave»',
      () => clicTexto(p, 'Intentar de nuevo'), () => en(p, 'entrar-clave'), () => contiene(p, '#entrar-q', 'Su nombre'));
  });
});

grupo('Registro', async (p) => {
  await portada(p);
  const responder = async (texto, num) => {
    await p.hasta(`!!document.querySelector('#registro [data-escribir]').onsubmit`, 3000);
    await p.v(`__t.escribir('#campo-zona-1', ${J(texto)}); __t.enviar('#registro [data-escribir]')`);
    if (num && !await p.hasta(`__t.txt('#reg-num').includes(${J(`Pregunta ${num} de 5`)})`, 3000)) throw new Error(`no pasó a la pregunta ${num} (dice «${await p.v(`__t.txt('#reg-num')`)}»)`);
  };
  const empezar = () => abrirRegistro(p);
  await check('11 · Lo que se dice con el micrófono no pide «¿Está bien?» (nombre)', async () => {
    await empezar();
    await p.hasta(`__t.P() === 'registro' && !!document.querySelector('#registro [data-escribir]').onsubmit`);
    await p.v(`__t.voz(['Rosa Prueba'])`);
    await p.v(`__t.clic('#registro [data-mic]')`);
    if (await p.hasta(`__t.txt('#reg-num').includes('Pregunta 2 de 5')`, 2500)) return true;
    return falla('pasar a la pregunta 2 sin confirmar', `se quedó en «${await p.v(`__t.txt('#reg-num')`)}» con: ${await p.v(`__t.botones().filter(b => b.closest('#registro')).map(b => b.innerText.trim()).filter(Boolean).join(' | ')`)}`);
  });
  await p.v(`__t.hayTexto('Sí, está bien') && __t.clicTexto('Sí, está bien')`);
  await p.hasta(`__t.txt('#reg-num').includes('Pregunta 2 de 5')`, 2000);
  await check('8 · El micrófono no aparenta escuchar si nadie lo tocó', async () => {
    const r = await p.v(`({ clase: document.querySelector('#registro [data-mic]').className, etiqueta: __t.txt('#registro [data-mic-etiqueta]') })`);
    return /listening/.test(r.clase) ? falla('micrófono en reposo', `«${r.clase}» · «${r.etiqueta}»`) : true;
  });
  await check('11b · El teléfono sí se confirma si se dijo con el micrófono', async () => {
    await responder('Maipú', 3);
    await responder('Pan amasado', 4);
    await p.v(`__t.voz(['nueve ocho siete seis cinco cuatro tres dos uno'])`);
    await p.v(`__t.clic('#registro [data-mic]')`);
    const r = await pasos(async () => (await p.hasta(`__t.hayTexto('Sí, está bien')`, 2500)) ? true : 'no pidió confirmar el número',
      () => clicTexto(p, 'Sí, está bien'), () => contiene(p, '#reg-num', 'Pregunta 5 de 5'));
    await p.v(`__t.voz([])`);
    return r;
  });
  await check('20 · Volver en el registro retrocede una pregunta, y Atrás también', () => pasos(
    () => clic(p, '#btn-volver'), () => contiene(p, '#reg-num', 'Pregunta 4 de 5'),
    async () => { await responder('no tengo', 5); return true; },
    async () => { await p.v('history.back()'); return contiene(p, '#reg-num', 'Pregunta 4 de 5'); },
    async () => { await responder('no tengo', 5); return true; }));
  await check('20b · El logo a mitad del registro no borra lo respondido: vuelve a la pregunta donde quedó', () => pasos(
    () => clic(p, '#btn-marca'), () => en(p, 'bienvenida'),
    async () => { await empezar(); return true; },
    () => en(p, 'registro'),
    () => contiene(p, '#reg-num', 'Pregunta 5 de 5')));
  await check('17 · El perfil del registro no tiene «Volver» (tiene «Cambiar»)', async () => {
    if (!await p.v(`__t.P() === 'registro' && __t.txt('#reg-num').includes('Pregunta 5 de 5')`)) {
      await portada(p);
      await empezar();
      for (const [t, n] of [['Rosa Prueba', 2], ['Maipú', 3], ['Pan amasado', 4], ['no tengo', 5]]) await responder(t, n);
    }
    await responder('margarita');
    return pasos(() => en(p, 'perfil'), () => siVe(p, '#fila-volver', false));
  });
  await check('Registro · «Todo correcto» crea la cuenta y «Ir a mi inicio» lleva a Mi inicio', () => pasos(
    () => clicTexto(p, 'Todo correcto'), () => en(p, 'transicion'),
    () => clicTexto(p, 'Ir a mi inicio'), () => en(p, 'inicio'), () => contiene(p, '#inicio-saludo', 'Rosa')));
  await check('26b · Recién registrada, recargar no la saca', async () => {
    await p.recargar();
    return pasos(async () => (await p.hasta(`__t.B() === 'app'`, 3000)) ? true : falla('la barra de la app', `barra «${await p.v('__t.B()')}» en «${await p.P()}»`),
      () => contiene(p, '#barra-hola', 'Rosa'));
  });
});

grupo('Inicio con sesión', async (p) => {
  await portada(p);
  await entrarComoRosa(p);
  await check('19 · Cada tarjeta y fila del inicio abre su pantalla', async () => {
    // «Mi sueño» vive dentro de Mi espacio: su atajo abre Mi espacio
    for (const [id, destino] of [['aprender', 'aprender'], ['ensenar', 'ensenar'], ['mis-guias', 'mis-guias'], ['mis-cursos', 'mis-cursos'], ['mi-historia', 'mis-cursos'], ['jovenes', 'jovenes']]) {
      await irAInicio(p);
      const r = await pasos(() => clic(p, `#inicio [data-ir="${id}"]`), () => en(p, destino));
      if (r !== true) return `${id}: ${r}`;
    }
    // Un gracias nuevo ilumina «Mis guías y gracias» (no hay nota aparte); al abrirla se apaga
    await irAInicio(p);
    if (await p.v(`document.querySelector('#c-atajo-gracias').classList.contains('atajo--nuevo')`)) {
      const r = await pasos(() => clic(p, '#c-atajo-gracias'), () => en(p, 'mis-guias'));
      if (r !== true) return 'Gracias nuevo: ' + r;
      if (await p.v(`document.querySelector('#c-atajo-gracias').classList.contains('atajo--nuevo')`)) return 'el gracias sigue iluminado después de verlo';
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
  await check('23f · La barra tiene 5 pestañas y «Mi sueño» abre Mi espacio con su camino a la vista', async () => {
    const tabs = await p.v(`[...document.querySelectorAll('.nav-app [data-ir]')].map(b => b.innerText.trim())`);
    if (tabs.join('|') !== 'Inicio|Aprender|Enseñar|Historias|Mi espacio') return falla('Inicio, Aprender, Enseñar, Historias, Mi espacio', tabs.join(', '));
    // Como lo hace la persona: desde Inicio, el atajo «Mi sueño» (la barra recuerda de dónde se llegó)
    await irAInicio(p);
    await p.v(`document.querySelector('#inicio .atajo[data-ir="mi-historia"]').click()`);
    return pasos(() => en(p, 'mis-cursos'), () => siVe(p, '#mc-camino'),
      async () => (await p.v(`document.querySelector('.nav-app [data-ir="mis-cursos"]').getAttribute('aria-current')`)) === 'page' ? true : '«Mi espacio» no queda marcada');
  });
  const decir = async (frase) => {
    await irAInicio(p);
    await p.v(`__t.escribir('#c-in', ${J(frase)}); __t.enviar('#c-escribir')`);
  };
  await check('21a · Lo escrito en el inicio lleva a su pantalla', async () => {
    for (const [frase, id] of [['aprender', 'aprender'], ['quiero enseñar', 'ensenar'], ['mi sueño', 'mis-cursos'], ['mis cursos', 'mis-cursos'], ['mis gracias', 'mis-guias']]) {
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
  await check('27 · Atrás del navegador hace lo mismo que «Volver»', async () => {
    await irAInicio(p);
    return pasos(() => clic(p, '#inicio [data-ir="mis-cursos"]'), () => en(p, 'mis-cursos'),
      () => clic(p, '#mc-t-aprendio'), () => en(p, 'certificados'),
      () => clic(p, '#btn-volver'), () => en(p, 'mis-cursos'),
      () => clic(p, '#mc-t-aprendio'), () => en(p, 'certificados'),
      async () => { await p.v('history.back()'); return en(p, 'mis-cursos'); },
      async () => { await p.v('history.back()'); return en(p, 'inicio'); });
  });
  await check('22b · «Salir» cierra la sesión y la olvida al recargar', () => pasos(
    () => clic(p, '#btn-perfil'), () => clic(p, '[data-perfil="salir"]'), () => dialogoAbierto(p), () => clic(p, '#antes-si'), () => en(p, 'bienvenida'),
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
    for (let i = 0; i < 20 && await p.P() === 'guia'; i++) {
      await p.hasta(`__t.ve(document.querySelector('#guia [data-controles] .btn-p'))`, 2000);
      await p.v(`__t.clic('#guia [data-controles] .btn-p')`);
      await sleep(120);
    }
    if (!await p.hasta(`__t.P() === 'logro'`, 3000)) throw new Error('no llegó a «¡Lo logró!»');
    if (await p.hasta(`__t.hayTexto('No, gracias')`, 2500)) await p.v(`__t.clicTexto('No, gracias')`);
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
  await check('30 · Mi espacio muestra su sueño con el camino y las tres tarjetas con su cifra', async () => {
    await p.v(`void abrir('mis-cursos'); true`);
    if (!await p.hasta(`__t.P() === 'mis-cursos' && document.querySelectorAll('#f1-hitos li').length > 0`, 4000)) return 'no cargó el camino de Mi sueño';
    const tarjetas = await p.v(`['#mc-t-aprendio', '#mc-t-enseno', '#mc-t-sigue'].filter(s => __t.ve(document.querySelector(s)) && /\\d/.test(__t.txt(s + ' .mc-tarjeta-n'))).length`);
    return tarjetas === 3 ? true : falla('3 tarjetas con su número', `${tarjetas}`);
  });
  await check('29 · Mis cursos: certificados y enlace a «Mis guías y gracias»', () => pasos(
    () => clic(p, '.nav-app [data-ir="mis-cursos"]'), () => en(p, 'mis-cursos'),
    () => clic(p, '#mc-t-aprendio'), () => en(p, 'certificados'),
    () => clic(p, '.nav-app [data-ir="mis-cursos"]'), () => en(p, 'mis-cursos'),
    () => clic(p, '#mis-cursos [data-ir="mis-guias"]'), () => en(p, 'mis-guias')));
  await check('24 · Mis cursos no repite «Mis guías» (solo cursos y certificados)', async () => {
    await p.v(`__t.clic('.nav-app [data-ir="mis-cursos"]')`);
    await p.hasta(`__t.P() === 'mis-cursos'`);
    return (await p.v(`!!document.querySelector('#mc-lista-subidos')`)) ? falla('sin la lista de guías que subió', 'sigue #mc-lista-subidos') : true;
  });
  await check('15 · Su propia guía se abre como la ven otros (sin certificarse)', () => pasos(
    () => clic(p, '#mis-cursos [data-ir="mis-guias"]'), () => en(p, 'mis-guias'),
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
  await check('31 · Grabar, ordenar y publicar; «publicada» sin Volver y Atrás no vuelve al borrador', async () => {
    await abrirEnsenar();
    await dictar(RELATO);
    return pasos(() => en(p, 'ordenando'), () => en(p, 'guia-creada', 8000),
      async () => (await p.hasta(`__t.ve(document.querySelector('#guia-creada .barra-acciones .btn-p'))`)) ? true : 'sin «Publicar mi guía»',
      () => clic(p, '#guia-creada .barra-acciones .btn-p'), () => clicTexto(p, 'Solo mi nombre'), () => en(p, 'publicada'),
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
      // Pregunta qué mostrar solo la primera vez (ya respondió en la 31)
      async () => { if (await p.hasta(`__t.hayTexto('Solo mi nombre')`, 800)) await p.v(`__t.clicTexto('Solo mi nombre')`); return true; },
      async () => (await p.hasta(`__t.ve(document.querySelector('#guia-creada .aviso-error'))`, 2500)) ? true : 'no se ve ningún aviso',
      // Al reintentar ya no vuelve a preguntar qué mostrar: usa lo que respondió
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
    await p.hasta(`__t.P() === 'mi-historia'`);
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
  await check('50 · Sin sesión, Historias pide entrar y lo dice', () => pasos(
    async () => { await p.v(`sessionStorage.removeItem('saberes-entrada'); void abrir('historias')`); return true; },
    () => en(p, 'entrar'),
    async () => (await p.hasta(`/\\bentre\\b/i.test(__t.txt('#wsp-dice'))`, 2000)) ? true : falla('un aviso «… entre …»', `«${await p.v(`__t.txt('#wsp-dice')`)}»`)));
  await entrarComoRosa(p);
  await check('52 · Con sesión, la pestaña Historias abre la lista; una historia se abre en grande y el buscador filtra', () => pasos(
    () => clic(p, '.nav-app [data-ir="historias"]'), () => en(p, 'historias'), () => barra(p, 'app'),
    async () => (await p.v(`document.querySelector('.nav-app [data-ir="historias"]').getAttribute('aria-current')`)) === 'page' ? true : 'sin aria-current="page"',
    async () => (await p.hasta(`__t.ve(document.querySelector('#hist-lista .hist-card .hist-card-escuchar'))`)) ? true : 'no se ven historias con «Escuchar»',
      // Tocar una historia la abre en grande (ventana), con su reproductor; «Cerrar» la cierra
      () => clic(p, '#hist-lista .hist-card'),
      async () => (await p.hasta(`document.querySelector('#dlg-historia').open && __t.ve(document.querySelector('#dlg-historia .hist-play'))`)) ? true : 'la historia no se abrió en grande',
      () => clic(p, '#dlg-historia .hist-dlg-cerrar'),
      async () => (await p.v(`!document.querySelector('#dlg-historia').open`)) ? true : 'la ventana no se cerró',
      // El buscador filtra, y sin resultados lo dice
      async () => { await p.v(`(() => { const b = document.querySelector('#hist-buscador'); b.value = 'zzzz'; b.dispatchEvent(new Event('input')); return true; })()`); return /No encontré/.test(await p.v(`document.querySelector('#hist-lista').innerText`)) ? true : 'buscar algo que no existe no avisa'; },
      async () => { await p.v(`(() => { const b = document.querySelector('#hist-buscador'); b.value = ''; b.dispatchEvent(new Event('input')); return true; })()`); return (await p.v(`document.querySelectorAll('#hist-lista .hist-card').length`)) > 0 ? true : 'al borrar la búsqueda no vuelven las historias'; }));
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
  await check('55 · Contar sin desborde a 390 y 1440', () => sinDesborde('contar-historia'));
}, { ancho: 1440, alto: 900 });

grupo('Explorar sin sesión', async (p) => {
  await portada(p);
  await p.v(`__t.clic('.lp-botones [data-ir="jovenes"]')`);
  await p.hasta(`__t.P() === 'jovenes' && !!document.querySelector('#lista-jovenes .gcard')`);
  const aExplorar = async () => {
    await p.v(`sessionStorage.removeItem('saberes-entrada'); void abrir('jovenes')`);
    return p.hasta(`__t.P() === 'jovenes' && !!document.querySelector('#lista-jovenes .gcard')`);
  };
  await check('35 · La barra de Explorar sin sesión: «Iniciar sesión» abre Entrar y «Explorar guías» vuelve', () => pasos(
    () => clic(p, '#barra-joven [data-accion="entrar"]'), () => en(p, 'entrar'),
    () => clic(p, '#barra-joven [data-ir="jovenes"]'), () => en(p, 'jovenes'), () => barra(p, 'joven')));
  await check('38 · El buscador de Explorar filtra las guías', async () => {
    await aExplorar();
    const total = await p.v(`document.querySelectorAll('#lista-jovenes .gcard').length`);
    await p.v(`__t.escribir('#buscador', 'pan')`);
    const r = await pasos(async () => (await p.hasta(`document.querySelectorAll('#lista-jovenes .gcard').length < ${total} && !!document.querySelector('#lista-jovenes .gcard[data-id="g-pan-amasado"]')`)) ? true
      : falla('menos guías, con Pan amasado', `${await p.v(`document.querySelectorAll('#lista-jovenes .gcard').length`)} de ${total}`));
    await p.v(`__t.escribir('#buscador', '')`);
    return r;
  });
  await check('39 · Sin sesión, terminar la guía de muestra pide entrar; al entrar da las gracias y recibe el certificado', async () => {
    await aExplorar();
    await p.v(`__t.clic('#lista-jovenes .gcard[data-id="g-pan-amasado"]')`);
    const r = await pasos(() => en(p, 'guia-joven'),
      async () => { await p.v(`document.querySelectorAll('#j2-pasos .steprow').forEach(b => b.click())`); return true; },
      async () => (await p.hasta(`!document.querySelector('#j2-gracias').disabled`, 1500)) ? true : 'el botón final sigue deshabilitado',
      () => clic(p, '#j2-gracias'), () => en(p, 'entrar'),
      async () => /\bentre\b/i.test(await p.v(`__t.txt('#wsp-dice')`)) ? true : falla('un aviso «… entre …»', `«${await p.v(`__t.txt('#wsp-dice')`)}»`));
    if (r !== true) return r;
    await p.v(`__t.clic('#wsp-abrir')`);
    return pasos(() => clicTexto(p, 'Simular que envié el mensaje'), () => en(p, 'gracias-joven', 6000),
      () => clic(p, '#j3-enviar'), () => siVe(p, '#j3-enviado'),
      () => clic(p, '#j3-enviado [data-ir="experiencia"]'), () => en(p, 'experiencia'));
  });
  await check('39b · Después de agradecer, «Explorar guías» vuelve a la lista', async () => {
    await aExplorar();
    await p.v(`__t.clic('#lista-jovenes .gcard[data-id="g-huerto"]')`);
    await p.hasta(`__t.P() === 'guia-joven'`);
    await p.v(`document.querySelectorAll('#j2-pasos .steprow').forEach(b => b.click()); __t.clic('#j2-gracias')`);
    await p.hasta(`__t.P() === 'gracias-joven'`);
    await p.v(`__t.clic('#j3-enviar')`);
    return pasos(() => siVe(p, '#j3-enviado'), () => clic(p, '#j3-enviado [data-ir="jovenes"]'), () => en(p, 'jovenes'));
  });
  await check('29b · En la demo, ocultar una guía es claro y se puede deshacer', async () => {
    await p.ir('/?mock=1&demo=1');   // «Ocultar» es solo de la demo: no borra nada de la base
    await aExplorar();
    await p.v(`__t.escribir('#buscador', '')`);
    if (!await p.hasta(`!!document.querySelector('.btn-ocultar')`, 3000)) return 'no hay botón «Ocultar»';
    const antes = await p.v(`document.querySelectorAll('#lista-jovenes .gcard').length`);
    const rotulo = await p.v(`document.querySelector('.btn-ocultar').innerText.trim()`);
    if (!/ocultar/i.test(rotulo)) return falla('un botón que diga «Ocultar»', `dice «${rotulo}»`);
    await p.v(`__t.clic('.btn-ocultar')`);
    const despues = await p.v(`document.querySelectorAll('#lista-jovenes .gcard').length`);
    if (despues !== antes - 1) return falla(`${antes - 1} guías`, `${despues}`);
    if (!await p.v(`__t.hayTexto('Deshacer')`)) return 'no hay «Deshacer» a la vista';
    await p.v(`__t.clicTexto('Deshacer')`);
    const final = await p.v(`document.querySelectorAll('#lista-jovenes .gcard').length`);
    return final === antes ? true : falla(`${antes} guías otra vez`, `${final}`);
  });
  await check('25 · Una lección de vida no promete certificado', async () => {
    await aExplorar();
    await p.v(`__t.clic('#lista-jovenes .gcard[data-id="g-leccion-hector"]')`);
    return pasos(() => en(p, 'guia-joven'),
      async () => (await p.hasta(`!!document.querySelector('#j2-gracias')`, 2000)) ? true : 'no está el botón final',
      async () => /certificado/i.test(await p.v(`__t.txt('#j2-gracias')`)) ? falla('sin «certificado»', `«${await p.v(`__t.txt('#j2-gracias')`)}»`) : true);
  });
  await check('27c · El aviso «¡Nuevo curso!» se puede cerrar', async () => {
    await aExplorar();
    await p.v(`anunciarNuevas([{ id: 'g-pan-amasado', titulo: 'Prueba', autor: 'Rosa' }])`);
    const boton = `[...document.querySelectorAll('button')].find(b => /cerrar/i.test(b.getAttribute('aria-label') || '') && b.closest('[class*="aviso-nuevo"]'))`;
    if (!await p.v(`!!${boton}`)) return 'el aviso no tiene botón para cerrar';
    await p.v(`${boton}.click()`);
    await sleep(200);
    return pasos(async () => (await p.v(`!!document.querySelector('.aviso-nuevo')`)) ? 'no se cerró' : true, () => en(p, 'jovenes'));
  });
  await check('42 · Sin sesión, las pantallas de la cuenta piden entrar y lo dicen', async () => {
    await p.v(`localStorage.clear()`);
    await portada(p);
    for (const id of ['inicio', 'aprender', 'ensenar', 'mi-historia', 'leccion', 'mis-guias', 'mis-cursos', 'certificados']) {
      await p.v(`sessionStorage.removeItem('saberes-entrada'); void abrir(${J(id)})`);
      const r = await pasos(() => en(p, 'entrar'), async () => (await p.hasta(`/\\bentre\\b/i.test(__t.txt('#wsp-dice'))`, 2000)) ? true : falla('un aviso «… entre …»', `«${await p.v(`__t.txt('#wsp-dice')`)}»`));
      if (r !== true) return `${id}: ${r}`;
    }
  });
  await check('42b · Después de entrar, llega a donde quería ir', async () => {
    await p.v(`sessionStorage.removeItem('saberes-entrada'); void abrir('mis-cursos')`);
    await entrarConWhatsapp(p);
    return en(p, 'mis-cursos', 4000);
  });
  await check('40 · Mis certificados vacío: «Elegir algo para aprender» abre Aprender', async () => {
    await p.v(`localStorage.removeItem('saberes-mock-certificados'); void abrir('certificados')`);
    return pasos(() => en(p, 'certificados'),
      async () => (await p.hasta(`!!document.querySelector('.cert-vacio .btn-p')`)) ? true : 'no se ve el certificado vacío',
      () => clic(p, '.cert-vacio .btn-p'), () => en(p, 'aprender'));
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
    registro: ['#registro [data-dicho]'],
    perfil: ['#perfil .perfil-card', '#perfil [data-dato="nombre"]', '#perfil .dato-perfil[data-dato="oficio"]', '#perfil .dato-perfil[data-dato="sueno"]', '#perfil .dato-perfil[data-dato="ensenar"]'],
    ensenar: ['#ensenar .grabadora-cabeza', '#e1-mic', '#ensenar .grabadora', '#transcripcion', '#btn-terminar'],
    ordenando: ['#e2-tareas'],
    'guia-creada': ['#guia-creada .e3-cabecera', '#e3-mats', '#e3-pasos', '#e3-pasos li', '#guia-creada .barra-acciones .btn-p'],
    jovenes: ['#j-buscar', '#buscador', '#lista-jovenes .gcard'],
    'guia-joven': ['#j2-autor', '#j2-pasos li:nth-child(1) .steprow', '#j2-pasos li:nth-child(3) .steprow'],
    'gracias-joven': ['#j3-rapidos', '#j3-rapidos .chip', '#nombre-joven', '#j3-enviar'],
    'mis-guias': ['#mis-guias .pill-oro', '#mg-celular', '#mg-celular .notificacion']
  };
  await p.ir('/?recorrido=1', { listo: false });
  await check('43 · Los 10 pasos del recorrido muestran su pantalla y lo que iluminan', async () => {
    await p.hasta(`typeof PASOS_RECORRIDO !== 'undefined'`);
    const ids = await p.v(`PASOS_RECORRIDO.map(x => x.id)`);
    const problemas = [];
    for (let i = 0; i < ids.length; i++) {
      if (!await p.hasta(`__t.P() === ${J(ids[i])} && __t.txt('#rec-cuenta').includes(${J(`Paso ${i + 1} de`)})`, 4000)) problemas.push(`paso ${i + 1}: se esperaba «${ids[i]}», quedó en «${await p.P()}»`);
      await sleep(1500);
      const faltan = await p.v(`${J(SELECTORES[ids[i]] || [])}.filter(s => !__t.ve(document.querySelector(s)))`);
      if (faltan.length) problemas.push(`paso ${i + 1} (${ids[i]}) no se ve: ${faltan.join(', ')}`);
      await p.v(`__t.clic('#rec-siguiente')`);
    }
    return problemas.length ? problemas.join(' · ') : true;
  });
  await check('44 · Fin del recorrido: «Ver de nuevo» vuelve al paso 1 y el registro parte sin sesión', () => pasos(
    () => contiene(p, '#rec-cuenta', 'Fin del recorrido'),
    () => clic(p, '#rec-otra'), () => contiene(p, '#rec-cuenta', 'Paso 1 de 10'), () => en(p, 'bienvenida'),
    () => clic(p, '#rec-siguiente'), () => en(p, 'registro')));
  await check('44b · «Salir» del recorrido deja la portada limpia', async () => {
    await p.v(`__t.clic('#rec-salir')`);
    await sleep(500);
    await p.esperarCarga(false);
    return pasos(async () => (await p.v('location.search')) === '' ? true : falla('una dirección sin «?…»', await p.v('location.search')), () => en(p, 'bienvenida'));
  });
  await check('45 · El botón final del recorrido abre «Así se empieza»', async () => {
    await p.ir('/?recorrido=1', { listo: false });
    await p.hasta(`!!document.querySelector('#rec-siguiente')`);
    for (let i = 0; i < 10; i++) { await p.v(`__t.clic('#rec-siguiente')`); await sleep(250); }
    if (!await p.hasta(`!!document.querySelector('#rec-probar')`, 3000)) return 'no llegó al final';
    await p.v(`__t.clic('#rec-probar')`);
    await sleep(500);
    await p.esperarCarga(false);
    return pasos(() => en(p, 'bienvenida', 3000), () => dialogoAbierto(p), () => contiene(p, '#antes-t', 'Así se empieza'));
  });
});

/* =========================================================
   Correr
   ========================================================= */
const t0 = Date.now();
console.log(`Probando ${BASE} con ${CHROME.split('/').pop()}\n`);
for (const g of GRUPOS) {
  if (SOLO && !g.nombre.toLowerCase().includes(SOLO)) continue;
  grupoActual = g.nombre;
  console.log(`▸ ${g.nombre}`);
  const p = await Pagina.abrir(g.nombre, g.opciones || {});
  try { await g.fn(p); } catch (e) { await check(`${g.nombre} · el grupo terminó antes`, () => String(e.message || e)); }
  await p.cerrar();
}

grupoActual = 'Global';
console.log('▸ Global');
await check('4 · Cero excepciones de la página', () => excepciones.length ? `${excepciones.length}: ${[...new Set(excepciones)].join(' · ')}` : true);
await check('5 · Siempre una sola pantalla visible', () => violaciones.length ? violaciones.join(' · ') : true);

const malos = resultados.filter(r => !r.ok);
console.log(`\n${resultados.length - malos.length} pasan · ${malos.length} fallan · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(malos.length ? 1 : 0);
