import { MESA } from './mesa.js'; import { VIDA_DE_CASA } from './vida.js'; import { SABOR } from './sabor.js'; import { MANOS } from './manos.js'; import { T, caja, mat } from '../base.js';
const TODOS = { ...MESA, ...VIDA_DE_CASA, ...SABOR, ...MANOS };
export function crearObjeto(pieza, op) { if (Object.hasOwn(TODOS, pieza)) return TODOS[pieza](op); const g = new T.Group(); g.add(caja(.25, .25, .25, mat.mate(op.color), [0, .125, 0])); return { g }; }   // provisorio mientras se hacen
