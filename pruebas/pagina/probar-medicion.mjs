// Prueba la medición de uso (public/medicion.js) en un Chrome sin ventana, contra una API de mentira
// que anota lo que llega a /api/medir. El tiempo se adelanta: no hay que esperar minutos de verdad.
//
//   npm run probar-medicion
//   SOLO=guía npm run probar-medicion      solo los grupos con ese nombre
//   PUERTO=3120 npm run probar-medicion    primer puerto que intenta (3112 si no se dice)
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { J, check, clicTexto, correr, en, falla, pasos, sleep } from './chrome.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '../..');
const PUBLICO = join(RAIZ, 'public');

/* ---------- La página y una API de mentira ---------- */
const CABECERAS = JSON.parse(readFileSync(join(RAIZ, 'vercel.json'), 'utf8')).headers.find(h => h.source === '/(.*)').headers
  .filter(h => h.key !== 'Strict-Transport-Security');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/json', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
const PASOS = ['Ponga la harina.', 'Agregue la manteca.', 'Amase con calma.', 'Hornee media hora.'];
const guiaDe = (id, titulo) => ({ id, titulo, autor: 'Rosa Muñoz', categoria: 'cocina', materiales: ['Harina'], pasos: PASOS, estado: 'publicada', aprendieron: 3 });
const GUIAS = [guiaDe('g-pan', 'Pan amasado'), guiaDe('g-sopa', 'Sopa de la abuela')];

// Diez segundos de silencio en WAV: se reproducen de verdad
function silencio(seg = 10, hz = 8000) {
  const b = Buffer.alloc(44 + seg * hz, 128);
  b.write('RIFF', 0); b.writeUInt32LE(36 + seg * hz, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(hz, 24); b.writeUInt32LE(hz, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(seg * hz, 40);
  return b;
}
const WAV = silencio();

// Un servidor por grupo: así lo que manda un Chrome no se mezcla con lo de otro
let puerto = Number(process.env.PUERTO) || 3112;
async function levantar() {
  const s = { medidas: [], orden: [], estadoMedir: 200, medicion: {}, falla: null };
  const API = {
    'GET /api/guias': () => GUIAS,
    'GET /api/historias': () => [{ id: 'h-feria', titulo: 'La feria', autor: 'Luis', comuna: 'Maipú', texto: 'Tenía seis años.', resumen: '', segundos: 10, audio: '/prueba.wav', meGusta: 0 }],
    'GET /api/gracias': () => [],
    'GET /api/hogar': () => ({ nombre: 'Ana Soto', cosas: [] }),
    'GET /api/mis-preguntas': () => ({ porResponder: [], respuestasNuevas: [] }),
    'POST /api/preguntas-autor': () => ({ puedePreguntar: false, preguntas: [], mia: null }),
    'GET /api/planes': () => ({ pagoActivo: false, gratis: { guias: 2, historias: 1, preguntasDia: 10 } }),
    'GET /api/cuenta': (b, quien) => (quien ? { id: quien, nombre: quien === 'u-ana' ? 'Ana Soto' : 'Beto Rojas', estadoAcceso: 'activo', medicion: s.medicion[quien] !== false } : { error: 'Sin sesión' }),
    'POST /api/salir': () => ({ ok: true }),
    'POST /api/buscar': () => ({ error: 'Todavía no tengo una guía sobre eso.', noHay: true }),
    'POST /api/ayuda': () => ({ texto: 'Con calma: ponga la harina en un bol.' }),
    'POST /api/completar': () => ({ ok: true, aprendieron: 4, certificado: { id: 'c-1', aprendiz: 'Ana Soto', guiaTitulo: 'Pan amasado', autor: 'Rosa Muñoz', fecha: new Date().toISOString() } }),
    'POST /api/medicion': (b, quien) => { if (s.falla) return { error: s.falla }; s.medicion[quien] = b.activa; return { ok: true, medicion: b.activa }; }
  };
  const srv = createServer((req, res) => {
    const trozos = [];
    req.on('data', t => trozos.push(t));
    req.on('end', () => {
      const ruta = new URL(req.url, 'http://x').pathname;
      for (const { key, value } of CABECERAS) res.setHeader(key, value);
      const json = (estado, d) => { res.writeHead(estado, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(d)); };
      const quien = (req.headers.authorization || '').replace('Bearer ', '') || null;
      if (ruta === '/prueba.wav') {   // con rangos, o el navegador no deja adelantar
        const [, a, z] = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '') || [];
        const fin = z ? Number(z) : WAV.length - 1;
        res.writeHead(a ? 206 : 200, { 'Content-Type': 'audio/wav', 'Accept-Ranges': 'bytes', ...(a && { 'Content-Range': `bytes ${a}-${fin}/${WAV.length}` }) });
        return res.end(a ? WAV.subarray(Number(a), fin + 1) : WAV);
      }
      if (ruta.startsWith('/api/')) {
        const cuerpo = Buffer.concat(trozos).toString();
        s.orden.push(`${req.method} ${ruta}`);
        if (ruta === '/api/medir') {
          s.medidas.push({ quien, bytes: cuerpo.length, ...JSON.parse(cuerpo) });
          return s.estadoMedir === 'corte' ? req.socket.destroy() : json(s.estadoMedir, s.estadoMedir === 200 ? { ok: true } : { error: 'Falla de prueba.' });
        }
        if (s.sinCasa && ruta === '/api/hogar') return json(403, { error: 'Sin acceso.', sinPago: true });
        const fn = API[`${req.method} ${ruta}`];
        return fn ? json(200, fn(cuerpo ? JSON.parse(cuerpo) : {}, quien)) : json(503, { error: 'No está en la prueba.' });
      }
      if (ruta === '/solo-medicion.html') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end('<!doctype html><title>x</title><body><script src="/medicion.js"></script>'); }   // app.js no llega nunca
      try {
        const archivo = normalize(ruta.endsWith('/') ? `${ruta}index.html` : ruta);
        const datos = readFileSync(join(PUBLICO, archivo));
        res.writeHead(200, { 'Content-Type': (TIPOS[extname(archivo)] || 'application/octet-stream') + '; charset=utf-8' });
        res.end(datos);
      } catch { json(404, { error: 'No está.' }); }
    });
  });
  for (;;) {
    const p = puerto++;
    const ok = await new Promise(r => srv.once('error', () => r(false)).listen(p, '127.0.0.1', () => r(true)));
    if (ok) { s.base = `http://127.0.0.1:${p}`; break; }
    if (p > 3400) throw new Error('No encontré un puerto libre.');
  }
  s.cerrar = () => { srv.closeAllConnections(); srv.close(); };
  return s;
}

/* ---------- El reloj que se adelanta ----------
   avanzar(s): pasa de a un segundo y despierta a medicion.js en cada uno, como lo haría el navegador.
   saltar(s): el equipo durmió: pasa todo de una vez. saltar(s, true): solo cambió la hora del aparato. */
const RELOJ = `(() => {
  let mas = 0, masFecha = 0;
  const pn = performance.now.bind(performance), dn = Date.now.bind(Date), si = window.setInterval.bind(window), ci = window.clearInterval.bind(window);
  performance.now = () => pn() + mas;
  Date.now = () => dn() + mas + masFecha;
  const latidos = new Map();
  const latir = () => [...latidos.values()].forEach(f => f());
  window.setInterval = (fn, ms, ...a) => {
    const id = si(fn, ms, ...a);
    if (/medicion\\.js/.test(new Error().stack)) latidos.set(id, fn);
    return id;
  };
  window.clearInterval = (id) => { latidos.delete(id); ci(id); };
  window.__latidos = () => latidos.size;
  window.avanzar = (s) => { for (let i = 0; i < s; i++) { mas += 1000; latir(); } return true; };
  window.saltar = (s, soloFecha) => { if (soloFecha) masFecha += s * 1000; else mas += s * 1000; latir(); return true; };
  let oculta = false;
  Object.defineProperty(document, 'hidden', { get: () => oculta, configurable: true });
  window.esconder = (si) => { oculta = si; document.dispatchEvent(new Event('visibilitychange')); return true; };
  window.tocar = () => { document.documentElement.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return true; };
  window.voz = false;
  Object.defineProperty(speechSynthesis, 'speaking', { get: () => window.voz, configurable: true });
  speechSynthesis.speak = (u) => { setTimeout(() => u.onend && u.onend(), 5); };
})();`;

const GRUPOS = [];
const servidores = [];
const grupo = (nombre, fn) => GRUPOS.push({ nombre, fn: async (p) => {
  const s = await levantar();
  servidores.push(s);
  p.base = s.base;
  await p.send('Page.addScriptToEvaluateOnNewDocument', { source: RELOJ });
  await fn(p, s);
} });

const ANA = { id: 'u-ana', nombre: 'Ana Soto', estadoAcceso: 'activo', token: 'u-ana', condiciones: '2026-12' };
async function entrarComo(p, u, ruta = '/') {
  await p.send('Page.navigate', { url: p.base + '/privacidad.html' });   // mismo sitio, sin la app
  await p.hasta(`location.pathname === '/privacidad.html' && document.readyState === 'complete'`);
  await p.v(`localStorage.clear(); sessionStorage.clear(); ${u ? `localStorage.setItem('saberes-sesion', ${J(J(u))});` : ''} true`);
  await p.ir(ruta);
}
const ultima = (s) => s.medidas[s.medidas.length - 1];
const espera = async (cond, ms = 3000) => { const fin = Date.now() + ms; while (!cond()) { if (Date.now() > fin) return false; await sleep(40); } return true; };
// Manda ya lo que haya y devuelve lo último que llegó
async function mandar(p, s) {
  await sleep(80);   // que alcance a responder lo que iba en camino
  const n = s.medidas.length;
  await p.v(`MEDICION.enviar(); true`);
  await espera(() => s.medidas.length > n, 700);
  await sleep(80);
  return ultima(s);
}
// Margen: lo que la prueba misma demora entre pasos
const cerca = (que, ms, seg, margen = 4) => (ms >= seg * 1000 - 1500 && ms <= (seg + margen) * 1000 ? true : falla(`${que}: cerca de ${seg} s`, `${ms} ms`));

/* =========================================================
   Checks
   ========================================================= */
grupo('Pantallas y tiempo activo', async (p, s) => {
  await entrarComo(p, ANA);
  await en(p, 'inicio');
  await check('El primer envío sale a los pocos segundos', async () => {
    await p.v(`tocar(); avanzar(4)`);
    return await espera(() => s.medidas.length > 0) && s.medidas[0].visita.activoMs < 7000 ? true : falla('un envío antes de 7 s', J(s.medidas[0]));
  });
  await check('Suma en la pantalla que se ve, con su cuenta y su aparato', async () => {
    const antes = (await mandar(p, s)).pantallas.inicio;
    await p.v(`tocar(); avanzar(20); void abrir('mis-cursos')`);
    await en(p, 'mis-cursos');
    await p.v(`tocar(); avanzar(8)`);
    const m = await mandar(p, s);
    const suma = Object.values(m.pantallas).reduce((a, b) => a + b, 0);
    return pasos(() => cerca('inicio', m.pantallas.inicio - antes, 20), () => cerca('mis-cursos', m.pantallas['mis-cursos'], 8),
      () => Math.abs(suma - m.visita.activoMs) < 500 ? true : falla('que las pantallas sumen el total', `${suma} y ${m.visita.activoMs}`),
      () => m.quien === 'u-ana' && m.visita.aparato === 'computador' && m.visita.letra === 0 && m.visita.voz === false && /^[0-9a-f-]{36}$/.test(m.visita.id) ? true : falla('visita completa', J(m)));
  });
  await check('Quieta más de 60 s deja de contar', async () => {
    const antes = ultima(s).visita.activoMs;
    await p.v(`tocar(); avanzar(300)`);
    return cerca('quieta 5 min', (await mandar(p, s)).visita.activoMs - antes, 60);
  });
  await check('Quieta y sin cambios no manda nada', async () => {
    const n = s.medidas.length;
    await p.v(`avanzar(300)`);
    await sleep(200);
    return s.medidas.length === n ? true : falla('0 envíos', `${s.medidas.length - n}`);
  });
  await check('La voz del navegador sigue contando, y pegada para siempre no', async () => {
    const antes = ultima(s).visita.activoMs;
    await p.v(`tocar(); voz = true; avanzar(240)`);
    const m = await mandar(p, s);
    const r = await pasos(() => cerca('voz 4 min', m.visita.activoMs - antes, 240), () => m.visita.voz === true ? true : falla('voz: true', J(m.visita)));
    if (r !== true) return r;
    await p.v(`avanzar(1200)`);
    const total = (await mandar(p, s)).visita.activoMs - antes;
    await p.v(`voz = false`);
    return cerca('tope de 15 min', total, 900);
  });
  await check('Un audio sonando cuenta; en pausa no', async () => {
    const antes = ultima(s).visita.activoMs;
    await p.v(`tocar(); audioActual = { audio: { paused: false, ended: false, readyState: 4, pause() {} }, fin() {} }; avanzar(200)`);
    const suena = (await mandar(p, s)).visita.activoMs - antes;
    await p.v(`audioActual.audio.paused = true; avanzar(200)`);
    const pausado = (await mandar(p, s)).visita.activoMs - antes;
    await p.v(`audioActual = null; true`);
    return pasos(() => cerca('sonando', suena, 200), () => cerca('después de pausar', pausado, 200));
  });
  await check('El micrófono escuchando cuenta', async () => {
    const antes = ultima(s).visita.activoMs;
    await p.v(`tocar(); reconActual = { abort() {} }; avanzar(150); reconActual = null; true`);
    return cerca('micrófono', (await mandar(p, s)).visita.activoMs - antes, 150);
  });
  await check('Escondida no cuenta, y al esconderse manda lo pendiente al tiro', async () => {
    await p.v(`tocar(); avanzar(5)`);
    await sleep(100);
    const n = s.medidas.length;
    await p.v(`esconder(true)`);
    if (!await espera(() => s.medidas.length > n)) return 'no mandó al esconderse';
    const antes = ultima(s).visita.activoMs;
    if (await p.v(`__latidos()`)) return 'el reloj sigue andando escondida';
    await p.v(`avanzar(1); saltar(600); esconder(false); avanzar(3)`);
    return cerca('al volver', (await mandar(p, s)).visita.activoMs - antes, 3);
  });
  await check('El equipo que se durmió y la hora cambiada no suman', async () => {
    await p.v(`tocar(); avanzar(2)`);
    const m = await mandar(p, s);
    await p.v(`saltar(1200); avanzar(50)`);
    const durmio = await mandar(p, s);
    if (durmio.visita.activoMs - m.visita.activoMs > 1500) return falla('nada sumado al despertar', `${durmio.visita.activoMs - m.visita.activoMs} ms`);
    await p.v(`tocar(); avanzar(1)`);
    const a = await mandar(p, s);
    await p.v(`saltar(1000, true); avanzar(100)`);
    const b = await mandar(p, s);
    return b.visita.id === a.visita.id && b.visita.activoMs - a.visita.activoMs < 1500 ? true : falla('nada sumado al cambiar la hora', `${b.visita.activoMs - a.visita.activoMs} ms`);
  });
  await check('Tras 30 min sin actividad empieza otra visita', async () => {
    const id = ultima(s).visita.id;
    await p.v(`avanzar(2400); tocar(); avanzar(4)`);
    const m = await mandar(p, s);
    return pasos(() => m.visita.id !== id ? true : falla('otra visita', 'la misma'), () => cerca('la nueva parte de cero', m.visita.activoMs, 4), () => m.quien === 'u-ana' ? true : falla('misma persona', m.quien));
  });
  await check('Manda sola cada 30 s, con el total y no con la diferencia', async () => {
    await mandar(p, s);
    const n = s.medidas.length;
    await p.v(`tocar(); avanzar(31)`);
    await espera(() => s.medidas.length > n);
    await sleep(100);
    await p.v(`tocar(); avanzar(31)`);
    await espera(() => s.medidas.length > n + 1);
    const [a, b] = s.medidas.slice(-2);
    return s.medidas.length === n + 2 && b.visita.activoMs > a.visita.activoMs + 25000 && a.visita.id === b.visita.id ? true : falla('2 envíos con totales', `${s.medidas.length - n}: ${a.visita.activoMs}, ${b.visita.activoMs}`);
  });
});

grupo('Guía paso a paso', async (p, s) => {
  await entrarComo(p, ANA);
  await en(p, 'inicio');
  await p.v(`void abrir('guia', { guia: ${J(GUIAS[0])} })`);
  await en(p, 'guia');
  await check('Tiempo por paso, ayuda en su paso y hasta dónde llegó', async () => {
    await p.v(`tocar(); avanzar(5)`);
    let r = await clicTexto(p, 'Listo, siguiente'); if (r !== true) return r;
    await p.hasta(`__t.txt('#g-num') === 'Paso 1 de 4'`);
    await p.v(`tocar(); avanzar(10)`);
    r = await clicTexto(p, 'No entendí'); if (r !== true) return r;
    if (!await p.hasta(`__t.txt('#guia').includes('Con calma: ponga')`)) return 'no llegó la ayuda';
    r = await clicTexto(p, 'Listo, siguiente'); if (r !== true) return r;
    await p.hasta(`__t.txt('#g-num') === 'Paso 2 de 4'`);
    await p.v(`tocar(); avanzar(20)`);
    const g = (await mandar(p, s)).guias[0];
    return pasos(() => g.guiaId === 'g-pan' && g.pasosTotal === 4 && g.pasoMax === 2 && g.ayudas === 1 && g.terminada === false ? true : falla('paso 2 de 4 con 1 ayuda', J(g)),
      () => cerca('paso 1', g.pasos[1].activoMs, 10), () => g.pasos[1].ayudas === 1 ? true : falla('la ayuda en el paso 1', J(g.pasos)),
      () => cerca('paso 2', g.pasos[2].activoMs, 20), () => cerca('guía', g.activoMs, 35, 6));
  });
  await check('«Ver todos los pasos» y volver siguen la misma sesión', async () => {
    const id = ultima(s).guias[0].id;
    await p.v(`void abrir('guia-joven', { guia: ${J(GUIAS[0])} })`);
    await en(p, 'guia-joven');
    await p.v(`tocar(); avanzar(3); void abrir('guia', { guia: ${J(GUIAS[0])} })`);
    await en(p, 'guia');
    const m = await mandar(p, s);
    return m.guias.length === 1 && m.guias[0].id === id && m.guias[0].pasoMax === 2 ? true : falla('una sola sesión', J(m.guias));
  });
  await check('Al terminar queda terminada, y lo que sigue no se le suma', async () => {
    const r = await clicTexto(p, 'Seguir en el paso 2'); if (r !== true) return r;
    for (const n of [2, 3, 4]) {
      if (!await p.hasta(`__t.txt('#g-num') === 'Paso ${n} de 4' && __t.hayTexto('Listo, siguiente')`)) return `no llegó al paso ${n}`;
      await sleep(100);
      const c = await clicTexto(p, 'Listo, siguiente'); if (c !== true) return c;
    }
    const l = await en(p, 'logro'); if (l !== true) return l;
    const g = (await mandar(p, s)).guias[0];
    await p.v(`tocar(); avanzar(15)`);
    const m = await mandar(p, s);
    return pasos(() => g.terminada === true && g.pasoMax === 4 ? true : falla('terminada en el paso 4', J(g)),
      () => m.guias[0].activoMs === g.activoMs ? true : falla('el mismo tiempo de guía', `${g.activoMs} → ${m.guias[0].activoMs}`), () => cerca('logro', m.pantallas.logro, 15));
  });
});

grupo('Guía con todos los pasos', async (p, s) => {
  await entrarComo(p, null);
  await p.v(`void abrir('guia-joven', { guia: ${J(GUIAS[1])} })`);
  await en(p, 'guia-joven');
  await check('Marcar pasos mueve el paso; la pregunta suelta es de la guía; todos marcados la termina', async () => {
    await p.v(`tocar(); avanzar(6)`);
    await p.v(`document.querySelectorAll('#j2-pasos button')[0].click(); avanzar(9)`);
    await p.v(`__t.escribir('#j2-pregunta', '¿Sirve otra harina?'); __t.enviar('#j2-preguntas')`);
    if (!await p.hasta(`__t.txt('#j2-respuesta').includes('Con calma')`)) return 'no respondió la pregunta';
    const g = (await mandar(p, s)).guias[0];
    const r = await pasos(() => cerca('paso 1', g.pasos[1].activoMs, 6), () => cerca('paso 2', g.pasos[2].activoMs, 9),
      () => g.pasoMax === 2 && g.ayudas === 1 && g.pasos[1].ayudas + g.pasos[2].ayudas === 0 && !g.terminada ? true : falla('paso 2, 1 ayuda de la guía', J(g)));
    if (r !== true) return r;
    await p.v(`[1, 2, 3].forEach(i => document.querySelectorAll('#j2-pasos button')[i].click()); true`);
    const m = await mandar(p, s);
    return pasos(() => m.guias[0].terminada && m.guias[0].pasoMax === 4 ? true : falla('terminada', J(m.guias)), () => m.quien === null ? true : falla('sin token', m.quien));
  });
  await check('Nada de lo escrito viaja en la medición', () => /harina|sirve/i.test(J(s.medidas)) ? falla('sin texto de la persona', 'viaja la pregunta') : true);
});

grupo('Historias', async (p, s) => {
  await entrarComo(p, ANA);
  await en(p, 'inicio');
  await p.v(`void abrir('historias')`);
  await p.hasta(`!!document.querySelector('.hist-card')`);
  const conGesto = (expr) => p.send('Runtime.evaluate', { expression: expr, userGesture: true });
  const play = () => conGesto(`document.querySelector('.hist-play').click()`);
  const barraA = (n) => conGesto(`{ const b = document.querySelector('.hist-barra'); b.value = ${n}; b.oninput(); }`);
  await check('Cuenta lo que sonó; adelantar la barra no suma', async () => {
    await conGesto(`document.querySelector('.hist-card').click()`);
    await play();
    if (!await p.hasta(`historiaSonando && historiaSonando.audio.currentTime > 2`, 6000)) return 'el audio no sonó';
    await play();
    const a = (await mandar(p, s)).historias[0];
    if (!(a?.escuchadoMs > 1500 && a.escuchadoMs < 3000 && a.hastaPct >= 18 && a.hastaPct <= 30)) return falla('unos 2 s y 20 %', J(a));
    // Adelanta en pausa hasta el segundo 8: todavía no lo oyó
    await barraA(8);
    await sleep(400);
    await p.v(`tocar(); avanzar(1)`);
    const quieta = (await mandar(p, s)).historias[0];
    if (quieta.hastaPct !== a.hastaPct || quieta.escuchadoMs !== a.escuchadoMs) return falla('lo mismo tras adelantar', J(quieta));
    await play();
    if (!await p.hasta(`historiaSonando.audio.currentTime > 9.3`, 4000)) return 'no siguió sonando';
    await barraA(3);   // retrocede y adelanta mientras suena
    await sleep(500);
    await barraA(7);
    await sleep(500);
    await play();
    const c = (await mandar(p, s)).historias;
    return c.length === 1 && c[0].hastaPct >= 88 && c[0].hastaPct <= 98 && c[0].escuchadoMs > a.escuchadoMs + 1000 && c[0].escuchadoMs < a.escuchadoMs + 3500 ? true : falla('una sesión, ~90 % y unos 2 s más', J([a, c]));
  });
  await check('Al salir con la historia sonando, no queda nada anotado a nadie más', async () => {
    await play();
    await sleep(500);
    await p.v(`salirDeVerdad(); true`);
    await en(p, 'bienvenida');
    await p.v(`tocar(); avanzar(4)`);
    const m = await mandar(p, s);
    return m.quien === null && !m.historias.length ? true : falla('visita sin cuenta y sin historias', J(m));
  });
});

grupo('Quién es', async (p, s) => {
  await entrarComo(p, null);
  await en(p, 'bienvenida');
  await check('Entrar conserva la visita que traía sin cuenta', async () => {
    await p.v(`tocar(); avanzar(12)`);
    const anonima = await mandar(p, s);
    await p.v(`iniciarSesion(${J(ANA)}); void abrir('inicio')`);
    await en(p, 'inicio');
    await p.v(`tocar(); avanzar(5)`);
    const m = await mandar(p, s);
    return anonima.quien === null && m.quien === 'u-ana' && m.visita.id === anonima.visita.id && m.pantallas.bienvenida >= 11000 ? true : falla('la misma visita, ahora de Ana', J([anonima, m]));
  });
  await check('Al salir, lo último va con su token y antes de cerrar la sesión', async () => {
    await p.v(`tocar(); avanzar(7)`);
    await sleep(100);
    const antes = s.medidas.length;
    // El orden en que salen de la página (van juntas: la red puede cambiarlo)
    const salen = await p.v(`(() => { const f = fetch, van = []; window.fetch = (u, ...r) => { van.push(u); return f(u, ...r); }; salirDeVerdad(); window.fetch = f; return van; })()`);
    await espera(() => s.orden.includes('POST /api/salir') && s.medidas.length > antes);
    return s.medidas[antes]?.quien === 'u-ana' && J(salen) === '["/api/medir","/api/salir"]' ? true : falla('medir y después salir', J(salen));
  });
  await check('Otra persona en el mismo aparato: visita nueva, y nada de Ana con su token', async () => {
    await en(p, 'bienvenida');
    await p.v(`tocar(); avanzar(3); iniciarSesion({ id: 'u-beto', nombre: 'Beto Rojas', estadoAcceso: 'activo', token: 'u-beto', condiciones: '2026-12' }); void abrir('inicio')`);
    await en(p, 'inicio');
    await p.v(`tocar(); avanzar(9)`);
    const m = await mandar(p, s);
    const deAna = new Set(s.medidas.filter(x => x.quien === 'u-ana').map(x => x.visita.id));
    const cruzadas = s.medidas.filter(x => x.quien === 'u-beto' && deAna.has(x.visita.id));
    return m.quien === 'u-beto' && !cruzadas.length && m.visita.activoMs < 18000 ? true : falla('visita propia de Beto', J(m));
  });
  await check('Cambiar de cuenta sin salir: lo pendiente de antes sale con el token de antes', async () => {
    await p.v(`tocar(); avanzar(6)`);
    await sleep(100);
    const antes = s.medidas.length, id = ultima(s).visita.id;
    await p.v(`iniciarSesion(${J(ANA)}); true`);
    await espera(() => s.medidas.length > antes);
    await p.v(`tocar(); avanzar(2)`);
    const m = await mandar(p, s);
    return s.medidas[antes].quien === 'u-beto' && s.medidas[antes].visita.id === id && m.quien === 'u-ana' && m.visita.id !== id ? true : falla('Beto con Beto y Ana con Ana', J(s.medidas.slice(antes)));
  });
  await check('Entrar con una cuenta que no participa: deja de medir', async () => {
    await p.v(`salirDeVerdad(); true`);
    await sleep(200);
    const n = s.medidas.length;
    await p.v(`iniciarSesion({ id: 'u-beto', nombre: 'Beto Rojas', estadoAcceso: 'activo', token: 'u-beto', medicion: false, condiciones: '2026-12' }); tocar(); avanzar(60); MEDICION.enviar(); true`);
    await sleep(200);
    const de = s.medidas.slice(n).filter(x => x.quien === 'u-beto').length;
    await p.v(`iniciarSesion(${J(ANA)}); true`);
    return de ? falla('0 envíos', String(de)) : true;
  });
  await check('Al cerrar la página de verdad, lo último alcanza a llegar', async () => {
    await p.v(`tocar(); avanzar(11)`);
    await sleep(100);
    const antes = s.medidas.length;
    await p.v(`tocar(); avanzar(2)`);
    await p.send('Page.navigate', { url: 'about:blank' });
    await espera(() => s.medidas.length > antes);
    return s.medidas.length > antes && ultima(s).quien === 'u-ana' ? true : falla('un envío con el token de Ana', J(s.medidas.slice(antes)));
  });
});

grupo('Por dónde llegó', async (p, s) => {
  for (const [ruta, origen, campana] of [['/', 'directo', null], ['/?guia=g-pan&utm_source=whatsapp', 'whatsapp', null], ['/?utm_source=facebook&utm_campaign=Feria%20Maipú%202026', 'redes', 'feria-maip-2026'],
    ['/?codigo=LAREINA', 'convenio', null], ['/?historia=h-1', 'compartido', null], ['/?utm_source=radio', 'campana', null]]) {
    await check(`${ruta} → ${origen}`, async () => {
      await entrarComo(p, null, ruta);
      await p.v(`tocar(); avanzar(5)`);
      const m = await mandar(p, s);
      return m?.visita.origen === origen && m.visita.campana === campana ? true : falla(J([origen, campana]), J(m?.visita));
    });
  }
});

grupo('Eventos', async (p, s) => {
  await entrarComo(p, null);
  const tipos = () => (ultima(s)?.eventos || []).map(e => e.tipo);
  await check('Registro: empieza una vez, con cada pregunta como pantalla', async () => {
    await p.v(`empezarRegistro(); true`);
    await p.hasta(`__t.txt('#reg-num').startsWith('Pregunta 1') && !!document.querySelector('#registro [data-escribir]').onsubmit`);
    await p.v(`tocar(); avanzar(5); __t.escribir('#registro [data-campo]', 'Carla Pérez'); __t.enviar('#registro [data-escribir]')`);
    if (!await p.hasta(`__t.txt('#reg-num').startsWith('Pregunta 2')`)) return 'no pasó a la comuna';
    await p.v(`tocar(); avanzar(5); empezarRegistro(); true`);
    await sleep(200);
    const m = await mandar(p, s);
    return m.pantallas['registro-nombre'] > 4000 && m.pantallas['registro-comuna'] > 4000 && J(tipos()) === '["registro_empezado"]' && !/Carla/.test(J(s.medidas)) ? true : falla('nombre y comuna aparte, un evento', J(m));
  });
  await check('Buscar sin resultado y empezar a enseñar', async () => {
    await p.v(`iniciarSesion(${J(ANA)}); void abrir('jovenes')`);
    await en(p, 'jovenes');
    await p.hasta(`!!document.querySelector('#lista-jovenes .gcard')`);
    await p.v(`__t.escribir('#buscador', 'pan'); document.querySelector('#buscador').dispatchEvent(new Event('change', { bubbles: true }))`);
    await p.v(`__t.escribir('#buscador', 'zanahoria secreta'); document.querySelector('#buscador').dispatchEvent(new Event('change', { bubbles: true }))`);
    await p.v(`void abrir('aprender', { pregunta: 'zanahoria secreta' })`);
    await p.hasta(`__t.txt('#d1-dice').includes('Todavía no tengo')`);
    await p.v(`void abrir('ensenar')`);
    await p.hasta(`__t.P() === 'ensenar' && !!document.querySelector('#transcripcion').oninput`);
    await p.v(`__t.escribir('#transcripcion', 'hola'); __t.escribir('#transcripcion', 'hola qué tal')`);
    await mandar(p, s);
    return J(tipos()) === '["registro_empezado","busqueda_con_resultado","busqueda_sin_resultado","busqueda_sin_resultado","ensenar_empezado"]' && !/zanahoria/.test(J(s.medidas)) ? true : falla('3 búsquedas y 1 enseñar, sin el texto', J(tipos()));
  });
});

grupo('No participar', async (p, s) => {
  await entrarComo(p, ANA);
  await en(p, 'inicio');
  await p.v(`tocar(); avanzar(5)`);
  await mandar(p, s);
  await p.v(`void abrir('ajustes')`);
  await en(p, 'ajustes');
  await sleep(300);
  await check('El interruptor viene encendido y se puede tocar (48 px, letra de 18 o más)', async () => {
    const m = await p.v(`(() => { const i = document.querySelector('#pc-medicion'), f = i.closest('label'); return { on: i.checked, alto: f.offsetHeight, letra: Math.min(...[...f.querySelectorAll('.aj-t, .aj-x')].map(e => parseFloat(getComputedStyle(e).fontSize))) }; })()`);
    return m.on && m.alto >= 48 && m.letra >= 18 ? true : falla('encendido, ≥48 y ≥18', J(m));
  });
  await check('Si no se pudo guardar, vuelve a quedar encendido', async () => {
    s.falla = 'No pude guardar.';
    await p.v(`__t.clic('#pc-medicion')`);
    const ok = await p.hasta(`document.querySelector('#pc-medicion').checked && __t.txt('#pc-dice').includes('No pude guardar')`);
    s.falla = null;
    return ok ? true : 'no volvió a encenderse';
  });
  await check('Apagado: no manda nada más, tampoco al recargar', async () => {
    await sleep(200);
    await p.v(`__t.clic('#pc-medicion')`);
    if (!await p.hasta(`__t.txt('#pc-dice').includes('ya no medimos')`)) return 'no lo confirmó';
    const n = s.medidas.length;
    await p.v(`tocar(); avanzar(90); MEDICION.enviar(); void abrir('inicio')`);
    await en(p, 'inicio');
    await p.v(`tocar(); avanzar(90); esconder(true); esconder(false)`);
    await p.recargar();
    await p.v(`tocar(); avanzar(90); MEDICION.enviar(); true`);
    await sleep(300);
    return s.medicion['u-ana'] === false && s.medidas.length === n ? true : falla('0 envíos', `${s.medidas.length - n}`);
  });
  await check('Encendido de nuevo: parte de cero con otra visita', async () => {
    const id = ultima(s).visita.id;
    await p.v(`void abrir('ajustes')`);
    await en(p, 'ajustes');
    await sleep(300);
    if (await p.v(`document.querySelector('#pc-medicion').checked`)) return 'aparecía encendido';
    await p.v(`__t.clic('#pc-medicion')`);
    await p.hasta(`__t.txt('#pc-dice').includes('Gracias')`);
    await p.v(`tocar(); avanzar(6)`);
    const m = await mandar(p, s);
    return m.visita.id !== id && m.visita.activoMs < 11000 ? true : falla('otra visita de unos 6 s', J(m));
  });
  await check('Lo apagó en otro aparato: se respeta al abrir Mi inicio', async () => {
    s.medicion['u-ana'] = false;
    await p.v(`void abrir('inicio')`);
    if (!await p.hasta(`usuario.medicion === false`)) return 'no leyó la cuenta';
    await sleep(150);
    const n = s.medidas.length;
    await p.v(`tocar(); avanzar(90); MEDICION.enviar(); true`);
    await sleep(200);
    return s.medidas.length === n ? true : falla('0 envíos', `${s.medidas.length - n}`);
  });
  await check('…y en este aparato también vale después de salir de la cuenta', async () => {
    const n = s.medidas.length;
    await p.v(`cerrarSesion(); void abrir('bienvenida')`);
    await en(p, 'bienvenida');
    await p.v(`tocar(); avanzar(90); MEDICION.enviar(); true`);
    await sleep(200);
    return s.medidas.length === n ? true : falla('0 envíos', `${s.medidas.length - n}`);
  });
  await check('Sin cuenta: se apaga y se enciende en la página de privacidad', async () => {
    await p.send('Page.navigate', { url: p.base + '/privacidad.html' });
    if (!await p.hasta(`document.querySelector('#no-medir')?.textContent === 'Volver a medir en este aparato' && !document.querySelector('#no-medir').hidden`)) return 'no salió apagada';
    await p.v(`document.querySelector('#no-medir').click()`);
    const encendida = await p.v(`localStorage.getItem('saberes-medicion') === null && document.querySelector('#no-medir').textContent === 'No medir en este aparato'`);
    await p.v(`document.querySelector('#no-medir').click()`);
    return encendida && await p.v(`localStorage.getItem('saberes-medicion') === 'no' && /ya no medimos/.test(document.querySelector('#no-medir-dice').textContent)`) ? true : 'no cambió';
  });
});

grupo('Modos simulados', async (p, s) => {
  for (const ruta of ['/?mock=1', '/?demo=1', '/?recorrido=1']) {
    await check(`${ruta} no mide nada`, async () => {
      await entrarComo(p, ruta === '/?demo=1' ? ANA : null, ruta);
      await p.v(`tocar(); avanzar(120); MEDICION.enviar(); esconder(true); true`);
      await sleep(300);
      return s.medidas.length === 0 && await p.v(`__latidos()`) === 0 ? true : falla('0 envíos y sin reloj', J(s.medidas));
    });
  }
});

grupo('Si la medición falla', async (p, s) => {
  await entrarComo(p, ANA);
  await en(p, 'inicio');
  await sleep(300);
  const tranquila = () => p.v(`[__t.P(), !!usuario, !__t.ve(document.querySelector('#aviso-conexion')), ![...document.querySelectorAll('.aviso-error')].some(__t.ve)].join()`);
  for (const estado of [401, 429, 500, 'corte']) {
    await check(`Con ${estado}: la persona no ve nada, y no insiste al tiro`, async () => {
      s.estadoMedir = estado;
      const n = s.medidas.length;
      await p.v(`tocar(); avanzar(31)`);
      if (!await espera(() => s.medidas.length > n)) return 'nunca mandó';
      await sleep(200);
      const m = s.medidas.length;
      await p.v(`tocar(); avanzar(31)`);
      await sleep(200);
      const bien = await tranquila();
      const insistio = s.medidas.length - m;
      // Se recupera solo: pasada la espera, llega el total
      s.estadoMedir = 200;
      for (let i = 0; i < 40 && s.medidas.length === m + insistio; i++) { await p.v(`tocar(); avanzar(5)`); await sleep(40); }
      await sleep(100);
      return bien === "inicio,true,true,true" && !insistio && s.medidas.length === m + 1 ? true : falla('callada, sin insistir y después al día', `tranquila: ${bien} · de más: ${insistio} · después: ${s.medidas.length - m}`);
    });
  }
});

grupo('Mi hogar es otra página', async (p, s) => {
  // Como la persona: el botón de Mi inicio (abrir('hogar')). La casa se arma sola y después parte el contador
  const enLaCasa = () => p.hasta(`location.pathname.startsWith('/hogar') && !!window.MEDICION && document.body.dataset.letra !== undefined`);
  const aLaCasa = async () => { await p.v(`void abrir('hogar'); true`); await enLaCasa(); await sleep(150); };
  const atras = async () => {
    await p.v(`history.back(); true`);
    await p.hasta(`location.pathname === '/' && document.readyState === 'complete' && !!window.MEDICION`);
    await sleep(700);   // la página se recarga sola al volver
    await en(p, 'inicio');
  };
  await entrarComo(p, ANA);
  await en(p, 'inicio');
  await p.v(`tocar(); avanzar(10)`);
  const antes = await mandar(p, s);
  await check('Ir a la casa sigue la misma visita, con su cuenta, y suma su propio tiempo', async () => {
    await aLaCasa();
    await p.v(`tocar(); avanzar(12)`);
    const m = await mandar(p, s);
    return pasos(() => m.visita.id === antes.visita.id && m.quien === 'u-ana' ? true : falla('la misma visita de Ana', J([antes.visita.id, m.visita.id, m.quien])),
      () => cerca('hogar-casa', m.pantallas['hogar-casa'], 12), () => (m.pantallas.inicio >= antes.pantallas.inicio ? true : falla('que no se pierda Inicio', J(m.pantallas))));
  });
  await check('Mirar una cosa y el barrio se anotan aparte, sin decir cuál cosa', async () => {
    await p.v(`document.body.dataset.modo = 'cosa'; true`); await p.v(`tocar(); avanzar(5)`);
    await p.v(`document.body.dataset.modo = 'barrio'; true`); await p.v(`tocar(); avanzar(6)`);
    const m = await mandar(p, s);
    return pasos(() => cerca('hogar-cosa', m.pantallas['hogar-cosa'], 5), () => cerca('hogar-barrio', m.pantallas['hogar-barrio'], 6),
      () => Object.keys(m.pantallas).every((k) => ['bienvenida', 'inicio', 'hogar-casa', 'hogar-cosa', 'hogar-barrio'].includes(k)) ? true : falla('solo esas pantallas', J(m.pantallas)));
  });
  await check('Volver con «atrás» también es la misma visita, y no queda el token en la pestaña', async () => {
    const enCasa = ultima(s);
    await atras();
    await p.v(`tocar(); avanzar(5)`);
    const m = await mandar(p, s), guardado = await p.v(`sessionStorage.getItem('saberes-visita')`);
    return pasos(() => m.visita.id === antes.visita.id ? true : falla('la misma visita', J([antes.visita.id, m.visita.id])),
      () => m.visita.activoMs > enCasa.visita.activoMs && m.pantallas['hogar-barrio'] ? true : falla('que siga sumando desde la casa', J(m)),
      () => guardado === null ? true : falla('nada guardado', guardado));
  });
  await check('Ir y volver tres veces sigue siendo una visita', async () => {
    for (let i = 0; i < 2; i++) { await aLaCasa(); await p.v(`tocar(); avanzar(4)`); await mandar(p, s); await atras(); await p.v(`tocar(); avanzar(4)`); await mandar(p, s); }
    const ids = new Set(s.medidas.filter((m) => m.pantallas['hogar-casa']).map((m) => m.visita.id));
    return ids.size === 1 ? true : falla('1 visita con la casa', `${ids.size}`);
  });
  await check('Más de 30 minutos después, la casa es otra visita', async () => {
    const id = ultima(s).visita.id;
    await p.v(`sessionStorage.setItem('saberes-visita', JSON.stringify({ casa: true, sin: 31 * 60 * 1000, dejada: Date.now(), visita: { id: 'vieja' } })); true`);
    await p.v(`window.addEventListener('pagehide', () => { const d = JSON.parse(sessionStorage.getItem('saberes-visita')); d.dejada -= 31 * 60 * 1000; sessionStorage.setItem('saberes-visita', JSON.stringify(d)); }); true`);
    await aLaCasa();
    await p.v(`tocar(); avanzar(5)`);
    const m = await mandar(p, s);
    return m.visita.id !== id && !m.pantallas.inicio ? true : falla('otra visita', J(m));
  });
  await check('Si otra persona entra en ese aparato, no hereda la visita', async () => {
    const id = ultima(s).visita.id;
    await p.v(`localStorage.setItem('saberes-sesion', ${J(J({ ...ANA, id: 'u-beto', token: 'u-beto', nombre: 'Beto Rojas' }))}); true`);
    await p.v(`location.assign('/'); true`);
    await p.hasta(`location.pathname === '/' && document.readyState === 'complete' && !!window.MEDICION`);
    await p.v(`tocar(); avanzar(5)`);
    const m = await mandar(p, s);
    return m.quien === 'u-beto' && m.visita.id !== id && !m.pantallas['hogar-casa'] ? true : falla('una visita nueva de Beto', J(m));
  });
  await check('Con la medición apagada, la casa no manda nada', async () => {
    await p.v(`localStorage.setItem('saberes-sesion', ${J(J({ ...ANA, medicion: false }))}); true`);
    await p.v(`location.assign('/hogar/index.html'); true`);
    await enLaCasa();
    await sleep(150);
    const n = s.medidas.length;
    await p.v(`tocar(); avanzar(40); MEDICION.enviar(); true`);
    await sleep(200);
    return s.medidas.length === n ? true : falla('0 envíos', J(ultima(s)));
  });
  await check('Apagada en este aparato: tampoco se mide mientras la página se demora en saber quién es', async () => {
    await p.v(`localStorage.setItem('saberes-medicion', 'no'); true`);
    const n = s.medidas.length;
    await p.send('Page.navigate', { url: `${p.base}/solo-medicion.html` });
    await p.hasta(`location.pathname === '/solo-medicion.html' && !!window.MEDICION`);
    await p.v(`tocar(); avanzar(60); MEDICION.enviar(); true`);
    await sleep(200);
    return s.medidas.length === n ? true : falla('0 envíos', J(ultima(s)));
  });
  await check('Sin acceso o si la casa no abre, no cuenta como que la vio', async () => {
    await p.v(`localStorage.removeItem('saberes-medicion'); localStorage.setItem('saberes-sesion', ${J(J(ANA))}); true`);
    s.sinCasa = true;
    const n = s.medidas.length;
    await p.send('Page.navigate', { url: `${p.base}/hogar/index.html` });
    await p.hasta(`location.pathname === '/' && !!window.MEDICION`);
    await p.v(`tocar(); avanzar(5)`);
    await mandar(p, s);
    return s.medidas.slice(n).every((m) => !m.pantallas['hogar-casa']) ? true : falla('nada de la casa', J(ultima(s)));
  });
});

grupo('Navegador antiguo y visitas enormes', async (p, s) => {
  await p.send('Page.addScriptToEvaluateOnNewDocument', { source: `if (location.protocol.startsWith('http')) {
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('bloqueado'); } });
  }` });
  await p.ir('/');
  await check('Sin randomUUID ni almacenamiento, igual mide y la página anda', async () => {
    await p.v(`tocar(); avanzar(5)`);
    const m = await mandar(p, s);
    return m && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(m.visita.id) && await p.P() === 'bienvenida' ? true : falla('una visita con uuid', J(m));
  });
  await check('Una visita enorme cabe en los topes, y todo termina llegando', async () => {
    await p.v(`(() => {
      const abc = 'abcdefghijklmnopqrstuvwxyz';
      Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });   // todo junto, sin ir mandando
      for (let i = 0; i < 45; i++) {
        MEDICION.pantalla('pantalla-' + abc[i % 26] + (i > 25 ? 'z' : ''));
        MEDICION.guia({ id: 'g-larguisima-' + i + '-' + abc + abc, pasos: Array(60).fill('x') });
        for (let k = 1; k <= 70; k++) { MEDICION.paso(k, 60); saltar(2); tocar(); }
      }
      for (let i = 0; i < 50; i++) MEDICION.evento('busqueda_sin_resultado');
      delete navigator.onLine;
    })()`);
    for (let i = 0; i < 4; i++) await mandar(p, s);
    const medidas = s.medidas.map(x => [x.bytes, Object.keys(x.pantallas).length, x.guias.length, x.eventos.length, Math.max(0, ...x.guias.map(g => Math.max(0, ...Object.keys(g.pasos))))]);
    const guias = new Set(s.medidas.flatMap(x => x.guias.map(g => g.guiaId)));
    return medidas.every(([b, pa, g, e, k]) => b < 64000 && pa <= 40 && g <= 30 && e <= 30 && k <= 60) && Math.max(...medidas.map(x => x[0])) > 40000 && guias.size === 30
      ? true : falla('<64 KB, ≤40, ≤30, ≤30, ≤60 y las 30 guías', `${guias.size} guías · ${J(medidas.slice(-5))}`);
  });
});

const salida = await correr(GRUPOS, { base: `medicion.js con una API de mentira (puertos desde ${puerto})` });
servidores.forEach(s => s.cerrar());
process.exit(salida);
