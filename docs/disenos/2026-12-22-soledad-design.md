# Medir la soledad · diseño y contrato

**Por qué:** SABERES nace en parte por la soledad no deseada (README), y nada mide si ayuda. Se mide para el panel de indicadores que viene después.

## Decisiones

- **Se pregunta, no se adivina.** Nunca se deduce que alguien está solo por cómo usa la página, y ninguna IA lo evalúa.
- **Escala conocida:** UCLA de 3 preguntas (Three-Item Loneliness Scale). Tiene una versión española validada con personas de 60 a 92 años (Pedroso-Chaparro y otros, 2022, España). **No encontramos una validación en Chile:** se dice al mostrar resultados. Suma de 3 a 9; 6 o más se usa como referencia de soledad (convención por confirmar con la fuente original). No es un diagnóstico.
- **Permiso aparte y expreso.** Es un dato sensible. Apagado por defecto; `usuarios.medicion` no lo activa. Se puede retirar en Configuración, y eso borra todas las respuestas.
- **Una vez al mes como máximo**, siempre saltable. Primera invitación: cuenta con 3 días o más y al menos una guía terminada. «Ahora no» espera 30 días; a la segunda vez, o con «No, gracias», no se vuelve a invitar (queda en Configuración).
- **Nadie ve el resultado de una persona:** ni el equipo, ni otra organización, ni ella como puntaje o etiqueta. Solo cifras de grupos de 10 o más.
- **Siempre se ofrece compañía y ayuda** al terminar, a todos por igual, sin decir por qué: contar una historia, escuchar una, Fono Mayor de SENAMA **800 400 035** (gratis, lunes a viernes de 9 a 18 h) y **\*4141** (gratis, a toda hora, desde un celular) si lo está pasando muy mal. Con 6 o más, los teléfonos van primero. No se genera una alarma ni se avisa a nadie, y la pantalla no promete que alguien va a llamar.
- **No prueba causa.** El cambio entre la primera y la última respuesta no demuestra que SABERES lo produjo: no hay grupo de comparación. El dashboard debe decir «cambió», no «redujo».

## Textos

Permiso: «¿Nos deja preguntarle cómo se ha sentido de compañía? Son 3 preguntas cortas, una vez al mes. Sus respuestas no las ve nadie con su nombre: solo sirven para saber si SABERES acompaña a las personas. Puede dejarlo cuando quiera, y borramos sus respuestas.» → «Sí, acepto» · «Ahora no» · «No, gracias»

Preguntas («Casi nunca» = 1, «A veces» = 2, «A menudo» = 3):
1. ¿Con qué frecuencia siente que le falta compañía?
2. ¿Con qué frecuencia siente que lo dejan de lado?
3. ¿Con qué frecuencia siente que está lejos de los demás?

(2 y 3 adaptan «excluido» y «aislado» a palabras simples: hay que revisarlas con una persona especialista antes de comparar con estudios.)
Desde la segunda vez, además: ¿SABERES le ha ayudado a sentir más compañía? «Nada» = 1, «Un poco» = 2, «Mucho» = 3.

## Base: `base-de-datos/migraciones/20261223150000_bienestar.sql`

- `usuarios.bienestar_desde timestamptz null` (cuándo aceptó; null = no participa), `bienestar_preguntado_en timestamptz null`, `bienestar_saltos smallint default 0`, `bienestar_no_invitar boolean default false`
- `bienestar(id text pk default, usuario_id → usuarios on delete cascade, falta_compania, dejado_de_lado, lejos smallint 1..3, puntaje smallint generado (suma), acompana smallint null 1..3, creado_en)`. RLS, índice (usuario_id, creado_en).
- `limpiar_bienestar()`: más de 13 meses. Se llama en la limpieza de cada hora.

## API (en `lib/reenviar.js`)

- `GET /api/bienestar` · `conSesion` → `{ participa: bool, mostrar: null | "permiso" | "preguntas", conAcompana: bool }`. Nunca devuelve respuestas ni puntajes.
- `POST /api/bienestar-permiso` · `conSesion` · `{ respuesta: "si" | "ahora-no" | "no" }` → `{ ok: true, participa }`. `"no"` retira el permiso y borra todas sus respuestas.
- `POST /api/bienestar` · `conSesion` · `{ faltaCompania, dejadoDeLado, lejos: 1..3, acompana?: 1..3 }` → `{ ok: true, apoyoPrimero: bool }`. Sin permiso: 403 amable. Antes de 28 días desde la última: 409. `{ saltar: true }` → `{ ok: true }` y no se pregunta por 30 días.
- `GET /api/admin-bienestar` · `soloEquipo` → `{ minimo: 10, participantes, promedio, conSoledad (porcentaje con 6 o más), cambio: { personas, promedioPrimera, promedioUltima }, acompana: { personas, nada, unPoco, mucho }, porEdad: [...], porRegion: [...], porMes: [...] }`, usando la última respuesta de cada persona. Todo grupo con menos de 10 personas va en `null` («muy pocas personas»). Si en un corte queda un solo grupo oculto, se oculta también el siguiente más chico, para que no se saque por resta.
- Los registros del servidor nunca incluyen respuestas ni puntajes.

## Página

`public/compania.js` (nuevo): `window.COMPANIA = { tarjeta(g), ajuste(contenedor) }`. Tarjeta discreta en Inicio, solo si `seguimiento` no mostró otra: nunca dos preguntas a la vez. En aparato compartido no se invita ni se pregunta (alguien puede mirar la pantalla). Las preguntas **no se leen en voz alta solas**: hay un botón «Escuchar». Apagada en el recorrido.

## Reparto

D. Backend (`trackers-d`): migración, `backend/src/rutas/bienestar.js`, rutas, pruebas, docs/API.md.
E. Página (`trackers-e`): `public/compania.js`, enganches, privacidad, `mock.js`, prueba.

## Cambios tras la revisión independiente

- El resumen no es en vivo: se guarda y se renueva solo con respuestas nuevas de 10 personas o más, en total y dentro de cada grupo mostrado. Si no, comparándolo antes y después se sabría qué respondió alguien.
- `porMes` se reemplaza por `historia` (el total de cada renovación): mes a mes no se podía mostrar sin que restando se supiera de pocas personas.
