// Prueba los indicadores del equipo (public/admin-tablero.js) en un Chrome sin ventana, con la CSP de verdad y una
// API de mentira que usa el mismo cálculo del backend. No necesita base.
//   npm run probar-indicadores · FOTOS=<carpeta> guarda una captura de cada sección
import { createServer } from 'node:http';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { J, check, correr } from './chrome.mjs';
process.env.DATABASE_URL ||= 'postgres://prueba@localhost:1/prueba'; // no se conecta
const { calcular, DIA } = await import('../../backend/src/indicadores.js');
const { datosDeEjemplo, bienestarDeEjemplo } = await import('../../backend/src/ejemplo.js');
const { leerFiltros } = await import('../../backend/src/rutas/indicadores.js');

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '../..'), CLAVE = 'llave-de-prueba-del-equipo';
const CABECERAS = JSON.parse(readFileSync(join(RAIZ, 'vercel.json'), 'utf8')).headers.find(h => h.source === '/(.*)').headers.filter(h => h.key !== 'Strict-Transport-Security')
  .map(h => ({ ...h, value: h.value.replace('; upgrade-insecure-requests', '') }));
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const AHORA = Math.floor(Date.now() / DIA) * DIA, VACIO = Object.fromEntries(Object.keys(datosDeEjemplo(AHORA)).map(k => [k, k === 'desde' ? null : []]));
const MALO = '<img src=x onerror="window.__roto=1">';
const estado = { modo: 'vacio', pedidos: [], acciones: 0 };
const guiaPendiente = { id: 'g-1', titulo: 'Pan', categoria: 'cocina', autor: 'Rosa', materiales: [], pasos: ['a'], ayudas: [], consejos: [], advertencias: [], dudas: [], creado_en: new Date().toISOString() };
const API = {
  '/api/admin': () => estado.soloMira ? { __status: 403, error: 'Con su llave puede ver los indicadores, no la bandeja.', soloIndicadores: true } : ({ cifras: {}, guias: [guiaPendiente], lecciones: [], alarmas: [], publicadas: [] }),
  '/api/admin-accion': () => { estado.acciones++; return { ok: true }; },
  '/api/admin-bienestar': () => ({ minimo: 10, participantes: null }),
  '/api/admin-indicadores': b => {
    estado.pedidos.push(b);
    if (estado.modo === 'falla') return null;
    if (b.ejemplo) return { ejemplo: true, ...calcular(datosDeEjemplo(AHORA), leerFiltros(b), AHORA), bienestar: bienestarDeEjemplo(AHORA) };
    if (estado.modo === 'vacio') return { ejemplo: false, ...calcular(VACIO, leerFiltros(b)) };
    const d = datosDeEjemplo(AHORA); // reales de mentira, con un título escrito por alguien con malas intenciones
    return { ejemplo: false, ...calcular({ ...d, desde: AHORA - 5 * DIA, guias: d.guias.map((g, i) => i === 14 ? { ...g, titulo: estado.titulo || MALO } : g), historias: d.historias.map(h => ({ ...h, titulo: MALO })) }, leerFiltros(b), AHORA) };
  }
};
const srv = createServer((req, res) => {
  const trozos = [];
  req.on('data', t => trozos.push(t)).on('end', () => {
    const ruta = new URL(req.url, 'http://x').pathname;
    for (const { key, value } of CABECERAS) res.setHeader(key, value);
    if (API[ruta]) {
      const ok = req.headers.authorization === `Admin ${CLAVE}`, d = ok ? API[ruta](trozos.length ? JSON.parse(Buffer.concat(trozos)) : {}) : { error: 'Esa llave no es la del equipo.' };
      res.writeHead(!ok ? 401 : d ? d.__status || 200 : 500, { 'Content-Type': 'application/json' });
      return res.end(J(d || { error: 'Algo falló en el servidor.' }));
    }
    const archivo = join(RAIZ, 'public', ruta);
    if (!archivo.startsWith(join(RAIZ, 'public')) || !extname(archivo) || !existsSync(archivo)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TIPOS[extname(archivo)] || 'application/octet-stream' });
    res.end(readFileSync(archivo));
  });
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${srv.address().port}`;

const LISTO = `!!document.querySelector('#tb-vista:not([aria-busy])')?.children.length`;
const clic = (p, sel) => p.v(`(() => { const b = [...document.querySelectorAll(${J(sel)})].find(__t.ve); b?.click(); return !!b; })()`);
const texto = (p, sel = '#tb-vista') => p.v(`document.querySelector(${J(sel)})?.innerText || ''`);
const SECCIONES = ['resumen', 'llegada', 'personas', 'territorio', 'tiempo', 'guias', 'historias', 'whatsapp', 'aprendizaje', 'impacto', 'negocio', 'convenios', 'operacion'];
// Por el menú, o por la lista que lo reemplaza en el celular
const irA = (p, s) => p.v(`(() => { const b = document.querySelector('.tb-riel [data-ver=${s}]'), l = document.querySelector('[data-ir]'); if (__t.ve(b)) b.click(); else if (__t.ve(l)) { l.value = '${s}'; l.dispatchEvent(new Event('change', { bubbles: true })); } return document.querySelector('.tb h1').innerText; })()`);
// Nada se sale de la pantalla, ni un texto de su tarjeta, ni quedó «undefined» o «NaN» a la vista
const SANO = `(() => { const m = [];
  if (document.documentElement.scrollWidth > innerWidth + 1) m.push('la página se sale de lado');
  for (const e of document.querySelectorAll('.tb-k b, .tb-k p, .tb-k span, .tb-c h2, .tb-b em, .tb-b > span:first-child, .tb-ad em, .tb-frase, .tb-cal span')) if (__t.ve(e) && e.scrollWidth > e.clientWidth + 1) m.push('cortado: ' + e.textContent);
  const t = document.querySelector('.tb').innerText.match(/undefined|NaN|null|Infinity|\\[object/); if (t) m.push('dice ' + t[0]);
  return m.slice(0, 5).join(' · ') || true; })()`;

async function entrar(p, hash = '') {
  await p.send('Page.navigate', { url: `${base}/admin.html${hash}` });
  if (!await p.hasta(`!!window.__t && !!document.querySelector('#clave') && __t.ve(document.querySelector('#clave'))`, 8000)) throw new Error('no apareció la entrada');
  await p.v(`document.querySelector('#clave').value = ${J(CLAVE)}; document.querySelector('#form-entrar button').click(); true`);
  if (!await p.hasta(`__t.ve(document.querySelector('#vista-panel'))`)) throw new Error('no entró al panel');
}
async function foto(p, nombre) {
  if (!process.env.FOTOS) return;
  const { result: m } = await p.send('Page.getLayoutMetrics');
  const r = await p.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: m.cssContentSize.width, height: m.cssContentSize.height, scale: 1 } });
  writeFileSync(join(process.env.FOTOS, `${nombre}.png`), Buffer.from(r.result.data, 'base64'));
}
const abrir = async p => { await entrar(p); await clic(p, '[data-vista=indicadores]'); if (!await p.hasta(LISTO)) throw new Error('no cargaron los indicadores'); };
const conEjemplo = async p => { await irA(p, 'resumen'); await clic(p, '.tb-seg [data-ejemplo="1"]'); if (!await p.hasta(`document.querySelector('.tb-aviso').innerText.includes('inventadas') && ${LISTO} && !!document.querySelector('.tb-l path')`)) throw new Error('no cargó el ejemplo'); };

const secciones = tam => async p => {
  await abrir(p);
  await foto(p, `${tam}-vacio`);
  await check(`Sin datos: se entiende y nada se rompe (${tam})`, async () => { for (const s of SECCIONES) { await irA(p, s); const r = await p.v(SANO); if (r !== true) return `${s}: ${r}`; } return (await texto(p, '.tb-aviso')).includes('Todavía no hay ninguna visita'); });
  await conEjemplo(p);
  for (const s of SECCIONES) await check(`${s} (${tam})`, async () => { await irA(p, s); await foto(p, `${tam}-${s}`); return p.v(SANO); });
};

const fallas = await correr([
  { nombre: 'Escritorio', opciones: { ancho: 1440, alto: 900 }, fn: secciones('escritorio') },
  { nombre: 'Celular', opciones: { ancho: 390, alto: 844 }, fn: secciones('celular') },
  { nombre: 'Uso', opciones: { ancho: 1280, alto: 900 }, fn: async p => {
    await abrir(p);
    await check('La tecla A no aprueba una guía que no se está viendo', async () => { await p.v(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true })); document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', bubbles: true })); true`); return estado.acciones === 0; });
    await conEjemplo(p);
    await check('Filtrar por región desde un gráfico, y quitarlo', async () => {
      const antes = await texto(p, '.tb-cuenta');
      await clic(p, '#tb-vista [data-region]');
      if (!await p.hasta(`document.querySelector('.tb-chips [data-quitar=region]') && document.querySelector('.tb-cuenta').innerText !== ${J(antes)}`)) return 'no filtró';
      await clic(p, '[data-quitar=region]');
      return await p.hasta(`document.querySelector('.tb-cuenta').innerText === ${J(antes)}`) || 'no volvió a lo de antes';
    });
    await check('Buscar una comuna chica: avisa que son muy pocas', async () => {
      await clic(p, '.tb-lupa'); await p.v(`__t.escribir('.tb-busca', 'punta arenas')`); await clic(p, '.tb-res button');
      if (!await p.hasta(`document.querySelector('.tb-chips').innerText.includes('Punta Arenas') && ${LISTO}`)) return 'no filtró';
      await p.v(`(() => { const s = document.querySelector('[data-f=dias]'); s.value = '7'; s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
      if (!await p.hasta(`document.querySelector('#tb-vista').innerText.includes('Muy pocas personas')`)) return (await texto(p)).slice(0, 80);
      await clic(p, '[data-limpiar-todo]');
      return p.hasta(`!!document.querySelector('.tb-k')`);
    });
    await check('Ficha de una guía', async () => { await irA(p, 'guias'); await clic(p, '#tb-vista [data-guia]'); await foto(p, 'ficha'); const t = await texto(p, 'dialog.ficha'); await clic(p, 'dialog.ficha [data-cerrar]'); return /Paso a paso/i.test(t) || t.slice(0, 80); });
    await check('Un título con código se ve como texto', async () => {
      estado.modo = 'reales'; await clic(p, '.tb-seg [data-ejemplo="0"]');
      if (!await p.hasta(`document.querySelector('.tb-aviso').innerText.includes('Se mide desde')`)) return 'no volvió a los reales';
      for (const s of SECCIONES) await irA(p, s);
      await irA(p, 'guias'); const se = (await texto(p)).includes('<img');
      return se && !await p.v(`!!window.__roto || !!document.querySelector('.tb img')`);
    });
    await check('Si falla, lo dice y no deja cifras viejas', async () => {
      estado.modo = 'falla'; await clic(p, '#actualizar');
      if (!await p.hasta(`document.querySelector('#tb-vista').innerText.includes('No pude traer')`)) return 'no avisó';
      if (await p.v(`!!document.querySelector('.tb-k')`)) return 'quedaron cifras';
      estado.modo = 'reales'; await clic(p, '[data-reintentar]');
      return p.hasta(`!!document.querySelector('.tb-k')`);
    });
    await check('Descargar para Excel: con acentos, separado por ; y sin fórmulas', async () => {
      await p.v(`window.__blob = null; const u = URL.createObjectURL; URL.createObjectURL = b => { window.__blob = b; return u.call(URL, b); }; HTMLAnchorElement.prototype.click = function () { window.__archivo = this.download; }; true`);
      estado.titulo = '=HYPERLINK("http://malo")'; await clic(p, '#actualizar'); await p.hasta(LISTO); await irA(p, 'guias');
      await p.hasta(`document.querySelector('#tb-vista').innerText.includes('=HYPERLINK')`);
      await clic(p, '[data-bajar]');
      const t = await p.v(`window.__blob.arrayBuffer().then(b => [new Uint8Array(b).slice(0, 3).join(), new TextDecoder().decode(b), window.__archivo])`);
      estado.titulo = null;
      if (t[0] !== '239,187,191') return 'sin la marca de acentos: ' + t[0];
      if (!/^saberes-guias-\d{4}-\d{2}-\d{2}\.csv$/.test(t[2])) return t[2];
      if (/(^|;)"[=@]/m.test(t[1])) return 'quedó una fórmula';
      return /"Guías publicadas";"\d+"/.test(t[1]) && t[1].includes(`"'=HYPERLINK(""http://malo"")`) || t[1].slice(0, 300);
    });
    await check('Tocar un convenio deja todo filtrado por esa organización', async () => {
      await conEjemplo(p); await irA(p, 'convenios'); await clic(p, '#tb-vista [data-convenio]');
      if (!await p.hasta(`document.querySelector('.tb h1').innerText === 'Resumen' && document.querySelector('.tb-chips').innerText.includes('Municipalidad') && ${LISTO}`)) return 'no filtró';
      await clic(p, '[data-quitar=convenio]'); await clic(p, '.tb-seg [data-ejemplo="0"]');
      return p.hasta(`!document.querySelector('[data-quitar=convenio]') && ${LISTO}`);
    });
    await check('Volver a la bandeja, y salir borra las cifras', async () => {
      await clic(p, '[data-vista=bandeja]');
      if (!await p.v(`__t.ve(document.querySelector('#bandeja')) && !__t.ve(document.querySelector('#tablero'))`)) return 'no volvió a la bandeja';
      await clic(p, '[data-vista=indicadores]'); await p.hasta(LISTO); await clic(p, '#salir');
      return p.v(`__t.ve(document.querySelector('#clave')) && !document.querySelector('.tb-k')`);
    });
    await check('Una llave que solo mira ve los indicadores y no la bandeja', async () => {
      estado.soloMira = true; await entrar(p);
      if (!await p.hasta(LISTO)) return 'no cargaron los indicadores';
      const r = await p.v(`[__t.ve(document.querySelector('.vistas')), __t.ve(document.querySelector('#bandeja')), document.title].join()`);
      await clic(p, '#salir'); estado.soloMira = false;
      return r === 'false,false,SABERES · Indicadores' || r;
    });
  } },
], { base });
srv.close();
process.exit(fallas);
