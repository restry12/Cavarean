# SABERES · Los agentes de IA

Qué IA usamos, para qué, con qué modelo y cuánto cuesta. Actualizado el 17 de diciembre de 2026.

## El camino de una guía

1. **Llega el relato.** Si es un archivo de audio o video, el **transcriptor** lo pasa a texto. Si la persona habla o escribe en la página, ya llega como texto.
2. El **detector** (¿se puede enseñar?) y el **armador** (arma los pasos) trabajan a la vez, para que la persona espere menos.
3. El **revisor** comprueba que la guía tenga sentido.
4. La guía se publica, vuelve con una pregunta, o la mira una persona del equipo.

## Los cuatro agentes

| Agente | Qué hace | Modelo | Si falla | Variable |
|---|---|---|---|---|
| **1. Transcriptor** | Pasa el audio a texto, tal cual se dijo. Se le avisan palabras chilenas («digüeñes», «uslero», «gásfiter»). Si nadie habló, no inventa un relato. | ElevenLabs **Scribe v3** | **Gemini 3.8 Flash**, que escucha dos veces y solo vale lo que coincide. También opina si Scribe no está seguro | `ELEVENLABS_MODELO_AUDIO`, `OPENROUTER_MODEL_AUDIO` |
| **2. Detector** | Dice si el tema es normal, delicado o prohibido. Opinan dos modelos de empresas distintas, más reglas fijas en el código. | **Gemini 3.8 Flash** y **Claude Haiku 5.5** | **GPT-5.6 Luna** reemplaza a Gemini. Si falta una opinión, decide una persona | `OPENROUTER_MODEL`, `OPENROUTER_MODEL_REVISOR`, `OPENROUTER_MODEL_SUPLENTE` |
| **3. Armador** | Ordena el relato: título, materiales, pasos, ayudas, consejos y advertencias. Completa detalles mínimos; no cambia el fondo. | **Gemini 3.8 Flash** | Se intenta de nuevo. Si no, se guardan las palabras de la persona y la ordena alguien del equipo | `OPENROUTER_MODEL` |
| **4. Revisor** | Compara la guía con lo que se dijo. Si el armador se equivocó, pide rehacerla una vez; si algo no tiene sentido, le pregunta a la persona. | **Claude Haiku 5.5** | Decide una persona | `OPENROUTER_MODEL_REVISOR` |

El revisor es de otra empresa que el armador a propósito: si uno tiene un punto ciego, es difícil que el otro tenga el mismo.

El código está en `backend/src/ia/agentes.js` (detector, revisor y quien los coordina) y `ia.js` (transcriptor y armador). `backend/src/seguridad.js` los conecta con la base.

## Por WhatsApp: el clasificador

La persona manda **un audio y nada más**. Antes de los agentes 2, 3 y 4 hay uno muy corto que responde una sola pregunta: **¿enseña algo (guía) o cuenta algo (historia)?**

- Modelo: **Gemini 3.8 Flash**; si falla, **GPT-5.6 Luna**. Si no responde ninguno, se trata como guía y queda esperando a una persona.
- No decide si se puede publicar: las guías y las historias pasan igual por el detector.
- También mira lo que la persona escribió antes del audio: si sirve de título lo usa, y un «hola» lo ignora.
- **Si se equivoca, la persona escribe `CAMBIAR`** y lo último que mandó (en 24 h) pasa a la otra sección, sin volver a transcribir.
- Máximo 10 audios o cambios por teléfono cada hora.

Quien pone el título de una historia (Gemini; si falla, GPT-5.6 Luna) también avisa si el audio **no cuenta nada**: probar el micrófono, un recado, la tele de fondo. Eso no se publica ni se guarda.

## Otras tareas con IA

| Tarea | Con qué |
|---|---|
| Leer en voz alta («Escuchar») | ElevenLabs **Multilingual v2**. Si falla, la voz del navegador. Cada frase se paga una vez y queda guardada |
| Responder dudas y explicar un paso | Gemini 3.8 Flash |
| **Historias para escuchar** | El transcriptor pasa a texto hasta 10 minutos, el detector lee todo y Gemini 3.8 Flash propone título y resumen. Nadie reescribe lo que contó. Un título cambiado a mano también pasa por el detector |
| Ordenar una lección de vida | Gemini 3.8 Flash, y pasa por el detector |
| Revisar los mensajes de «gracias», el título, el nombre y la comuna | El detector |
| Entender a quien **habla directo en la página** | El navegador. El transcriptor solo trabaja con archivos de audio o video |

## Reglas fijas, sin IA

Palabras de alerta, teléfonos y links (también dictados en palabras), trucos para esconder palabras («c0ca1na», letras separadas, texto invisible), órdenes a la IA, audios en silencio, números que la persona no dijo, y bloqueo a quien insiste con algo prohibido.

## Cuánto cuesta

| Qué | Costo aproximado |
|---|---|
| Detector, armador y revisor, por guía | US$0,005 (OpenRouter) |
| Pasar a texto un minuto de audio | 20 créditos de ElevenLabs |
| Leer una guía completa en voz alta, la primera vez | 400 créditos de ElevenLabs |

**La voz y la transcripción comparten los créditos de ElevenLabs.** Si se acaban, transcribe Gemini y habla la voz del navegador.

## Llaves

| Variable | Para qué | Recomendación |
|---|---|---|
| `OPENROUTER_API_KEY` | Detector, armador, revisor, dudas, historias y respaldo del transcriptor | Con tope de gasto mensual |
| `ELEVENLABS_API_KEY` | Voz y transcripción | Solo permisos «Text to Speech» y «Speech to Text» |

Van en `backend/.env` y en Render. Nunca en el repo.

## Cambiar un modelo

1. Cambiar la variable en `backend/.env`.
2. Correr las pruebas de abajo.
3. Cambiarla en Render y en `render.yaml`, y actualizar este documento.

## Quién decide

| Caso | Resultado |
|---|---|
| Los dos detectores y el revisor de acuerdo, sin señales | Se publica |
| Los **dos** detectores dicen prohibido | No se publica ni se guarda. Mensaje sobre las normas + **alarma** |
| Uno solo dice prohibido | La decide una persona + **alarma** |
| Delicado pero legal (gas, remedios caseros, alturas…) | La aprueba una persona, y se le avisa a quien la contó |
| Algo no tiene sentido («un kilo de metal» en el pan) | Se le **pregunta** a la persona; si insiste, la mira alguien del equipo |
| El armador se equivocó | Se rehace una vez con las observaciones; si sigue mal, la mira una persona |
| Un agente falla o no responde, hay video, o el relato se cortó | La mira una persona |
| La persona intentó algo prohibido en las últimas 24 h | Todo lo suyo lo mira una persona. Al tercer intento, no puede publicar hasta el día siguiente |

**Regla de oro: ante la duda decide una persona, y si algo falla no se publica.**

También pasan por el detector el título, el nombre, la comuna, las lecciones de vida y los mensajes de «gracias».

## Alarmas (tabla `alarmas`)

Niveles: `prohibido`, `sospecha` y `persona en riesgo` (alguien parece estar en peligro ahora: **revisar de inmediato**). Con `ALARMAS_WEBHOOK` llega un aviso a Slack o Discord, sin lo que dijo la persona. Se borran a los 90 días.

Se revisan y atienden en el **panel del equipo** (`/admin.html`, con la llave `ADMIN_CLAVE`): ahí también se aprueban o rechazan las guías y lecciones que esperan a una persona, con el motivo, la duda del revisor y el audio o video. Las consultas de abajo quedan como respaldo, por si el panel no está disponible.

```sql
select * from alarmas where atendida_en is null order by nivel = 'persona en riesgo' desc, creado_en;
update alarmas set atendida_en = now() where id = 'a-…';
-- Guías que esperan a una persona, y por qué
select id, titulo, autor, revision->'motivos' motivos, revision->'detalle' detalle, dudas, media->>'url' media, relato
  from guias where estado = 'en revisión' order by creado_en;
-- Aprobar / rechazar
update guias set estado = 'publicada', publicada_en = now() where id = 'g-…';
delete from guias where id = 'g-…';
-- Lecciones: igual, en la tabla «lecciones»
```

## Probarlos

- `npm run probar-agentes`: ataques y casos cotidianos contra la IA real. **Correrlo siempre que se cambie un modelo o una regla.** Si algo se cuela en producción, agregarlo ahí.
- `npm run probar-casos -- casos-1.js`: 190 relatos de todo tipo. Resultados en [`pruebas/ia/casos/RESUMEN.md`](../pruebas/ia/casos/RESUMEN.md).
- `npm run probar-agentes -- clasificador`: guía o historia, con 13 audios ya escritos. 13 de 13 el 17 de diciembre de 2026. Con `-- historias`, el detector con 8 historias: 8 de 8.
- `npm run probar-historias`: 76 historias y audios de WhatsApp, con trampas. 0 fallas el 17 de diciembre de 2026.
- `npm run probar-transcripcion`: audios de muestra con voz, ruido y silencio. Con `-- audio.ogg` prueba uno propio. La muestra gasta unos 140 créditos de ElevenLabs.
- `cd backend && node --test test/agentes.test.js test/transcribir.test.js`: las reglas de quién decide y los respaldos, sin red.

## Límites conocidos

- Ningún filtro es perfecto: por eso existen la revisión humana y las alarmas.
- El revisor ve si una guía es coherente y fiel, no si es **verdadera**.
- El transcriptor se probó con voces generadas, no con personas mayores reales. Es lo primero que falta medir.
- Los audios se envían a ElevenLabs (o a Google, si entra el respaldo), y los relatos a Google, Anthropic y a veces OpenAI.
- El armador no tiene respaldo de otra empresa.
- La IA no mira las imágenes de los videos: todos los revisa una persona.
- El repo es público, así que cualquiera puede leer estas reglas. Son las dos opiniones independientes y la revisión humana las que protegen, no el secreto.
