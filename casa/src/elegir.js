// De un título y su categoría a una cosa de la casa. Por palabras, sin IA: la misma guía da siempre la misma cosa, para quien la enseña y para quien la aprende.
import { COLORES } from './base.js';
import { HABITACIONES, PIEZAS, PUESTOS, habitacionDe } from './catalogo.js';
export const llano = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const TINTES = { celeste: 'celeste', azul: 'azul', turquesa: 'turquesa', verde: 'verde', amarill: 'amarillo', naranj: 'naranjo', roj: 'rojo', rosad: 'rosado', blanc: 'blanco', negr: 'negro', gris: 'gris', 'moras?(?![a-z])': 'vino', arandano: 'vino', ciruela: 'vino', uva: 'vino', membrillo: 'naranjo', damasco: 'naranjo', durazno: 'amarillo', alcayota: 'crema', manjar: 'cafe' };   // también el color de la fruta
const TEMAS = { cocina: 'cocinar|receta|horno|freir|hervir|masa|salsa|ensalada|pescado|carne|dulce|comida|sushi|asado|pasta|arroz|torta', huerto: 'planta|jardin|tierra|arbol|maceta|sembr|abeja|gallina|regar', oficios: 'arregl|repar|constru|clavar|motor|pintar|taller|instalar|madera|fierro|destap|caneria|lavaplatos|gotera', hogar: 'coser|tejer|lavar|limpiar|planchar|ropa|bordar|ordenar|manchas|casa', digital: 'celular|internet|computador|aplicacion|clave|mensaje|foto' };
// Con categoría (las guías de SABERES la traen) manda ella: la cosa va en su habitación, y si las palabras no dicen cuál es, hay una de siempre
const DE_SIEMPRE = { digital: 'celular', huerto: 'almacigo', oficios: 'herramientas', historias: 'album' };
export function elegir(modo, texto, categoria) {
  const manda = modo === 'contó' ? 'historias' : categoria, suya = manda && habitacionDe(manda);
  const que = texto.trim().replace(/[.!]+$/, '').replace(/^(hoy\s+)?(yo\s+)?(enseñ[éeó]|aprend[íi][óo]?|cont[éeó])\s+/i, ''), t = llano(que); let mejor = null;
  for (const [pieza, p] of Object.entries(PIEZAS)) if (!categoria || p.va[suya]) for (const d of p.dicen || []) { const m = new RegExp(`(^|[^a-z])${llano(d)}(?:s|es|cito|cita|ito|ita)?(?![a-z])`).exec(t); const largo = d.length - (/^\S+[aei]r$/.test(d) ? 20 : 0); if (m && (!mejor || largo > mejor.largo)) mejor = { pieza, largo }; }   // «plantar tomates» son tomates: el verbo pesa menos que la cosa
  const tema = modo === 'contó' ? 'historias' : Object.keys(TEMAS).find((k) => new RegExp(`(^|[^a-z])(${TEMAS[k]})`).test(t)) || 'historias';
  let pieza = mejor?.pieza || 'recuerdo', sala = pieza === 'recuerdo' ? habitacionDe(tema) : Object.keys(PIEZAS[pieza].va)[0]; if (modo === 'contó' && PIEZAS[pieza].va.living) sala = 'living'; if (categoria) { if (!mejor) pieza = DE_SIEMPRE[manda] || 'recuerdo'; sala = suya; }
  const c = Object.keys(TINTES).find((k) => new RegExp(`(^|\\s)${k}`).test(t));
  return revisar({ modo, que, categoria: HABITACIONES[sala].de[modo === 'contó' ? HABITACIONES[sala].de.length - 1 : 0], sala, pieza, color: c ? TINTES[c] : PIEZAS[pieza].color, cuando: 'Hoy' });
}
export function revisar(c) { if (!Object.hasOwn(PIEZAS, c.pieza) || !PIEZAS[c.pieza].va[c.sala]) { c.pieza = 'recuerdo'; c.color = 'cafe'; } if (!Object.hasOwn(COLORES, c.color)) c.color = PIEZAS[c.pieza].color; return c; }
export { PUESTOS };
