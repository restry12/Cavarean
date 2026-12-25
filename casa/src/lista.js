// Para celulares que no pueden dibujar la casa: lo mismo, en una lista por habitación
import { HABITACIONES, gracias, habitacionDe } from './catalogo.js';
import { completas, vista } from './memoria.js';
const limpio = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function crearLista(pie = '<a class="p" href="#">Volver al chat</a>') {
  const L = document.querySelector('#lista'); document.body.classList.add('sencilla'); document.body.dataset.listo = '1';
  const pinta = () => { if (!location.hash.startsWith('#hogar')) return; L.hidden = false; L.innerHTML = `<h1>Tu hogar</h1>${Object.entries(HABITACIONES).map(([h, H]) => { const l = completas.filter((c) => (c.sala || habitacionDe(c.categoria)) === h).reverse(); return l.length ? `<h2>${H.nombre}</h2><ul>${l.map((c) => `<li data-modo="${c.modo}">${c.nuevo ? '<b>Nuevo</b>' : ''}${limpio(gracias(c))}${c.abre ? ` <a href="${limpio(c.abre)}">${c.modo === 'contó' ? 'Ver la historia' : c.modo === 'aprendió' ? 'Repasar' : 'Ver mi guía'}</a>` : ''}</li>`).join('')}</ul>` : ''; }).join('')}${completas.length ? '' : '<p>Lo que enseñes, aprendas o cuentes va a aparecer aquí solo.</p>'}${pie}`; completas.filter((c) => c.nuevo).forEach(vista); };
  addEventListener('hashchange', () => { L.hidden = true; pinta(); }); pinta();
}
