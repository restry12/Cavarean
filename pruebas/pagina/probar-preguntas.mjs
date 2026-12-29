// Prueba las preguntas de aprendizaje (public/preguntas.js) en un Chrome sin ventana.
//
//   npm run probar-preguntas
//   SOLO=inicio npm run probar-preguntas        solo los grupos con ese nombre
//   FOTOS=/una/carpeta npm run probar-preguntas  además guarda una foto de cada pantalla
//
// En modo simulado (?mock=1) y, para las fallas, con una página y una API de mentira locales.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { J, check, clic, clicTexto, contiene, correr, en, falla, pasos, servirPagina, sleep } from './chrome.mjs';

// Un archivo de public/, y nada de afuera (ni con «%2e%2e/»)
function dentroDePublica(ruta) {
  const raiz = resolve(PUBLICA), archivo = resolve(raiz, '.' + (ruta === '/' ? '/index.html' : decodeURIComponent(ruta)));
  if (!archivo.startsWith(raiz + sep)) throw new Error('fuera de public/');
  return archivo;
}
process.setMaxListeners(0);   // un Chrome por grupo, y cada uno se cierra al salir
const FOTOS = process.env.FOTOS;
if (FOTOS) mkdirSync(FOTOS, { recursive: true });
async function foto(p, nombre) {
  if (!FOTOS) return;
  await sleep(250);
  const r = await p.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(FOTOS, nombre + '.png'), Buffer.from(r.result.data, 'base64'));
}

const GUIA = 'g-videollamada';   // seis pasos, y no es de Rosa
const RESPUESTAS = `JSON.parse(localStorage.getItem('saberes-mock-respuestas') || '{}')`;
const PREGUNTA = `__t.ve(document.querySelector('.saber .saber-opciones .btn'))`;
const noCabe = `(() => {
  const malos = [];
  if (document.documentElement.scrollWidth > document.documentElement.clientWidth) malos.push('la página se desborda: ' + document.documentElement.scrollWidth + ' > ' + document.documentElement.clientWidth);
  for (const e of document.querySelectorAll('.saber, .saber button, .saber h2, .saber p')) {
    if (!__t.ve(e)) continue;
    const r = e.getBoundingClientRect(), t = e.innerText.trim().slice(0, 30);
    if (r.left < -1 || r.right > document.documentElement.clientWidth + 1) malos.push('se sale: ' + t);
    if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2) malos.push('cortado: ' + t);
    if (e.matches('button') && r.height < 48) malos.push('menos de 48 px: ' + t);
    if (t && parseFloat(getComputedStyle(e).fontSize) < 18) malos.push('letra bajo 18 px: ' + t);
  }
  return malos;
})()`;
const cabe = async (p) => { const m = await p.v(noCabe); return m.length ? m.join(' · ') : true; };

// «Ahora no» se ve sin tener que bajar: no lo tapa la barra de abajo
const ahoraNoALaVista = async (p) => (await p.v(`(() => { const r = document.querySelector('.saber-no').getBoundingClientRect(); return !!document.elementFromPoint(r.left + r.width / 2, r.bottom - 4)?.closest('.saber-no'); })()`)) ? true : '«Ahora no» quedó tapado';

/* ---------- Pasos de una persona ---------- */
// Con sesión de Rosa y sin nada respondido; certificados: los que «ya tenía»
async function comoRosa(p, { certificados = [], ruta = '/?mock=1' } = {}) {
  await p.ir('/?mock=1');
  await p.v(`localStorage.clear(); sessionStorage.setItem('saberes-intro', '1');
    localStorage.setItem('saberes-sesion', JSON.stringify(Object.assign(MOCK.usuarioDemo(), { token: 'simulado-u-rosa' })));
    localStorage.setItem('saberes-mock-certificados', ${J(J(certificados))}); true`);
  await p.send('Page.navigate', { url: 'about:blank' });
  await p.ir(ruta);
  if (!await p.hasta(`__t.P() === 'inicio' && !!document.querySelector('#c-escribir').onsubmit`, 5000)) throw new Error('no abrió Mi inicio');
}
const certificado = (dias, guiaId = GUIA) => ({ id: 'c-1', codigo: 'SAB-1', guiaId, usuarioId: 'u-rosa', propietarioClave: 'usuario:u-rosa', aprendiz: 'Rosa Muñoz',
  cursoTitulo: 'Videollamada con su familia', autor: 'Tomás', emitidoEn: new Date(Date.now() - dias * 864e5).toISOString() });

const abrirGuia = async (p, id = GUIA, pantalla = 'guia') => {
  await p.v(`void traerGuias().then(gs => abrir(${J(pantalla)}, { guia: gs.find(g => g.id === ${J(id)}) }))`);
  return en(p, pantalla);
};
const siguiente = async (p) => {
  if (!await p.hasta(`__t.ve(document.querySelector('#guia [data-controles] .btn-p'))`, 3000)) return 'no apareció «Listo, siguiente»';
  return clic(p, '#guia [data-controles] .btn-p');
};
const hayPregunta = async (p, texto, ms = 3000) => (await p.hasta(`${PREGUNTA} && __t.txt('.saber h2').includes(${J(texto)}) && !document.querySelector('.saber [aria-busy]')`, ms)) ? true
  : falla(`la pregunta «${texto}»`, `«${await p.v(`__t.txt('.saber')`)}» en ${await p.P()}`);
const sinPregunta = async (p, ms = 1200) => { await sleep(ms); return (await p.v(`!!document.querySelector('.saber')`)) ? `apareció «${await p.v(`__t.txt('.saber')`)}»` : true; };
const responder = (p, texto) => clicTexto(p, texto);
const enPaso = (p, n) => contiene(p, '#g-num', `Paso ${n} de`);
async function hastaLogro(p) {
  for (let i = 0; i < 12 && await p.P() === 'guia'; i++) { await siguiente(p); await sleep(100); }
  return en(p, 'logro');
}
const guardada = async (p, momento, esperado) => {
  const e = `(${RESPUESTAS})['u-rosa:${GUIA}:${momento}']`;
  await p.hasta(`!!${e}`, 1500);
  const r = await p.v(e);
  return r && (esperado === 'saltada' ? r.saltada : esperado === undefined || r.valor === esperado) ? true : falla(`${momento} = ${esperado}`, J(r));
};

const GRUPOS = [];
const grupo = (nombre, fn, opciones) => GRUPOS.push({ nombre, fn, opciones });

/* ---------- La ronda completa ---------- */
async function rondaCompleta(p, sufijo) {
  await comoRosa(p);
  if (sufijo === 'celular') await p.v(`ponerTamano(2)`);
  await p.v(`window.__enviadas = []; window.__api = MOCK.api; MOCK.api = (m, u, b, ...r) => { if (/responder-guia/.test(u)) __enviadas.push(b); return __api(m, u, b, ...r); }; true`);
  await check('Antes de empezar: después de los materiales y antes del paso 1', () => pasos(
    () => abrirGuia(p), () => contiene(p, '#g-paso', 'Va a necesitar'), () => siguiente(p),
    () => hayPregunta(p, '¿Cuánto sabe de esto?'), () => cabe(p), () => ahoraNoALaVista(p), () => foto(p, `antes-${sufijo}`),
    async () => (await p.v(`document.activeElement.id`)) === 'saber-t' ? true : 'el foco no quedó en la pregunta',
    async () => (await p.v(`document.querySelectorAll('.saber .btn-p').length`)) === 0 ? true : 'hay un botón principal entre las respuestas',
    () => responder(p, 'Un poco'), () => enPaso(p, 1), () => guardada(p, 'antes', 2), () => sinPregunta(p, 0)));
  await check('¡Lo logró!: primero el certificado y las gracias, después la misma pregunta', () => pasos(
    () => hastaLogro(p),
    async () => (await p.hasta(`__t.hayTexto('No, gracias') && __t.ve(document.querySelector('#d3-certificado'))`, 3000)) ? true : 'no se vio el certificado con las gracias',
    () => sinPregunta(p, 700), () => foto(p, `logro-${sufijo}`),
    () => clicTexto(p, 'Sí, dar las gracias'), () => hayPregunta(p, '¿Cuánto sabe de esto?'),
    () => contiene(p, '#d3-titulo', '¡Lo logró'), () => cabe(p), () => ahoraNoALaVista(p), () => foto(p, `despues-${sufijo}`),
    () => responder(p, 'Bastante'), () => guardada(p, 'despues', 4)));
  await check('Comprensión: dos preguntas, de a una, y dice cuál era la respuesta', () => pasos(
    () => hayPregunta(p, '¿Qué viene justo después de'), () => cabe(p), () => foto(p, `comprension-${sufijo}`),
    async () => { await p.v(`window.__primera = __t.txt('.saber h2'); __t.clic('.saber .saber-opciones li:first-child .btn')`); return true; },
    async () => (await p.hasta(`${PREGUNTA} && __t.txt('.saber h2') !== __primera`)) ? true : 'no pasó a la segunda',
    () => clic(p, '.saber .saber-opciones li:nth-child(3) .btn'),
    async () => (await p.hasta(`document.querySelectorAll('.saber-detalle li').length === 2`)) ? true : 'no mostró las dos respuestas',
    () => guardada(p, 'comprension'),
    async () => { const n = await p.v(`__enviadas.filter(b => b.momento === 'comprension').map(b => (b.respuestas || []).length)`); return J(n) === '[2]' ? true : falla('un solo envío con las 2 respuestas', J(n)); }, () => cabe(p), () => foto(p, `respuestas-${sufijo}`),
    async () => { const t = await p.v(`__t.txt('.saber')`); return /incorrect|mal\b|error|nota|%|✗|\d de \d/i.test(t) ? `suena a examen: «${t}»` : /(Así es|La respuesta es):/.test(t) ? true : `no dice la respuesta: «${t}»`; },
    async () => (await p.hasta(`__t.hayTexto('Aprender otra cosa')`)) ? true : 'no siguen los botones de siempre'));
  await check('Al repetir la guía no se pregunta de nuevo', () => pasos(
    () => abrirGuia(p), () => siguiente(p), () => enPaso(p, 1), () => sinPregunta(p, 300), () => hastaLogro(p),
    () => clicTexto(p, 'No, gracias'), () => clicTexto(p, 'Aprender otra cosa'), () => en(p, 'aprender')));
}
grupo('Ronda completa en computador', (p) => rondaCompleta(p, 'computador'));
grupo('Ronda completa en celular con A++', (p) => rondaCompleta(p, 'celular'), { ancho: 360, alto: 740 });

/* ---------- Saltar y salir ---------- */
grupo('Ahora no y Volver', async (p) => {
  await comoRosa(p);
  await check('Volver en medio de la pregunta: la quita y no guarda nada', () => pasos(
    () => abrirGuia(p), () => siguiente(p), () => hayPregunta(p, '¿Cuánto sabe'),
    () => clic(p, '#btn-volver'), () => en(p, 'inicio'), () => sinPregunta(p, 600),
    async () => (await p.v(`Object.keys(${RESPUESTAS}).length`)) === 0 ? true : 'guardó una respuesta'));
  await check('Una pregunta que llega cuando la persona ya se fue no aparece', async () => {
    await p.v(`window.__api = MOCK.api; MOCK.api = async (m, u, ...r) => { if (/preguntas-guia|seguimiento/.test(u)) await pausa(700); return __api(m, u, ...r); }; true`);
    const r = await pasos(() => abrirGuia(p), () => siguiente(p), async () => { await sleep(100); await p.v(`void abrir('aprender')`); return true; },
      () => en(p, 'aprender'), () => sinPregunta(p, 1200), () => en(p, 'aprender'));
    await p.v(`MOCK.api = __api; true`);
    return r;
  });
  await check('«Ahora no» antes de empezar: sigue al paso 1 y queda anotado', () => pasos(
    () => abrirGuia(p), () => siguiente(p), () => hayPregunta(p, '¿Cuánto sabe'),
    () => responder(p, 'Ahora no'), () => enPaso(p, 1), () => guardada(p, 'antes', 'saltada')));
  await check('El que retoma en un paso adelantado no ve la pregunta de «antes»', async () => {
    await p.v(`localStorage.setItem('saberes-avance:g-silla', '2'); true`);
    return pasos(() => abrirGuia(p, 'g-silla'), () => clicTexto(p, 'Seguir en el paso 3'), () => enPaso(p, 3), () => sinPregunta(p, 400));
  });
  await check('«Ahora no» al terminar: una vez basta para toda la ronda', () => pasos(
    () => abrirGuia(p), () => hastaLogro(p), () => clicTexto(p, 'No, gracias'), () => hayPregunta(p, '¿Cuánto sabe'),
    async () => (await p.v(`__t.ve(document.querySelector('#d3-texto'))`)) ? 'sigue a la vista la pregunta de las gracias' : true,
    () => responder(p, 'Ahora no'), () => guardada(p, 'despues', 'saltada'),
    async () => (await p.hasta(`__t.hayTexto('Aprender otra cosa')`)) ? true : 'no siguen los botones', () => sinPregunta(p, 300),
    () => contiene(p, '#d3-texto', '¿Qué quiere hacer ahora?'), () => foto(p, 'saltada-computador')));
  await check('Salir por el menú en medio de la comprensión no deja nada pegado', () => pasos(
    () => abrirGuia(p), () => siguiente(p), () => hastaLogro(p), () => clicTexto(p, 'No, gracias'), () => hayPregunta(p, '¿Qué viene justo después'),
    () => clic(p, '.nav-app [data-ir="aprender"]'), () => en(p, 'aprender'), () => sinPregunta(p, 500),
    async () => (await p.v(`!(${RESPUESTAS})['u-rosa:${GUIA}:comprension']`)) ? true : 'guardó una comprensión a medias'));
});

/* ---------- Por voz ---------- */
grupo('Por voz', async (p) => {
  await comoRosa(p);
  await check('Entiende respuestas dichas con naturalidad', async () => {
    const malas = await p.v(`(async () => {
      const casos = [['nada', 1], ['no sé nada', 1], ['un poquito', 2], ['no mucho', 2], ['más o menos', 3], ['harto', 4], ['bastante', 4], ['sé mucho', 5], ['la segunda', 2], ['ahora no', 'saltar']];
      const mal = [];
      for (const [dicho, valor] of casos) {
        localStorage.setItem('saberes-mock-respuestas', '{}');
        const antes = MOCK.api; let llego = null;
        MOCK.api = async (m, u, b, s) => { if (/responder-guia/.test(u)) { llego = b.saltar ? 'saltar' : b.valor; return { ok: true }; } return /preguntas-guia/.test(u) ? { activas: true, antes: true, despues: false, comprension: [] } : antes(m, u, b, s); };
        const guia = { id: 'g-voz-' + dicho, titulo: 'Prueba', autor: 'Tomás', pasos: ['Uno', 'Dos'] };
        const real = escuchar; let n = 0;
        escuchar = () => (n++ ? new Promise(() => {}) : Promise.resolve(dicho));
        abrir('guia', { guia });
        await pausa(150);
        soltarEsperaMic();
        n = 0;
        __t.clic('#guia [data-controles] .btn-p');
        for (let i = 0; i < 40 && llego === null; i++) await pausa(50);
        if (llego !== valor) mal.push(dicho + ' → ' + llego);
        escuchar = real; MOCK.api = antes;
      }
      return mal;
    })()`);
    return malas.length ? malas.join(' · ') : true;
  });
  await check('Si no se entiende, lo dice con calma y los botones siguen', async () => {
    await p.v(`escuchar = (() => { let n = 0; return () => (n++ === 1 ? Promise.resolve('qué lindo día') : new Promise(() => {})); })(); true`);
    return pasos(() => abrirGuia(p), () => siguiente(p), () => hayPregunta(p, '¿Cuánto sabe'),
      () => contiene(p, '.saber-aviso', 'No le entendí bien'), () => responder(p, 'Nada'), () => enPaso(p, 1), () => guardada(p, 'antes', 1));
  });
});

/* ---------- Días después, en Inicio ---------- */
async function enInicio(p, sufijo) {
  await comoRosa(p, { certificados: [certificado(4)] });
  if (sufijo === 'celular') await p.v(`ponerTamano(2)`);
  await check('A los 3 días: una tarjeta que no quita el foco ni mueve la pantalla', () => pasos(
    () => hayPregunta(p, '¿Le resultó hacerlo en su casa?'), () => contiene(p, '.saber', 'Videollamada con su familia'),
    async () => (await p.v(`document.querySelector('.saber').contains(document.activeElement)`)) ? 'se llevó el foco' : true,
    async () => (await p.v(`scrollY`)) === 0 ? true : 'movió la pantalla', () => cabe(p),
    async () => { await foto(p, `inicio-${sufijo}`); await p.v(`document.querySelector('.saber').scrollIntoView({ block: 'center' })`); await foto(p, `inicio-tarjeta-${sufijo}`); return true; }));
  await check('El micrófono de Inicio también la responde: «sí, me quedó rico»', () => pasos(
    async () => { const malas = await p.v(`['no entiendo', 'una sopa rica', 'una receta con harina', 'dos huevos', 'no tuve problemas'].filter(t => window.PREGUNTAS.oir(t))`); return malas.length ? `tomó como respuesta: ${malas.join(', ')}` : true; },
    async () => { await p.v(`__t.escribir('#c-in', 'sí, me quedó rico'); __t.enviar('#c-escribir')`); return true; },
    () => contiene(p, '.saber', '¡Qué bueno! Gracias por contarme.'), () => guardada(p, 'practica', 1), () => en(p, 'inicio')));
  await check('Lo demás de Inicio sigue: «quiero enseñar» lleva a Enseñar', () => pasos(
    async () => (await p.hasta(`!!document.querySelector('#c-escribir').onsubmit`)) ? true : 'Inicio dejó de escuchar',
    async () => { await p.v(`__t.escribir('#c-in', 'quiero enseñar'); __t.enviar('#c-escribir')`); return true; }, () => en(p, 'ensenar')));
  await check('Una al día: al volver a Inicio no hay otra', () => pasos(
    async () => { await p.v(`void abrir('inicio')`); return true; }, () => en(p, 'inicio'), () => sinPregunta(p, 900)));
  await comoRosa(p, { certificados: [certificado(8)] });
  if (sufijo === 'celular') await p.v(`ponerTamano(2)`);
  await check('«Todavía no» se dice con calma', () => pasos(
    () => hayPregunta(p, '¿Le resultó'), () => responder(p, 'Todavía no'), () => contiene(p, '.saber', 'No hay apuro'), () => guardada(p, 'practica', 0)));
  await p.v(`localStorage.setItem('saberes-mock-respuestas', JSON.stringify({ 'u-rosa:${GUIA}:practica': { valor: 1, en: 0 } })); true`);
  await p.recargar();
  await check('A los 7 días: preguntas de recuerdo, de a una, con su respuesta', () => pasos(
    () => hayPregunta(p, '¿Qué viene justo después de'), () => cabe(p),
    () => clic(p, '.saber .saber-opciones li:nth-child(2) .btn'), () => hayPregunta(p, '¿Qué viene justo después de'),
    () => clic(p, '.saber .saber-opciones li:nth-child(1) .btn'),
    async () => (await p.hasta(`document.querySelectorAll('.saber-detalle li').length === 2`)) ? true : 'no mostró las respuestas',
    () => guardada(p, 'recuerdo7'), () => cabe(p), async () => { await foto(p, `recuerdo-${sufijo}`); return true; }));
}
grupo('Inicio en computador', (p) => enInicio(p, 'computador'));
grupo('Inicio en celular con A++', (p) => enInicio(p, 'celular'), { ancho: 360, alto: 740 });
grupo('Inicio con «Ahora no»', async (p) => {
  await comoRosa(p, { certificados: [certificado(4)] });
  await check('«Ahora no» la quita y queda anotado', () => pasos(() => hayPregunta(p, '¿Le resultó'), () => responder(p, 'Ahora no'), () => sinPregunta(p, 200), () => guardada(p, 'practica', 'saltada')));
  await comoRosa(p);
  await check('Sin nada que preguntar, Inicio queda igual', () => sinPregunta(p, 900));
});

/* ---------- Todos los pasos juntos ---------- */
async function guiaJoven(p, sufijo) {
  await comoRosa(p);
  if (sufijo === 'celular') await p.v(`ponerTamano(2)`);
  await check('Con sesión: tarjeta arriba de los pasos, que no obliga', () => pasos(
    () => abrirGuia(p, GUIA, 'guia-joven'), () => hayPregunta(p, '¿Cuánto sabe'), () => cabe(p), () => foto(p, `todos-los-pasos-${sufijo}`),
    () => responder(p, 'Más o menos'), () => contiene(p, '.saber', 'Gracias. Empiece cuando quiera.'), () => guardada(p, 'antes', 3)));
  await check('Con el certificado en pantalla, la misma pregunta y la comprensión', () => pasos(
    async () => { await p.v(`document.querySelectorAll('#j2-pasos .steprow').forEach(b => b.click()); __t.clic('#j2-gracias')`); return true; },
    () => en(p, 'gracias-joven'), () => clic(p, '#j3-enviar'), () => hayPregunta(p, '¿Cuánto sabe'),
    async () => (await p.v(`__t.ve(document.querySelector('#j3-certificado')) && document.activeElement.id === 'j3-ok'`)) ? true : 'tapó el certificado o se llevó el foco',
    () => cabe(p), async () => { await foto(p, `gracias-${sufijo}`); await p.v(`document.querySelector('.saber').scrollIntoView({ block: 'center' })`); await foto(p, `gracias-tarjeta-${sufijo}`); return true; },
    () => responder(p, 'Mucho'), () => hayPregunta(p, '¿Qué viene justo después'), () => responder(p, 'Ahora no'), () => guardada(p, 'comprension', 'saltada'), () => sinPregunta(p, 200)));
}
grupo('Todos los pasos en computador', (p) => guiaJoven(p, 'computador'));
grupo('Todos los pasos en celular con A++', (p) => guiaJoven(p, 'celular'), { ancho: 360, alto: 740 });

/* ---------- A quién no se le pregunta ---------- */
grupo('Sin preguntas', async (p) => {
  await p.ir('/?mock=1');
  await p.v(`window.__pedidas = []; window.__api = MOCK.api; MOCK.api = (m, u, ...r) => { if (/preguntas-guia|responder-guia|seguimiento/.test(u)) __pedidas.push(u); return __api(m, u, ...r); }; true`);
  const nadaPedido = async () => { const n = await p.v(`__pedidas`); return n.length ? `pidió ${n.join(', ')}` : true; };
  await check('Sin sesión no se pide ni se pregunta nada', () => pasos(() => abrirGuia(p, 'g-pan-amasado', 'guia-joven'), () => sinPregunta(p), nadaPedido));
  await comoRosa(p);
  await p.v(`window.__pedidas = []; window.__api = MOCK.api; MOCK.api = (m, u, ...r) => { if (/preguntas-guia|responder-guia/.test(u)) __pedidas.push(u); return __api(m, u, ...r); }; true`);
  await check('A quien enseña no se le pregunta por su propia guía', () => pasos(() => abrirGuia(p, 'g-pan-amasado'), () => siguiente(p), () => enPaso(p, 1), () => sinPregunta(p, 300), nadaPedido));
  await check('Con la medición apagada, ninguna pregunta', async () => {
    await p.v(`MOCK.api('POST', '/api/medicion', { activa: false }, usuario)`);
    return pasos(() => abrirGuia(p), () => siguiente(p), () => enPaso(p, 1), () => sinPregunta(p, 300));
  });
});
grupo('Recorrido', async (p) => {
  await p.ir('/?recorrido=1', { listo: false });
  await check('El recorrido completo no muestra ni pide preguntas', async () => {
    await p.hasta(`typeof PASOS_RECORRIDO !== 'undefined'`);
    await p.v(`window.__pedidas = []; window.__api = MOCK.api; MOCK.api = (m, u, ...r) => { if (/preguntas-guia|responder-guia|seguimiento/.test(u)) __pedidas.push(u); return __api(m, u, ...r); }; window.__vista = false; new MutationObserver(() => { if (document.querySelector('.saber')) __vista = true; }).observe(document.body, { childList: true, subtree: true }); true`);
    const n = await p.v(`PASOS_RECORRIDO.length`);
    for (let i = 0; i < n; i++) { await sleep(1300); await p.v(`__t.clic('#rec-siguiente')`); }
    if (!await p.v(`__t.txt('#rec-cuenta').includes('Fin del recorrido')`)) return falla('el fin del recorrido', await p.v(`__t.txt('#rec-cuenta')`));
    const r = await p.v(`({ vista: __vista, pedidas: __pedidas })`);
    return r.vista || r.pedidas.length ? J(r) : true;
  });
});

/* ---------- Fallas: página real contra una API de mentira ---------- */
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
const PUBLICA = fileURLToPath(new URL('../../public/', import.meta.url));
const GUIA_FALSA = { id: 'g-falsa', titulo: 'Tejer un chal', autor: 'Carmen Soto', autorId: 'u-otra', categoria: 'hogar', estado: 'publicada', aprendieron: 3,
  pasos: ['Elija la lana.', 'Ponga los puntos.', 'Teja derecho.', 'Cierre el borde.'], materiales: ['Lana'], consejos: [], advertencias: [] };
function apiFalsa(opcional) {
  const pedidas = [];
  const servidor = createServer(async (req, res) => {
    const ruta = req.url.split('?')[0];
    const dar = (estado, datos) => { res.writeHead(estado, { 'Content-Type': 'application/json' }); res.end(J(datos)); };
    if (/^\/api\/(preguntas-guia|responder-guia|seguimiento)$/.test(ruta)) { pedidas.push(ruta); return opcional(ruta, dar, req); }
    if (ruta === '/api/guias') return dar(200, [GUIA_FALSA]);
    if (ruta === '/api/gracias') return dar(200, []);
    if (ruta === '/api/cuenta') return dar(200, { id: 'u-ana' });
    if (ruta === '/api/completar') return dar(200, { ok: true, aprendieron: 4, certificado: { id: 'c-9', codigo: 'SAB-9', guiaId: 'g-falsa', aprendiz: 'Ana Pérez', cursoTitulo: GUIA_FALSA.titulo, autor: GUIA_FALSA.autor, emitidoEn: new Date().toISOString() } });
    if (ruta.startsWith('/api/')) return dar(404, { error: 'Ruta no encontrada.' });
    try {
      const archivo = readFileSync(dentroDePublica(ruta));
      res.writeHead(200, { 'Content-Type': TIPOS[extname(ruta) || '.html'] || 'application/octet-stream' });
      res.end(archivo);
    } catch { res.writeHead(404).end(); }
  });
  return new Promise(ok => servidor.listen(0, '127.0.0.1', () => ok({ base: `http://localhost:${servidor.address().port}`, pedidas, servidor })));
}

const FALLAS = [
  ['400', (_, dar) => dar(400, { error: 'No entendí.' })],
  ['404 (el backend no las conoce)', (_, dar) => dar(404, { error: 'Ruta no encontrada.' })],
  ['500', (_, dar) => dar(500, { error: 'Falló.' })],
  ['502 (servidor dormido)', (_, dar) => dar(502, { error: 'Dormido.' })],
  ['401 (no cierra la sesión)', (_, dar) => dar(401, { error: 'Su sesión se cerró.' })],
  ['403 sin pago (no saca a nadie)', (_, dar) => dar(403, { error: 'Sin pago', sinPago: true })],
  ['servidor que no contesta nunca', () => {}],
  ['conexión cortada', (_, dar, req) => req.socket.destroy()],
  ['respuesta que no es JSON', (_, dar) => dar(200, 'hola')],
  ['medición apagada', (ruta, dar) => dar(200, ruta.includes('seguimiento') ? { pregunta: null } : { activas: false })],
  ['formas raras', (ruta, dar) => dar(200, ruta.includes('seguimiento') ? { pregunta: { guiaId: 'g-falsa', titulo: 'X', momento: 'recuerdo7' } } : { activas: true, comprension: [{ id: 'a' }, null] })]
];
const servidores = [];
async function comoAna(p) {
  await p.ir('/', { listo: false });
  await p.v(`localStorage.clear(); localStorage.setItem('saberes-sesion', JSON.stringify({ id: 'u-ana', nombre: 'Ana Pérez', token: 't-ana', condiciones: '2026-12' })); true`);
  await p.send('Page.navigate', { url: 'about:blank' });
  await p.ir('/', { listo: false });
  if (!await p.hasta(`__t.P() === 'inicio' && !!document.querySelector('#c-escribir').onsubmit`, 6000)) throw new Error('no abrió Mi inicio');
}
const guiaFalsa = (p) => pasos(async () => { await p.v(`void traerGuias().then(gs => abrir('guia', { guia: gs[0] }))`); return true; }, () => en(p, 'guia'));
for (const [nombre, opcional] of FALLAS) {
  const api = await apiFalsa(opcional);
  servidores.push(api.servidor);
  grupo(`Falla · ${nombre}`, async (p) => {
    await comoAna(p);
    await check('La guía entera sigue igual, sin avisos ni preguntas', async () => {
      let t;
      return pasos(() => sinPregunta(p, 500), () => guiaFalsa(p), async () => { t = Date.now(); return siguiente(p); }, () => enPaso(p, 1),
        () => (Date.now() - t < 2500 ? true : `hizo esperar ${Date.now() - t} ms`),
        () => hastaLogro(p), () => clicTexto(p, 'No, gracias'), async () => (await p.hasta(`__t.hayTexto('Aprender otra cosa')`, 3000)) ? true : 'no siguen los botones',
        () => sinPregunta(p, 0),
        async () => (await p.v(`!__t.ve(document.querySelector('#aviso-conexion')) && !document.querySelector('.pantalla:not([hidden]) .aviso-error') && !!usuario`)) ? true : 'mostró un aviso o cerró la sesión',
        () => (api.pedidas.length >= 3 ? true : `solo pidió ${api.pedidas.join(', ')}`));
    });
  }, { base: api.base });
}
for (const estado of [409, 500]) {
  const api = await apiFalsa((ruta, dar) => (ruta.includes('preguntas') ? dar(200, { activas: true, antes: true, despues: true, comprension: [{ id: 'a', pregunta: '¿Qué viene justo después de «Elija la lana»?', opciones: ['Teja derecho.', 'Ponga los puntos.', 'Cierre el borde.'] }] })
    : ruta.includes('seguimiento') ? dar(200, { pregunta: null }) : dar(estado, { error: 'Falló.' })));
  servidores.push(api.servidor);
  grupo(`Falla · ${estado} al guardar las respuestas`, async (p) => {
    await comoAna(p);
    await check('La persona responde igual y solo se le agradece', () => pasos(() => guiaFalsa(p), () => siguiente(p), () => hayPregunta(p, '¿Cuánto sabe'), () => responder(p, 'Nada'), () => enPaso(p, 1),
      () => hastaLogro(p), () => clicTexto(p, 'No, gracias'), () => hayPregunta(p, '¿Cuánto sabe'), () => responder(p, 'Mucho'), () => hayPregunta(p, '¿Qué viene'), () => responder(p, 'Ponga los puntos'),
      () => contiene(p, '.saber', 'Gracias por responder.'), () => clicTexto(p, 'Aprender otra cosa'), () => en(p, 'aprender'),
      async () => (await p.v(`!__t.ve(document.querySelector('#aviso-conexion'))`)) ? true : 'mostró el aviso de conexión'));
  }, { base: api.base });
}

const { base, cerrar } = await servirPagina();
const salida = await correr(GRUPOS, { base });
cerrar();
servidores.forEach(s => { s.closeAllConnections(); s.close(); });
process.exit(salida);
