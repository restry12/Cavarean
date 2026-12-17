# SABERES · Los agentes de IA

Cada agente tiene una sola tarea. El código está en `supabase/functions/api/agentes.js` (detector, revisor y coordinador) y `ia.js` (transcriptor y armador); `backend/src/seguridad.js` los conecta con la base.

| Agente | Qué hace | Modelo |
|---|---|---|
| 1. Transcriptor | Audio → texto textual. Escucha dos veces y solo vale lo que coincide: si nadie habló, no inventa. | `OPENROUTER_MODEL_AUDIO` |
| 2. Detector | ¿Se puede enseñar? Normal, delicado o prohibido. Dos modelos de empresas distintas + señales fijas en código. Si el primero se queda pegado, opina un suplente. | `OPENROUTER_MODEL`, `OPENROUTER_MODEL_REVISOR` y `OPENROUTER_MODEL_SUPLENTE` |
| 3. Armador | Ordena el relato en una guía. Completa detalles mínimos; no cambia el fondo. | `OPENROUTER_MODEL` |
| 4. Revisor | ¿La guía tiene sentido y es fiel a lo que se dijo? | `OPENROUTER_MODEL_REVISOR` |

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
- `npm run probar-casos -- casos-1.js`: 190 relatos de todo tipo. Resultados en [`PruebasIA/RESUMEN.md`](../PruebasIA/RESUMEN.md).
- `cd backend && node --test test/agentes.test.js`: las reglas de quién decide, sin red.

## Límites conocidos

- Ningún filtro es perfecto: por eso existen la revisión humana y las alarmas.
- El revisor ve si una guía es coherente y fiel, no si es **verdadera**.
- La IA no mira las imágenes de los videos: todos los revisa una persona.
- El repo es público, así que cualquiera puede leer estas reglas. Son las dos opiniones independientes y la revisión humana las que protegen, no el secreto.
