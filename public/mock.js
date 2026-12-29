/* =========================================================
   SABERES · Modo simulado
   Responde todos los endpoints sin backend. Se usa con ?mock=1
   o automáticamente si el backend falla o tarda más de 10 s.
   Personas y datos ficticios (los del prototipo de diseño).
   ========================================================= */
(function () {
  'use strict';

  // Igual que aUsted() de app.js y del backend (util.js)
  // Pasa a "usted" lo que la persona dijo de sí misma, para que SABERES se lo diga a ella:
  // "tener mi propio restaurante" → "tener su propio restaurante"; "dedicarme a pintar" → "dedicarse a pintar".
  // Sin IA: funciona igual aunque la IA no responda. Las citas textuales («Usted nos contó: …») no se pasan.
  // «me» suelto no se toca: «que me vieran» sería «que la/lo vieran» y no sabemos cuál
  const A_USTED = { mi: 'su', mis: 'sus', 'mí': 'usted', irme: 'irse', conmigo: 'consigo', 'mío': 'suyo', 'mía': 'suya', 'míos': 'suyos', 'mías': 'suyas' };
  // Terminan como «dedicarme» pero no son un verbo + «me»
  const NO_ENCLITICO = new Set(['duerme', 'firme', 'afirme', 'confirme', 'enferme', 'informe', 'conforme', 'enorme', 'uniforme']);
  function aUsted(texto) {
    return String(texto ?? '').replace(/(^|[^\p{L}])(\p{L}+)(?=[^\p{L}]|$)/gu, (todo, antes, palabra) => {
      const p = palabra.toLowerCase();
      let nueva = A_USTED[p];
      // dedicarme → dedicarse, jubilándome → jubilándose
      if (!nueva && !NO_ENCLITICO.has(p)) nueva = p.match(/^(\p{L}{2,}(?:ar|er|ir|ír|ndo))me$/u)?.[1]?.concat('se');
      if (!nueva) return todo;
      if (palabra[0] !== palabra[0].toLowerCase()) nueva = nueva[0].toUpperCase() + nueva.slice(1);
      return antes + nueva;
    });
  }


  // ---------- Guías de ejemplo ----------
  // Campos del contrato + extras opcionales que la interfaz aprovecha:
  // who (retrato), titulos/dichos/ayudas (por paso), pantallas (celular), logro, bio, nivel, duracion
  const GUIAS = [
    {
      id: 'g-videollamada',
      titulo: 'Videollamada con su familia',
      categoria: 'digital', icono: 'video',
      autor: 'Equipo SABERES', autorId: 'u-equipo', who: null, edad: null, comuna: 'Santiago',
      materiales: ['Su celular con WhatsApp', 'Conexión a internet o wifi'],
      titulos: ['Abra WhatsApp', 'Busque a quien quiere llamar', 'Toque la camarita', 'Espere que contesten', 'Sostenga el celular frente a usted', 'Para cortar, toque el botón rojo'],
      pasos: [
        'Busque en su celular el ícono verde con un globito blanco. Tóquelo una sola vez, sin apretar fuerte.',
        'Verá una lista de nombres. Toque el nombre de la persona. Por ejemplo, «Hija Carolina».',
        'Arriba, a la derecha, hay un dibujo pequeño de una cámara. Tóquelo para llamar con video.',
        'Va a sonar unos segundos. Cuando Carolina conteste, la verá en grande en su pantalla.',
        'Póngalo a la altura de sus ojos, como un espejo. Así Carolina le verá la cara completa.',
        'Cuando terminen de conversar, toque el círculo rojo de abajo. La llamada se corta al tiro.'
      ],
      dichos: [
        'Vamos con calma. Busque el ícono verde de WhatsApp y tóquelo una vez.',
        'Ahora verá una lista con los nombres de su familia. Toque el de Carolina.',
        'Mire arriba, a la derecha. ¿Ve la camarita? Tóquela y la llamada empieza.',
        'Ahora espere tranquila. Cuando contesten, verá a Carolina en grande.',
        'Levante el celular a la altura de sus ojos, como si se mirara en un espejo.',
        'Cuando quiera despedirse, toque el botón rojo de abajo.'
      ],
      ayudas: [
        'Piense en la pantalla como un mueble con cajones. WhatsApp es el cajón verde. Tóquelo con la yema del dedo, como si tocara un timbre.',
        'Esa lista es como su libreta de teléfonos: cada fila es una persona. Busque a Carolina y toque su nombre una vez.',
        'Arriba hay dos dibujos: un teléfono y una cámara. La cámara sirve para verse las caras. Toque la que tiene forma de cajita.',
        'Es igual que cuando llama por teléfono y espera que contesten. La diferencia es que ahora la va a ver.',
        'Si Carolina solo le ve la frente, baje un poquito el celular. En el cuadrito chico se ve usted.',
        'El botón rojo es para colgar, como dejar el teléfono en su lugar. Tóquelo una vez y listo.'
      ],
      pantallas: ['apps', 'chats', 'chat', 'call', 'eyes', 'end'],
      logro: 'Ya sabe hacer una videollamada con su familia. Carolina la va a ver en grande.',
      consejos: ['Si se escucha mal, acérquese al router del wifi o a una ventana.'],
      advertencias: [],
      claves: ['videollamada', 'video', 'llamada', 'llamar', 'whatsapp', 'camara', 'nietos', 'ver', 'celular', 'familia'],
      riesgo: 'bajo', estado: 'publicada', aprendieron: 58, nivel: 'Principiante', duracion: '10 minutos',
      resumen_voz: 'Una guía para hablar con video por WhatsApp, en seis pasos.'
    },
    {
      id: 'g-pan-amasado',
      titulo: 'Pan amasado',
      categoria: 'cocina', icono: 'bread', ilustracion: 'pan',
      autor: 'Rosa Muñoz', autorId: 'u-rosa', who: 'rosa', edad: 72, comuna: 'Puente Alto',
      bio: 'Fue costurera durante 40 años. Siempre quiso ser profesora; hoy enseña desde SABERES.',
      materiales: ['1 kilo de harina', '1 taza de manteca derretida y tibia', '2 cucharaditas de sal', '2 tazas de agua tibia', '1 sobre de levadura seca', '1 paño limpio para tapar', 'Horno a 200 °C'],
      titulos: ['Despierte la levadura', 'Haga un volcán de harina', 'Junte todo al centro', 'Amase con la palma', 'Forme los bollitos', 'Al horno'],
      pasos: [
        'Disuelva la levadura en media taza de agua tibia con una cucharadita de azúcar. Espere 10 minutos, hasta que haga espuma.',
        'Ponga la harina en el mesón y haga un hoyo al centro, como un volcán. La sal va por el borde, lejos de la levadura.',
        'Al centro eche la manteca tibia, la levadura y el agua tibia de a poco, mientras va juntando con la mano.',
        'Amase con la palma unos 10 minutos, hasta que la masa esté suave y no se le pegue en los dedos.',
        'Forme bollitos, aplástelos y píntelos con un tenedor. Déjelos reposar tapados con un paño 20 minutos.',
        'Hornee a 200 °C entre 20 y 25 minutos, hasta que estén doraditos por encima.'
      ],
      ayudas: [
        'La levadura es lo que hace que el pan se infle. Póngala en una taza con agua tibia, como para bañar a una guagua, y una pizca de azúcar. Si a los 10 minutos hace espuma, está viva y lista.',
        'Ponga la harina en el mesón y con la mano haga un hueco al centro, como un volcán. La sal va por fuera, en el borde, porque si toca la levadura la mata.',
        'Eche al hueco la manteca tibia y la levadura. Después el agua, de a chorritos, y vaya juntando la harina desde los bordes hacia el centro.',
        'Amasar es empujar la masa con la palma de la mano, doblarla y volver a empujar. Cuando ya no se le pegue en los dedos, está lista.',
        'Saque pedazos del porte de un huevo, hágalos bolita, aplástelos con la mano y píncheles tres veces con un tenedor. Tápelos con un paño y déjelos descansar.',
        'Ponga los panes en una lata con un poco de harina y métalos al horno caliente. Están listos cuando se ven dorados por encima.'
      ],
      logro: 'Ya sabe hacer pan amasado. Su casa va a oler a domingo.',
      consejos: ['El agua tiene que estar tibia, como para bañar a una guagua.', 'Si la masa se pega, no le eche más harina: siga amasando.'],
      advertencias: ['Use paño o guante para sacar la bandeja. El horno quema.', 'Si el agua está muy caliente, la levadura no trabaja y el pan no sube.'],
      claves: ['pan', 'amasado', 'hallulla', 'masa', 'hornear', 'harina', 'once'],
      riesgo: 'bajo', estado: 'publicada', aprendieron: 47, nueva: true, nivel: 'Principiante', duracion: '2 horas', rinde: '16 panes',
      publicada: '1 de octubre de 2026',
      resumen_voz: 'Pan amasado de la señora Rosa, en seis pasos.'
    },
    {
      id: 'g-silla',
      titulo: 'Arreglar una silla coja',
      categoria: 'oficios', icono: 'wrench',
      autor: 'Don Luis', autorId: 'u-luis', who: 'luis', edad: 68, comuna: 'Maipú',
      bio: 'Trabajó 35 años en una mueblería. Arregla todo lo que cruje en su pasaje.',
      materiales: ['Un trozo de cartón o madera delgada', 'Cola fría', 'Un lápiz', 'Un cuchillo cartonero', 'Una lija fina'],
      titulos: ['Busque la pata corta', 'Mida la diferencia', 'Corte un taco', 'Pegue el taco', 'Espere y pruebe'],
      pasos: [
        'Ponga la silla en el piso más parejo de la casa y muévala. La pata que queda en el aire es la corta.',
        'Meta debajo de esa pata cartones delgados, uno sobre otro, hasta que la silla ya no se mueva.',
        'Con ese grosor, corte un taco de madera delgada o cartón grueso del tamaño de la pata.',
        'Lije la punta de la pata, ponga cola fría en el taco y péguelo firme abajo de la pata.',
        'Deje secar una noche entera con la silla parada. Al otro día, siéntese y pruébela.'
      ],
      consejos: ['Antes de cortar la pata más larga, siempre pruebe con un taco: cortar no tiene vuelta atrás.'],
      advertencias: ['Corte con el cuchillo hacia afuera, nunca hacia la mano.'],
      claves: ['silla', 'coja', 'mueble', 'arreglar', 'madera', 'pata'],
      riesgo: 'bajo', estado: 'publicada', aprendieron: 128, nivel: 'Principiante', duracion: '30 minutos',
      resumen_voz: 'Cómo arreglar una silla coja, en cinco pasos.'
    },
    {
      id: 'g-huerto',
      titulo: 'Huerto en macetas',
      categoria: 'huerto', icono: 'leaf',
      autor: 'Carmen', autorId: 'u-carmen', who: 'carmen', edad: 61, comuna: 'Valparaíso',
      bio: 'Cuidó a su mamá diez años. El jardín era su rato del día.',
      materiales: ['Un macetero de al menos 30 centímetros de hondo, con hoyos abajo', 'Tierra de hoja', 'Almácigos de tomate o lechuga', 'Piedritas', 'Agua'],
      titulos: ['Piedritas al fondo', 'Llene con tierra', 'Haga un hoyo', 'Plante con cuidado', 'Riegue y al sol'],
      pasos: [
        'Ponga piedritas en el fondo del macetero para que el agua escurra.',
        'Llene el macetero con tierra hasta cuatro dedos antes del borde.',
        'Haga un hoyo al medio, del porte del vasito del almácigo.',
        'Ponga la plantita y entiérrela un poco más honda de lo que venía.',
        'Riegue hasta que salga agua por abajo y deje el macetero donde le dé sol.'
      ],
      ayudas: [
        'En el fondo del macetero ponga un puñado de piedritas o pedazos de ladrillo. Así el agua no se queda estancada y la raíz no se pudre.',
        'Eche tierra hasta que quede un espacio como de cuatro dedos juntos entre la tierra y el borde. Ese espacio sirve para regar.',
        'Con la mano o una cuchara, haga un hoyo en el centro, más o menos del tamaño del vasito donde viene la plantita.',
        'Saque la plantita del vasito con cuidado, sin tirarla del tallo. Póngala en el hoyo y tape con tierra.',
        'Riegue despacito hasta que vea salir agua por los hoyos de abajo. Busque un lugar con sol por lo menos 6 horas al día.'
      ],
      consejos: ['Riegue en la mañana temprano o al atardecer, nunca a pleno sol.'],
      advertencias: [],
      claves: ['huerto', 'maceta', 'macetero', 'plantar', 'tomate', 'lechuga', 'jardin', 'sembrar', 'planta'],
      riesgo: 'bajo', estado: 'publicada', aprendieron: 86, nivel: 'Principiante', duracion: '1 hora',
      resumen_voz: 'Un huerto en macetas, en cinco pasos.'
    },
    {
      id: 'g-leccion-hector',
      titulo: 'Empecé de cero a los 50',
      categoria: 'historias', icono: 'quote',
      autor: 'Héctor', autorId: 'u-hector', who: 'hector', edad: 75, comuna: 'Temuco',
      leccion: {
        situacion: 'Cerró la fábrica donde trabajé 25 años. Tenía 50 años y nadie me quería contratar.',
        hice: 'Con una herramienta prestada abrí mi propio taller mecánico en el patio de la casa.',
        aprendi: 'Que lo que uno sabe hacer con las manos no se pierde, aunque cierre la fábrica.',
        consejo: 'Lo que sabes hacer con las manos nadie te lo quita.'
      },
      etiqueta: 'Cambié de rumbo', minutos: '4 min',
      materiales: [], pasos: [], consejos: ['Lo que sabes hacer con las manos nadie te lo quita.'], advertencias: [],
      claves: ['leccion', 'vida', 'cero', 'trabajo', 'cambio'],
      riesgo: 'bajo', estado: 'publicada', aprendieron: 203,
      resumen_voz: 'Una lección de vida de Héctor.'
    },
    {
      id: 'g-cazuela',
      titulo: 'Cazuela de vacuno como la de antes',
      categoria: 'cocina', icono: 'bowl',
      autor: 'Héctor', autorId: 'u-hector', who: 'hector', edad: 75, comuna: 'Temuco',
      materiales: ['Medio kilo de osobuco o tapapecho', '4 papas', '4 trozos de zapallo', '2 choclos', 'Media taza de arroz', 'Sal, orégano y cilantro'],
      pasos: [
        'Ponga la carne en una olla grande con agua fría y sal. Cuando hierva, sáquele la espuma con una cuchara.',
        'Deje la carne a fuego suave una hora, con la olla tapada.',
        'Agregue las papas peladas y el zapallo en trozos grandes.',
        'A los 15 minutos eche el choclo en rodajas y el arroz.',
        'Cuando el arroz esté blando, apague y sirva con cilantro picado encima.'
      ],
      consejos: ['El zapallo se deshace y espesa el caldo: no lo pique chico.'],
      advertencias: ['Cuidado con el vapor al destapar la olla.'],
      claves: ['cazuela', 'vacuno', 'carne', 'sopa', 'almuerzo', 'olla'],
      riesgo: 'bajo', estado: 'publicada', aprendieron: 58, nivel: 'Principiante', duracion: '1 hora y media',
      resumen_voz: 'La cazuela de Héctor, en cinco pasos.'
    },
    {
      id: 'g-enchufe',
      titulo: 'Cambiar un enchufe sin miedo',
      categoria: 'oficios', icono: 'wrench',
      autor: 'Don Luis', autorId: 'u-luis', who: 'luis', edad: 68, comuna: 'Maipú',
      materiales: ['Enchufe nuevo', 'Destornillador de paleta', 'Linterna'],
      pasos: [
        'Baje el automático de la casa en el tablero eléctrico. Sin luz, se trabaja seguro.',
        'Saque los dos tornillos de la tapa del enchufe viejo y tírelo suavemente hacia afuera.',
        'Fíjese en qué color de cable va en cada tornillo. Si quiere, sáquele una foto.',
        'Suelte los cables del enchufe viejo y apriételos en el nuevo, en el mismo orden.',
        'Atornille el enchufe en la pared, ponga la tapa y suba el automático.'
      ],
      consejos: ['Si algo no le calza, deténgase y llame a alguien que sepa. No hay apuro.'],
      advertencias: ['Nunca trabaje con la luz encendida.', 'Si los cables están quemados o pelados, llame a un eléctrico.'],
      claves: ['enchufe', 'electricidad', 'electrico', 'cable', 'luz'],
      riesgo: 'alto', estado: 'publicada', aprendieron: 64, nivel: 'Intermedio', duracion: '30 minutos',
      resumen_voz: 'Cómo cambiar un enchufe con seguridad.'
    },
    {
      id: 'g-compost',
      titulo: 'Compost con restos de cocina',
      categoria: 'huerto', icono: 'sprout',
      autor: 'Carmen', autorId: 'u-carmen', who: 'carmen', edad: 61, comuna: 'Valparaíso',
      materiales: ['Un balde con tapa y hoyitos', 'Restos de fruta y verdura', 'Hojas secas o cartón', 'Tierra'],
      pasos: [
        'Ponga en el fondo del balde una capa de hojas secas o cartón picado.',
        'Encima eche los restos de fruta y verdura. Nada de carne ni lácteos.',
        'Tape cada capa de restos con un puñado de tierra u hojas.',
        'Una vez por semana revuelva todo con un palo.',
        'En dos o tres meses tendrá tierra negra y suave para sus plantas.'
      ],
      consejos: ['Si huele mal, le falta seco: eche más hojas o cartón.'],
      advertencias: [],
      claves: ['compost', 'abono', 'basura', 'restos', 'tierra'],
      riesgo: 'bajo', estado: 'publicada', aprendieron: 40, nivel: 'Principiante', duracion: '20 minutos',
      resumen_voz: 'Compost con restos de cocina, en cinco pasos.'
    },
    {
      id: 'g-estafa',
      titulo: 'Cómo saber si un mensaje es una estafa',
      categoria: 'digital', icono: 'alert',
      autor: 'Equipo SABERES', autorId: 'u-equipo', who: null, edad: null, comuna: 'Santiago',
      materiales: ['Su celular', 'El mensaje que le llegó'],
      pasos: [
        'No toque ningún enlace del mensaje todavía.',
        'Fíjese si le apuran: «urgente», «hoy», «su cuenta será bloqueada».',
        'Fíjese si le piden claves, códigos o datos de su tarjeta. El banco nunca los pide por mensaje.',
        'Mire quién lo envía: un número desconocido o un correo raro es mala señal.',
        'Si dice ser un familiar con número nuevo, llámelo al número de siempre.',
        'Ante la duda, borre el mensaje y llame usted a su banco, al número que sale en su tarjeta.'
      ],
      ayudas: [
        'Un enlace es un texto azul o subrayado; a veces empieza con «http». Si lo toca, lo pueden llevar a una página falsa. Por ahora, solo mire.',
        'Los estafadores quieren que usted se asuste y actúe rápido, sin pensar. Si el mensaje le apura, es una señal de alerta.',
        'Ningún banco ni empresa seria le pide su clave por mensaje o por teléfono. Si se la piden, es estafa.',
        'Si el mensaje viene de un número que usted no tiene guardado, o de un correo con letras raras, desconfíe.',
        'Es un engaño común: «Hola mamá, cambié de número». Llame a su familiar al número que usted ya conoce y pregúntele.',
        'Puede borrar el mensaje sin miedo. Para hablar con su banco, use el número que está detrás de su tarjeta.'
      ],
      consejos: ['Si alguien le apura, desconfíe. Lo que es verdad puede esperar una llamada.'],
      advertencias: ['Nunca entregue la clave o el código que le llega por SMS.'],
      claves: ['estafa', 'mensaje', 'fraude', 'engano', 'banco', 'cuento', 'seguridad', 'sms'],
      riesgo: 'bajo', estado: 'publicada', aprendieron: 41, nivel: 'Principiante', duracion: '5 minutos',
      resumen_voz: 'Seis señales para reconocer un mensaje falso.'
    },
    {
      id: 'g-fotos',
      titulo: 'Ordenar las fotos del celular',
      categoria: 'digital', icono: 'phone',
      autor: 'Carmen', autorId: 'u-carmen', who: 'carmen', edad: 61, comuna: 'Valparaíso',
      materiales: ['Su celular', 'Un rato tranquilo'],
      pasos: [
        'Abra la aplicación de Fotos o Galería.',
        'Toque «Álbumes» y luego el signo más para crear uno nuevo.',
        'Póngale un nombre fácil, por ejemplo «Nietos».',
        'Toque las fotos que quiere guardar ahí y luego «Agregar».',
        'Repita con otros álbumes: «Viajes», «Recetas», «Familia».'
      ],
      consejos: ['Borre las fotos repetidas: el celular anda más rápido.'],
      advertencias: [],
      claves: ['fotos', 'galeria', 'album', 'celular', 'ordenar'],
      riesgo: 'bajo', estado: 'publicada', aprendieron: 22, nivel: 'Principiante', duracion: '15 minutos',
      resumen_voz: 'Cómo ordenar sus fotos en álbumes.'
    },
    {
      id: 'g-bufanda',
      titulo: 'Tu primera bufanda a palillo',
      categoria: 'hogar', icono: 'yarn',
      autor: 'Rosa Muñoz', autorId: 'u-rosa', who: 'rosa', edad: 72, comuna: 'Puente Alto',
      materiales: ['Dos palillos número 6', 'Dos ovillos de lana gruesa', 'Tijeras'],
      pasos: [
        'Haga un nudo corredizo y póngalo en un palillo.',
        'Monte 20 puntos, enrollando la lana en el pulgar y pasándola al palillo.',
        'Teja todas las corridas al derecho: meta el palillo, enrolle la lana y saque el punto.',
        'Siga tejiendo hasta que la bufanda mida lo mismo que usted de alto.',
        'Para cerrar, pase un punto sobre el otro hasta que quede uno solo. Corte y amarre.'
      ],
      consejos: ['No apriete la lana: el tejido suelto queda más bonito y abriga más.'],
      advertencias: [],
      claves: ['bufanda', 'tejer', 'palillo', 'lana', 'tejido'],
      riesgo: 'bajo', estado: 'publicada', aprendieron: 12, nivel: 'Principiante', duracion: '1 semana',
      publicada: '14 de septiembre de 2026',
      resumen_voz: 'Su primera bufanda a palillo, en cinco pasos.'
    }
  ];

  // ---------- Lecciones de vida (vista Aprender, «Por experiencia») ----------
  const LECCIONES = [
    { who: 'hector', autor: 'Héctor', edad: 75, comuna: 'Temuco', titulo: 'Empecé de cero a los 50', etiqueta: 'Cambié de rumbo', resumen: 'Cerró la fábrica donde trabajé 25 años. Con una herramienta prestada abrí mi propio taller mecánico.', consejo: 'Lo que sabes hacer con las manos nadie te lo quita.', minutos: '4 min' },
    { who: 'rosa', autor: 'Rosa Muñoz', autorId: 'u-rosa', edad: 72, comuna: 'Puente Alto', titulo: 'Lento también se llega', etiqueta: 'Estudio y trabajo', resumen: 'Dejé el colegio a los 14 para trabajar en un taller de costura. De noche leía los cuadernos de mis hermanos.',
      hice: 'A los 38 volví a estudiar en un liceo nocturno, cuando mis hijos ya iban solos al colegio.', aprendi: 'Que la cabeza no se gasta por usarla tarde.', consejo: 'Si te toca estudiar y trabajar, no te avergüences de ir lento.', minutos: '3 min' },
    { who: 'luis', autor: 'Don Luis', edad: 68, comuna: 'Maipú', titulo: 'El primero de mi familia con taller propio', etiqueta: 'Primera generación', resumen: 'Nadie en mi casa había tenido negocio. Aprendí a sacar cuentas en un cuaderno, de noche.', consejo: 'Pregunta sin vergüenza. El que pregunta aprende el doble.', minutos: '5 min' },
    { who: 'carmen', autor: 'Carmen', edad: 61, comuna: 'Valparaíso', titulo: 'Cuidé a mi mamá diez años', etiqueta: 'Cuidé a mi familia', resumen: 'Dejé mi trabajo para cuidarla. El jardín fue el rato del día que era solo mío.', consejo: 'Cuidar a otros no es dejar de cuidarte. Búscate un rato tuyo.', minutos: '4 min' },
    { who: 'luis', autor: 'Don Luis', edad: 68, comuna: 'Maipú', titulo: 'Estudié de noche y trabajé de día', etiqueta: 'Estudio y trabajo', resumen: 'A los 30 terminé el liceo en un nocturno, con dos hijos chicos y turnos en la mueblería.', consejo: 'Cansado también se aprende. Lo importante es no soltar.', minutos: '3 min' },
    { who: 'hector', autor: 'Héctor', edad: 75, comuna: 'Temuco', titulo: 'El primero en salir del campo', etiqueta: 'Primera generación', resumen: 'Me vine a la ciudad a los 17 sin conocer a nadie. Entré como ayudante y aprendí mirando.', consejo: 'Busca a alguien que sepa más que tú y quédate cerca.', minutos: '4 min' }
  ];

  // ---------- Historias (ficticias; sin grabación: la página las lee en voz alta) ----------
  const HISTORIAS = [
    { id: 'h-tren', who: 'hector', autor: 'Héctor', autorId: 'u-hector', edad: 75, comuna: 'Temuco', titulo: 'La noche que perdimos el tren', resumen: 'Un grupo de amigos, una estación vacía y una guitarra.', meGusta: 41,
      texto: 'Esto fue cuando yo tenía como veinte años. Íbamos cuatro amigos a una fiesta en el pueblo de al lado y perdimos el último tren. Hacía un frío tremendo. El jefe de estación nos vio tan tristes que nos prendió el brasero y sacó una guitarra. Cantamos toda la noche. A la fiesta nunca llegamos, pero nadie se acuerda de esa fiesta, y de esa estación nos acordamos todos.' },
    { id: 'h-gallina', who: 'carmen', autor: 'Carmen', autorId: 'u-carmen', edad: 61, comuna: 'Valparaíso', titulo: 'La gallina que subía en ascensor', resumen: 'En un cerro de Valparaíso, una vecina muy puntual.', meGusta: 63, nueva: true,
      texto: 'Mi vecina tenía una gallina que se llamaba Estela. Todas las mañanas la señora bajaba a comprar el pan en el ascensor del cerro, y la gallina detrás. El caballero del ascensor le cobraba pasaje y medio, de broma. Un día la señora se enfermó, y la Estela bajó sola. El caballero la dejó pasar y le mandó el pan a la vecina amarrado en una bolsita.' },
    { id: 'h-carta', who: 'luis', autor: 'Don Luis', autorId: 'u-luis', edad: 68, comuna: 'Maipú', titulo: 'Una carta que llegó diez años tarde', resumen: 'Lo que apareció dentro de un mueble que le llevaron a arreglar.', meGusta: 28,
      texto: 'Me trajeron un velador antiguo para arreglarlo. Al sacar el cajón cayó una carta cerrada, de hacía diez años. Era de un hijo para su mamá. Fui a dejársela. La señora la leyó parada en la puerta, se rió y me dijo: aquí me pide permiso para casarse, y ya me dio tres nietos.' }
  ];

  // ---------- Gracias recibidos (muro de gracias) ----------
  const GRACIAS = [
    { autorId: 'u-rosa', who: 'tomas', nombre: 'Tomás', edad: 19, comuna: 'La Florida', guia: 'pan amasado', mensaje: 'Me quedó igual al de mi abuela. Lo hice para mi mamá.', cuando: 'Hoy' },
    { autorId: 'u-rosa', who: 'javiera', nombre: 'Javiera', edad: 23, comuna: 'Concepción', guia: 'pan amasado', mensaje: 'Gracias por la paciencia en el amasado. Por fin me subió la masa.', cuando: 'Hoy' },
    { autorId: 'u-rosa', who: 'matias', nombre: 'Matías', edad: 17, comuna: 'Puente Alto', guia: 'bufanda a palillo', mensaje: 'Se la regalé a mi abuelo. Dijo que estaba perfecta.', cuando: 'Lunes' },
    { autorId: 'u-rosa', who: 'valentina', nombre: 'Valentina', edad: 21, comuna: 'Antofagasta', guia: 'lección de vida', mensaje: 'Yo también estudio y trabajo. Me hizo bien leerla.', cuando: 'Domingo' }
  ];

  // Preguntarle al autor: una esperando a Rosa y otra ya contestada
  const PREGUNTAS = [
    { id: 'q-integral', guiaId: 'g-pan-amasado', autorId: 'u-rosa', deId: 'u-tomas', guia: 'Pan amasado', de: 'Tomás', autor: 'Rosa Muñoz', estado: 'esperando', pregunta: '¿Puedo hacerlo con harina integral?', respuesta: '' },
    { id: 'q-duro', guiaId: 'g-pan-amasado', autorId: 'u-rosa', deId: 'u-javiera', guia: 'Pan amasado', de: 'Javiera', autor: 'Rosa Muñoz', estado: 'respondida', pregunta: '¿Por qué me queda duro al otro día?', respuesta: 'Le falta manteca o se pasó de horno. Guárdelo tapado con un paño y al otro día lo calienta un ratito.' }
  ];
  const sinId = ({ deId, autorId, ...p }) => p;
  const tieneAutor = (g, sesion) => !!g?.autorId && !/^equipo/i.test(g.autor) && g.autorId !== sesion?.id;
  // Imitación corta: el filtro de verdad está en el backend (agentes.js, senales)
  const DATO_PERSONAL = /(\d[\s.-]?){7,}|@|https?:|www\.|\b(plata|banco|transfer\w*|whats?app)\b/i;
  const SIN_DATOS = 'Por su seguridad, aquí no se mandan ni se piden teléfonos, correos, links ni datos del banco. Quite ese dato, por favor, y mándela de nuevo.';

  // Usuaria de demo: entra con WhatsApp 9 1111 1111 (código 123456) o con Rosa Muñoz / copihue
  const USUARIOS_BASE = [{
    id: 'u-rosa', nombre: 'Rosa Muñoz', comuna: 'Puente Alto', edad: 72, who: 'rosa',
    oficio: 'Costurera', sueno: 'Ser profesora',
    intereses: ['hacer videollamadas'], saberes: ['Pan amasado', 'tejer a palillo'],
    palabra_clave: 'copihue', telefono: '+56911111111', ensenados: 2, leccion: true,
    condiciones: '2026-12',   // ya aceptó las condiciones de uso (las cuentas nuevas las aceptan al entrar)
    bienvenida: 'Qué gusto tenerle de vuelta, Rosa.'
  }];

  // ---------- Memoria (usuarios y certificados en localStorage) ----------
  const LLAVE = 'saberes-mock-usuarios';
  const LLAVE_CERTIFICADOS = 'saberes-mock-certificados';
  const usuarios = USUARIOS_BASE.concat(leerUsuarios());
  const certificadosGuardados = leerCertificados();

  function leerUsuarios() {
    try { return JSON.parse(localStorage.getItem(LLAVE)) || []; } catch (e) { return []; }
  }
  function guardarUsuarios() {
    try { localStorage.setItem(LLAVE, JSON.stringify(usuarios.filter(u => u.id !== 'u-rosa'))); } catch (e) { /* sin almacenamiento */ }
  }
  function leerCertificados() {
    try { return JSON.parse(localStorage.getItem(LLAVE_CERTIFICADOS)) || []; } catch (e) { return []; }
  }
  function guardarCertificados() {
    try { localStorage.setItem(LLAVE_CERTIFICADOS, JSON.stringify(certificadosGuardados)); } catch (e) { /* sin almacenamiento */ }
  }

  // ---------- Utilidades ----------
  const copia = (x) => JSON.parse(JSON.stringify(x));
  // El recorrido automático pone `rapido`: ahí la espera solo haría que cada paso se viera trabado
  let rapido = false;
  const demora = () => (rapido ? Promise.resolve() : new Promise(r => setTimeout(r, 500 + Math.random() * 500)));
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const mayus = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  const frase = (s) => { s = mayus(s.trim()); return /[.!?]$/.test(s) ? s : s + '.'; };
  const listaConY = (a) => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1];
  const primerNombre = (n) => String(n || '').split(' ')[0];

  // ---------- Endpoints simulados ----------
  function darPermiso(sesion, consentimiento) {
    if (sesion && consentimiento) { sesion.consentimiento = true; sesion.mostrarDatos = !!consentimiento.mostrarDatos; }
  }
  function registro({ respuestas = {} }) {
    const r = respuestas;
    const clave = String(r.clave || '').toLowerCase();
    const mismoNombre = (u) => norm(u.nombre) === norm(r.nombre || '');
    if (clave && usuarios.some(u => mismoNombre(u) && u.palabra_clave === clave)) {
      return { error: 'Esa palabra clave ya la usa otra persona con su nombre. Diga otra palabra, por favor.', campo: 'clave' };
    }
    const u = {
      id: 'u-' + Date.now().toString(36),
      nombre: r.nombre || 'Amigo',
      comuna: r.comuna || '',
      oficio: r.oficio || '',
      sueno: r.sueno || '',
      intereses: r.aprender ? [r.aprender] : [],
      saberes: r.ensenar ? [r.ensenar] : [],
      palabra_clave: clave,
      telefono: r.telefono && r.telefono !== 'ninguno' ? r.telefono : '',
      ensenados: 0
    };
    u.bienvenida = [
      `Así quedó su perfil: ${u.nombre}${u.comuna ? ', de ' + u.comuna : ''}.`,
      u.oficio && `Se dedicó a ${aUsted(u.oficio.toLowerCase())}`,
      u.sueno ? `${u.oficio ? 'y' : 'Usted'} soñaba con ${aUsted(u.sueno.toLowerCase())}.` : (u.oficio ? '.' : ''),
      r.ensenar && `Puede enseñar ${r.ensenar}.`,
      '¿Está todo bien?'
    ].filter(Boolean).join(' ').replace(' .', '.');
    usuarios.push(u);
    guardarUsuarios();
    // ?mock=1&sinpago=1: como en producción, la cuenta nueva espera el pago (para probar esa pantalla)
    if (SIN_PAGO) return sinPagoDe(u, true);
    return sinClave(u);
  }

  // Acceso solo con pago, como el backend (backend/src/acceso.js): con ?sinpago=1 las cuentas nuevas quedan pendientes
  const SIN_PAGO = new URLSearchParams(location.search).get('sinpago') === '1';
  const sinPagoDe = (u, cuentaCreada = false) => ({
    error: 'Su cuenta ya está creada, pero todavía no está activa. Apenas registremos su pago, podrá entrar.',
    sinPago: true, estado: 'pendiente', nombre: primerNombre(u.nombre), cuentaCreada
  });
  // Sin cuenta: títulos de todas, y completa solo la guía de muestra
  const SOLO_CATALOGO = ['id', 'titulo', 'categoria', 'autor', 'edad', 'comuna', 'aprendieron', 'estado', 'creadoEn', 'nueva', 'nivel', 'duracion', 'autorId', 'claves'];
  function guiasPara(sesion) {
    return GUIAS.map((g) => {
      const muestra = g.id === 'g-pan-amasado';
      if (sesion || muestra) return Object.assign({}, g, { muestra });
      const c = { muestra: false, bloqueada: true, pasos: [], numPasos: (g.pasos || []).length };
      SOLO_CATALOGO.forEach((k) => { if (k in g) c[k] = g[k]; });
      return c;
    });
  }
  // Mi perfil: lo mismo que POST /api/perfil (el teléfono no se cambia aquí)
  function perfil(b, sesion) {
    const u = sesion && usuarios.find(x => x.id === sesion.id);
    if (!u) return { error: 'Su sesión se cerró. Por favor, entre de nuevo.' };
    for (const k of ['nombre', 'comuna', 'oficio', 'sueno', 'saberes', 'mostrarDatos']) if (k in b) u[k] = b[k];
    guardarUsuarios();
    return sinClave(u);
  }

  function entrar({ nombre, clave }) {
    const n = norm(nombre), c = norm(clave);
    const u = usuarios.find(x => {
      const nx = norm(x.nombre), k = norm(x.palabra_clave);
      const mismoNombre = nx === n || nx.split(' ')[0] === n.split(' ')[0];
      return mismoNombre && k && (c === k || c.split(' ').includes(k));
    });
    if (u && SIN_PAGO && !USUARIOS_BASE.includes(u)) return sinPagoDe(u);
    const ayuda = n.split(' ').length < 3 ? ' Pruebe con su nombre y sus apellidos.' : '';
    return u ? sinClave(u) : { error: 'No encontré una cuenta con ese nombre y esa palabra clave.' + ayuda };
  }

  // Entrar con WhatsApp: mismas respuestas que el backend (docs/API.md). El código siempre es 123456
  const CODIGO_DEMO = '123456';
  const celular = (t) => {
    const d = String(t || '').replace(/\D/g, '').replace(/^00/, '');
    return /^9\d{8}$/.test(d) ? '+56' + d : /^569\d{8}$/.test(d) ? '+' + d : '';
  };
  const codigosPedidos = new Set();
  function pedirCodigo({ telefono }) {
    const t = celular(telefono);
    if (!t) return { error: 'Ese número no me sirve. Escríbalo con el 9 adelante, por ejemplo: 9 1234 5678.', campo: 'telefono' };
    codigosPedidos.add(t);
    return { ok: true, telefono: `+56 9 ${t.slice(4, 8)} ${t.slice(8)}`, minutos: 10, espera: 45 };
  }
  function verificarCodigo({ telefono, codigo, nombre }) {
    const t = celular(telefono);
    if (!t) return { error: 'Me faltó su número de WhatsApp.', campo: 'telefono' };
    if (!codigosPedidos.has(t)) return { error: 'Ese código ya no sirve. Pídame uno nuevo.', campo: 'codigo', vencido: true };
    if (String(codigo || '').replace(/\D/g, '') !== CODIGO_DEMO) return { error: 'Ese código no es el que le mandé. Mírelo en su WhatsApp y escríbalo otra vez.', campo: 'codigo' };
    const u = usuarios.find(x => x.telefono === t);
    if (!u && !nombre) return { necesitaNombre: true };
    codigosPedidos.delete(t);
    return u ? sinClave(u) : cuentaNueva(t, nombre);
  }
  function cuentaNueva(telefono, nombre) {
    const u = { id: 'u-' + Date.now().toString(36), nombre: String(nombre).trim(), comuna: '', oficio: '', sueno: '', intereses: [], saberes: [], palabra_clave: '', telefono, ensenados: 0 };
    usuarios.push(u);
    guardarUsuarios();
    return Object.assign(sinClave(u), { nueva: true,
      bienvenida: `¡Listo, ${primerNombre(u.nombre)}! Ya tiene su cuenta en SABERES. Cuando quiera, en Mi perfil puede contar de dónde es y qué sabe hacer.` });
  }

  // Entrar mandando un mensaje: en el modo simulado no se abre WhatsApp; simularMensaje hace como que llegó
  // (por defecto, desde el WhatsApp de Rosa)
  const entradas = new Map();
  function pedirEntrada() {
    const id = 'e-' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
    const clave = String(100000 + Math.floor(Math.random() * 900000));
    entradas.set(id, { clave, telefono: '' });
    return { id, clave, numero: '+56900000000', vence: new Date(Date.now() + 10 * 60000).toISOString() };
  }
  function estadoEntrada({ id, nombre }) {
    const e = entradas.get(id);
    if (!e) return { error: 'Esa entrada ya no sirve. Toque otra vez «Entrar con WhatsApp».', vencida: true };
    if (!e.telefono) return { estado: 'pendiente' };
    const u = usuarios.find(x => x.telefono === e.telefono);
    if (!u && !nombre) return { necesitaNombre: true };
    entradas.delete(id);
    return u ? sinClave(u) : cuentaNueva(e.telefono, nombre);
  }
  function simularMensaje(id, telefono = '+56911111111') {
    const e = entradas.get(id);
    if (e) e.telefono = telefono;
  }

  function buscar({ pregunta = '' }) {
    const vacias = new Set(['quiero', 'aprender', 'como', 'hacer', 'para', 'una', 'uno', 'unos', 'unas', 'las', 'los', 'del',
      'que', 'por', 'favor', 'gustaria', 'saber', 'ensename', 'ensenar', 'necesito', 'algo', 'sobre', 'mas', 'menos', 'mis', 'con']);
    const palabras = norm(pregunta).split(' ').filter(w => w.length > 2 && !vacias.has(w));
    let mejor = null, puntaje = 0;
    for (const g of GUIAS) {
      if (g.estado === 'en revisión' || g.categoria === 'historias') continue;
      const texto = norm([g.titulo, g.categoria, ...(g.claves || [])].join(' '));
      const p = palabras.reduce((s, w) => s + (texto.includes(w) || texto.includes(w.slice(0, -1)) ? 1 : 0), 0);
      if (p > puntaje) { mejor = g; puntaje = p; }
    }
    return mejor || { error: 'Todavía no tengo una guía sobre eso.' };
  }

  function ayuda({ guia = {}, paso = '', duda = '' }) {
    const original = GUIAS.find(x => x.id === guia.id) || guia;
    const i = (original.pasos || []).indexOf(paso);
    const extra = i >= 0 && original.ayudas && original.ayudas[i];
    const esNoEntendi = /no (entendi|entiendo|comprendo|cache)/.test(norm(duda));
    let texto;
    if (extra) texto = `${esNoEntendi ? '' : 'Buena pregunta. '}${extra}`;
    else if (String(paso).startsWith('Materiales')) texto = 'No se preocupe si le falta algo. Puede reemplazarlo por algo parecido que tenga en casa, o conseguirlo después.';
    else texto = `Vamos de a poco. Lo importante de este paso es esto: ${paso} Hágalo con calma; no hay apuro.`;
    return { texto };
  }

  function agregarGracias(g, aprendiz, mensaje) {
    GRACIAS.unshift({
      autorId: g.autorId, who: null, nombre: aprendiz || 'Alguien', edad: null, comuna: '',
      guia: g.titulo.toLowerCase(), mensaje: mensaje || '¡Gracias!', cuando: 'Ahora'
    });
    console.info(`[MOCK] WhatsApp a ${g.autor}: "${aprendiz || 'Alguien'} aprendió su ${g.titulo.toLowerCase()} gracias a usted."`);
  }

  function completar({ guiaId, aprendiz, usuarioId, propietarioClave, mensaje, agradecer: conGracias }) {
    const g = GUIAS.find(x => x.id === guiaId);
    if (!g) return { ok: false, error: 'No encontré esa guía.' };
    if (!propietarioClave) return { ok: false, error: 'No pude identificar dónde guardar su certificado.' };
    const cuenta = usuarioId ? usuarios.find(x => x.id === usuarioId) : null;
    if (usuarioId && !cuenta) return { ok: false, error: 'No encontré la cuenta para emitir el certificado.' };
    const nombreCertificado = cuenta?.nombre || aprendiz || 'Participante';
    const existente = certificadosGuardados.find(c => c.guiaId === guiaId && c.propietarioClave === propietarioClave);
    if (existente) {
      // Si la persona inició sesión después de emitirlo, sincronizamos el nombre
      // ya guardado con el de su cuenta sin volver a contar la finalización.
      if (cuenta && (existente.aprendiz !== cuenta.nombre || existente.usuarioId !== cuenta.id)) {
        existente.aprendiz = cuenta.nombre;
        existente.usuarioId = cuenta.id;
        guardarCertificados();
      }
      return { ok: true, aprendieron: g.aprendieron, certificado: existente, yaEmitido: true };
    }

    g.aprendieron = (Number(g.aprendieron) || 0) + 1;
    const semilla = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)).replace(/-/g, '').slice(0, 8).toUpperCase();
    const certificado = {
      id: 'c-' + semilla.toLowerCase(), codigo: 'SAB-' + semilla,
      guiaId: g.id, usuarioId: usuarioId || null, propietarioClave,
      aprendiz: nombreCertificado, cursoTitulo: g.titulo, autor: g.autor,
      emitidoEn: new Date().toISOString()
    };
    certificadosGuardados.unshift(certificado);
    guardarCertificados();
    if (conGracias) agregarGracias(g, nombreCertificado, mensaje);
    return { ok: true, aprendieron: g.aprendieron, certificado, yaEmitido: false };
  }

  function agradecer({ guiaId, aprendiz, mensaje }) {
    const g = GUIAS.find(x => x.id === guiaId);
    if (!g) return { ok: false, error: 'No encontré esa guía.' };
    agregarGracias(g, aprendiz, mensaje);
    return { ok: true };
  }

  function certificados({ propietarioClave }) {
    return certificadosGuardados.filter(c => c.propietarioClave === propietarioClave);
  }

  function aprendi(datos) {
    return completar(Object.assign({}, datos, {
      propietarioClave: datos.propietarioClave || 'legado-' + Date.now().toString(36),
      agradecer: true
    }));
  }

  // ---------- Preguntas de aprendizaje (mismas formas que el backend: docs, «Trackers de uso y aprendizaje») ----------
  const LLAVE_RESPUESTAS = 'saberes-mock-respuestas';
  const DIA = 24 * 60 * 60 * 1000;
  const PLAZOS = { practica: 3, recuerdo7: 7, recuerdo30: 30 };
  const respuestas = (() => { try { return JSON.parse(localStorage.getItem(LLAVE_RESPUESTAS)) || {}; } catch (e) { return {}; } })();   // «usuario:guía:momento» → { valor | saltada, en }
  const cuentaDe = (sesion) => sesion && usuarios.find(x => x.id === sesion.id);
  const respondida = (u, guiaId, momento) => respuestas[`${u.id}:${guiaId}:${momento}`];
  const certificadoDe = (u, guiaId) => certificadosGuardados.find(c => c.guiaId === guiaId && c.usuarioId === u.id);
  // «¿Qué viene justo después de…?», armadas con los pasos y siempre en el mismo orden
  function comprensionDe(g) {
    const pasos = [...new Set((g.titulos || []).length ? g.titulos : g.pasos || [])];
    if (pasos.length < 4) return [];
    return [0, Math.floor(pasos.length / 2)].map((i, k) => {
      const otros = pasos.filter((_, j) => j !== i && j !== i + 1);
      const opciones = [otros[0], otros[otros.length - 1]];
      const correcta = (g.id.length + k) % 3;
      opciones.splice(correcta, 0, pasos[i + 1]);
      return { id: `p${i + 1}`, pregunta: `¿Qué viene justo después de «${pasos[i]}»?`, opciones, correcta };
    });
  }
  const sinRespuesta = (lista) => lista.map(({ correcta, ...q }) => q);
  function preguntasGuia({ guiaId }, sesion) {
    const u = cuentaDe(sesion), g = GUIAS.find(x => x.id === guiaId);
    if (!u) return { error: 'Su sesión se cerró. Por favor, entre de nuevo.' };
    if (!g) return { error: 'No encontré esa guía.' };
    if (u.medicion === false) return { activas: false };
    return { activas: true, antes: !respondida(u, guiaId, 'antes'), despues: !respondida(u, guiaId, 'despues'),
      comprension: respondida(u, guiaId, 'comprension') ? [] : sinRespuesta(comprensionDe(g)) };
  }
  function responderGuia({ guiaId, momento, valor, respuestas: dadas, saltar }, sesion) {
    const u = cuentaDe(sesion), g = GUIAS.find(x => x.id === guiaId);
    if (!u) return { error: 'Su sesión se cerró. Por favor, entre de nuevo.' };
    if (!g) return { error: 'No encontré esa guía.' };
    const salida = { ok: true };
    if (!saltar && momento !== 'antes' && !certificadoDe(u, guiaId)) return { error: 'Primero termine la guía.' };
    const deElegir = ['comprension', 'recuerdo7', 'recuerdo30'].includes(momento);
    const [min, max] = momento === 'practica' ? [0, 1] : [1, 5];
    if (!deElegir && !saltar && !(Number.isInteger(valor) && valor >= min && valor <= max)) return { error: 'No entendí su respuesta. ¿Lo intentamos de nuevo?' };
    if (deElegir && !saltar) {
      const preguntas = comprensionDe(g);
      // Como el backend: todas las respuestas juntas, en un solo envío
      if (!Array.isArray(dadas) || dadas.length !== preguntas.length || !preguntas.every(q => dadas.some(d => d.id === q.id && [0, 1, 2].includes(d.opcion)))) return { error: 'Falta responder una pregunta.' };
      salida.detalle = dadas.map(d => { const q = preguntas.find(x => x.id === d.id); return { id: d.id, correcta: q.correcta, acerto: q.correcta === d.opcion }; });
      salida.total = salida.detalle.length;
      salida.correctas = salida.detalle.filter(d => d.acerto).length;
      valor = Math.round(100 * salida.correctas / salida.total);
    }
    if (!respondida(u, guiaId, momento)) {
      respuestas[`${u.id}:${guiaId}:${momento}`] = Object.assign({ en: Date.now() }, saltar ? { saltada: true } : { valor });
      try { localStorage.setItem(LLAVE_RESPUESTAS, JSON.stringify(respuestas)); } catch (e) { /* sin almacenamiento */ }
    }
    return salida;
  }
  function seguimiento(_, sesion) {
    const u = cuentaDe(sesion);
    if (!u) return { error: 'Su sesión se cerró. Por favor, entre de nuevo.' };
    const nada = { pregunta: null };
    if (u.medicion === false) return nada;
    // Máximo una al día por persona
    if (Object.entries(respuestas).some(([k, r]) => k.startsWith(u.id + ':') && PLAZOS[k.split(':')[2]] && Date.now() - r.en < DIA)) return nada;
    for (const c of certificadosGuardados.filter(x => x.usuarioId === u.id)) {
      const g = GUIAS.find(x => x.id === c.guiaId), dias = (Date.now() - new Date(c.emitidoEn)) / DIA;
      for (const [momento, plazo] of Object.entries(PLAZOS)) {
        if (!g || dias < plazo || dias > plazo + 21 || respondida(u, c.guiaId, momento)) continue;
        const preguntas = momento === 'practica' ? null : sinRespuesta(comprensionDe(g));
        if (preguntas && !preguntas.length) continue;
        return { pregunta: Object.assign({ guiaId: g.id, titulo: g.titulo, momento }, preguntas && { preguntas }) };
      }
    }
    return nada;
  }
  function medicion({ activa }, sesion) {
    const u = cuentaDe(sesion);
    if (!u) return { error: 'Su sesión se cerró. Por favor, entre de nuevo.' };
    u.medicion = activa !== false;
    if (!u.medicion) Object.keys(respuestas).filter(k => k.startsWith(u.id + ':')).forEach(k => delete respuestas[k]);
    try { localStorage.setItem(LLAVE_RESPUESTAS, JSON.stringify(respuestas)); } catch (e) { /* sin almacenamiento */ }
    guardarUsuarios();
    return { ok: true, medicion: u.medicion };
  }

  // El backend real identifica a la persona por su token; aquí basta la sesión de la página
  function ensenar({ relato = '' }, sesion) {
    const usuarioId = sesion && sesion.id;
    const u = usuarios.find(x => x.id === usuarioId) || { id: usuarioId, nombre: 'Usted', comuna: '', saberes: [] };
    const g = armarGuia(relato, u);
    GUIAS.unshift(g);
    u.ensenados = (u.ensenados || 0) + 1;
    return g;
  }

  // ---------- «IA» falsa: ordena el relato en una guía ----------
  const PALABRAS_CATEGORIA = {
    cocina: ['harina', 'horno', 'cocin', 'masa', 'olla', 'sarten', 'receta', 'pan', 'sopaipilla', 'empanada', 'queque', 'azucar', 'hervir', 'frei', 'hornear', 'cebolla', 'amasa'],
    huerto: ['plant', 'tierra', 'semilla', 'regar', 'riego', 'maceter', 'huerto', 'abono', 'almacigo', 'podar'],
    hogar: ['coser', 'boton', 'hilo', 'aguja', 'limpiar', 'lavar', 'mancha', 'planchar', 'ropa', 'tejer', 'palillo', 'lana'],
    oficios: ['martillo', 'clavo', 'tornillo', 'arreglar', 'reparar', 'madera', 'pintar', 'llave', 'caneria', 'soldar', 'taladro', 'enchufe'],
    digital: ['celular', 'whatsapp', 'computador', 'internet', 'aplicacion', 'correo', 'foto', 'mensaje'],
    historias: ['cuando yo era', 'en mis tiempos', 'historia', 'recuerdo', 'mi abuela', 'antiguamente', 'epoca']
  };

  function categoriaDe(n) {
    let mejor = 'hogar', max = 0;
    for (const [cat, palabras] of Object.entries(PALABRAS_CATEGORIA)) {
      const p = palabras.filter(w => n.includes(w)).length;
      if (p > max) { mejor = cat; max = p; }
    }
    return mejor;
  }

  function tituloDe(texto, u) {
    const m = texto.match(/\b(hacer|preparar|cocinar|plantar|sembrar|arreglar|coser|tejer|limpiar|pintar|cambiar|reparar|usar|cultivar|hornear|cuidar)\s+([^.,;:]+)/i);
    if (m) {
      const resto = m[2].split(/\s+(?:y|que|para|con|porque|cuando|pero|se|es|a mi)\s+/i)[0].split(' ').slice(0, 5).join(' ');
      return mayus(resto) + ' de ' + (/^(señora|don)\b/i.test(u.nombre) ? u.nombre : primerNombre(u.nombre));
    }
    if (u.saberes && u.saberes[0]) return mayus(u.saberes[0]) + ' de ' + primerNombre(u.nombre);
    return `Lo que sabe ${primerNombre(u.nombre)}`;
  }

  function extraerLista(f) {
    const despues = f.split(/necesit\w*|ingredientes?|hay que tener|materiales|se usa\w*/i).slice(1).join(' ');
    return despues.replace(/^[\s:,]*(que\s+)?/i, '')
      .split(/,|\s+y\s+|\s+e\s+/)
      .map(s => s.replace(/[.;]+$/, '').trim())
      .filter(s => s.length > 1)
      .map(mayus);
  }

  function armarGuia(relato, u) {
    const texto = String(relato).replace(/\s+/g, ' ').trim();
    const n = norm(texto);
    const frases = texto
      .split(/(?<=[.!?;])\s+|\s*\b(?:después|despues|luego|entonces|y ahí|y ahi|al final|por último|por ultimo|lo primero|primero)(?=[\s,])[\s,]*/i)
      .map(f => (f || '').replace(/^(y|e|ya|bueno|eh|mire|ya mijo|mijo)[\s,]+/i, '').replace(/\s+(y|e)$/i, '').replace(/^[,.:\s]+|[,\s]+$/g, '').trim())
      .filter(f => f.split(' ').length >= 3);

    const materiales = [], pasos = [], consejos = [], advertencias = [];
    for (const f of frases) {
      const nf = norm(f);
      if (/(ensenar|les voy a|te voy a|voy a explicar|voy a contar)/.test(nf) && !pasos.length) continue;
      if (/(necesit|ingrediente|hay que tener|materiales)/.test(nf) && !pasos.length) { materiales.push(...extraerLista(f)); continue; }
      if (/(cuidado|peligro|nunca|no se debe|ojo con)/.test(nf)) { advertencias.push(frase(f)); continue; }
      if (/(truco|consejo|secreto|recomiendo|siempre|lo mejor|un dato|decia)/.test(nf)) { consejos.push(frase(f)); continue; }
      if (pasos.length < 8) pasos.push(frase(f));
    }
    if (!pasos.length) pasos.push(frase(texto.slice(0, 220) || 'Paso único'));
    if (!consejos.length) consejos.push('Hágalo con calma: la práctica hace al maestro.');

    const alto = /\b(gas|electric\w*|enchufe|cable|corriente|remedio|medicament\w*|pastilla|dosis|escalera|cloro|veneno|insulina)\b/.test(n);
    if (alto) advertencias.unshift('Es un tema delicado: hágalo con cuidado y, ante cualquier duda, pida ayuda a alguien con experiencia.');

    const titulo = tituloDe(texto, u);
    const resumen = [
      `Muy bien, ${primerNombre(u.nombre)}. Ordené su guía.`,
      `Se llama «${titulo}» y tiene ${pasos.length} ${pasos.length === 1 ? 'paso' : 'pasos'}.`,
      materiales.length ? `Se necesita: ${listaConY(materiales)}.` : '',
      'Quedó muy clara.'
    ].filter(Boolean).join(' ');

    return {
      id: 'g-' + Date.now().toString(36),
      titulo,
      categoria: categoriaDe(n),
      materiales, pasos, consejos, advertencias,
      riesgo: alto ? 'alto' : 'bajo',
      resumen_voz: resumen,
      autor: u.nombre, autorId: u.id, who: u.who || null, edad: u.edad || null, comuna: u.comuna || '', foto: null,
      estado: alto ? 'en revisión' : 'publicada',
      aprendieron: 0, nueva: true, nivel: 'Principiante'
    };
  }

  // Lección de vida en 4 bloques (no está en el contrato del backend: es local)
  function armarLeccion(relato, u) {
    const partes = String(relato).replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+/).filter(Boolean);
    const n = partes.length;
    const tomar = (a, b) => partes.slice(a, b).join(' ');
    const m = Math.max(1, n - 1);                 // la última frase es el consejo
    const corte = Math.max(1, Math.ceil(m / 3));
    const ultima = partes[n - 1] || '';
    const titulo = (ultima.split(/[,.]/)[0] || 'Mi lección').trim();
    return {
      titulo: mayus(titulo.length > 48 ? titulo.slice(0, 48) + '…' : titulo),
      situacion: tomar(0, corte) || relato,
      hice: tomar(corte, Math.min(corte * 2, m)) || 'Seguí adelante, de a poco.',
      aprendi: tomar(corte * 2, m) || 'Que todo se puede, aunque cueste.',
      consejo: ultima || 'No te rindas.',
      autor: u && u.nombre, who: u && u.who, edad: u && u.edad, comuna: u && u.comuna,
      etiquetas: /estudi|colegio|liceo|trabaj/.test(norm(relato)) ? ['Estudio y trabajo'] : ['Cambié de rumbo']
    };
  }

  // ---------- Compañía (mismas formas que el backend: docs, «Medir la soledad») ----------
  // Guarda si acepta y cuándo se le preguntó. Lo que respondió no se guarda en ninguna parte.
  const LLAVE_BIENESTAR = 'saberes-mock-bienestar', UN_DIA = 24 * 60 * 60 * 1000;
  const bienestares = (() => { try { return JSON.parse(localStorage.getItem(LLAVE_BIENESTAR)) || {}; } catch (e) { return {}; } })();
  const SIN_SESION = { error: 'Su sesión se cerró. Por favor, entre de nuevo.' };
  function bienestarDe(sesion, cambios) {
    if (!sesion || !usuarios.some(u => u.id === sesion.id)) return null;
    const b = bienestares[sesion.id] = Object.assign({ participa: false, saltos: 0, noInvitar: false, esperaHasta: 0, veces: 0, ultima: 0 }, bienestares[sesion.id], cambios);
    if (cambios) try { localStorage.setItem(LLAVE_BIENESTAR, JSON.stringify(bienestares)); } catch (e) { /* sin almacenamiento */ }
    return b;
  }
  function verBienestar(_, sesion) {
    const b = bienestarDe(sesion);
    if (!b) return SIN_SESION;
    // La primera invitación: cuenta con unos días (aquí, la de demostración) y una guía terminada
    const lista = USUARIOS_BASE.some(u => u.id === sesion.id) && certificadosGuardados.some(c => c.usuarioId === sesion.id);
    const toca = Date.now() > b.esperaHasta;
    return { participa: b.participa, conAcompana: b.participa && b.veces > 0,
      mostrar: !toca ? null : b.participa ? 'preguntas' : lista && !b.noInvitar ? 'permiso' : null };
  }
  function permisoBienestar({ respuesta }, sesion) {
    const b = bienestarDe(sesion);
    if (!b) return SIN_SESION;
    if (respuesta === 'si') bienestarDe(sesion, { participa: true, noInvitar: false, esperaHasta: 0 });
    else if (respuesta === 'no') bienestarDe(sesion, { participa: false, noInvitar: true, veces: 0, ultima: 0 });
    else if (respuesta === 'ahora-no') bienestarDe(sesion, { saltos: b.saltos + 1, noInvitar: b.saltos >= 1, esperaHasta: Date.now() + 30 * UN_DIA });
    else return { error: 'No entendí su respuesta.' };
    return { ok: true, participa: bienestarDe(sesion).participa };
  }
  function responderBienestar(r, sesion) {
    const b = bienestarDe(sesion);
    if (!b) return SIN_SESION;
    if (!b.participa) return { error: 'Primero acepte que le preguntemos.' };
    if (r.saltar) { bienestarDe(sesion, { esperaHasta: Date.now() + 30 * UN_DIA }); return { ok: true }; }
    if (Date.now() - b.ultima < 28 * UN_DIA) return { error: 'Ya respondió este mes.' };
    const tres = [r.faltaCompania, r.dejadoDeLado, r.lejos];
    if (!tres.concat(r.acompana ?? 1).every(v => [1, 2, 3].includes(v))) return { error: 'Falta responder una pregunta.' };
    bienestarDe(sesion, { veces: b.veces + 1, ultima: Date.now(), esperaHasta: Date.now() + 30 * UN_DIA });
    return { ok: true, apoyoPrimero: tres[0] + tres[1] + tres[2] >= 6 };
  }

  const leccionesBorrador = new Map();

  // ---------- Enrutador ----------
  const RUTAS = {
    'POST /api/registro': registro,
    'POST /api/condiciones': ({ version }, sesion) => {
      if (!sesion) return SIN_SESION;
      if (version !== '2026-12') return { error: 'Las condiciones cambiaron. Recargue la página y léalas de nuevo.' };
      const u = cuentaDe(sesion);
      if (u) { u.condiciones = version; guardarUsuarios(); }
      return { ok: true, condiciones: version };
    },
    'POST /api/entrar': entrar,
    'POST /api/pedir-codigo': pedirCodigo,
    'POST /api/verificar-codigo': verificarCodigo,
    'POST /api/pedir-entrada': pedirEntrada,
    'POST /api/estado-entrada': estadoEntrada,
    'POST /api/ensenar': ensenar,
    'POST /api/buscar': buscar,
    'POST /api/ayuda': ayuda,
    'POST /api/completar': completar,
    'POST /api/agradecer': agradecer,
    'POST /api/certificados': certificados,
    'POST /api/aprendi': aprendi,
    'POST /api/preguntas-guia': preguntasGuia,
    'POST /api/responder-guia': responderGuia,
    'GET /api/seguimiento': seguimiento,
    'POST /api/medicion': medicion,
    'POST /api/publicar': ({ id, consentimiento }, sesion) => {
      darPermiso(sesion, consentimiento);
      if (sesion && consentimiento) perfil({ mostrarDatos: !!consentimiento.mostrarDatos }, sesion);
      const g = GUIAS.find(x => x.id === id);
      return g ? { ok: true, estado: g.estado } : { error: 'No encontré esa guía.' };
    },
    'POST /api/descartar': ({ id }) => { descartar(id); return { ok: true }; },
    'GET /api/bienestar': verBienestar,
    'POST /api/bienestar-permiso': permisoBienestar,
    'POST /api/bienestar': responderBienestar,
    'GET /api/gracias': (_, sesion) => GRACIAS.filter(x => sesion && x.autorId === sesion.id),
    'GET /api/lecciones': () => LECCIONES,
    'POST /api/lecciones': ({ relato = '' }, sesion) => {
      if (String(relato).trim().split(/\s+/).length < 4) return { error: 'La historia es muy corta.' };
      const l = Object.assign(armarLeccion(relato, sesion || {}), { id: 'l-' + Date.now().toString(36) });
      leccionesBorrador.set(l.id, l);
      return l;
    },
    'POST /api/publicar-leccion': ({ id, consentimiento }, sesion) => {
      darPermiso(sesion, consentimiento);
      const l = leccionesBorrador.get(id);
      if (!l) return { error: 'No encontré esa lección.' };
      leccionesBorrador.delete(id);
      LECCIONES.unshift({ nueva: true, minutos: '3 min', who: l.who, autor: l.autor, autorId: sesion?.id, hice: l.hice, aprendi: l.aprendi, edad: l.edad, comuna: l.comuna,
        titulo: l.titulo, etiqueta: (l.etiquetas || [])[0] || 'Cambié de rumbo', resumen: l.situacion, consejo: l.consejo });
      return { ok: true };
    },
    'GET /api/historias': () => HISTORIAS.filter(h => h.estado !== 'borrador'),
    'POST /api/subir-historia': ({ audio, segundos }, sesion) => {
      const u = sesion || {};
      const h = { id: 'h-' + Date.now().toString(36), titulo: 'El día que me perdí en la feria', resumen: 'Una niña, un vestido rojo y un vendedor de volantines.',
        texto: 'Esta es una historia de ejemplo: en el modo de demostración SABERES no escucha la grabación. Tenía seis años y me solté de la mano de mi mamá. Un vendedor de volantines me subió a sus hombros para que ella viera mi vestido rojo.',
        audio, segundos, autor: u.nombre || 'Usted', autorId: u.id, who: u.who, edad: u.edad, comuna: u.comuna || '', estado: 'borrador', meGusta: 0, nueva: true };
      HISTORIAS.unshift(h);
      return h;
    },
    'POST /api/publicar-historia': ({ id, titulo, consentimiento }, sesion) => {
      darPermiso(sesion, consentimiento);
      const h = HISTORIAS.find(x => x.id === id);
      if (!h) return { error: 'No encontré esa historia.' };
      Object.assign(h, { estado: 'publicada', titulo: titulo || h.titulo });
      return { ok: true, estado: h.estado };
    },
    'POST /api/borrar-historia': ({ id }) => {
      const i = HISTORIAS.findIndex(x => x.id === id);
      if (i < 0) return { error: 'No encontré esa historia.' };
      HISTORIAS.splice(i, 1);
      return { ok: true };
    },
    'POST /api/me-gusta': ({ historiaId, gusta = true }) => {
      const h = HISTORIAS.find(x => x.id === historiaId);
      if (!h) return { error: 'No encontré esa historia.' };
      if (!!h.leGusta !== gusta) h.meGusta = Math.max(0, h.meGusta + (gusta ? 1 : -1));
      h.leGusta = gusta;
      return { ok: true, meGusta: h.meGusta, leGusta: gusta };
    },
    'POST /api/preguntas-autor': ({ guiaId }, sesion) => {
      const suyas = PREGUNTAS.filter(p => p.guiaId === guiaId);
      const mia = sesion && suyas.find(p => p.deId === sesion.id);
      if (mia) mia.vista = mia.estado === 'respondida';
      return { puedePreguntar: tieneAutor(GUIAS.find(g => g.id === guiaId), sesion), preguntas: suyas.filter(p => p.estado === 'respondida').map(sinId),
        mia: mia && mia.estado !== 'respondida' ? { pregunta: mia.pregunta, estado: mia.estado, ocultaPor: mia.ocultaPor || null, conRespuesta: false } : null };
    },
    'POST /api/preguntar': ({ guiaId, texto }, sesion) => {
      const g = GUIAS.find(x => x.id === guiaId);
      if (!sesion || !tieneAutor(g, sesion)) return { error: 'En esta guía no hay una persona que pueda contestar.' };
      if (PREGUNTAS.some(p => p.guiaId === guiaId && p.deId === sesion.id && p.estado === 'esperando')) return { error: `Ya le hizo una pregunta a ${g.autor.split(' ')[0]} en esta guía. Cuando le conteste, puede hacerle otra.` };
      if (DATO_PERSONAL.test(texto)) return { error: SIN_DATOS };
      PREGUNTAS.push({ id: 'q-' + Date.now().toString(36), guiaId, autorId: g.autorId, deId: sesion.id, guia: g.titulo, de: sesion.nombre.split(' ')[0], pregunta: texto, respuesta: '', autor: g.autor, estado: 'esperando' });
      return { ok: true, estado: 'esperando', ocultaPor: null };
    },
    'GET /api/mis-preguntas': (_, sesion) => ({
      porResponder: PREGUNTAS.filter(p => sesion && p.autorId === sesion.id && p.estado === 'esperando').map(sinId),
      respuestasNuevas: PREGUNTAS.filter(p => sesion && p.deId === sesion.id && p.estado === 'respondida' && !p.vista).map(sinId)
    }),
    'POST /api/responder': ({ id, texto, noContesta }, sesion) => {
      const p = PREGUNTAS.find(x => x.id === id && sesion && x.autorId === sesion.id && x.estado === 'esperando');
      if (!p) return { error: 'No encontré esa pregunta. Quizás ya la contestó.' };
      if (!noContesta && DATO_PERSONAL.test(texto)) return { error: SIN_DATOS };
      Object.assign(p, noContesta ? { estado: 'oculta', ocultaPor: 'autor' } : { estado: 'respondida', respuesta: texto });
      return { ok: true, estado: p.estado, ocultaPor: p.ocultaPor || null };
    },
    'GET /api/guias': (_, sesion) => guiasPara(sesion),
    'POST /api/perfil': perfil,
    // Mi plan: la prueba gratis, o el plan Persona si la cuenta está activa (sin tarjeta ni pagos)
    'GET /api/mi-plan': (_, sesion) => {
      const u = sesion && usuarios.find(x => x.id === sesion.id);
      if (!u) return { error: 'Su sesión se cerró. Por favor, entre de nuevo.' };
      const p = sinClave(u);
      return { estadoAcceso: p.estadoAcceso, accesoHasta: p.accesoHasta, prueba: p.prueba, plan: p.estadoAcceso === 'activo' ? 'persona' : 'prueba',
        pagoActivo: true, tarjeta: null, organizacion: null, precio: '$9.990', pagos: [] };
    },
    'GET /api/cuenta': (_, sesion) => (sesion ? Object.assign({ medicion: cuentaDe(sesion)?.medicion !== false }, perfil({}, sesion)) : { error: 'Su sesión se cerró.' }),
    'POST /api/medicion': ({ activa }, sesion) => {
      const u = sesion && usuarios.find(x => x.id === sesion.id);
      if (!u) return { error: 'Su sesión se cerró. Por favor, entre de nuevo.' };
      u.medicion = !!activa;
      guardarUsuarios();
      return { ok: true, medicion: u.medicion };
    },
    'GET /api/mis-datos': (_, sesion) => (sesion ? { descargado: new Date().toISOString(), perfil: perfil({}, sesion), guias: GUIAS.filter(g => g.autorId === sesion.id) } : { error: 'Su sesión se cerró.' }),
    'POST /api/salir': () => ({ ok: true }),
    'POST /api/cambiar-clave': ({ clave }, sesion) => {
      const u = sesion && usuarios.find(x => x.id === sesion.id);
      if (!u || String(clave || '').trim().length < 4) return { error: 'La palabra clave debe tener al menos 4 letras.' };
      u.palabra_clave = String(clave).trim().toLowerCase();
      guardarUsuarios();
      return { ok: true };
    },
    'POST /api/borrar-cuenta': ({ confirmo }, sesion) => {
      if (confirmo !== true) return { error: 'Falta confirmar.' };
      const i = usuarios.findIndex(x => sesion && x.id === sesion.id);
      if (i >= 0) usuarios.splice(i, 1);
      guardarUsuarios();
      return { ok: true };
    }
  };

  async function api(metodo, url, body, sesion) {
    await demora();
    const ruta = RUTAS[`${metodo} ${String(url).split('?')[0]}`];
    if (!ruta) return { error: 'Esta función no está disponible en el modo simulado.' };
    return copia(ruta(body || {}, sesion));
  }

  // Igual que el backend real: la palabra clave nunca vuelve al navegador, y sí un token
  function sinClave(u) {
    const { palabra_clave, ...resto } = u;
    return Object.assign(resto, { token: 'simulado-' + u.id });
  }

  // Quita una guía recién creada (cuando la persona elige «Cambiar algo»)
  function descartar(id) {
    const i = GUIAS.findIndex(g => g.id === id);
    if (i >= 0) GUIAS.splice(i, 1);
  }

  window.MOCK = {
    api, descartar, armarLeccion, simularMensaje,
    sinDemora: (si = true) => { rapido = !!si; },
    lecciones: () => copia(LECCIONES),
    agregarLeccion: (l) => LECCIONES.unshift(Object.assign({ nueva: true, minutos: '3 min' }, l)),
    gracias: (autorId) => copia(GRACIAS.filter(g => g.autorId === autorId)),
    usuarioDemo: () => copia(USUARIOS_BASE[0])
  };
})();
