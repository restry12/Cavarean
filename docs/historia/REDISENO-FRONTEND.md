# Rediseño del frontend (issues #17 y #7)

Bitácora del rediseño de la página. Se actualiza en cada etapa para que todo el equipo sepa qué cambió, qué falta y cómo probarlo.

- **Responsable:** @boxs21
- **Rama:** `rediseno-portada-inicio`
- **Vista previa:** <https://saberes-rediseno.vercel.app>
  - Sin `?mock=1` usa el backend real de Render. Las cuentas que se creen quedan guardadas de verdad.
  - Con `?mock=1` usa datos de ejemplo. Sirve para mirar sin crear nada.
  - Con `?mock=1&demo=1`, la tecla **D** abre un menú para saltar a cualquier pantalla con la usuaria de ejemplo (Rosa).

## Dirección visual

La referencia es [Cleo](https://web.meetcleo.com). Tomamos de ella:

- un cielo cálido difuminado detrás de la portada;
- un menú en píldora de vidrio, con el botón principal a la derecha;
- títulos grandes con mucho aire y una frase fuerte por bloque;
- paneles de foto con esquinas muy redondeadas;
- etiquetas chicas «■ EN MAYÚSCULAS»;
- un pie de página oscuro y redondeado.

Pocas animaciones: cada bloque aparece suave una vez y nada más se mueve. Si la persona pidió «reducir movimiento» en su aparato, no se mueve nada.

Lo que **no** copiamos de Cleo, porque el público tiene 50 años o más:

- la letra fina y el texto gris claro. El contraste es mínimo AA y el texto corrido es AAA;
- los botones chicos. Los principales miden 72 a 84 px de alto.

La letra es Atkinson Hyperlegible Next, la versión nueva de la que ya usábamos, ahora con pesos más finos para los títulos. Las etiquetas van en IBM Plex Mono.

Reglas para el resto de las pantallas:

- Cada pantalla cabe sin bajar, en computador y en celular.
- No se esconde nada importante en menús o acordeones.
- Cada botón hace exactamente lo que dice, sin clics de más.

## Etapas

| Etapa | Qué | Estado |
|---|---|---|
| 1 | Barra única, portada nueva e inicio simple | ✅ Lista (commits `642ca7a`, `eb63cf1`) |
| 2 | Flujo a prueba de todo: cada botón y enlace lleva donde debe, más un script que lo comprueba | ✅ Lista (`npm run probar-flujo`: 88 checks, 0 fallas) |
| 3 | Estilo Cleo en **todas** las pantallas (22), sin scroll y sin cosas escondidas | ✅ Lista (commits `fdff4bc` a `3fc9945`; `npm run probar-flujo`: 88 de 88) |

### Etapa 1 · Portada e inicio

**Portada** (`#bienvenida`). En celular bajó de 11.374 px de alto a 5.927 px. Tiene 8 bloques:

1. Inicio con los dos botones grandes: «Quiero empezar» y «Aprender de otros».
2. La frase «Usted habla. SABERES lo ordena.».
3. «Cómo funciona», en 3 tarjetas.
4. Un panel con un celular que muestra cómo se enseña mandando un audio por WhatsApp.
5. Tres guías reales.
6. Preguntas frecuentes.
7. Cierre: «Empiece hoy. Es gratis.».
8. Pie de página.

Se quitaron el carrusel de fotos, las cifras animadas, los testimonios de ejemplo y el texto que rotaba.

**Barra:** antes había dos franjas en la portada y en celular el botón quedaba cortado. Ahora hay una sola en toda la página:

- Logo a la izquierda.
- Al centro, un menú en píldora con «Cómo funciona», «Guías» y «Entrar».
- A la derecha, «Letra», «Escuchar» y «Quiero empezar».

**Inicio** (`#inicio`, el panel de la persona con cuenta):

- Saludo, por ejemplo «Buenas tardes, Rosa», y la pregunta «¿Qué quiere hacer hoy?».
- Dos tarjetas grandes: **Quiero aprender** y **Quiero enseñar**.
- Una lista corta con: Mis guías y gracias, Mis cursos y Mi sueño, con su avance.
- Se quitaron la tarjeta repetida de «Su sueño» y la caja de gracias vacía.

**Letra:** el tamaño normal bajó de 28 px a 24 px en computador y 20 px en celular, porque todo se veía demasiado grande. A+ y A++ siguen igual.

### Etapa 2 · Flujo

Una revisión de todas las pantallas encontró 35 problemas. Se arreglaron los graves y los de destino equivocado, y los menores de nombres y avisos. Ahora la persona no queda atrapada, no pierde lo que hizo y cada botón lleva donde dice.

Lo principal:

- **La sesión se recuerda.** Queda guardada en el navegador y solo se cierra con «Salir». El logo, con la sesión abierta, lleva a Mi inicio, y la portada ofrece «Ir a mi inicio».
- **Atrás del celular hace lo mismo que «Volver».** Ya no sale del sitio. Después de publicar una guía o terminar una, Atrás no vuelve a la pantalla ya cerrada.
- **Entrar va directo.** Un toque para llegar, y al reconocer a la persona pasa a su inicio sin otro «Entrar». Las pantallas de la cuenta, sin sesión, piden entrar y después siguen donde iba.
- **Ninguna falla borra lo que contó.** Si ordenar o publicar falla, el aviso queda escrito y se reintenta ahí mismo. «Corregir lo que dije» vuelve a Enseñar con el relato.
- **Mi perfil guarda los cambios** y «Listo» vuelve a Mi inicio.
- **Registro más corto:** solo el WhatsApp y la palabra clave piden «¿Está bien?».
- **Un nombre por destino:** «Explorar guías», «Mi sueño», «Quiero empezar», «Entrar». Mi inicio suma la fila «Explorar guías».
- **WhatsApp con una constante:** con `WHATSAPP_NUMERO = null` la portada dice «muy pronto por WhatsApp». Con un número, muestra el número y su enlace.

Las reglas de cada pantalla (si necesita sesión, qué barra lleva, si entra al historial) están en un solo lugar: `PANTALLAS`, en `public/app.js`.

`npm run probar-flujo` (`pruebas/pagina/probar-flujo.mjs`) toca cada botón y enlace con Chrome sin ventana y revisa que lleve a su lugar. Son 116 checks y tardan cerca de un minuto: cada grupo usa su propio Chrome y van varios a la vez. El CI la corre en cada push. Si cambia el diseño de una pantalla, se actualiza su check en el mismo PR.

`npm run probar-recorrido` (`pruebas/pagina/probar-recorrido.mjs`) hace el recorrido completo de dos personas contra el backend y Postgres de verdad: crear cuenta por WhatsApp y sin WhatsApp, publicar una guía, aprenderla, dar las gracias, contar una historia, la revisión del equipo, una caída del servidor y volver a entrar. Solo la IA y WhatsApp son de mentira. Tarda menos de un minuto y necesita una base local: `PRUEBA_DATABASE_URL=postgres://postgres@localhost:5432/saberes_prueba npm run probar-recorrido`.

### Etapa 3 · Estilo Cleo en todas las pantallas

Valentín (@Lilvecp), esto es lo que cambió en esta etapa. Las 22 pantallas se ven ahora como la maqueta aprobada: fondo crema, paneles claros, botones en píldora y una sola forma de hablar con SABERES.

![Las 22 pantallas en computador](capturas/etapa-3-escritorio.jpg)

Lo principal:

- **Un solo sistema de diseño.** Arriba de `public/estilos.css` están los colores, las letras y las piezas que se repiten: barra de vidrio, botones píldora, paneles, tarjetas con degradado por categoría, la «ceja» (etiqueta chica «■ EN MAYÚSCULAS») y la zona de voz. Las pantallas usan esas piezas. El HTML ya no trae estilos sueltos, salvo los dibujos y los tamaños que calcula el código.
- **Una zona de voz con tres estados**, por color y por texto: en reposo es blanca, «Le escucho» es durazno y «Pensando…» es celeste. Es la misma en todas las pantallas.
- **Cada pantalla cabe sin bajar**, en computador (1440×900) y en celular (390×844), también con letra A++. Las que tienen listas que crecen sí bajan: Explorar guías, Por experiencia, Mis guías y gracias, la guía que lee un joven y la guía creada (en el celular, o con A++). En ellas lo principal queda arriba y los botones quedan a la vista.
- **Nada escondido.** La letra A, A+ y A++ está siempre en la barra. Mi perfil y Mis certificados se alcanzan desde Mi inicio y Mis cursos. Cada orden de voz tiene su botón.
- **El cielo difuminado va solo en 5 pantallas:** Entrar, Crear cuenta, Transición, ¡Lo logró! y Publicada. El resto lleva fondo crema.
- **Poco movimiento.** Al cambiar de pantalla hay un fundido de 200 ms, y nada si la persona pidió reducir movimiento. Se quitó el confeti.
- **Avisos con el mismo estilo:**
  - Los subtítulos son una píldora oscura abajo. Cuando aparecen, la guía se achica para que los botones no queden debajo.
  - «¡Nuevo curso!» y «Sin conexión» son píldoras bajo la barra.
  - «Antes de empezar» es un panel claro con el fondo difuminado.
  - El menú de demo (tecla D) sigue el mismo estilo.
- **WhatsApp a la vista.** Al crear la cuenta, mientras se escribe el número se ve cómo quedó («Su número: +56 9 …»).
- **`estilos.css` quedó más corto:** bajó de 1415 a 1410 líneas, aunque ahora cubre bien las 22 pantallas. Se borraron las reglas viejas que la etapa nueva pisaba.

| Pantalla | Computador | Celular | Computador A++ | Celular A++ |
|---|---|---|---|---|
| Portada (`bienvenida`) | baja (4718 px) | baja (6020 px) | baja (4718 px) | baja (6020 px) |
| Entrar (`entrar`) | sí | sí | sí | sí |
| Crear cuenta (`registro`) | sí | sí | sí | sí |
| Mi perfil (`perfil`) | sí | sí | sí | sí |
| Transición (`transicion`) | sí | sí | sí | sí |
| Mi inicio (`inicio`) | sí | sí | sí | sí |
| Aprender (`aprender`) | sí | sí | sí | sí |
| Guía paso a paso (`guia`) | sí | sí | sí | sí |
| ¡Lo logró! (`logro`) | sí | sí | sí | sí |
| Enseñar (`ensenar`) | sí | sí | sí | sí |
| Ordenando (`ordenando`) | sí | sí | sí | sí |
| Guía creada (`guia-creada`) | sí | baja (1779 px) | baja (1070 px) | baja (2106 px) |
| Publicada (`publicada`) | sí | sí | sí | sí |
| Mi sueño (`mi-historia`) | sí | sí | sí | sí |
| Lección de vida (`leccion`) | sí | sí | sí | sí |
| Mis guías y gracias (`mis-guias`) | baja (1194 px) | baja (1968 px) | baja (1380 px) | baja (2037 px) |
| Explorar guías (`jovenes`) | baja (1242 px) | baja (1796 px) | baja (1238 px) | baja (1838 px) |
| Guía (joven) (`guia-joven`) | baja (1124 px) | baja (2110 px) | baja (1284 px) | baja (2416 px) |
| Dar las gracias (`gracias-joven`) | sí | sí | sí | sí |
| Mis certificados (`certificados`) | sí | sí | sí | sí |
| Mis cursos (`mis-cursos`) | sí | sí | sí | sí |
| Por experiencia (`experiencia`) | baja (1114 px) | baja (2525 px) | baja (1213 px) | baja (2855 px) |

«Baja» quiere decir que la página es más alta que la pantalla. Se da solo donde hay listas o guías largas, y ahí los botones siguen a la vista. La portada es larga a propósito.

**Historias** (los audios para escuchar como un podcast) ya usan las mismas piezas. La lista tiene la ceja, el título y el botón «Contar una historia», y las historias van en tarjetas de dos columnas en el computador. «Escuchar», «Me gusta» y «Leer la historia» son píldoras grandes. Contar una historia usa la grabadora de Enseñar: primero se graba, después aparece el panel «Estoy escuchando su historia…», luego se revisa el nombre y el audio, y al final se ve la tarjeta publicada. La lista baja porque crece, pero la cabecera y las primeras historias se ven al entrar. Contar cabe en una pantalla en 1440×900, 1100×800 y 390×844. `npm run probar-flujo` revisa las dos pantallas (checks 50 a 55).

**Mi libro** (`mi-libro`, en `public/libro.js` y `public/libro.css`) reúne lo que la persona enseñó y contó en un libro para imprimir o guardar en PDF. Se abre desde Mi espacio y desde Mis guías y gracias. Las mismas piezas se reparten dos veces: en páginas para leer en pantalla, que crecen con A, A+ y A++, y en hojas carta. El hilo de lana sale del ovillo de la portada, cruza el pie de todas las páginas y termina en el ovillo del cierre. Lo único que se sale del estándar es la sombra del lomo, que es un degradado: hace que se vea como un libro. El título y la dedicatoria quedan guardados en el aparato. `npm run probar-libro` revisa las páginas, el PDF y el código QR.

Lo que quedó distinto a la maqueta, y por qué:

- **«Volver» va en la barra**, junto al logo, y no en una fila aparte. Así gana alto la pantalla.
- **«Mi sueño» salió del menú.** Con Historias eran seis pestañas, y «Mi sueño» y «Enseñar» llevaban a lo mismo. Mi sueño sigue en Mi inicio, y Enseñar ahora dice que se puede enseñar cualquier cosa, no solo lo que se contó al principio.
- **La letra en computadores medianos.** Desde 1400 px se ven los tres botones A, A+ y A++. Bajo ese ancho hay un solo botón que va pasando de uno al otro.
- **En el celular, la barra de quien aprende tiene dos filas.** Así Explorar, Experiencias y Certificados caben sin esconderse.
- **Mis cursos:** «Lo que enseñó» muestra un resumen y no la lista completa, porque la lista vive en «Mis guías y gracias».
- **Cambiar el WhatsApp en Mi perfil** solo se guarda en el navegador. El backend todavía no tiene una ruta para eso.
- **En el celular, la ruta de arriba muestra solo «← Mi espacio».** El título de la pantalla ya dice dónde está la persona. Los botones largos pasan a dos líneas en vez de salirse.
- **Las pruebas 6c y 6d abren todas las pantallas a 360 y 390 px con A, A+ y A++.** Fallan si algo queda encimado, cortado, fuera de la pantalla o detrás de la barra de abajo.
- **Con A++ en el celular** se esconden algunos textos de apoyo para que quepa lo principal.

Las capturas de las 22 pantallas en celular están en `docs/capturas/etapa-3-celular.jpg`.

### Barra lateral (con sesión y en la vista Aprender)

Con sesión (`data-barra="app"`) y en la vista Aprender (`data-barra="joven"`) la barra ya no va arriba. Desde 1100 px de ancho es un panel fijo a la izquierda con el logo, las pestañas con su ícono, la letra A/A+/A++, Escuchar, la persona y «Salir». Bajo 1100 px las pestañas van abajo, como en WhatsApp, y arriba quedan el logo y las herramientas. «Volver» queda sobre el contenido. La portada y las pantallas de la cuenta (entrar, registro) siguen con la barra de arriba. La prueba 20b de `npm run probar-flujo` revisa el panel y las pestañas de abajo.

## Cómo probarlo en local

```bash
npm install
npm run dev                  # http://localhost:3000/?mock=1
npm run probar-flujo                 # levanta sola la página de esta carpeta
SOLO=entrar npm run probar-flujo     # solo los grupos con ese nombre
```

## WhatsApp: qué depende del backend

El frontend ya pide el WhatsApp al crear la cuenta («¿Cuál es su WhatsApp?», 9 números o «no tengo»). Pero que llegue un mensaje depende del backend y de Zavu. Estado al 17 de diciembre de 2026:

- **Proveedor:** el backend sigue con **Zavu** (`backend/src/zavu.js`). La decisión final entre Zavu y Meta directo todavía no se toma (#11).
- **Número de SABERES:** no hay número conectado. Zavu tiene solo una clave de prueba, y el sandbox responde solo a teléfonos inscritos del equipo (#15).
- **Recibir audios por WhatsApp:** el webhook responde 503 «Webhook sin configurar» (#9).
- **«Gracias» al autor:** se manda como texto libre. Fuera de la ventana de 24 h, WhatsApp exige una plantilla aprobada por Meta (#10).

Cuando el número esté listo, el frontend lo muestra cambiando una sola constante (`WHATSAPP_NUMERO`, arriba de `public/app.js`). Mientras no exista, la página dice «muy pronto por WhatsApp» en vez de prometer algo que todavía no funciona.

## Pendiente fuera del código

- Probar en celulares reales (Android, iPhone, tablet) y con 2 o 3 personas mayores (#7).
- Acordar logo y colores con @Lilvecp para que la página coincida con las redes (#17).

## Entrar con WhatsApp (una sola puerta)

«Quiero empezar» y «Entrar» llevan a la misma pantalla: número de WhatsApp → código de 6 números → (solo la primera vez) el nombre → Mi inicio (`/api/pedir-codigo` y `/api/verificar-codigo`; en `?mock=1` el código es 123456 y Rosa es el 9 1111 1111). Nombre + palabra clave y el registro por voz quedan detrás de «No tengo WhatsApp» (pantalla `entrar-clave`), que también se abre sola si el backend responde `sinWhatsapp`.
