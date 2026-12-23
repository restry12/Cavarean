// Solo para la casa de ejemplo. En la de verdad los vecinos vienen de GET /api/hogar, y quien no dejó su nombre prende su ventana sin él
export const EJEMPLO = [['Juan', 'Valdivia', 'Me quedó igual a la de mi abuela.', 2], ['Marta', 'Ovalle', 'La hice para mis hijos el domingo.'], ['Tomás', '', 'Primera vez que cocino algo así.'], ['Ximena', 'Castro', 'Mi casa entera olía a campo.', 1], ['Pedro', 'Rancagua', 'Se la llevé a mi vecina enferma.']].map(([nombre, comuna, nota, ensena = 0]) => ({ nombre, comuna, nota, ensena }));

// Lo que se dice en el barrio. ramas: por cada casa que aprendió de alguien que aprendió de ti, el número de la casa de ese alguien
const RAMAS = 3, RAMAS_EN_TOTAL = 8;
export function relato(que, gente, vecinos) {
  const cosa = /^a hacer (?!(que|tu|su|mi|lo|m[aá]s|muy|sin|con|de|en|\S+[aei]r(se)?)(\s|$))/i.test(que) ? que.replace(/^a hacer ((una?|unos|unas|el|la|los|las) )?/i, '') : '', varias = /^\S+s(\s|$)/i.test(cosa);
  const casas = vecinos.slice(0, gente), ensenan = casas.filter((v) => v.ensena > 0), ramas = casas.flatMap((v, i) => Array(Math.min(RAMAS, v.ensena || 0)).fill(i)).slice(0, RAMAS_EN_TOTAL);
  return { sujeto: cosa ? `${varias ? 'Tus' : 'Tu'} ${cosa}` : 'Lo que enseñaste', vive: varias ? 'viven' : 'vive', casas, ramas, final: !ensenan.length ? 'Todo salió de tu casa.' : ensenan.length === 1 ? `Y ${ensenan[0].nombre} ahora también enseña.` : `Y ${ensenan.length} de esas personas ahora también enseñan.` };
}
