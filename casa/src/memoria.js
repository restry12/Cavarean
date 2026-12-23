// Lo que la persona de verdad ha hecho en SABERES (GET /api/hogar). Qué ya se vio queda en este aparato.
import { ROSA, habitacionDe } from './catalogo.js';
import { elegir } from './elegir.js';
const POR_HABITACION = 6, BRILLAN = 5, RECIENTE = 14 * 864e5;
export let nombre = '', totales = null; export const todas = [], completas = [];
let llave = '', vistos = {};
export const guardar = () => { try { localStorage.setItem(llave, JSON.stringify(vistos)); } catch { /* sin permiso para guardar: dura lo que dure la visita */ } };
export const nuevas = () => completas.filter((c) => c.nuevo);
export function vista(c) { c.nuevo = false; vistos[c.id] = c.marca; guardar(); }
export const preparar = (modo, texto) => elegir(modo, texto), sumar = (c) => { const n = { ...c, id: `prueba:${todas.length}`, nuevo: true, abre: null }; todas.push(n); return n; };

// «Cómo hacer una videollamada» → «a hacer una videollamada» · «Pan amasado» → «a hacer pan amasado» · lo que no calza se dice tal cual, entre comillas
const NO_ES_VERBO = /^(telar|collar|taller|hogar|az[uú]car|lugar|altar|alfiler|ajuar|celular|mujer|placer|mar|bar|manjar|familiar|popular|escolar|militar|par|pilar|bazar|solar|calamar|caviar|paladar|primer|tercer|ayer|alquiler|cualquier|souvenir|charlas?|perlas?|carl[ao]s?)$/i, ACENTO_ANTES = /[áéíóú].*[aei]r$/i, NO_SE_HACE = /^(el|la|los|las|lo|mi|mis|mil|tu|sus?|de|del|en|para|por|con|qu[eé]|cu[aá]ndo|c[oó]mo|d[oó]nde|recetas?|secretos?|trucos?|tips|consejos?|gu[ií]a|clase|curso|cocina|todo|\d+)$/i;
export function comoSeDice(titulo, categoria) {
  const t = titulo.trim().replace(/^[¡¿\s]+|[.!?…\s]+$/g, ''); if (!t) return `«${titulo.trim()}»`; const s = t.replace(/^c[oó]mo\s+(se\s+)?(?=\S+[aeií]r(se|l[oae]s?|me)?\s)/i, ''), p = s.split(/\s/)[0].replace(/[,;:.]+$/, ''), baja = p.slice(1) === p.slice(1).toLowerCase() ? s[0].toLowerCase() + s.slice(1) : s;
  if (/([aei]r|ír)(se|l[oae]s?|me)?$/i.test(p) && p.length > 2 && !NO_ES_VERBO.test(p) && !ACENTO_ANTES.test(p)) return `a ${baja}`;
  return categoria === 'cocina' && !NO_SE_HACE.test(p) ? `a hacer ${baja.replace(/^(una?|unos|unas)\s+/i, '')}` : `«${t}»`;
}
const MES = new Intl.DateTimeFormat('es-CL', { month: 'long' }), DIA = (d) => new Date(d).setHours(0, 0, 0, 0);
export function cuandoFue(f, hoy = new Date()) { const d = new Date(f), dias = Math.round((DIA(hoy) - DIA(d)) / 864e5), mes = MES.format(d); return dias <= 0 ? 'Hoy' : dias === 1 ? 'Ayer' : dias < 7 ? `Hace ${dias} días` : (mes[0].toUpperCase() + mes.slice(1)) + (d.getFullYear() === hoy.getFullYear() ? '' : ` de ${d.getFullYear()}`); }
const primero = (n) => (/^una persona\b/i.test(n) ? n[0].toLowerCase() + n.slice(1) : /^equipo\b/i.test(n) ? `el ${n}` : /^(don|doña|señora?)\s/i.test(n) ? n : n.trim().split(/\s+/)[0]);

export function convertir(x) {
  const que = x.modo === 'contó' ? x.titulo : comoSeDice(x.titulo, x.categoria), c = elegir(x.modo, x.titulo, x.categoria || undefined);
  return { ...c, que, categoria: x.categoria || c.categoria, id: x.id, cuando: cuandoFue(x.cuando), con: x.con ? primero(x.con) : null, gente: x.gente || 0, gusta: x.modo === 'contó', nota: x.nota, aviso: x.aviso ? primero(x.aviso.nombre) : null, casas: (x.casas || []).map((v) => { const n = primero(v.nombre?.trim() || 'Alguien'); return { ...v, nombre: n[0].toUpperCase() + n.slice(1) }; }),
    marca: x.aviso?.cuando || x.cuando, abre: x.guiaId ? `/?guia=${encodeURIComponent(x.guiaId)}` : x.historiaId ? `/?historia=${encodeURIComponent(x.historiaId)}` : null };
}
// La primera vez en este aparato solo brilla lo de las últimas dos semanas; después, todo lo que no se ha visto
export function recibir({ nombre: n, cosas }, quien, ahora = Date.now()) {
  nombre = n; llave = `saberes-hogar:${quien}`; let antes = null; try { antes = JSON.parse(localStorage.getItem(llave)); } catch { /* como si fuera la primera vez */ }
  completas.push(...cosas.map(convertir)); vistos = {};
  for (const c of completas) { const ya = antes?.[c.id]; c.nuevo = antes ? !(ya >= c.marca) : ahora - new Date(c.marca) < RECIENTE; if (!c.nuevo) vistos[c.id] = c.marca; } guardar();
  // En la casa: por habitación, primero lo nuevo y después lo más reciente. El resto está en la lista
  // Pocas en rojo a la vez: las más recientes. Las demás ya están en su lugar, sin apuro
  completas.filter((c) => c.nuevo).sort((a, b) => (a.marca < b.marca ? 1 : -1)).slice(BRILLAN).forEach(vista);
  const caben = new Set(), hay = {}; for (const c of [...completas].reverse().sort((a, b) => b.nuevo - a.nuevo)) if ((hay[c.sala] = (hay[c.sala] || 0) + 1) <= POR_HABITACION) caben.add(c);
  todas.push(...completas.filter((c) => caben.has(c))); totales = {}; for (const c of completas) totales[c.modo] = (totales[c.modo] || 0) + 1; for (const m of ['enseñó', 'aprendió', 'contó']) totales[m] ||= 0;
}
export function deEjemplo() { nombre = ROSA.nombre; llave = 'saberes-hogar:ejemplo'; ROSA.cosas.forEach((c, i, l) => { const x = { ...c, id: i + 1, sala: c.sala || habitacionDe(c.categoria), nuevo: i === l.length - 1, abre: null }; completas.push(x); todas.push(x); }); }
