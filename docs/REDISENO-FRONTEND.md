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
| 3 | Estilo Cleo en **todas** las pantallas (22), sin scroll y sin cosas escondidas | ⏳ Después de la 2 |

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

`npm run probar-flujo` (`scripts/probar-flujo.mjs`) toca cada botón y enlace con Chrome sin ventana y revisa que lleve a su lugar. Antes de los arreglos: 38 de 88 checks pasaban. Ahora pasan los 88, sin errores de la página, en unos 90 segundos.

## Cómo probarlo en local

```bash
npm install
npm run dev                  # http://localhost:3000/?mock=1
BASE=http://localhost:3000 npm run probar-flujo   # con el servidor corriendo (sin BASE usa :4317)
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
- Actualizar las capturas de `docs/capturas/` y el README cuando termine la etapa 3.
