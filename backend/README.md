# SABERES · Backend

Cumple el contrato de [`docs/API.md`](../docs/API.md): si este backend corre, la página funciona sin tocar el frontend.

- **Node 20+ y Express**, con **Postgres** (Supabase u otro) por `DATABASE_URL`.
- **IA:** OpenRouter, con el código de `supabase/functions/api/ia.js` (ordenar guías y lecciones, explicar pasos, responder dudas, transcribir audio). Si la IA falla, siempre hay respaldo sin IA.
- **WhatsApp:** mensajería propia en `src/mensajeria/`, directo con Meta (`/webhooks/meta`) y Zavu de respaldo (`/webhooks/zavu`). El "gracias" en hitos sale de `supabase/functions/api/avisos.js`. Configuración en `docs/WHATSAPP.md`.
- **Sesión:** `registro` y `entrar` devuelven un token aleatorio de 32 bytes; en la base se guarda solo su hash (vence a los 180 días). La palabra clave se guarda con **scrypt**. Al navegador nunca vuelve ni la clave ni su hash.

## Probarlo en local

```bash
cd backend
npm install
cp .env.example .env              # poner DATABASE_URL (y las llaves, si se quiere probar la IA)
npm run migrar -- --semilla       # crea las tablas y carga las 5 guías de ejemplo
npm run dev                       # http://localhost:8787  (GET /salud)
```

Con el frontend: en el `.env` de la raíz, `SABERES_API=http://localhost:8787`, y `npm start` (http://localhost:3000).

**Pruebas del contrato** (con el backend corriendo; no necesitan llaves, prueban los respaldos sin IA):

```bash
BASE=http://localhost:8787 npm run probar
```

## Desplegar (Render + Supabase)

1. **Supabase:** crear un proyecto. Copiar *Project Settings → Database → Connection string → Session pooler* (IPv4, puerto 5432) como `DATABASE_URL`, y *Project URL* y la llave `service_role` como `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` (para guardar audios y videos en Storage).
2. **Render:** *New → Blueprint* → este repo. Usa [`render.yaml`](../render.yaml): instala `backend/`, corre las migraciones antes de cada deploy (`npm run migrar`) y revisa `/salud`. Poner las variables que pide (ver [`.env.example`](.env.example)).
   - La semilla (guías de ejemplo) no se carga sola: una vez, `npm run migrar -- --semilla` con la `DATABASE_URL` de producción.
   - Plan *Starter* o más: el gratis se duerme y la página solo espera 25 s.
3. **Vercel (frontend):** *Settings → Environment Variables* → `SABERES_API=https://saberes-api.onrender.com` (sin `/api`) y `SABERES_PROXY_KEY` (la misma llave que en Render; generarla con `openssl rand -hex 32`) → *Redeploy*.
4. **WhatsApp con Meta:** webhook `https://saberes-api.onrender.com/webhooks/meta`, campo `messages`. Variables `META_*` en Render; pasos completos en [`docs/WHATSAPP.md`](../docs/WHATSAPP.md). Sin `META_APP_SECRET`, en producción el webhook queda apagado (503).
   - Respaldo, **Zavu:** *Webhooks* → evento `message.inbound` → `https://saberes-api.onrender.com/webhooks/zavu`, con firma v2. Copiar el secreto a `ZAVU_WEBHOOK_SECRET`.

Funciona en cualquier hosting de Node con ffmpeg (lo trae `ffmpeg-static`) y disco temporal. **No** en funciones serverless de Vercel: `/subir-curso` y el webhook necesitan ffmpeg y procesar en segundo plano.

## Qué hace cada archivo

| Archivo | Qué hace |
|---|---|
| `src/servidor.js` | Rutas, errores (4xx con texto amable, 5xx sin detalles), limpieza cada hora. |
| `src/sesion.js` | Token → persona. `conSesion` (obligatoria) y `sesionOpcional`. Token que no sirve → 401. |
| `src/rutas/usuarios.js` | `registro`, `entrar` (tolerante: primer nombre, sin tildes, clave dentro de una frase). |
| `src/rutas/guias.js` | `guias`, `buscar`, `ayuda`, `ensenar`, `publicar`, `descartar`. |
| `src/rutas/aprendizaje.js` | `completar`, `agradecer`, `certificados`, `gracias`, `aprendi` (compatibilidad). |
| `src/rutas/lecciones.js` | Lecciones de vida: crear (IA), publicar, listar. |
| `src/rutas/voz.js` | `voz` (opcional, con `?voz=ia`): texto → MP3 con OpenRouter, con caché en memoria. |
| `src/rutas/subir.js` + `src/cursos.js` | `subir-curso`: ffmpeg → Storage + transcripción → guía en borrador. |
| `src/mensajeria/` | WhatsApp: `meta.js` y `zavu.js` traducen cada proveedor a un formato común; `conversacion.js` arma el curso; `index.js` monta los webhooks con firma. |
| `src/media.js` | Supabase Storage (o carpeta local en desarrollo). |
| `scripts/migrar.js` | Aplica `supabase/migrations/*.sql` (y `seed.sql`) una sola vez cada una. |

## Límites

| Qué | Límite |
|---|---|
| `registro` | 5 por IP por hora |
| `entrar` | 10 por IP cada 10 min |
| `ensenar` + `subir-curso` | 10 por persona por hora |
| `lecciones` (crear) | 10 por persona por hora |
| `ayuda` con IA | 60 por IP por hora (después responde sin IA) |
| `voz` | 400 por IP por hora (las frases repetidas salen de la caché y no cuentan) |
| `agradecer` | 10 por IP por hora, y 1 por IP y guía cada 10 min |
| `completar` | suma `aprendieron` 1 vez por IP y guía cada 10 min |

La IP es la primera de `X-Forwarded-For`, que pone el proxy del frontend. Ojo: alguien que llame **directo** al backend puede inventarla. Si se quiere cerrar eso, el siguiente paso es un secreto compartido entre el proxy (`lib/reenviar.js`) y el backend.

## Moderación (guías "en revisión")

Por ahora, directo en Supabase (*SQL editor*):

```sql
-- Ver las que esperan revisión
select id, titulo, autor, creado_en from guias where estado = 'en revisión' order by creado_en;
-- Aprobar
update guias set estado = 'publicada', publicada_en = now() where id = 'g-…';
-- Rechazar
delete from guias where id = 'g-…';
```

## Limpieza automática (cada hora)

`limpiar_saberes()` borra: borradores de guías y lecciones de más de 24 h, sesiones vencidas, intentos viejos y el estado viejo de WhatsApp.
