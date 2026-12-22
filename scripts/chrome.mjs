// Maneja un Chrome sin ventana para las pruebas de la página, sin dependencias: habla con él
// por el protocolo de depuración (CDP). Lo usan probar-flujo.mjs y probar-recorrido.mjs.
import { AsyncLocalStorage } from 'node:async_hooks';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { cpus, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
export const CHROME = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
// Cortada a la fuerza, también cierra sus Chrome y servidores (los cierra el evento «exit»)
for (const s of ['SIGINT', 'SIGTERM', 'SIGALRM', 'SIGHUP']) process.once(s, () => process.exit(1));

export const sleep = (ms) => new Promise(r => setTimeout(r, ms));
export const J = JSON.stringify;

/* ---------- El servidor de la página ---------- */
export const puertoLibre = () => new Promise((ok, mal) => {
  const s = createServer().once('error', mal).listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); });
});

// Sin BASE se levanta el server.js de esta misma carpeta: así nunca se prueba, sin querer, otra copia
export async function servirPagina(env = {}) {
  if (process.env.BASE) return { base: process.env.BASE.replace(/\/$/, ''), cerrar() {} };
  const port = await puertoLibre();
  const proc = spawn(process.execPath, ['server.js'], { cwd: RAIZ, env: { ...process.env, ...env, PORT: String(port) }, stdio: 'ignore' });
  process.once('exit', () => proc.kill());
  const base = `http://localhost:${port}`;
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(base)).ok) return { base, cerrar: () => proc.kill() }; } catch { /* aún no */ }
    await sleep(100);
  }
  throw new Error('server.js no arrancó en ' + base);
}

/* ---------- Ayudas que se inyectan en la página antes de que cargue ---------- */
const AYUDAS = `(() => {
  const t = window.__t = {
    viol: null,
    P: () => document.querySelector('.pantalla:not([hidden])')?.id || null,
    B: () => document.body.dataset.barra,
    ve: (e) => !!e && e.isConnected && !e.closest('[hidden]') && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden',
    q: (sel) => { const todos = [...document.querySelectorAll(sel)]; return todos.find(t.ve) || todos[0] || null; },
    clic: (sel) => { const e = typeof sel === 'string' ? t.q(sel) : sel; if (!e) return false; e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); e.click(); return true; },   // como un dedo: la página distingue si la persona ya tocó algo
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
export const excepciones = [];
export const violaciones = [];

export class Pagina {
  static async abrir(grupo, { base, ancho = 1280, alto = 900, alResponder = null, banderas = [] } = {}) {
    const perfil = mkdtempSync(join(tmpdir(), 'probar-flujo-'));
    const proc = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--mute-audio', '--no-first-run',
      '--no-default-browser-check', '--disable-extensions', '--remote-debugging-port=0', `--user-data-dir=${perfil}`,
      `--window-size=${ancho},${alto}`, ...banderas, 'about:blank'], { stdio: 'ignore' });
    process.once('exit', () => proc.kill());   // si la prueba se cae, no queda un Chrome suelto
    let target;
    // Hasta 60 s: en las máquinas de GitHub varios Chrome juntos, en frío, han tardado más de 20
    for (const fin = Date.now() + 60000; Date.now() < fin && !target && proc.exitCode === null;) {
      // Chrome elige un puerto libre y lo anota en su perfil: dos corridas a la vez no chocan
      try {
        const port = readFileSync(join(perfil, 'DevToolsActivePort'), 'utf8').split('\n')[0];
        target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page');
      } catch { /* aún no */ }
      if (!target) await sleep(100);
    }
    if (!target) throw new Error('Chrome no arrancó: ' + CHROME);
    const p = new Pagina(grupo, base, proc, perfil, new WebSocket(target.webSocketDebuggerUrl));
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

  constructor(grupo, base, proc, perfil, ws) {
    Object.assign(this, { grupo, base, proc, perfil, ws, id: 0, pend: new Map() });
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
    await this.send('Page.navigate', { url: this.base + ruta });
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

/* ---------- Checks y grupos ---------- */
const resultados = [];
const contexto = new AsyncLocalStorage();   // qué grupo está corriendo: van varios a la vez

export async function check(nombre, fn) {
  const { grupo, lineas } = contexto.getStore();
  let r;
  try { r = await fn(); } catch (e) { r = 'el script no pudo seguir: ' + (e.message || e); }
  const ok = r === true || r === undefined;
  resultados.push({ grupo, nombre, ok });
  lineas.push(`  ${ok ? 'PASA ' : 'FALLA'}  ${nombre}${ok ? '' : '\n           ' + r}`);
}

// Corre los grupos, varios a la vez y cada uno en su propio Chrome, y sale con 1 si algo falla.
//   SOLO=portada   solo los grupos con ese nombre · A_LA_VEZ=2   cuántos Chrome juntos
export async function correr(grupos, { base }) {
  const t0 = Date.now();
  const solo = (process.env.SOLO || '').toLowerCase();
  const aLaVez = Number(process.env.A_LA_VEZ) || Math.max(2, Math.min(6, Math.floor(cpus().length / 2)));
  const cola = grupos.filter(g => !solo || g.nombre.toLowerCase().includes(solo));
  const conGrupo = async (grupo, fn) => {
    const lineas = [], t = Date.now();
    await contexto.run({ grupo, lineas }, fn);
    console.log([`▸ ${grupo} (${((Date.now() - t) / 1000).toFixed(0)} s)`, ...lineas].join('\n'));
  };
  const trabajador = async () => {
    for (let g; (g = cola.shift());) {
      await conGrupo(g.nombre, async () => {
        let p;
        try { p = await Pagina.abrir(g.nombre, { base, ...g.opciones }); await g.fn(p); } catch (e) { await check(`${g.nombre} · el grupo terminó antes`, () => String(e.message || e)); }
        await p?.cerrar();
      });
    }
  };
  console.log(`Probando ${base} · ${aLaVez} Chrome a la vez\n`);
  await Promise.all(Array.from({ length: aLaVez }, trabajador));
  await conGrupo('Global', async () => {
    await check('4 · Cero excepciones de la página', () => excepciones.length ? `${excepciones.length}: ${[...new Set(excepciones)].join(' · ')}` : true);
    await check('5 · Siempre una sola pantalla visible', () => violaciones.length ? violaciones.join(' · ') : true);
  });
  const malos = resultados.filter(r => !r.ok);
  console.log(`\n${resultados.length - malos.length} pasan · ${malos.length} fallan · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  return malos.length ? 1 : 0;
}

export const falla = (esperado, paso) => `se esperaba ${esperado}; pasó ${paso}`;

// ¿Llegó a la pantalla? Si no, dice dónde quedó
export async function en(p, id, ms = 4000) {
  if (await p.hasta(`__t.P() === ${J(id)}`, ms)) return true;
  return falla(`la pantalla «${id}»`, `quedó en «${await p.P()}»`);
}

// Corre varios pasos; el primero que falla corta y se informa
export async function pasos(...lista) {
  for (const paso of lista) {
    const r = await paso();
    if (r !== true && r !== undefined) return r;
  }
  return true;
}

export async function clic(p, sel) {
  if (!await p.v(`__t.clic(${J(sel)})`)) return `no encontré «${sel}»`;
  return true;
}

export async function clicTexto(p, texto, ms = 4000) {
  if (!await p.hasta(`__t.hayTexto(${J(texto)})`, ms)) {
    const hay = await p.v(`__t.botones().filter(b => b.closest('.pantalla:not([hidden]), dialog[open]')).map(b => b.innerText.replace(/\\s+/g, ' ').trim()).filter(Boolean).slice(0, 8).join(' | ')`);
    return `no apareció el botón «${texto}» (botones a la vista: ${hay || 'ninguno'})`;
  }
  await p.v(`__t.clicTexto(${J(texto)})`);
  return true;
}

export async function siVe(p, sel, esperado = true) {
  const ve = await p.v(`__t.ve(document.querySelector(${J(sel)}))`);
  return ve === esperado ? true : falla(`«${sel}» ${esperado ? 'visible' : 'oculto'}`, ve ? 'se ve' : 'no se ve');
}

export async function barra(p, esperada) {
  const b = await p.v('__t.B()');
  return b === esperada ? true : falla(`la barra «${esperada}»`, `barra «${b}»`);
}

export async function contiene(p, sel, texto, ms = 3000) {
  if (await p.hasta(`__t.txt(${J(sel)}).includes(${J(texto)})`, ms)) return true;
  return falla(`que «${sel}» diga «${texto}»`, `dice «${(await p.v(`__t.txt(${J(sel)})`)).slice(0, 140)}»`);
}
