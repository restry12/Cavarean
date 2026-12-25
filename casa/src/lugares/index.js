import { crearCampo } from './campo.js'; import { crearCerro } from './cerro.js'; import { crearPoblacion } from './poblacion.js';
export const crearLugar = (lugar, casa, ficha) => ({ campo: crearCampo, cerro: crearCerro, poblacion: crearPoblacion })[lugar](casa, ficha);
