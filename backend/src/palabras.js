// SABERES · Palabras clave que cualquiera probaría primero
// Se rechazan al crear la cuenta y al cambiar la palabra clave. Al entrar con una, la página propone cambiarla.
import { norm } from "./util.js";

const COMUNES = new Set(`
saberes hola clave palabra secreto secreta contrasena password entrar cuenta nombre nada ninguna ninguno nose
rosa rosas clavel claveles margarita margaritas copihue copihues girasol girasoles tulipan tulipanes violeta violetas
jazmin orquidea orquideas lirio lirios azucena hortensia hortensias camelia dalia geranio geranios cardenal petunia
begonia gardenia lavanda amapola narciso crisantemo magnolia flor flores jardin
rojo azul verde amarillo amarilla blanco blanca negro negra rosado morado celeste naranja cafe gris
perro perrito perrita gato gatito gatita luna canela negrito negrita blanquita pelusa manchas toby cachupin bobby pancho lassie firulais
amor vida familia casa mama papa madre padre hijo hija hijos nieto nieta nietos esposo esposa abuela abuelo hermana hermano
dios jesus cristo virgen maria jose juan carmen pedro luis ana carlos francisco patricia manuel jorge teresa
chile chileno santiago valparaiso cueca colocolo universidad catolica
paz feliz felicidad esperanza alegria amistad salud corazon cielo estrella mariposa angel angelito
lunes martes miercoles jueves viernes sabado domingo enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre
uno cuatro cinco seis siete ocho nueve diez pan empanada cazuela tomate manzana agua mate vino playa
`.split(/\s+/).filter(Boolean));

/** ¿La probaría alguien que conoce el nombre y la comuna de la persona? */
export function adivinable(clave, { nombre = "", comuna = "" } = {}) {
  const k = norm(clave).replace(/ /g, "");
  if (COMUNES.has(k) || /^(.)\1+$/.test(k)) return true;
  return [...norm(nombre).split(" "), ...norm(comuna).split(" "), norm(comuna).replace(/ /g, "")].includes(k);
}
