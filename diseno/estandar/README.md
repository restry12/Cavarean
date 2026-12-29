# Estándar de estilos de SABERES

**Versión 1 · diciembre 2026 · propuesta para aprobar**

Las reglas de cómo se ve SABERES. Toda pantalla, botón o tarjeta nueva las sigue. Si algo no calza, se cambia primero el estándar (y este archivo) y después la pantalla.

| Archivo | Para qué |
|---|---|
| [`tokens.css`](tokens.css) | Las variables oficiales: colores, letras, tamaños, radios, espacios y movimiento. La única fuente. |
| [`index.html`](index.html) | El estándar en vivo, con los componentes reales de la app. Se abre en **http://localhost:3001/estandar/** (`npm start`). |
| `README.md` | Este archivo: las reglas y cuándo usar cada cosa. |

> **Estado:** `public/estilos.css` declara estas mismas variables al comienzo (dentro de `.sb`) y las usa en todo el archivo. Un valor que cambie en `tokens.css` se cambia también allá, en el mismo commit.

---

## 1. Principios

SABERES es para personas de **59 años o más**. Todo sale de ahí:

1. **Se lee sin esfuerzo.** Texto normal de 24 px; **nada bajo 18 px**, nunca. Contraste mínimo 4,5:1 (texto chico) y apuntamos a 7:1.
2. **Se toca sin errar.** Nada tocable mide menos de **48 px**; los botones normales, 72 px.
3. **Una cosa importante por pantalla.** Un solo botón terracota (principal) por pantalla.
4. **Sobrio.** Colores planos, bordes finos, casi sin sombras. Sin vidrio, sin degradados, sin tramas de puntos, sin MAYÚSCULAS.
5. **La voz primero.** La zona de voz (micrófono) es el componente central; escribir siempre es posible como alternativa.
6. **Se puede agrandar.** Todo crece con A / A+ / A++ (×1 · ×1,11 · ×1,22).
7. **Movimiento mínimo.** Fundidos cortos; nada se mueve si la persona pidió menos movimiento.

---

## 2. Colores

### Fondos y texto

| Token | Color | Uso |
|---|---|---|
| `--crema` | `#F7F3EE` | Fondo de toda la app |
| `--crema-2` | `#EFEAE4` | Paneles, chips, atajos |
| `--crema-3` | `#E7E0D8` | Hover de paneles, líneas divisorias |
| `--papel` | `#FFFDFA` | Tarjetas que flotan |
| `--blanco` | `#FFFFFF` | Campos para escribir, buscador, botón secundario |
| `--tinta` | `#2B1D14` | Texto principal y títulos · **14,7:1** sobre crema |
| `--tinta-2` | `#4A382B` | Texto de apoyo · **10:1** |
| `--tinta-3` | `#5A4636` | Notas, íconos secundarios · **8:1** |
| `--tinta-placeholder` | `#75614F` | Solo el «Ej: …» dentro de un campo · 5,9:1 |
| `--leche` | `#FFF8EE` | Texto sobre fondos oscuros (terracota, tinta, rojo) |

### Marca y estados

| Token | Color | Uso | Nunca |
|---|---|---|---|
| `--terracota` | `#A9461F` | Botón principal, micrófono, lo activo | Texto largo (5,3:1: solo títulos o negrita) |
| `--terracota-osc` | `#8E3717` | Hover del principal, enlaces, cejas · 7:1 | — |
| `--vino` | `#2B1413` | Pie de la portada | — |
| `--salvia` | `#3F5A24` | Logrado, pasos hechos, ✓ · 7:1 | Botones |
| `--salvia-claro` | `#E7EFE0` | Fondo de éxito, plan convenio | — |
| `--oro` | `#E3A72F` | «¡Nuevo!», recién creado, sello del certificado | **Texto** (es para llamar la atención, no para leer) |
| `--aviso-fondo` / `--aviso-borde` / `--aviso-texto` | `#FFF1D6` / `#E3B866` / `#4A3208` | Avisos y errores suaves: prueba gratis, invitación, «no le entendí» · 10,7:1 | Peligro (para eso, `--peligro`) |
| `--peligro` | `#B3261E` | Cerrar sesión, borrar · 6,5:1 con blanco | Nada que no sea irreversible |
| `--peligro-claro` | `#FBE9E7` | Fondo de la opción «Cerrar sesión» | — |
| `--whatsapp` | `#1F6E42` | Solo lo que es de WhatsApp | Éxito (para eso, salvia) |

### Zona de voz (tres estados)

| Estado | Fondo | Borde | Texto |
|---|---|---|---|
| Reposo | blanco | fino | `--tinta-2` |
| Escuchando | `--escuchando-fondo` `#FCE3D3` | `--escuchando-borde` `#C4552D` | `--terracota-osc` |
| Pensando | `--pensando-fondo` `#DDE8EC` | `--pensando-borde` `#6F8E9B` | `--pensando-texto` `#24404B` |

### Categorías de guías

Cada categoría tiene **un fondo plano** para su tarjeta y **un acento** para íconos o etiquetas. El texto de la tarjeta es siempre `--tinta`.

| Categoría (código → se muestra) | Fondo | Acento |
|---|---|---|
| `cocina` → Cocina | `#F7E4D5` | `#8E3717` |
| `oficios` → Oficios | `#E4E8DC` | `#3F5A24` |
| `huerto` → Jardín | `#E2ECDA` | `#2F451A` |
| `hogar` → Manualidades | `#EEE5E1` | `#6B4A0E` |
| `digital` → Tecnología | `#E2EBF2` | `#2F5A82` |
| `historias` → Lecciones de vida (`tono-vida`) | `#F6ECD6` | `#8E3717` |

**Regla:** un color que no está en esta lista no va en la app. Si hace falta uno nuevo, se agrega primero a `tokens.css` y aquí.

---

## 3. Letras

| Letra | Para qué |
|---|---|
| **Atkinson Hyperlegible Next** (`--letra`) | Todo. Diseñada para personas con baja visión. Pesos 400–800, servida desde `/fuentes/` (sin Google Fonts). |
| Fraunces cursiva (`--lema`) | Solo el lema de la intro. |
| Monoespaciada del sistema (`--letra-codigo`) | Solo el código de 6 números al entrar. |
| Inter | Solo el panel del equipo (`admin.html`). No se usa en la app. |
| ~~IBM Plex Mono~~ | Retirada con el «Acabado sobrio». No usar. |

### Escala

Todo en `em` sobre `--base: 24px`, para que crezca con A+ y A++. Los tamaños fijos se escriben `max(18px, calc(Npx * var(--escala)))`.

| Clase | Tamaño | Peso | Uso |
|---|---|---|---|
| `.t0` | 2,6em (≈62 px) | 400 | Titular de la portada |
| `.t1` | 2,25em (54 px) | 400 | Título de pantalla (uno por pantalla) |
| `.t2` | 1,6em (38 px) | 400 | Título de sección |
| `.t3` | 1,1em (26 px) | 600 | Título de tarjeta |
| (texto) | 1em (24 px) | 400 | Texto normal, interlineado 1,4 |
| `.lead` | 1em, `--tinta-2` | 400 | Bajada bajo un título, máx. 38 caracteres por línea |
| `.ceja` | max(18px, .75em) | 700, `--terracota-osc` | Antetítulo («Planes», «Paso 2») |
| `.chico` | max(18px, .8em) | 400, `--tinta-2` | Notas |

**Título de pantalla:** todas las pantallas (menos la portada) usan el mismo título: `h1`, 54 px × escala en computador y 32 px × escala en celular, peso 400. Lo fija `.sb .pantalla:not(#bienvenida) h1` en `estilos.css`, así que una pantalla que achica su letra (las `.joven`: Historias, Explorar guías) no achica el título. Las ventanas (modales) usan `.t2`.

**Pesos:** 400 texto y títulos grandes · 600 botones y títulos de tarjeta · 700 énfasis. **No usar 500 ni 800.**

**Escritura:** sentence case («Quiero empezar», no «QUIERO EMPEZAR» ni «Quiero Empezar»). Trato de **usted**. Frases cortas.

---

## 4. Botones

Todos son **píldoras** (`border-radius: 999px`), con texto en peso 600 y, si llevan ícono, a la derecha cuando avanzan (→) y a la izquierda cuando vuelven (←).

| Clase | Aspecto | Cuándo |
|---|---|---|
| `.btn .btn-p` | Terracota, texto leche | **La** acción de la pantalla. Una sola por pantalla. |
| `.btn .btn-s` | Blanco con borde fino | Todo lo demás: alternativas, «Volver», «Explorar». |
| `.btn .btn-rojo` | Rojo, texto blanco | Solo cerrar sesión y borrar. Siempre con confirmación. |
| `.pildora` | Blanco, 56 px | Acciones chicas en barras (Escuchar, Volver). |
| `.chip` / `.chip.on` | Crema-2 / tinta | Filtros que se prenden y apagan. |
| `.flecha-circ` | Círculo de 56 px | Solo dentro de tarjetas, como «abrir». |
| `.enlace` | Texto terracota oscuro, subrayado | Caminos secundarios dentro de un texto («¿Ya tiene cuenta? Iniciar sesión»). |

**Tamaños:** normal 72 px · `.btn-md` 60 px · `.btn-sm` 52 px. Lo mínimo para tocar es 48 px (chips, enlaces).

**Estados:** hover → principal a `--terracota-osc`, secundario con borde más marcado · al tocar se hunde (escala .95) y rebota · deshabilitado al 45 % de opacidad **y** con una línea que diga por qué (`.motivo-desactivado`) · esperando (`aria-busy="true"`) al 60 %, no se puede tocar dos veces.

**Textos de botón:** verbo + qué. «Grabar mi guía», «Ver mis certificados». Nunca «OK», «Enviar» o «Aceptar» solos.

---

## 5. Campos para escribir

| Componente | Uso |
|---|---|
| `.voz-pill` (zona de voz) | Donde se puede hablar o escribir. Píldora de 104 px con micrófono de 80 px a la izquierda. Con `.sin-mic` queda solo para escribir. |
| `.campo` | Campo simple (perfil, configuración). Blanco, radio 24, mín. 60 px, borde fino. |
| `.buscador` | Búsqueda: píldora blanca de 72 px con el botón adentro. |
| Casilla (`.compartido`) | Casilla de 30 px con el texto al lado, todo tocable. |

Toda etiqueta va **arriba y a la vista** (no solo como placeholder). Los errores van debajo, en texto, con `--terracota-osc` y negrita, diciendo qué hacer.

---

## 6. Superficies y tarjetas

| Clase | Fondo | Radio | Uso |
|---|---|---|---|
| `.panel` | `--crema-2` | 32 | Agrupar una sección |
| `.papel` | `--papel` + `--sombra-suave` | 24 | Algo que flota (diálogos) |
| `.gcard` + `.tono-*` | Color de categoría + borde fino | 24 | Tarjeta de guía |
| `.grande` | Color + borde fino | 24 | Accesos grandes de Inicio (Aprender, Enseñar) |
| `.lp-plan` | `--crema-2` (convenio en verde, prueba blanca con borde terracota) | 32 | Planes |
| `.prueba-aviso`, `.aviso-error` | `--aviso-fondo` + borde `--aviso-borde` | 16 | Aviso suave |
| `.aviso-nuevo` | Tinta al 92 %, texto leche | píldora | Aviso arriba que se cierra |

Hover de tarjetas: el borde pasa a 2 px más oscuro (`--borde-hover`). **No suben ni hacen sombra.**

---

## 7. Radios y espacios

**Radios:** `999px` píldora · `32` paneles · `24` tarjetas y campos · `16` cajas internas · `8` detalles. Nada más.

**Espacios** (grilla de 8): `4 · 8 · 12 · 16 · 24 · 32 · 48 · 64`. Márgenes laterales 40 px (24 en celular), ancho máximo 1200 px.

**Puntos de quiebre:** celular ≤ 760 px · tablet 761–1100 px · computador ≥ 1101 px.

---

## 8. Accesibilidad (no se negocia)

- **Foco con teclado:** contorno de 4 px en `--tinta`, separado 3 px. Nunca quitarlo sin poner otro.
- **«Saltar al contenido»** como primer elemento de cada página.
- **Contraste:** 4,5:1 mínimo en todo texto; 7:1 en texto largo. Revisar con `index.html`, que lo calcula.
- **Nunca solo color:** un estado se dice también con texto o ícono (✓, «Escuchando», «Pensando…»).
- **Movimiento:** todo dentro de `@media (prefers-reduced-motion: no-preference)`.
- **A / A+ / A++:** probar cada pantalla nueva en A++ y en celular.

---

## 9. Movimiento

| Qué | Cómo |
|---|---|
| Aparecer | `.fade`: opacidad, 200 ms |
| Tocar un botón | Se hunde a .95 en 80 ms y rebota con `--rebote` (320 ms), con una onda desde el dedo |
| Recién creado | Anillo `--oro` que late 2 veces (`.recien`) |
| Escuchando | Barritas de nivel (`.voz-nivel`) |
| Pensando | Tres puntos que parpadean |

---

## Lo que ya se ordenó y lo que queda

**Hecho (diciembre 2026):** los colores que tienen nombre en el estándar se escriben como variable (229 cambios); `btn-w` y `btn-o` pasaron a `btn-s`; las variables que no existían (`--borde`, `--acento`, `--tinta-suave`) se cambiaron por las reales; el rojo `#c2410c` pasó a `--peligro` y el segundo verde de WhatsApp a `--whatsapp`; los radios quedaron en los 5 del estándar (los círculos grandes siguen con su medida); los espacios quedaron en la grilla; los pesos quedaron en 400 / 600 / 700 (solo el lema mantiene 500); se borraron 79 declaraciones que ya no se veían porque el «Acabado sobrio» las pisaba. Se comparó cada pantalla antes y después (28 pantallas, computador y celular): no cambió ningún color, fondo, sombra ni tamaño de letra.

**Queda, a propósito:**
1. **Textos bajo 18 px** («Muy pronto» 14 px, «Para empezar» 15 px, etiquetas, Mi plan y Configuración 15–17 px). Se decidió no cambiarlos. La regla de 18 px rige para lo nuevo.
2. **93 colores de un solo uso** (la intro, el certificado, la portada, ilustraciones) que no tienen nombre en el estándar. Si uno se repite, se agrega como token.
3. **IBM Plex Mono** sigue declarada en `--mono`, aunque el «Acabado sobrio» la reemplaza por Atkinson.
