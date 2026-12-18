# SABERES – Qué falta

## Diciembre 2026: de demo a uso real en centros

**Estado:** el backend de la hackatón (Supabase) ya no existe. El frontend quedó listo para un backend nuevo (lo hace **Camilo**) que use **solo OpenRouter (IA) y Zavu (WhatsApp)**.

### Para conectar el backend
- [ ] Construir el backend según [`docs/API.md`](docs/API.md) (reutilizar `supabase/functions/api/ia.js` y `avisos.js`).
- [ ] Poner su URL en `SABERES_API` (`.env` o variables del hosting) y probar el recorrido: registro → enseñar → publicar → aprender → "gracias" por WhatsApp.

### Ya hecho en el frontend
- [x] Sesión con token (`Authorization: Bearer`) y aviso si la sesión vence (401).
- [x] Si el backend falla: aviso "Sin conexión" y reintentar. Ya **no** pasa en silencio al modo simulado.
- [x] Registro pregunta el WhatsApp de la persona (o "no tengo").
- [x] La guía queda en borrador hasta que la autora toca "Publicar" (`/api/publicar`); "Cambiar algo" la borra (`/api/descartar`). Antes quedaba publicada aunque dijera "Cambiar algo".
- [x] Menú de demo solo con `?demo=1`.
- [x] Voz del navegador por defecto (ya no Mistral).
- [x] `server.js`: URL del backend configurable, reenvía todas las rutas (antes faltaban `completar`, `agradecer` y `certificados`, así que los certificados no funcionaban), avisa si el puerto está ocupado y agrega cabeceras de seguridad.

### Cursos por WhatsApp (función de la hackatón)
- [x] Frontend listo: reproductor de audio/video, aviso «¡Nuevo curso!», `/?guia=<id>` y «Subir un audio o video» (hasta 4 MB).
- [ ] Backend: webhook de Zavu, transcripción con OpenRouter y `/api/subir-curso`. Código de referencia en `backend-referencia/whatsapp/` (con lo que falta para producción en su README).

### Pendiente para producción
- [ ] Dominio + hosting con HTTPS (sin HTTPS el micrófono no funciona).
- [ ] Plantillas de WhatsApp aprobadas en Zavu/Meta (`ZAVU_PLANTILLA_GRACIAS`, `ZAVU_PLANTILLA_ME_GUSTA`; el código ya las usa) y llave `zv_live_`.
- [ ] Revisión de guías "en revisión" (alguien del equipo o una página interna).
- [ ] Hoja de consentimiento de datos para cada persona.
- [ ] Probar en los celulares reales del centro (la voz no funciona bien en iPhone/Safari).
- [ ] Piloto chico: 1 centro, 5–10 personas, 2 semanas.

---

# Historial: pendientes de la hackatón (1 de octubre de 2026)

> Revisado el 1 de octubre de 2026 contra `main` (`4afffd0`). **Actualizado por P2 a las 14:20** (estado de la IA, el backend y Supabase).
> **El flujo principal está hecho:** enseñar → aprender paso a paso → "gracias" por WhatsApp, más registro por voz, vista de jóvenes y filtro de seguridad.
> Lo que falta es sobre todo **entrega y demo**.

## ✅ Ya cumple el plan

| Parte del plan | En el repo |
|---|---|
| Endpoints `registro`, `entrar`, `ensenar`, `buscar`, `ayuda`, `aprendi`, `guias` | Todos (+ `descartar`), en Supabase Edge Function |
| Respaldo Mistral → OpenRouter | `supabase/functions/api/ia.js`, con **Mistral Medium 3.5** (`mistral-medium-2604`): ganó a Small y Large en `npm run probar-ia` |
| Filtro de seguridad (gas, electricidad, remedios → "en revisión") | Sí, con lista propia además de la IA |
| Voz: `hablar`, `escuchar`, `grabarHastaQueToque`, `es-CL`, "más lento" | En `public/app.js` |
| "Gracias" por WhatsApp (Zavu) + Telegram de respaldo | `avisos.js`, solo en hitos (1, 10, 50, 100, cada 100) |
| 5 guías precargadas con los autores del plan | `supabase/seed.sql` |
| Respaldo si la IA tarda > 10 s | Pasa a `mock.js` (modo simulado) |
| Pantallas, botones de 84 px, campo para escribir si falla el micrófono | Sí (20 pantallas) |
| `.env` fuera del repo | Sí |
| IA ordena el relato y corrige el dictado en silencio, sin inventar consejos | `ia.js` (probado con "gaffiter / ca ñería" → "gásfiter / cañería") |
| IA explica **solo** con la guía guardada en la base | `/api/ayuda` ignora la guía que manda el navegador |
| Función `api` desplegada con los avisos de P3 | Supabase, versión 6 |
| README actualizado (Supabase, `npm start`, arquitectura real) | `README.md` |

---

## 🎨 P1 – Interfaz

- [x] ~~Borrar restos de MODO SENIOR+~~ → borrados `demo.json`, `semaforo.json` y `public/fotos/` (nadie los usaba).
- [x] ~~Destacar la guía nueva de Rosa~~ → las guías con 0 aprendieron salen **primero** y con la etiqueta *Nueva*, en la vista de jóvenes y en la bienvenida.
- [ ] **Guion de la demo:** en el momento 3, el jurado abre **la primera guía de la lista** (la nueva de Rosa, en 0). Si abre una precargada (ej. 58 → 59) **no sale WhatsApp** por los hitos. Antes de la demo, correr `reiniciar_demo()` para que no quede otra guía de prueba en 0 que le gane el primer lugar.
- [x] ~~Verificar el clic inicial del audio~~ → la bienvenida no habla sola; la primera voz sale siempre después de un toque, y Chrome recuerda ese toque para toda la página (probado en Chrome con la voz de Mistral). Si se recarga la página a mitad de la demo, tocar cualquier botón antes de que hable.
- [x] ~~Capturas~~ → `docs/capturas/` (bienvenida, explorar guías, guía paso a paso), ya en el README. Faltan las de la vista de mayores con sesión iniciada si se quieren en las slides.
- [x] ~~Celular de un familiar~~ → **no se suma**: para la demo el aviso siempre llega a `NUMERO_DEMO`. Queda como próximo paso.
- [ ] Día de la demo: **maneja la vista de mayores**.

## 🧠 P2 – IA y backend

- [x] ~~Volver a desplegar la función `api` con los avisos de P3~~ → hecho (versión 6, probada: hitos 1, 10, 50, 100 y cada 100).
- [x] ~~Actualizar el README~~ → ahora describe Supabase, `npm start`, la arquitectura real y qué hace la IA.
- [ ] **Cargar secretos de Zavu en Supabase** → [Edge Functions → Secrets](https://supabase.com/dashboard/project/qpaolqiurfnpdhzilxwe/functions/secrets):
  - `ZAVUDEV_API_KEY`: la llave `zv_test_` ya la tiene P2 (está en su `.env` local).
  - `NUMERO_DEMO`: el número ya lo tiene P2 (está en su `.env` local). Con llave `zv_test_` ese celular debe estar inscrito como miembro del equipo en Zavu.
  - Opcional: `TELEGRAM_TOKEN`, `TELEGRAM_CHAT_ID`.
  - No hace falta volver a desplegar: los secretos se leen solos.
- [x] ~~Seguridad: `server.js` reenviaba cualquier ruta a Supabase~~ → ahora solo reenvía las rutas de `/api` conocidas (probado con `../` y `%2e%2e`: 404).
- [x] ~~Seguridad: `/aprendi` sin límite~~ → cuenta 1 vez por persona (IP) y guía cada 10 minutos; si no suma, no manda WhatsApp (función SQL `contar_aprendizaje`, desplegada en la v10).
- [ ] **Seguridad pendiente:** `/ensenar` y `/descartar` confían en el `usuarioId` del navegador → se puede publicar o borrar a nombre de otra persona. Necesita un token de sesión que devuelvan registro y entrar, y que `app.js` lo mande. **Se deja para después de la demo:** el menú de demo (tecla D) entra como Rosa sin token, así que exigirlo hoy rompería la presentación.
- [x] ~~Voz con Mistral Voxtral~~ → en `main` y desplegada.
- [x] ~~"Escuchar esta página" leía solo el título~~ → ahora lee todo el contenido visible; verificado en Chrome: 0 textos sin voz en las 20 pantallas.
- [ ] Día de la demo: **maneja la vista de jóvenes**.
- Para repetir la demo desde cero: `select public.reiniciar_demo();` en el SQL Editor de Supabase (también borra el registro de "¡Aprendí!", así el primero vuelve a avisar).
- Ojo en los ensayos: desde un mismo computador, "¡Aprendí!" en la **misma guía** cuenta una sola vez cada 10 minutos. Usen una guía nueva o corran `reiniciar_demo()`.

## 🔌 P3 – Integraciones

- [x] ~~Dejar funcionando WhatsApp con Zavu~~ → **probado con envío real** desde `avisos.js` con la llave `zv_test_`: Zavu lo marca `delivered` en el celular de `NUMERO_DEMO`. Falta solo que esos mismos secretos estén en Supabase (tarea de P2 arriba) para que salga desde la app.
- [ ] **Plan B: Telegram** configurado (`@BotFather` → `/newbot` → escribirle al bot → `chat.id` en `getUpdates`). Ojo: el canal de Zavu ahora es solo WhatsApp, así que el plan B del plan (`ZAVU_CANAL=sms`) ya no aplica.
- [ ] **Hacer el repo público** (hoy GitHub responde 404) antes de las 16:45, sin el `.env`. *Revisado: ningún commit tiene `.env` ni llaves (Zavu, OpenRouter, Telegram, Mistral, JWT), se puede abrir.*
- [ ] **Prueba de punta a punta:** registro → enseñar → jurado aprende la guía nueva → llega el WhatsApp.
- [ ] **Grabar el video de respaldo** de la demo completa (15:30).
- [x] ~~Opcional: modo demo~~ → secreto `AVISAR_SIEMPRE=1` en Supabase: avisa en cada "¡Aprendí!", no solo en hitos. **Necesita que P2 despliegue la función `api` una vez**; después se prende y apaga solo con el secreto.
- [ ] Día de la demo: **tener el celular que recibe el "gracias"**, cargado y con el chat abierto; entregarlo al jurado antes de empezar.

---

## 📣 Entre todos (pitch y entrega)

- [ ] Checkpoint 1 enviado (12:45).
- [ ] Slides subidas antes de las 16:45: datos del problema, capturas y diagrama de arquitectura.
- [ ] Pitch ensayado 3 veces en 4:00 exactos.

## Fuera de alcance (a propósito)

"Preguntarle al autor" y "pedir clase por videollamada" (sección Conecto del plan) no están; queda como "próximo paso". El plan lo respalda: *un flujo completo funcionando perfecto vale más que todas las funciones a medias.*
