/* =========================================================
   SABERES · Preguntarle al autor
   Una persona pregunta sobre una guía y contesta quien la hizo, con su voz o escribiendo.
   La respuesta queda en la guía. Estados y rutas: docs/API.md.
   Se carga antes que app.js y usa sus funciones ($, el, esc, hablar, pedirRespuesta…) recién al llamarse.
   ========================================================= */
'use strict';

// Lo que ve quien preguntó mientras su pregunta no está en la guía
const ESTADO_DE_MI_PREGUNTA = {
  esperando: (pn) => `Ya le llegó ${aQuien(pn)}. Cuando conteste, usted verá la respuesta aquí y en Mi inicio.`,
  revision: (pn, conRespuesta) => conRespuesta
    ? `${mayus(pn)} ya contestó. Una persona del equipo está leyendo la respuesta antes de ponerla aquí.`
    : `Una persona del equipo la está leyendo. Después le llega ${aQuien(pn)}.`,
  autor: (pn) => `${mayus(pn)} prefirió no contestarla esta vez. Puede preguntarle otra cosa.`,
  equipo: () => 'No se pudo mandar. Puede preguntar otra cosa.'
};
const vaEnCamino = (mia) => !!mia && (mia.estado === 'esperando' || (mia.ocultaPor === 'revision' && !mia.conRespuesta));
// ¿La hizo otra persona, con cuenta? El Equipo SABERES no es una persona (el backend lo vuelve a revisar)
const tieneAutorQueContesta = (guia) => !!guia.autorId && guia.autorId !== usuario?.id && !guia.leccion && !/^equipo\b/i.test(guia.autor || '');
const recortar = (t, max) => t.length <= max ? t : t.slice(0, max).replace(/\s+\S*$/, '') + '…';

const botonEscuchar = (texto) => {
  const b = el(`<button type="button" class="pildora">${icono('speaker', 22)}Escuchar</button>`);
  b.addEventListener('click', () => hablar(texto, { forzar: true }).catch(() => {}));
  return b;
};

/* ---------- Avisos en Mi inicio y en Mis guías: una pregunta a la vez ---------- */
// Pinta los avisos y devuelve lo mismo en una frase, para decirlo en voz alta
async function avisosDePreguntas(caja) {
  caja.hidden = true;
  const r = await get('/api/mis-preguntas').catch(() => null);
  const espera = r?.porResponder || [], [nueva] = r?.respuestasNuevas || [];
  const avisos = [];
  if (espera.length) {
    const [p] = espera;
    avisos.push({ t: `${p.de} le pregunta por «${p.guia}»`, x: p.pregunta, b: 'Contestar la pregunta', ir: () => abrir('contestar'),
      mas: espera.length > 1 ? `Hay ${espera.length} preguntas esperando. Van de a una.` : '' });
  }
  if (nueva) {
    avisos.push({ t: `${mayus(nombreAutor(nueva.autor))} contestó su pregunta sobre «${nueva.guia}»`, x: nueva.respuesta, b: 'Ver la respuesta', ir: () => verRespuesta(nueva.guiaId) });
  }
  caja.innerHTML = '';
  avisos.forEach((a) => {
    const nota = el(`<article class="preg-aviso">${icono('chat', 30)}
        <div class="preg-aviso-txt"><h2>${esc(a.t)}</h2><p>«${esc(recortar(a.x, 160))}»</p>${a.mas ? `<p class="preg-mas">${esc(a.mas)}</p>` : ''}</div>
        <div class="preg-acciones"></div></article>`);
    nota.querySelector('.preg-acciones').append(botonEscuchar(`${a.t}. ${a.x}`), boton(a.b, 'btn-s btn-md', a.ir, 'next', true));
    caja.append(nota);
  });
  caja.hidden = !avisos.length;
  return avisos.map((a) => `${a.t}. `).join('');
}

async function verRespuesta(guiaId) {
  const guia = (await traerGuias()).find((x) => x.id === guiaId);
  if (!guia) return;
  await abrir('guia-joven', { guia });
  $('#preg-respondidas')?.scrollIntoView({ block: 'center' });
}

/* ---------- En la guía: lo ya contestado y el botón para preguntar ---------- */
async function pintarPreguntasAlAutor(g, guia) {
  if (guia.leccion || !guia.id) return;
  const r = await post('/api/preguntas-autor', { guiaId: guia.id }).catch(() => null);
  if (g !== generacion || !Array.isArray(r?.preguntas)) return;
  const pn = nombreAutor(guia.autor);
  if (r.preguntas.length) {
    const sec = el(`<section class="preg-lista" id="preg-respondidas" aria-labelledby="preg-lista-t">
        <h2 class="t3" id="preg-lista-t">${mayus(esc(pn))} contestó estas preguntas</h2>
        <ul>${r.preguntas.map((p) => `<li><p class="preg-p"><b>${esc(p.de)} preguntó:</b> ${esc(p.pregunta)}</p>
          <p class="preg-r"><b>${esc(p.autor)}:</b> ${esc(p.respuesta)}</p></li>`).join('')}</ul></section>`);
    sec.append(botonEscuchar(r.preguntas.map((p) => `${p.de} preguntó: ${p.pregunta} ${p.autor} contestó: ${p.respuesta}`).join(' ')));
    $('#j2-cuerpo').append(sec);
  }
  if (!r.puedePreguntar) return;
  const mia = r.mia;
  const caja = el(`<section class="preg-pedir" aria-labelledby="preg-pedir-t">
      <h2 class="t3" id="preg-pedir-t">Preguntarle ${esc(aQuien(pn))}</h2>
      ${mia ? `<p class="preg-mia"><b>Usted preguntó:</b> «${esc(mia.pregunta)}»</p><p>${esc(ESTADO_DE_MI_PREGUNTA[mia.ocultaPor || mia.estado](pn, mia.conRespuesta))}</p>`
    : `<p>Le contesta ${esc(pn)} en persona, cuando pueda. Puede tardar unos días.</p>`}
    </section>`);
  if (!vaEnCamino(mia)) caja.append(boton(`Preguntarle ${aQuien(pn)}`, 'btn-s btn-md', () => abrir('preguntar-autor', { guia }), 'chat'));
  $('#j2-autor').append(caja);
}

// En la guía paso a paso: un botón junto a «Ver todos los pasos»
function pintarBotonPreguntar(guia) {
  const b = $('#g-preguntar');
  b.hidden = true;
  // Solo si el backend ya sabe de preguntas: la página se puede publicar antes, y la pregunta dictada se perdería
  const g = generacion;
  if (tieneAutorQueContesta(guia)) {
    get('/api/mis-preguntas').then((r) => { if (g === generacion) b.hidden = !Array.isArray(r?.porResponder); }).catch(() => {});
  }
  b.querySelector('span').textContent = `Preguntarle ${aQuien(nombreAutor(guia.autor))}`;
  b.onclick = () => abrir('preguntar-autor', { guia });
}

/* ---------- Decir o escribir un texto, revisarlo y mandarlo ---------- */
// Lo dictado se muestra para corregirlo antes de mandar; lo escrito ya se vio. Un error deja el texto en el campo.
async function dictarYMandar(g, { que, mandar }) {
  while (true) {
    const r = await pedirRespuesta({ etiqueta: `O escriba su ${que}`, boton: esCelular() ? 'Mandar' : `Mandar ${que}`, continuo: true });
    let texto = r.texto, listo = r.escrito, aviso = '';
    while (true) {
      if (!listo) {
        const espera = confirmar({ si: aviso ? 'Mandarla de nuevo' : 'Sí, mandarla', no: 'Decirla de nuevo', iconoSi: 'send', vozSi: ['mandar', 'mandela'], prellenar: texto, aviso });
        hablar(aviso || `Usted dijo: «${texto}». ¿La mando?`).catch(() => {});
        const si = await espera;
        texto = zonaActiva().querySelector('[data-campo]').value.trim() || texto;
        if (!si) break;
      }
      const d = await pensar(mandar(texto));
      vigente(g);
      if (d && !d.error) return d;
      aviso = d?.error || 'No pude mandarla. Inténtelo otra vez.';
      listo = false;
    }
  }
}

/* ---------- Pantalla: preguntarle al autor ---------- */
async function flujoPreguntarAutor(g, { guia }) {
  if (!requiereUsuario()) return;
  const pn = nombreAutor(guia.autor);
  $('#pa-pedir').hidden = false;
  $('#pa-listo').hidden = true;
  $('#pa-guia').textContent = guia.titulo;
  $('#pa-titulo').textContent = `¿Qué le quiere preguntar ${aQuien(pn)}?`;
  $('#pa-lead').textContent = `Le contesta ${pn} en persona, no una máquina. Puede tardar unos días.`;
  $('#pa-quien').innerHTML = `${avatar(guia, 64)}<p class="j2-nombre">${esc(guia.autor)}</p>`;
  $('#pa-nombre').textContent = `${mayus(pn)} verá solo su primer nombre: ${primerNombre(usuario.nombre)}.`;
  $('#pa-ahora').onclick = async () => { await abrir('guia-joven', { guia }); $('#j2-pregunta')?.focus(); };
  await hablar(`${$('#pa-titulo').textContent} ${$('#pa-lead').textContent}`);
  const d = await dictarYMandar(g, { que: 'pregunta', mandar: (texto) => post('/api/preguntar', { guiaId: guia.id, texto }) });
  const dice = d.aviso || `Cuando ${pn} conteste, verá la respuesta en Mi inicio. También queda en la guía, para que le sirva a otras personas.`;
  $('#pa-pedir').hidden = true;
  $('#pa-listo').hidden = false;
  $('#pa-listo-t').textContent = d.aviso ? 'Recibimos su pregunta' : `Su pregunta le llegó ${aQuien(pn)}`;
  $('#pa-listo-x').textContent = dice;
  hablar(`${$('#pa-listo-t').textContent}. ${dice}`).catch(() => {});
  await elegir([{ texto: 'Volver a la guía', clase: 'btn-p', icono: 'book', valor: true, voz: ['volver', 'guia'] }]);
  return abrir('guia-joven', { guia });
}

/* ---------- Pantalla: contestar, una pregunta a la vez ---------- */
async function flujoContestar(g) {
  if (!requiereUsuario()) return;
  $('#ct-pedir').hidden = $('#ct-listo').hidden = true;   // nada que tocar hasta tener la pregunta
  const r = await pensar(get('/api/mis-preguntas'));
  vigente(g);
  if (r?.error) return terminarDeContestar(g, 'No pude traer las preguntas', r.error);
  const [p] = r?.porResponder || [];
  if (!p) return terminarDeContestar(g, 'No tiene preguntas esperando', 'Cuando alguien le pregunte por una de sus guías, la verá aquí y en Mi inicio.');
  const quedan = r.porResponder.length - 1;
  $('#ct-guia').textContent = `Sobre su guía «${p.guia}»`;
  $('#ct-titulo').textContent = `${p.de} le pregunta`;
  $('#ct-pregunta').textContent = p.pregunta;
  $('#ct-quedan').textContent = quedan ? `Después de esta ${quedan === 1 ? 'queda 1 pregunta' : `quedan ${quedan} preguntas`}.` : '';
  $('#ct-escuchar').onclick = () => hablar(p.pregunta, { forzar: true }).catch(() => {});
  $('#ct-no').onclick = () => ejecutar((g2) => noContestar(g2, p));
  $('#ct-pedir').hidden = false;
  $('#ct-titulo').focus({ preventScroll: true });
  await hablar(`${p.de} le pregunta por «${p.guia}»: ${p.pregunta} Puede contestar con su voz o escribiendo.`);
  const d = await dictarYMandar(g, { que: 'respuesta', mandar: (texto) => post('/api/responder', { id: p.id, texto }) });
  return terminarDeContestar(g, d.aviso ? 'Recibimos su respuesta' : `¡Gracias! ${p.de} ya puede ver su respuesta`,
    d.aviso || `También quedó en su guía «${p.guia}», para todos los que vengan después.`, quedan);
}

async function noContestar(g, p) {
  const d = await pensar(post('/api/responder', { id: p.id, noContesta: true }));
  vigente(g);
  const r = d?.error ? null : await get('/api/mis-preguntas');
  vigente(g);
  return d?.error ? terminarDeContestar(g, 'No pude guardar eso', d.error)
    : terminarDeContestar(g, 'Está bien, no tiene que contestar todo', `${p.de} verá que esta vez prefirió no contestar. No se publica nada.`, r?.porResponder?.length || 0);
}

async function terminarDeContestar(g, titulo, texto, quedan = 0) {
  $('#ct-pedir').hidden = true;
  $('#ct-listo').hidden = false;
  $('#ct-listo-t').textContent = titulo;
  $('#ct-listo-x').textContent = texto;
  $('#ct-listo-t').focus({ preventScroll: true });
  hablar(`${titulo}. ${texto}`).catch(() => {});
  const inicio = { texto: volverA('inicio'), clase: quedan ? 'btn-s' : 'btn-p', icono: 'home', valor: 'inicio', voz: ['volver', 'inicio'] };
  const v = await elegir(quedan ? [{ texto: 'Ver la siguiente pregunta', clase: 'btn-p', icono: 'chat', valor: 'contestar', voz: ['siguiente', 'si', 'ver'] }, inicio] : [inicio]);
  return abrir(v);
}
