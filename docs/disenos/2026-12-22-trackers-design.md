# Trackers de uso y aprendizaje · diseño, contrato y plan

**Por qué:** Hace falta un panel de indicadores: cuánto tiempo están las personas, cuántas guías hay, cuánto tiempo pasan en cada una y cuánto aprenden. Hoy solo se sabe quién terminó una guía. Lo que no se mide no se recupera hacia atrás: por eso van primero los trackers y después el dashboard.

## Alcance

Sí: visitas, tiempo activo por pantalla, guía y paso, ayudas, historias escuchadas, eventos del recorrido, aparato y ajustes; preguntas de aprendizaje; opción de no ser medido; privacidad; pruebas.
No (etapas siguientes): el dashboard, avisos por WhatsApp (necesitan plantilla de Meta), foto del resultado, NPS y ánimo.
Nunca: Google Analytics u otra empresa, grabar pantalla, guardar lo que la persona dice o busca, IP, user-agent completo.

## Enfoques

1. **Totales acumulados por visita (elegido).** El navegador suma y manda el total; la base guarda el mayor. Repetir un envío no cuenta doble.
2. Un registro por cada toque: más detalle, pero muchos datos personales y consultas pesadas.
3. Servicio externo (PostHog, GA): rápido, pero manda datos de personas mayores a otra empresa.

## Decisiones

- **Tiempo activo:** la página está visible Y (hubo toque, tecla, scroll o puntero en los últimos 60 s, O suena la voz o un audio, O está escuchando el micrófono). Una pestaña olvidada no cuenta.
- **La medición nunca molesta:** si falla, no se ve ni se oye nada, no usa `pedirApi` (que muestra avisos y cierra sesiones) y no retrasa ninguna pantalla.
- **No renueva la sesión.** En un aparato compartido la sesión se cierra tras 30 min sin uso; `/api/medir` reconoce a la persona sin tocar `ultimo_uso` ni `vence_en`.
- **Cambio de persona = visita nueva** (entrar con otra cuenta o salir). Entrar desde una visita anónima la adopta. Tras 30 min sin actividad, visita nueva.
- **Preguntas de comprensión sin IA:** se arman desde los pasos de la guía («¿Qué viene después de…?»). No cuestan, no inventan y no hay que revisarlas. Las corrige el servidor.
- **Pocas preguntas y siempre se pueden saltar** («Ahora no»). Solo con sesión. Trato de usted, se leen en voz alta, botones grandes, según `diseno/estandar/README.md`.
- **Se puede no participar:** Configuración → «Ayudar a mejorar SABERES con mi uso» (encendido por defecto). Apagado: no se mide ni se pregunta.
- **Se guarda 13 meses** y se borra con la cuenta.

## Base: `base-de-datos/migraciones/20261223120000_medicion.sql`

Toda tabla con RLS activado, como las demás.

- `usuarios.medicion boolean not null default true`
- `visitas(id uuid pk, usuario_id text null → usuarios on delete cascade, inicio timestamptz default now(), ultimo timestamptz, activo_ms int, aparato text check celular|tablet|computador, letra smallint 0..2, voz boolean, voz_lenta boolean)`
- `visita_pantallas(visita_id → visitas cascade, pantalla text, activo_ms int, pk(visita_id, pantalla))`
- `guia_sesiones(id uuid pk, visita_id → visitas cascade, usuario_id null → usuarios cascade, guia_id text → guias cascade, inicio, ultimo, activo_ms int, pasos_total smallint, paso_max smallint, ayudas smallint, terminada_en timestamptz null)`
- `guia_pasos(sesion_id → guia_sesiones cascade, paso smallint, activo_ms int, ayudas smallint, pk(sesion_id, paso))`
- `historia_sesiones(id uuid pk, visita_id cascade, usuario_id null cascade, historia_id → historias cascade, inicio, ultimo, escuchado_ms int, hasta_pct smallint 0..100)`
- `eventos_uso(id uuid pk, visita_id cascade, usuario_id null cascade, tipo text check, creado_en)`; tipos: `registro_empezado, registro_terminado, ensenar_empezado, ensenar_publicado, busqueda_sin_resultado`
- `respuestas_aprendizaje(id text pk default, usuario_id → usuarios cascade, guia_id → guias cascade, momento text check antes|despues|comprension|practica|recuerdo7|recuerdo30, valor smallint 0..100, creado_en, unique(usuario_id, guia_id, momento))`. `antes/despues`: 1 a 5. `comprension/recuerdo*`: 0 a 100. `practica`: 0 o 1. Manda la primera respuesta (`on conflict do nothing`).
- `seguimiento_saltado(usuario_id, guia_id, momento, creado_en, pk(...))`: lo que respondió «Ahora no»; no se insiste.
- `limpiar_medicion()`: borra visitas de más de 13 meses. **Función propia:** `limpiar_saberes()` la redefinen otros PR abiertos.
- Índices para consultar por fecha, usuario y guía.

## API (todas en `lib/reenviar.js`)

### `POST /api/medir` · sesión opcional que no renueva · siempre `{ ok: true }` salvo cuerpo inválido (400) o límite (429)
```json
{ "visita": { "id": "<uuid>", "aparato": "celular", "letra": 0, "voz": true, "vozLenta": false, "activoMs": 61000 },
  "pantallas": { "inicio": 21000, "guia": 40000 },
  "guias": [{ "id": "<uuid>", "guiaId": "g-…", "activoMs": 40000, "pasosTotal": 6, "pasoMax": 3, "ayudas": 1, "terminada": false, "pasos": { "1": { "activoMs": 20000, "ayudas": 0 } } }],
  "historias": [{ "id": "<uuid>", "historiaId": "h-…", "escuchadoMs": 90000, "hastaPct": 55 }],
  "eventos": [{ "id": "<uuid>", "tipo": "ensenar_empezado" }] }
```
- Todo es **total acumulado**: se guarda con `greatest(...)`. Los pasos se numeran desde 1.
- Tope: 12 h por visita, y nunca más que el tiempo real desde el inicio de la visita (+60 s). Listas: 40 pantallas, 30 guías, 30 historias, 30 eventos, 60 pasos. Pantallas: `^[a-z-]{1,40}$`. Guías e historias que no existen se ignoran.
- Una visita con dueño no la puede escribir otra persona ni alguien sin sesión: se ignora con `{ ok: true }`. Sin dueño y con sesión: se adopta, junto con sus filas hijas.
- Persona con `medicion = false`: no guarda nada.
- Un token que no sirve cuenta como sin sesión (nunca 401).
- Límite amplio por visita e IP (un centro comparte WiFi).

### `POST /api/preguntas-guia` `{ guiaId }` · `conSesion`
→ `{ activas: true, antes: bool, despues: bool, comprension: [{ id, pregunta, opciones: [texto, texto, texto] }] }`. `antes/despues/comprension` solo si faltan por responder. Comprensión: hasta 2 preguntas; `[]` si la guía tiene menos de 4 pasos distintos. Opciones en orden estable por guía y pregunta; nunca se manda cuál es la correcta. Con `medicion = false`: `{ activas: false }`.

### `POST /api/responder-guia` · `conSesion`
`{ guiaId, momento: "antes"|"despues", valor: 1..5 }` · `{ guiaId, momento: "practica", valor: 0|1 }` · `{ guiaId, momento: "comprension"|"recuerdo7"|"recuerdo30", respuestas: [{ id, opcion: 0..2 }] }`
→ `{ ok: true }`; en comprensión y recuerdo también `{ correctas, total, detalle: [{ id, correcta: <índice>, acerto: bool }] }`. `despues`, `comprension`, `practica` y `recuerdo*` exigen que la persona tenga el certificado de esa guía, y `practica/recuerdo*` que haya pasado su plazo.
`{ guiaId, momento, saltar: true }` → `{ ok: true }` y no se vuelve a preguntar.

### `GET /api/seguimiento` · `conSesion`
→ `{ pregunta: null }` o **una sola** `{ pregunta: { guiaId, titulo, momento: "practica"|"recuerdo7"|"recuerdo30", preguntas?: [...] } }`. Plazos desde el certificado: práctica 3 días, recuerdo 7 y 30. Máximo una respondida o saltada por persona al día. Vence a los 21 días de su plazo.

### `POST /api/medicion` `{ activa: bool }` · `conSesion` → `{ ok: true, medicion: bool }`
Apagarla borra además lo medido y respondido por esa persona. `GET /api/cuenta` devuelve también `medicion`.

## Página

- `public/medicion.js` (nuevo, antes de `app.js`): `window.MEDICION = { pantalla(id), guia(guia), paso(n, total), ayuda(), terminada(), historia(h, audio), evento(tipo), identidad(usuario), activa(bool) }`. Envía cada 30 s **solo si algo cambió** y al ocultar la página, con `fetch(..., { keepalive: true })` y el token. Apagada en modo simulado (`?demo`, `?recorrido`).
- `public/preguntas.js` (nuevo): `window.PREGUNTAS = { antes(g, guia), despues(g, guia), seguimiento(g) }`. Cada función espera a la persona y nunca lanza por un error de red: sigue el flujo normal.
- Enganches mínimos en `app.js` e `historias.js`.
- `privacidad.html`: qué se mide, para qué, cuánto se guarda y cómo apagarlo, en palabras simples.

## Plan y reparto

| Parte | Rama | Archivos |
|---|---|---|
| A. Backend | `trackers-a` | migración, `backend/src/rutas/medicion.js`, `backend/src/rutas/preguntas.js`, `servidor.js`, `usuarios.js` (solo `medicion` en cuenta), `lib/reenviar.js`, pruebas, CI, `docs/API.md`, `backend/README.md` |
| B. Medición en la página | `trackers-b` | `public/medicion.js`, enganches, `privacidad.html`, opción en Configuración, `sw.js`, `index.html`, su prueba |
| C. Preguntas de aprendizaje | `trackers-c` | `public/preguntas.js`, estilos, enganches en guía, logro e inicio, `mock.js`, `index.html`, su prueba |

Después: juntar en `trackers-uso`, prueba completa en Chrome contra el backend real, revisión independiente y arreglos. Nada se sube ni se despliega sin que el equipo lo pida.

## Cambios tras la revisión independiente

- `/api/medir` con un token que ya no sirve no guarda nada (antes: «sin sesión»): otra pestaña abierta reponía lo de una cuenta borrada.
- Tope de visitas nuevas por conexión, y de pasos por envío sin sesión.
- Comprensión, recuerdo a los 7 y a los 30 días preguntan por pasos distintos cuando la guía alcanza.
- **Para el dashboard:** comparar `antes` y `despues` solo en quien respondió ambas en la misma guía (los promedios sueltos exageran: «antes» incluye a quienes no terminan), y mostrar junto a comprensión y recuerdo que al azar se acierta un 33%.
