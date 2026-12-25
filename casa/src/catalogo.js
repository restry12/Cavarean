// La casa de una persona en SABERES. Cada cosa que enseña, aprende o cuenta aparece en la habitación de su categoría.
// Las categorías son las de SABERES: cocina, huerto, oficios, hogar, digital, historias.
// En un celular parado el patio va delante de la casa, donde hay espacio; en pantalla ancha, a su lado
export const PARADO = innerWidth / innerHeight < .9;
export const HABITACIONES = {
  living:  { nombre: 'Living', en: [-5.9, 0, 0], de: ['digital', 'historias'], vacia: 'Aquí van tus historias y lo del celular' },
  cocina:  { nombre: 'Cocina', en: [0, 0, 0], de: ['cocina'], vacia: 'Aquí va lo que sabes cocinar' },
  huerto:  { nombre: 'Patio', en: PARADO ? [-2.95, 0, 15.6] : [5.9, 0, 0], de: ['huerto'], vacia: 'Aquí va lo que sabes plantar' },
  costura: { nombre: 'Pieza de costura', corto: 'Costura', en: [-5.9, 3, 0], de: ['hogar'], vacia: 'Aquí va lo que haces para la casa' },
  taller:  { nombre: 'Taller', en: [0, 3, 0], de: ['oficios'], vacia: 'Aquí va lo que sabes arreglar' }
};
export const habitacionDe = (categoria) => Object.keys(HABITACIONES).find((h) => HABITACIONES[h].de.includes(categoria)) || 'living';

// Puestos por habitación, en medidas de la propia habitación. `en`: punto de apoyo. `gira`: hacia dónde mira (0 = hacia quien visita, +z).
// suelo: el origen de la pieza es el centro de su base · muro: el centro de su espalda, pegada al muro · cuelga: su punto más alto
const s = (en, max, gira = 0) => ({ tipo: 'suelo', en, max, gira }), m = (en, gira = 0, max = [.8, .8, .2]) => ({ tipo: 'muro', en, max, gira }), CHICO = [.42, .4, .42], REPISA = [.44, .4, .26], RINCON = [.95, 1.2, .8], P2 = Math.PI / 2;
export const PUESTOS = {
  cocina: {
    fogon: s([-1.75, 0, -1.68], [1.15, 2.6, .8]), sobre_fogon: s([-1.98, .9, -1.6], [.36, .4, .36]), sobre_fogon2: s([-1.52, .9, -1.6], [.36, .4, .36]),
    mesa_1: s([.12, .78, .42], CHICO), mesa_2: s([.62, .78, .2], CHICO), mesa_3: s([1.08, .78, .46], CHICO), mueble: s([1.5, .9, -1.78], [.7, .45, .4]),
    repisa_1: s([1.0, 1.52, -1.94], REPISA), repisa_2: s([1.52, 1.52, -1.94], REPISA), repisa_3: s([2.04, 1.52, -1.94], REPISA),
    muro_fondo: m([-1.0, 1.75, -2.1], 0, [.34, .8, .2]), muro_izq: m([-2.7, 1.5, -.35], P2), muro_der: m([2.7, 1.55, -.55], -P2), cuelga: { tipo: 'cuelga', en: [-1.75, 2.6, .35], max: [.5, 1.3, .5], gira: 0 },
    suelo_izq: s([-2.05, 0, .95], RINCON, .7), suelo_der: s([2.1, 0, .9], RINCON, -.7), alfombra: s([-.9, 0, 1.05], [.6, .5, .6], .35)
  },
  living: {
    mesita_1: s([-.55, .45, .6], CHICO), mesita_2: s([-.02, .45, .72], CHICO), arrimo: s([2.35, .78, .2], CHICO, -P2),
    estante_1: s([1.0, 1.4, -1.92], REPISA), estante_2: s([1.5, 1.4, -1.92], REPISA), estante_3: s([2.0, 1.4, -1.92], REPISA), estante_4: s([1.0, .92, -1.92], REPISA), estante_5: s([1.5, .92, -1.92], REPISA), estante_6: s([2.0, .92, -1.92], REPISA),
    muro_fondo: m([-1.1, 1.75, -2.1]), muro_izq: m([-2.7, 1.55, .2], P2), muro_der: m([2.7, 1.65, .2], -P2), suelo_izq: s([-2.1, 0, 1.15], RINCON, .7), suelo_der: s([1.75, 0, 1.2], RINCON, -.5)
  },
  costura: {
    cama: s([-1.6, .56, -1.2], [1.5, .4, 1.1]), sillon: s([-1.15, .48, .75], [.5, .5, .5], .4), mesa_1: s([.45, .78, .1], CHICO), mesa_2: s([.98, .78, .16], CHICO),
    repisa_1: s([1.0, 1.52, -1.94], REPISA), repisa_2: s([1.52, 1.52, -1.94], REPISA), repisa_3: s([2.04, 1.52, -1.94], REPISA),
    muro_izq: m([-2.7, 1.55, .6], P2), muro_der: m([2.7, 1.55, -.3], -P2), suelo_izq: s([-2.15, 0, 1.3], RINCON, .7), suelo_der: s([2.05, 0, .95], RINCON, -.6)
  },
  taller: {
    banco_1: s([-1.7, .9, -1.65], [.5, .5, .5]), banco_2: s([-1.05, .9, -1.65], [.5, .5, .5]), banco_3: s([-.4, .9, -1.65], [.5, .5, .5]), repisa_1: s([1.1, 1.52, -1.94], REPISA), repisa_2: s([1.6, 1.52, -1.94], REPISA), repisa_3: s([2.1, 1.52, -1.94], REPISA),
    muro_izq: m([-2.7, 1.55, .1], P2), muro_der: m([2.7, 1.55, -.2], -P2), suelo_izq: s([-1.95, 0, .75], RINCON, .6), suelo_centro: s([.1, 0, .55], RINCON, -.15), suelo_der: s([1.95, 0, .8], RINCON, -.6)
  },
  huerto: {
    cama_1: s([-1.85, 0, -.95], [1.05, 1.6, .9]), cama_2: s([-.62, 0, -.95], [1.05, 1.6, .9]), cama_3: s([.62, 0, -.95], [1.05, 1.6, .9]), cama_4: s([1.85, 0, -.95], [1.05, 1.6, .9]),
    suelo_1: s([-1.6, 0, .8], [.9, 1.1, .8], .3), suelo_2: s([-.2, 0, .95], [.9, 1.1, .8]), suelo_3: s([1.35, 0, .8], [.9, 1.1, .8], -.3)
  }
};

// Todas las piezas posibles. `va`: puestos donde puede ir según la habitación. `dicen`: palabras que la nombran
const REP = ['repisa_1', 'repisa_2', 'repisa_3'], EST = ['estante_2', 'estante_5', 'estante_1', 'estante_4', 'estante_3', 'estante_6'], MESA = ['mesa_1', 'mesa_2', 'mesa_3'], CAMAS = ['cama_2', 'cama_3', 'cama_1', 'cama_4'], PISO = ['suelo_1', 'suelo_3', 'suelo_2'];
export const PIEZAS = {
  cocina_lena: { va: { cocina: ['fogon'] }, color: 'negro' }, cocina_gas: { va: { cocina: ['fogon'] }, color: 'blanco' }, tetera: { va: { cocina: ['sobre_fogon'] }, color: 'azul' }, canario: { va: { cocina: ['cuelga'] }, color: 'amarillo' }, gato: { va: { cocina: ['alfombra'], living: ['suelo_izq'] }, color: 'naranjo' }, brasero: { va: { cocina: ['suelo_izq'] }, color: 'negro' }, reloj: { va: { living: ['muro_der'] }, color: 'cafe' },
  olla:      { va: { cocina: ['sobre_fogon2', ...MESA] }, color: 'rojo', dicen: ['cazuela', 'porotos', 'sopa', 'puchero', 'guiso', 'charquican', 'caldillo', 'olla', 'pastel de choclo', 'arroz', 'legumbres'] },
  pan:       { va: { cocina: [...MESA, ...REP] }, color: 'crema', dicen: ['pan', 'amasado', 'hallulla', 'marraqueta', 'churrasca', 'sopaipilla', 'tortilla de rescoldo'] },
  mermelada: { va: { cocina: [...REP, 'mueble', ...MESA] }, color: 'rojo', dicen: ['mermelada', 'jalea', 'conserva', 'dulce de membrillo', 'dulce de mora', 'manjar', 'membrillo', 'mora', 'escabeche'] },
  queque:    { va: { cocina: [...MESA, 'mueble', ...REP] }, color: 'cafe', dicen: ['queque', 'torta', 'kuchen', 'bizcocho', 'pie de limon', 'galletas', 'postre', 'berlines', 'alfajores', 'calzones rotos'] },
  empanadas: { va: { cocina: [...MESA, 'mueble', ...REP] }, color: 'crema', dicen: ['empanada', 'pino', 'pebre', 'humita', 'masa de hoja'] },
  mate:      { va: { cocina: [...MESA, ...REP] }, color: 'cafe', dicen: ['mate', 'matecito', 'yerba'] },
  loza:      { va: { cocina: [...MESA, ...REP, 'mueble'] }, color: 'celeste', dicen: ['once', 'tecito', 'te', 'cafe', 'poner la mesa', 'infusion'] },
  ristra:    { va: { cocina: ['muro_fondo'] }, color: 'crema', dicen: ['ajo', 'ajos', 'ristra', 'merken', 'aji seco', 'cebolla'] },
  tomatera:  { va: { huerto: CAMAS }, color: 'rojo', dicen: ['tomate', 'tomatera', 'aji verde', 'pimenton', 'huerto en macetas', 'macetas', 'huerto'] },
  lechugas:  { va: { huerto: CAMAS }, color: 'verde', dicen: ['lechuga', 'acelga', 'cilantro', 'hortaliza', 'verduras', 'espinaca', 'zapallo', 'papas'] },
  compost:   { va: { huerto: PISO }, color: 'cafe', dicen: ['compost', 'abono', 'lombrices', 'tierra de hoja'] },
  almacigo:  { va: { huerto: PISO }, color: 'verde', dicen: ['almacigo', 'semilla', 'regar', 'riego', 'plantar', 'sembrar', 'trasplantar', 'podar', 'injerto', 'plantas', 'flores', 'rosal', 'cardenales', 'hierbas'] },
  canasto:   { va: { huerto: PISO, cocina: ['suelo_der'] }, color: 'cafe', dicen: ['cosecha', 'canasto', 'mimbre', 'feria'] },
  silla:     { va: { taller: ['suelo_centro', 'suelo_izq', 'suelo_der'] }, color: 'cafe', dicen: ['silla', 'mueble', 'mesa coja', 'encolar', 'barnizar', 'lijar', 'tapizar', 'carpinteria', 'madera', 'repisa'] },
  enchufe:   { va: { taller: ['muro_izq', 'muro_der'] }, color: 'blanco', dicen: ['enchufe', 'electricidad', 'interruptor', 'ampolleta', 'lampara', 'fusible', 'cable'] },
  herramientas: { va: { taller: ['banco_2', 'banco_1', 'banco_3'] }, color: 'rojo', dicen: ['herramienta', 'martillo', 'llave', 'gotera', 'cañeria', 'gasfiter', 'soldar', 'arreglar', 'reparar', 'bicicleta', 'zapatos', 'pintar', 'albañil'] },
  pajarera:  { va: { taller: ['banco_3', 'banco_1', 'banco_2'] }, color: 'celeste', dicen: ['pajarera', 'tallar', 'tallado', 'caja de madera', 'juguete', 'volantin', 'casita'] },
  bufanda:   { va: { costura: ['sillon', 'mesa_1', 'mesa_2'] }, color: 'rojo', dicen: ['bufanda', 'palillo', 'tejer', 'tejido', 'lana', 'gorro', 'chaleco', 'calcetines'] },
  manta:     { va: { costura: ['cama'] }, color: 'turquesa', dicen: ['manta', 'crochet', 'frazada', 'colcha', 'bordar', 'bordado', 'telar', 'cubrecama'] },
  maquina_coser: { va: { costura: ['suelo_der', 'suelo_izq'] }, color: 'negro', dicen: ['maquina de coser', 'coser', 'costura', 'basta', 'vestido', 'cierre', 'boton', 'cortina', 'pantalon'] },
  chanchito: { va: { costura: REP, living: EST }, color: 'negro', dicen: ['greda', 'chanchito', 'ceramica', 'ahorrar', 'alcancia', 'presupuesto', 'plata'] },
  celular:   { va: { living: ['mesita_1', 'arrimo', 'mesita_2'] }, color: 'azul', dicen: ['celular', 'videollamada', 'telefono', 'whatsapp', 'estafa', 'internet', 'computador', 'clave', 'correo electronico', 'aplicacion', 'mensaje', 'tarjeta bip', 'tramite'] },
  album:     { va: { living: ['mesita_2', 'mesita_1', ...EST] }, color: 'vino', dicen: ['album', 'fotos', 'fotografias', 'ordenar las fotos', 'recuerdos'] },
  carta:     { va: { living: ['arrimo', 'mesita_2', ...EST] }, color: 'crema', dicen: ['carta', 'cartero', 'escribir', 'poema', 'poesia'] },
  maleta:    { va: { living: ['suelo_der', 'suelo_izq'] }, color: 'cafe', dicen: ['maleta', 'viaje', 'tren', 'sali del campo', 'me fui', 'llegue a santiago', 'emigrar', 'barco'] },
  radio:     { va: { living: ['estante_2', 'estante_5', 'arrimo', 'estante_1', 'estante_3'] }, color: 'cafe', dicen: ['radio', 'radioteatro', 'tango', 'bolero', 'cueca', 'partido', 'baile'] },
  guitarra:  { va: { living: ['suelo_izq', 'suelo_der'] }, color: 'naranjo', dicen: ['guitarra', 'cantar', 'cancion', 'tonada', 'serenata', 'acordeon'] },
  foto:      { va: { living: ['muro_fondo', 'muro_izq', ...EST] }, color: 'cafe', dicen: ['matrimonio', 'nos casamos', 'mi mama', 'mi papa', 'mi abuela', 'mi abuelo', 'mi familia', 'mis hijos', 'mi hermano', 'retrato', 'foto'] },
  red:       { va: { living: ['muro_izq', 'muro_fondo'] }, color: 'turquesa', dicen: ['red de pesca', 'pescador', 'pescar', 'caleta', 'el mar'] },
  // Lo que todavía no sabemos hacer: una cajita con su nombre. Cabe en cualquier habitación
  recuerdo:  { va: { cocina: [...REP, ...MESA, 'mueble'], living: [...EST, 'mesita_2', 'mesita_1', 'arrimo'], costura: [...REP, 'mesa_2', 'mesa_1', 'suelo_izq', 'suelo_der'], taller: [...REP, 'banco_1', 'banco_3', 'banco_2'], huerto: ['suelo_2', 'suelo_3', 'suelo_1', ...CAMAS] }, color: 'cafe' }
};
// Lo que la casa tiene desde el primer día, sin circulito: para que nunca se vea vacía
export const DE_LA_CASA = [['cocina', 'cocina_lena', 'negro'], ['cocina', 'tetera', 'azul'], ['cocina', 'canario', 'amarillo'], ['cocina', 'gato', 'naranjo'], ['living', 'reloj', 'cafe']];

// Lo que Rosa ha hecho en SABERES. modo: enseñó | aprendió | contó. Todo inventado
export const ROSA = {
  nombre: 'Rosa', cosas: [
    { modo: 'enseñó', que: 'a hacer pan amasado', categoria: 'cocina', pieza: 'pan', color: 'crema', cuando: 'Marzo', gente: 14, nota: 'El secreto es la manteca tibia. Y no apurarlo.' },
    { modo: 'aprendió', que: 'a hacer una videollamada', categoria: 'digital', pieza: 'celular', color: 'azul', cuando: 'Abril', con: 'Tomás, 19 años', nota: 'Ahora veo a mi nieto todos los domingos.' },
    { modo: 'contó', que: 'el día que me fui del campo', categoria: 'historias', pieza: 'maleta', color: 'cafe', cuando: 'Mayo', gente: 31, nota: 'Tenía diecisiete años y una maleta prestada.' },
    { modo: 'aprendió', que: 'a hacer mermelada de mora', categoria: 'cocina', pieza: 'mermelada', color: 'vino', cuando: 'Junio', con: 'Elena, de Curicó', nota: 'Me quedó mejor la segunda vez.' },
    { modo: 'enseñó', que: 'a tejer una bufanda a palillo', categoria: 'hogar', pieza: 'bufanda', color: 'rojo', cuando: 'Julio', gente: 22, nota: 'Si se suelta un punto, se busca con paciencia.' },
    { modo: 'enseñó', que: 'a plantar tomates en macetas', categoria: 'huerto', pieza: 'tomatera', color: 'rojo', cuando: 'Septiembre', gente: 9, nota: 'Agua en la mañana y nunca en las hojas.' },
    { modo: 'aprendió', que: 'a arreglar una silla coja', categoria: 'oficios', pieza: 'silla', color: 'cafe', cuando: 'Octubre', con: 'don Luis, de Valparaíso', nota: 'La silla de mi mamá volvió a la mesa.' },
    { modo: 'enseñó', que: 'a hacer cazuela', categoria: 'cocina', pieza: 'olla', color: 'rojo', cuando: 'Octubre', gente: 18, nota: 'El zapallo se echa al final, o se deshace.' },
    { modo: 'contó', que: 'cómo conocí a mi marido en un baile', categoria: 'historias', pieza: 'radio', color: 'rojo', cuando: 'Noviembre', gente: 40, nota: 'Sonaba un bolero y él no sabía bailar.' },
    { modo: 'aprendió', que: 'a cambiar un enchufe', categoria: 'oficios', pieza: 'enchufe', color: 'blanco', cuando: 'Diciembre', con: 'Marcela, electricista', nota: 'Primero se corta la luz. Siempre.' }
  ]
};
const YO = { 'enseñó': 'enseñé', 'aprendió': 'aprendí', 'contó': 'conté' };
export const frase = (c) => `Acá ${YO[c.modo]} ${c.modo === 'contó' ? `«${c.que}»` : c.que}`;
// Lo que se le dice al tocar la cosa
export const gracias = (c) => {
  if (c.modo === 'contó') return `Contaste tu historia: «${c.que}»`;
  if (c.modo === 'enseñó') return c.aviso ? `¡${c.aviso[0].toUpperCase() + c.aviso.slice(1)} aprendió de ti ${c.que}!` : `¡Enseñaste ${c.que}!`;
  return c.con ? `¡Gracias ${`a ${c.con.split(',')[0]}`.replace(/^a el /, 'al ')} aprendiste ${c.que}!` : `¡Aprendiste ${c.que}!`;
};
