# SABERES · Backend

Cumple el contrato de [`docs/API.md`](../docs/API.md): si este backend corre, la página funciona sin tocar el frontend.

- **Node 20+ y Express**, con **Postgres** (Supabase u otro) por `DATABASE_URL`.
- **IA:** OpenRouter, con el código de `backend/src/ia/ia.js` (ordenar guías y lecciones, explicar pasos, responder dudas) y ElevenLabs (hablar y transcribir audios). Qué modelo hace cada cosa: [`docs/AGENTES.md`](../docs/AGENTES.md). Si la IA falla, siempre hay respaldo sin IA.
- **WhatsApp:** Zavu, con `backend/src/ia/avisos.js` (el "gracias" en hitos) y el webhook `POST /webhooks/zavu` (guías e historias por WhatsApp).
- **Entrar con WhatsApp:** `pedir-codigo` manda un código de 6 números por WhatsApp (plantilla de autenticación de Zavu) y `verificar-codigo` lo revisa y entrega la sesión, o crea la cuenta pidiendo solo el nombre. Nombre + palabra clave (`registro`, `entrar`) quedan de respaldo.
- **Sesión:** `registro`, `entrar` y `verificar-codigo` devuelven un token aleatorio de 32 bytes; en la base se guarda solo su hash (vence a los 180 días). La palabra clave se guarda con **scrypt**. Al navegador nunca vuelve ni la clave ni su hash.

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

Las pruebas de entrar con WhatsApp (`test/codigo.test.js`) levantan su propio backend y necesitan una base **local** ya migrada (escriben en ella). Sin `PRUEBA_DATABASE_URL` se saltan:

```bash
PRUEBA_DATABASE_URL=postgres://postgres@localhost:5432/saberes_prueba npm run probar
```

Las de uso y aprendizaje (`test/medicion.test.js`) necesitan el backend corriendo con `ACCESO_LIBRE=1` **y** la misma base local, porque adelantan fechas por SQL:

```bash
BASE=http://localhost:8787 PRUEBA_DATABASE_URL=<la DATABASE_URL local del backend> node --test test/medicion.test.js
```

Las de datos personales (`test/privacidad.test.js`) corren igual que las de medición: comprueban que se cumpla lo que promete `public/privacidad.html` (copia, borrado, permiso, límites y auditoría).

Las de soledad (`test/bienestar.test.js`) corren igual, y además con la `ADMIN_CLAVE` del backend. **Borran** lo que haya en `public.bienestar`: solo aceptan una base local. Lo que ve el equipo (nunca menos de 10 personas) se prueba sin base en `test/soledad.test.js`.

## Desplegar (Render + Supabase)

1. **Supabase:** crear un proyecto. Copiar *Project Settings → Database → Connection string → Session pooler* (IPv4, puerto 5432) como `DATABASE_URL`, y *Project URL* y la llave `service_role` como `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` (para guardar audios y videos en Storage).
2. **Render:** *New → Blueprint* → este repo. Usa [`render.yaml`](../render.yaml): instala `backend/`, corre las migraciones antes de cada deploy (`npm run migrar`) y revisa `/salud`. Poner las variables que pide (ver [`.env.example`](.env.example)).
   - La semilla (guías de ejemplo) no se carga sola: una vez, `npm run migrar -- --semilla` con la `DATABASE_URL` de producción.
   - Plan *Starter* o más: el gratis se duerme (ver «Que no se duerma») y la página solo espera 25 s.
3. **Vercel (frontend):** *Settings → Environment Variables* → `SABERES_API=https://saberes-api.onrender.com` (sin `/api`) y `SABERES_PROXY_KEY` (la misma llave que en Render; generarla con `openssl rand -hex 32`) → *Redeploy*.
4. **Zavu:** *Webhooks* → evento `message.inbound` → `https://saberes-api.onrender.com/webhooks/zavu`. Copiar el secreto a `ZAVU_WEBHOOK_SECRET`. Sin secreto, en producción el webhook queda apagado (503).

Funciona en cualquier hosting de Node con ffmpeg (lo trae `ffmpeg-static`) y disco temporal. **No** en funciones serverless de Vercel: `/subir-curso` y el webhook necesitan ffmpeg y procesar en segundo plano.

## Qué hace cada archivo

| Archivo | Qué hace |
|---|---|
| `src/servidor.js` | Rutas, errores (4xx con texto amable, 5xx sin detalles), limpieza cada hora. |
| `src/sesion.js` | Token → persona. `conSesion` (obligatoria) y `sesionOpcional`. Token que no sirve → 401. |
| `src/rutas/usuarios.js` | `registro`, `entrar` (tolerante: primer nombre, sin tildes, clave dentro de una frase), `pedir-codigo` y `verificar-codigo` (entrar con WhatsApp). |
| `src/rutas/guias.js` | `guias`, `buscar`, `ayuda`, `ensenar`, `publicar`, `descartar`. |
| `src/rutas/aprendizaje.js` | `completar`, `agradecer`, `certificados`, `gracias`, `aprendi` (compatibilidad). |
| `src/movimientos.js` | Anota los cambios de las cuentas (convenio, pago a medias, tarjeta quitada, cuenta borrada) para los indicadores. |
| `src/rutas/medicion.js` | `medir` (uso: visitas, tiempo activo, guías, historias, eventos) y `medicion` (participar o no). |
| `src/rutas/preguntas.js` | `preguntas-guia`, `responder-guia`, `seguimiento`: cuánto aprendió, sin IA. |
| `src/rutas/bienestar.js` | `bienestar`, `bienestar-permiso` y `admin-bienestar`: soledad, con permiso aparte. Los errores salen sin datos de la persona. |
| `src/rutas/hogar.js` | `hogar`: lo que la persona enseñó, aprendió y contó, para *Tu hogar*. |
| `src/rutas/indicadores.js` + `src/indicadores.js` | `admin-indicadores`: las cifras del dashboard del equipo. `src/ejemplo.js`: personas inventadas para mostrarlo. |
| `src/rutas/lecciones.js` | Lecciones de vida: crear (IA), publicar, listar. |
| `src/ia/` | La IA: `ia.js` (OpenRouter y ElevenLabs), `agentes.js` (clasificar, detectar temas delicados, revisar), `guias.js` (armar la guía), `avisos.js` (WhatsApp en hitos). |
| `src/rutas/voz.js` | `voz` (opcional, con `?voz=ia`): texto → MP3 con OpenRouter, con caché en memoria. |
| `src/rutas/subir.js` + `src/cursos.js` | `subir-curso`: ffmpeg → Storage + transcripción → guía en borrador. |
| `src/zavu.js` | Webhook de WhatsApp con firma. Pendientes y mensajes vistos en la base. |
| `src/errores.js` + `src/rutas/errores.js` | `error`: limpia, agrupa y guarda lo que le falla a la gente y al servidor (tabla `errores`). |
| `src/media.js` | Supabase Storage (o carpeta local en desarrollo). |
| `scripts/migrar.js` | Aplica `base-de-datos/migraciones/*.sql` (y `base-de-datos/datos-de-ejemplo.sql` con `--semilla`) una sola vez cada una. |

## Límites

| Qué | Límite |
|---|---|
| `registro` | 5 por IP por hora |
| `entrar` | 10 por IP cada 10 min |
| `pedir-codigo` | 1 cada 45 s y 5 por hora a cada número; 60 por IP por hora |
| `verificar-codigo` | 5 intentos por código; 100 por IP cada 10 min |
| `ensenar` + `subir-curso` | 10 por persona por hora |
| `lecciones` (crear) | 10 por persona por hora |
| `ayuda` con IA | 60 por IP por hora (después responde sin IA) |
| `voz` | 400 por IP por hora (las frases repetidas salen de la caché y no cuentan) |
| `agradecer` | 10 por IP por hora, y 1 por IP y guía cada 10 min |
| `medir` | 120 por visita y 3.000 por IP cada 10 min (en memoria: no escribe en la tabla de límites) |
| `error` | 60 avisos por IP cada 10 min; 2 KB por aviso |
| `completar` | suma `aprendieron` 1 vez por IP y guía cada 10 min |

La IP es la primera de `X-Forwarded-For`, que pone el proxy del frontend. Ojo: alguien que llame **directo** al backend puede inventarla. Si se quiere cerrar eso, el siguiente paso es un secreto compartido entre el proxy (`lib/reenviar.js`) y el backend.

## Moderación (guías "en revisión")

Cómo deciden los agentes, las alarmas y las consultas para revisar: [`docs/AGENTES.md`](../docs/AGENTES.md).

Se hace en el **panel del equipo**: `https://<la página>/admin.html`, con la llave propia de cada persona (`ADMIN_CLAVES=nombre:llave,nombre:llave` en Render; generar cada una con `openssl rand -hex 24`). Lo que hace cada una queda en la tabla `auditoria`. Ahí se aprueban o rechazan las guías y lecciones en revisión (con el audio o video, la transcripción y por qué quedaron en espera), se atienden las alarmas y se puede ocultar una guía ya publicada. Rutas: `GET /api/admin` y `POST /api/admin-accion` (ver `docs/API.md`, *Moderación*).

Para que alguien de afuera vea solo los indicadores (una municipalidad, un socio), agregue su llave en `INDICADORES_CLAVES=nombre:llave`. Ve todas las secciones, también ingresos y convenios, y no puede cambiar nada. En `CUENTAS_EQUIPO` van los teléfonos del equipo, para que sus pruebas no cuenten como uso.

## Errores y versión en producción

- **Errores:** lo que le falla a la gente y al servidor se ve en el panel → *Errores* (ver `docs/API.md`, *Errores*). Nunca queda lo que la persona dijo.
- **Versión:** `GET /salud` responde `{ ok, version }` y `GET <la página>/api/version` responde `{ version }`: el commit que corre cada uno. Los ponen Render (`RENDER_GIT_COMMIT`) y Vercel (`VERCEL_GIT_COMMIT_SHA`). Si la página responde `null`: Vercel → *Settings → Environment Variables* → activar *Automatically expose System Environment Variables*.
- **Vigía:** `npm run vigia` (desde la raíz) dice si la página, el backend y las guías responden y si corren lo último de `main`. Un cambio nuevo tiene 30 minutos para publicarse. GitHub lo corre 31 minutos después de cada subida a `main` y cada pocas horas (`.github/workflows/vigia.yml`): si algo está mal, la tarea queda en rojo.

## Que no se duerma

El plan gratis de Render duerme el backend tras 15 minutos sin visitas. **Nada de este repo lo evita:**

- `mantener-despierto.yml` pide una visita cada 10 minutos, pero GitHub la hace cada 3 a 9 horas.
- La página ya llama al backend (`/api/planes` y `/api/guias`) entre 0,2 y 1,4 segundos después de abrirse, así que ya lo despierta mientras la persona lee. Pedir `/salud` antes no ganaría ni dos segundos.
- Los mensajes de WhatsApp llegan directo al backend: si duerme, el primero espera igual.

Lo que sí sirve, de mejor a peor: el plan *Starter* en Render, o un servicio de monitoreo externo que visite `/salud` cada 10 minutos. Mirar primero en Render → *Settings → Instance Type* qué plan tiene de verdad: `render.yaml` pide *Starter*, pero no sabemos si se aplicó.

## Limpieza automática (cada hora)

`limpiar_saberes()` borra: borradores de guías y lecciones de más de 24 h, sesiones vencidas, intentos viejos, códigos para entrar vencidos y el estado viejo de WhatsApp. `limpiar_medicion()` borra las visitas, lo anotado de WhatsApp, las respuestas y las preguntas saltadas de más de 13 meses, y `limpiar_bienestar()`, las respuestas sobre soledad. Además se borran los errores que no se repiten hace 90 días (y quedan a lo más 500).
