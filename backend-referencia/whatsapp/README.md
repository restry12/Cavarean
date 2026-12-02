# Cursos por WhatsApp y subida de archivos (referencia para el backend)

> ✅ Ya está integrado en el backend de producción: `backend/src/zavu.js`, `backend/src/cursos.js` y `backend/src/rutas/subir.js`, con todo lo de «Antes de producción» resuelto. Esta carpeta queda solo como referencia.

Código de la hackatón, listo para reutilizar en el backend nuevo. **No lo usa la página**: la página solo llama a las rutas de [`docs/API.md`](../../docs/API.md).

| Archivo | Qué hace |
|---|---|
| `zavu-entrada.js` | Webhook `POST /webhooks/zavu`: valida la firma, recibe el nombre del curso y luego el audio o video, y responde por WhatsApp con el link. |
| `curso.js` | Audio o video → curso: guarda el archivo, saca el audio con ffmpeg, **transcribe con OpenRouter** y llama a `estructurarGuia`. |
| `guias.js` | Guarda la guía (Supabase con `SUPABASE_SERVICE_ROLE_KEY`, o `data/guias.json` en local). |
| `probar-webhook.sh` | Simula a Zavu: manda un texto y un audio falsos al webhook y espera la guía nueva. |

Reutiliza `supabase/functions/api/guias.js` (`estructurarGuia`) e `ia.js` (OpenRouter).

## Para usarlo en el backend

1. Dependencias: `npm i express ffmpeg-static multer`.
2. Variables: `OPENROUTER_API_KEY`, `OPENROUTER_MODEL_AUDIO`, `ZAVUDEV_API_KEY`, `ZAVU_WEBHOOK_SECRET`, `URL_PUBLICA` (ver `.env.example`).
3. Montar en Express, antes de cualquier `express.json()` (la firma usa el cuerpo crudo):
   ```js
   import { montarZavu } from "./zavu-entrada.js";
   import { estructurarGuia, guardarGuia } from "./guias.js";
   montarZavu(app, { estructurarGuia, guardarGuia });
   ```
4. En Zavu → **Webhooks** → evento `message.inbound` → `https://<backend>/webhooks/zavu`, y copiar el secreto a `ZAVU_WEBHOOK_SECRET`.

## Antes de producción

- **Usar el webhook y apagar la revisión periódica** (`ZAVU_REVISAR=0`): revisar Zavu cada 1,5 s era un atajo para la demo.
- **Siempre con `ZAVU_WEBHOOK_SECRET`**: sin él, cualquiera puede publicar cursos.
- **No publicar el texto de relleno** (`TRANSCRIPCION_DEMO`): si no se pudo transcribir, pedirle a la persona que lo intente de nuevo.
- **Guardar los archivos en un almacenamiento** (S3, R2, Supabase Storage…) y no en `public/media/` del servidor.
- `pendientes` y `vistos` viven en memoria: si hay más de un servidor o se reinicia, pasarlos a la base de datos.
- El curso debe quedar en **borrador** o **en revisión** según el contrato, igual que los creados desde la web.
- La transcripción con OpenRouter (`transcribir()` en `curso.js`) **no está probada** con una llave real: confirmar que el modelo elegido acepta `input_audio`.
