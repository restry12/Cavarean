// Puerta de «Tu hogar» en SABERES (/hogar, el link que llega por WhatsApp). La sesión es la misma de la página: la que guarda public/app.js.
import { deEjemplo, recibir } from './memoria.js';
const Q = new URLSearchParams(location.search), espera = document.querySelector('#espera'), aparato = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, borra(k) { try { localStorage.removeItem(k); } catch { /* nada que borrar */ } } };
const sesion = () => { try { return JSON.parse(aparato.get('saberes-sesion')); } catch { return null; } }, pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const guarda = () => { try { localStorage.setItem('saberes-prueba', '1'); localStorage.removeItem('saberes-prueba'); return true; } catch { return false; } };
const entrar = () => { if (!guarda()) throw Object.assign(new Error('sin almacenamiento'), { dice: 'Este navegador no guarda tu sesión. Abre el link en Chrome o Safari.' }); location.replace(`/?hogar=1${Q.has('utm_source') ? `&utm_source=${encodeURIComponent(Q.get('utm_source'))}` : ''}`); return new Promise(() => {}); };
// La letra que eligió en SABERES (A, A+, A++) vale también en su casa: las mismas escalas de app.js
const letra = [1, 1.11, 1.22][aparato.get('saberes-letra')] || 1; document.documentElement.style.setProperty('--l', letra); document.documentElement.toggleAttribute('data-grande', letra > 1);
// El servidor puede estar dormido y tardar cerca de un minuto en despertar: se insiste sin asustar a nadie
async function traer(token) {
  for (const hasta = Date.now() + 75e3; ;) {
    const corte = new AbortController(), reloj = setTimeout(() => corte.abort(), 55e3); let r = null;
    try { r = await fetch('/api/hogar', { headers: { Authorization: `Bearer ${token}` }, signal: corte.signal }); if (r.ok) return await r.json(); } catch { /* sin conexión o dormido */ } finally { clearTimeout(reloj); }
    if (r?.status === 401) { if (aparato.get('saberes-aparato-compartido') === '1') aparato.borra(`saberes-libro:${sesion()?.id}`); aparato.borra('saberes-sesion'); return entrar(); }   // en un aparato de varias personas no queda la dedicatoria de «Mi libro»
    if (r?.status === 403) { location.replace('/'); return new Promise(() => {}); }   // sin acceso al día: la página explica cómo activarlo
    if ((r && r.status < 500) || Date.now() > hasta) throw new Error(`/api/hogar respondió ${r?.status || 'nada'}`);
    espera.textContent = 'La casa está despertando. Puede tardar un minuto…'; await pausa(4000);
  }
}
const puede = () => { if (Q.has('lista')) return false; try { const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return false; gl.getExtension('WEBGL_lose_context')?.loseContext(); return true; } catch { return false; } };
// Si alguien cierra la sesión (en otra pestaña, o antes de volver «atrás» a esta), esta casa ya no se muestra
function cuidar(token) {
  const revisa = () => { if (sesion()?.token === token) return; document.documentElement.style.visibility = 'hidden'; location.reload(); };
  addEventListener('pageshow', (e) => { if (e.persisted) revisa(); }); addEventListener('storage', revisa);
}
// Cuánto se usa la casa, con el mismo contador y el mismo permiso de la página (public/medicion.js). Nunca qué cosa miró.
// Parte recién con la casa a la vista, y nada lo espera: si no carga, la casa se abre igual.
function medir() {
  const mira = () => window.MEDICION.pantalla({ cosa: 'hogar-cosa', barrio: 'hogar-barrio' }[document.body.dataset.modo] || 'hogar-casa');
  document.body.dataset.letra = aparato.get('saberes-letra') || '0';
  document.head.append(Object.assign(document.createElement('script'), { src: '/medicion.js', onload() { if (!window.MEDICION) return; window.MEDICION.identidad(sesion()); mira(); new MutationObserver(mira).observe(document.body, { attributeFilter: ['data-modo'] }); } }));
}
async function abrir() {
  if (Q.get('mock') === '1') { deEjemplo(); document.querySelector('#nota').hidden = false; document.querySelectorAll('a[href="/"]').forEach((a) => { a.href = '/?mock=1'; }); } else { const s = sesion(); if (!s?.token) return entrar(); cuidar(s.token); recibir(await traer(s.token), s.id || s.nombre); medir(); }
  if (!location.hash.startsWith('#hogar')) history.replaceState(history.state, '', '#hogar');
  const lista = () => import('./lista.js').then((m) => m.crearLista(`${Q.has('lista') ? `<a class="p" href="/hogar/${Q.get('mock') === '1' ? '?mock=1' : ''}">Ver mi casa</a>` : ''}<a class="p" href="/">Ir a SABERES</a>`));
  if (!puede()) return lista(); return import('./main.js').then((m) => m.listo).catch((e) => { console.error('No se pudo dibujar la casa; se muestra la lista.', e); return lista(); });
}
abrir().catch((e) => { console.error(e); espera.innerHTML = `<span></span><button class="p" id="otra">Probar de nuevo</button><a id="sale" href="/">Ir a SABERES</a>`; espera.querySelector('span').textContent = e.dice || 'No pude abrir tu casa. Revisa tu internet y prueba de nuevo.'; document.querySelector('#otra').onclick = () => location.reload(); });
