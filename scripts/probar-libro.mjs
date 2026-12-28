// Prueba «Mi libro» (public/libro.js) como la usaría una persona, y revisa el PDF que sale.
//
//   npm run probar-libro
//   SOLO=mucho npm run probar-libro        solo los grupos con ese nombre
//   GUARDAR=/ruta npm run probar-libro     deja ahí los PDF y las fotos de pantalla, para mirarlos
//
// Todo en modo simulado. El código QR se lee con el lector de códigos de Chrome, que solo viene en Mac.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { J, check, clic, clicTexto, contiene, correr, en, falla, pasos, servirPagina, siVe, sleep } from './chrome.mjs';

const GUARDAR = process.env.GUARDAR;
if (GUARDAR) mkdirSync(GUARDAR, { recursive: true });

// Rosa con la sesión abierta y, si se pide, con otros datos en el servidor simulado
async function comoRosa(p, datos = {}, cambios = {}) {
  await p.ir('/?mock=1');
  await p.v(`Object.assign(usuario = MOCK.usuarioDemo(), ${J(cambios)}); usuario.token = 'simulado-u-rosa'; guardarSesion(); pintarBarraUsuario();
    window.__datos = ${J(datos)}; const api = MOCK.api;
    MOCK.api = (m, url, ...r) => (m === 'GET' && __datos[url]) ? Promise.resolve(structuredClone(__datos[url])) : api(m, url, ...r); true`);
}
async function abrirLibro(p) {
  await p.v(`void abrir('mi-libro')`);
  return await p.hasta(`__t.P() === 'mi-libro' && !!libroHecho`, 8000) || falla('el libro armado', `dice «${await p.v(`__t.txt('#lb-dice')`)}»`);
}
async function foto(p, nombre) {
  if (!GUARDAR) return;
  await sleep(900);   // que termine de girar la hoja
  const r = await p.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(GUARDAR, `${nombre}.png`), Buffer.from(r.result.data, 'base64'));
}

// El PDF en trozos: entero no cabe en un mensaje de WebSocket
async function pdf(p, nombre) {
  const { stream } = (await p.send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, transferMode: 'ReturnAsStream' })).result;
  const partes = [];
  for (let fin = false; !fin;) {
    const { data, base64Encoded, eof } = (await p.send('IO.read', { handle: stream, size: 500000 })).result;
    partes.push(Buffer.from(data, base64Encoded ? 'base64' : 'utf8'));
    fin = eof;
  }
  const archivo = Buffer.concat(partes);
  if (GUARDAR) writeFileSync(join(GUARDAR, `${nombre}.pdf`), archivo);
  const texto = archivo.toString('latin1');
  return { paginas: (texto.match(/\/Type\s*\/Page\b/g) || []).length, medidas: [...new Set(texto.match(/\/MediaBox\s*\[[^\]]+\]/g))] };
}

async function pdfCarta(p, nombre) {
  const { paginas, medidas } = await pdf(p, nombre);
  const hojas = await p.v('libroHecho.hojas.length');
  if (paginas !== hojas) return falla(`${hojas} páginas en el PDF`, `salieron ${paginas}`);
  return medidas.length === 1 && /\[0 0 612 792\]/.test(medidas[0]) ? true : falla('todas tamaño carta (612 × 792)', medidas.join(' '));
}

// Lo que se rompe al repartir en páginas: texto que se sale, letra achicada, títulos solos, hojas vacías
const BIEN_REPARTIDO = `(() => {
  const malas = [];
  for (const [donde, hojas] of [['pantalla', libroHecho.paginas], ['papel', libroHecho.hojas]]) hojas.forEach((h, i) => {
    const oculta = h.hidden; h.hidden = false;
    const c = h.querySelector('.lb-cuerpo'), lugar = donde + ' ' + (i + 1);
    if (c && c.scrollHeight > c.clientHeight + 1) malas.push(lugar + ': el texto se sale');
    if (h.scrollWidth > h.clientWidth + 1) malas.push(lugar + ': se sale a lo ancho');
    if (h.querySelector('.lb-apretada')) malas.push(lugar + ': letra achicada');
    if (c?.lastElementChild?.matches('.lb-sub')) malas.push(lugar + ': un título quedó solo al final');
    if (!h.textContent.trim() || (c && !c.children.length)) malas.push(lugar + ': vacía');
    h.hidden = oculta;
  });
  return malas.join(' · ') || true;
})()`;
// Ningún paso se corta, y no se pierde ni una palabra
const COMPLETO = `(() => {
  const junto = (s) => s.replace(/\\s+/g, '');
  const malas = [];
  for (const [donde, hojas] of [['pantalla', libroHecho.paginas], ['papel', libroHecho.hojas]]) {
    const dice = junto([...hojas].map(h => { const c = (h.querySelector('.lb-cuerpo') || h).cloneNode(true); c.querySelectorAll('.lb-sigue .lb-num').forEach(n => n.remove()); return c.textContent; }).join(''));
    for (const g of __datos['/api/guias'] || []) if (g.autorId === 'u-rosa' && g.estado === 'publicada') {
      for (const t of [g.titulo, ...g.materiales, ...g.pasos, ...g.consejos, ...g.advertencias]) if (!dice.includes(junto(t))) malas.push(donde + ': falta «' + t.slice(0, 40) + '»');
    }
    for (const h of __datos['/api/historias'] || []) if (h.autorId === 'u-rosa' && !dice.includes(junto(h.texto))) malas.push(donde + ': historia incompleta');
    if (donde === 'papel' && hojas.some(h => h.querySelector('.lb-paso.lb-sigue'))) malas.push('papel: un paso quedó cortado en dos');
  }
  return malas.slice(0, 5).join(' · ') || true;
})()`;

const LARGO = 'Cuando yo era niña, en el campo de Ñuble, mi mamá se levantaba a las cinco para prender el fogón. ';
const MUCHO = {
  '/api/guias': Array.from({ length: 12 }, (_, i) => ({ id: 'g-' + i, autorId: 'u-rosa', autor: 'Rosa', estado: 'publicada', aprendieron: i * 100, categoria: ['cocina', 'hogar', 'huerto', 'digital', 'oficios'][i % 5],
    titulo: i === 3 ? '<img src=x onerror="window.__malo=1"> Ñoquis' : i % 2 ? 'Cómo remendar un pantalón de mezclilla sin que se note la costura ni desde cerca' : 'Porotos con riendas ' + i,
    materiales: Array.from({ length: 3 + i * 2 }, (_, k) => `${k + 1} cucharaditas de ají de color, bien colmadas`),
    pasos: Array.from({ length: 2 + i }, (_, k) => `${k + 1}) ` + LARGO.repeat(1 + (i + k) % 5).trim()), titulos: [],
    consejos: i % 3 ? [LARGO.trim(), 'Con paciencia, mijita.'] : [], advertencias: i % 4 ? ['El aceite caliente salta: aléjese.'] : [],
    media: i === 0 ? { tipo: 'audio', url: 'https://ejemplo.supabase.co/a.webm' } : null })),
  '/api/historias': [{ id: 'h-larga', autorId: 'u-rosa', autor: 'Rosa', estado: 'publicada', titulo: 'El terremoto del sesenta, en Valdivia', resumen: 'Lo que vimos esa tarde.', texto: LARGO.repeat(90).trim(), audio: 'https://ejemplo.supabase.co/h.webm' }],
  '/api/lecciones': [{ id: 'l-1', autorId: 'u-rosa', autor: 'Rosa', titulo: 'Volver a empezar', resumen: LARGO.repeat(3), hice: LARGO, aprendi: LARGO, consejo: 'No se rinda, aunque vaya lento.' },
    { id: 'l-2', autorId: 'u-otra', autor: 'Rosa Muñoz', titulo: 'La lección de su tocaya', resumen: 'No es de ella.', consejo: 'No debe salir.' }]
};

const { base, cerrar } = await servirPagina();
const grupos = [
  { nombre: 'Poco', opciones: { ancho: 1440 }, fn: async (p) => {
    await comoRosa(p);
    await check('Se llega con un botón desde «Mi espacio» y desde «Mis guías»', () => pasos(
      () => p.v(`void abrir('mis-guias')`), () => en(p, 'mis-guias'), () => clicTexto(p, 'Hacer mi libro'), () => en(p, 'mi-libro'),
      () => p.v(`void abrir('mis-cursos')`), () => en(p, 'mis-cursos'), () => clicTexto(p, 'Hacer mi libro'), () => en(p, 'mi-libro'),
      async () => await p.hasta('!!libroHecho') || 'no se armó el libro'));
    await check('La portada dice el título, el nombre y el año; la comuna solo con permiso', async () => {
      const dice = () => p.v(`libroHecho.paginas[0].innerText.replace(/\\s+/g, ' ')`);
      const antes = await dice(), anio = String(new Date().getFullYear());
      if (!antes.includes('Los saberes de Rosa') || !antes.includes('Rosa Muñoz') || !antes.includes(anio)) return antes;
      if (antes.includes('Puente Alto')) return 'mostró la comuna sin permiso';
      await p.v(`__datos['/api/cuenta'] = { ...usuario, mostrarDatos: true }; true`);
      await abrirLibro(p);
      await sleep(300);
      return (await dice()).includes('Puente Alto') || falla('la comuna, con permiso', await dice());
    });
    await foto(p, 'poco-portada');
    await check('Se pasan las páginas con los botones, las flechas y el índice', () => pasos(
      () => clic(p, '#lb-despues'), () => contiene(p, '#lb-donde', 'Páginas 2 y 3'),
      () => p.tecla('ArrowRight', 'ArrowRight', 39), () => contiene(p, '#lb-donde', 'Páginas 4 y 5'),
      () => p.tecla('ArrowLeft', 'ArrowLeft', 37), () => contiene(p, '#lb-donde', 'Páginas 2 y 3'),
      () => clic(p, '#lb-libro [data-va="1"]'), async () => (await p.v(`[...document.querySelectorAll('#lb-libro .lb-titulo')].filter(__t.ve).some(t => t.textContent === 'Pan amasado')`)) || 'no abrió el Pan amasado'));
    await foto(p, 'poco-abierto');
    await check('El título y la dedicatoria cambian el libro y quedan guardados', () => pasos(
      () => p.v(`__t.escribir('#lb-titulo', 'Recetas de la Rosita'); __t.escribir('#lb-dedicatoria', 'Para la Ñuñi y el Tomás, con cariño.')`),
      async () => await p.hasta(`libroHecho.paginas[0].textContent.includes('Recetas de la Rosita') && libroHecho.paginas[1].textContent.includes('Para la Ñuñi')`) || 'no cambió',
      () => p.recargar(), () => en(p, 'mi-libro'),
      async () => await p.hasta(`!!libroHecho && libroHecho.paginas[1].textContent.includes('Para la Ñuñi')`, 6000) || 'no quedó guardado'));
    await check('La dedicatoria se puede decir, y se agrega a lo escrito', () => pasos(
      () => p.v(`escucharAhora = async (o) => { o.onParcial('y para'); return 'y para la Emilia'; }; document.querySelector('#lb-mic').hidden = false; __t.clic('#lb-mic')`),
      async () => await p.hasta(`document.querySelector('#lb-dedicatoria').value === 'Para la Ñuñi y el Tomás, con cariño. y para la Emilia'`) || p.v(`document.querySelector('#lb-dedicatoria').value`),
      async () => await p.hasta(`libroHecho.paginas[1].textContent.includes('Emilia')`) || 'no llegó al libro'));
    await check('Las páginas están bien repartidas', () => p.v(BIEN_REPARTIDO));
    await check('El PDF sale tamaño carta, una página por hoja', () => pdfCarta(p, 'poco'));
    await check('Imprimir otra pantalla no imprime el libro', async () => {
      await p.v(`void abrir('mis-guias')`);
      await en(p, 'mis-guias');
      await p.v(`window.dispatchEvent(new Event('beforeprint'))`);
      const sigue = await p.v(`document.documentElement.classList.contains('imprime-libro') || [...document.querySelectorAll('head style')].some(s => /size: letter/.test(s.textContent))`);
      return !sigue || 'quedó puesta la hoja del libro';
    });
  } },
  { nombre: 'Mucho', opciones: { ancho: 1440 }, fn: async (p) => {
    await comoRosa(p, MUCHO, { nombre: 'María Fernanda de las Mercedes Ñancupil Etcheverría-Goyeneche' });
    await check('Se arma con 12 guías, una historia larga y una lección', () => abrirLibro(p));
    await check('Solo lo propio: la lección de una tocaya no sale', async () => (await p.v(`document.querySelector('#lb-libro').textContent.includes('tocaya')`)) ? 'salió' : true);
    await check('Lo que escribe la gente se muestra como texto', async () => (await p.v(`!window.__malo && !document.querySelector('#mi-libro img[src="x"]') && libroHecho.hojas.some(h => h.textContent.includes('<img src=x'))`)) || 'se interpretó como HTML');
    await check('Las páginas están bien repartidas', () => p.v(BIEN_REPARTIDO));
    await check('No falta texto y ningún paso se corta en el papel', () => p.v(COMPLETO));
    await check('El índice dice la página de verdad', () => p.v(`(() => [libroHecho.paginas, libroHecho.hojas].every(hs => hs.flatMap(h => [...h.querySelectorAll('.lb-linea')]).every(l =>
      hs[Number(l.querySelector('.lb-linea-n').textContent) - 1].querySelector('.lb-titulo').textContent === l.querySelector('.lb-linea-t').firstChild.textContent)) || 'no calza')()`));
    await check('El código QR se lee y lleva a la historia', async () => {
      const r = await p.v(`(async () => {
        if (!('BarcodeDetector' in window)) return 'sin lector';
        const leidos = [];
        for (const texto of [...[7, 20, 40, 60, 80, 104].map(n => 'ñhttps://saberesdetodos.cl/?historia='.slice(0, n).padEnd(n, 'x9')), null]) {
          const svg = texto ? el(codigoQR(texto)) : document.querySelector('#lb-papel .lb-qr');
          const img = new Image();
          svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); svg.setAttribute('width', 400); svg.setAttribute('height', 400);
          const xml = new XMLSerializer().serializeToString(svg);
          if (!texto) { svg.removeAttribute('width'); svg.removeAttribute('height'); }
          img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
          await img.decode();
          const c = Object.assign(document.createElement('canvas'), { width: 400, height: 400 });
          c.getContext('2d').drawImage(img, 0, 0, 400, 400);
          const [codigo] = await new BarcodeDetector({ formats: ['qr_code'] }).detect(c);
          if (texto && codigo?.rawValue !== texto) return 'con ' + texto.length + ' letras leyó: ' + codigo?.rawValue;
          if (!texto) leidos.push(codigo?.rawValue);
        }
        return leidos[0];
      })()`);
      if (r === 'sin lector') { console.log('  (este Chrome no trae lector de códigos: el QR no se revisó)'); return true; }
      return /^https:\/\/saberesdetodos\.cl\/\?(guia=g-0|historia=h-larga)$/.test(r) || r;
    });
    await check('El PDF sale tamaño carta, una página por hoja', () => pdfCarta(p, 'mucho'));
    await foto(p, 'mucho-portada');
  } },
  { nombre: 'Nada', opciones: { ancho: 390, alto: 844 }, fn: async (p) => {
    await comoRosa(p, { '/api/guias': [], '/api/historias': [], '/api/lecciones': [] });
    await check('Sin nada publicado: lo dice con cariño y ofrece un botón', () => pasos(
      () => p.v(`void abrir('mi-libro')`), () => contiene(p, '#lb-dice', 'primera página'), () => siVe(p, '#lb-mirar', false), () => siVe(p, '#lb-imprimir', false)));
    await foto(p, 'nada');
    await check('El botón lleva a enseñar', () => pasos(() => clicTexto(p, 'Enseñar algo'), () => en(p, 'ensenar')));
    await check('Con algo en revisión, lo cuenta', () => pasos(
      () => p.v(`__datos['/api/historias'] = [{ id: 'h', autorId: 'u-rosa', estado: 'en revisión', titulo: 'x', texto: 'y' }]; void abrir('mi-libro')`), () => contiene(p, '#lb-dice', 'en revisión')));
    await check('Si algo no carga, no arma un libro incompleto', () => pasos(
      () => p.v(`__datos['/api/lecciones'] = { error: 'Falla de prueba.' }; void abrir('mi-libro')`), () => contiene(p, '#lb-dice', 'Falla de prueba'),
      () => p.v(`delete __datos['/api/lecciones']; delete __datos['/api/guias']; true`), () => clicTexto(p, 'Intentar de nuevo'), async () => await p.hasta('!!libroHecho') || 'no se armó'));
  } },
  { nombre: 'Al salir', opciones: {}, fn: async (p) => {
    for (const compartido of [true, false]) {
      await comoRosa(p, MUCHO);
      await check(compartido ? 'En un aparato compartido, al salir se borra la dedicatoria' : 'En su propio aparato, al salir la dedicatoria se conserva', () => p.v(`(() => {
        document.querySelector('[data-compartido]').checked = ${compartido};
        conAparato({});
        const clave = claveLibro();
        guardarLocal(clave, '{"dedicatoria":"Para mis nietos"}');
        cerrarSesion();
        const quedo = localStorage.getItem(clave) !== null;
        localStorage.removeItem(clave);
        return quedo === ${!compartido} || (quedo ? 'quedó en el aparato' : 'se borró');
      })()`));
    }
  } },
  { nombre: 'Celular con letra A++', opciones: { ancho: 390, alto: 844 }, fn: async (p) => {
    await comoRosa(p, MUCHO);
    await check('Se arma', () => abrirLibro(p));
    await foto(p, 'celular-portada');
    for (const letra of ['0', '2']) {
      await p.v(`document.body.dataset.letra === ${J(letra)} || ponerTamano(${letra}); true`);
      await sleep(400);
      await check(`Letra ${letra === '0' ? 'A' : 'A++'}: nada se sale, botones de 48 px, letra de 18 px`, () => p.v(`(() => {
        const malas = [];
        if (document.documentElement.scrollWidth > innerWidth) malas.push('la página mide ' + document.documentElement.scrollWidth + ' de ancho');
        libroHecho.paginas.forEach(h => { h.hidden = false; });
        for (const e of document.querySelectorAll('#mi-libro :is(button, input, textarea)')) if (__t.ve(e)) {
          const r = e.getBoundingClientRect();
          if (r.height < 48 || r.width < 48) malas.push((e.id || e.textContent.trim()) + ' mide ' + Math.round(r.width) + '×' + Math.round(r.height));
          if (e.scrollWidth > e.clientWidth + 1) malas.push((e.id || e.textContent.trim()) + ': el texto no cabe');
        }
        for (const e of document.querySelectorAll('#mi-libro .caja *')) if (__t.ve(e) && [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 18) malas.push('letra chica: ' + e.textContent.trim().slice(0, 20));
        mostrarVista(0);
        return [...new Set(malas)].slice(0, 6).join(' · ') || true;
      })()`));
      await check(`Letra ${letra === '0' ? 'A' : 'A++'}: las páginas están bien repartidas y completas`, async () => { const r = await p.v(BIEN_REPARTIDO); return r === true ? p.v(COMPLETO) : r; });
    }
    await clic(p, '#lb-despues');
    await foto(p, 'celular-indice');
  } }
];
const codigo = await correr(grupos, { base });
cerrar();
process.exit(codigo);
