# SABERES · Contrato del backend

Este documento dice **qué tiene que responder el backend** para que la página funcione sin tocar el frontend.
El frontend (`public/app.js`) ya está listo para este contrato; el modo simulado (`public/mock.js`, se abre con `/?mock=1`) lo imita y sirve como ejemplo vivo de cada respuesta.

## Cómo se conecta

```
Navegador ──► Vercel (public/ + api/[ruta].js)  ──► SABERES_API + /api/<ruta> ──► backend
              o server.js en local
```

1. El backend expone las rutas de abajo bajo **`/api/<ruta>`**.
2. Se pone la URL del backend en **`SABERES_API`** (sin `/api` al final), por ejemplo `https://api-saberes.onrender.com`:
   - **Producción (Vercel):** Vercel → proyecto → *Settings → Environment Variables* → `SABERES_API`, y luego *Redeploy*. No hay que tocar código.
   - **Local:** en `.env`, y `npm start` (`GET /salud` dice si hay backend configurado).
   - `GET /api/version` → `{ version }`: el commit que corre la página. Lo contesta el proxy, sin llamar al backend. El backend dice el suyo en `GET /salud` → `{ ok, version }`.

Los dos usan el mismo código de reenvío (`lib/reenviar.js`): en Vercel lo llama `api/[ruta].js`; en local, `server.js`.

El proxy reenvía tal cual el cuerpo, `Content-Type`, `Authorization` y `X-Forwarded-For` (IP real de la persona), y espera hasta **30 s**. El navegador espera hasta **25 s**: cualquier ruta con IA debe responder antes (con respaldo sin IA si se pasa del tiempo).
Si existe `SABERES_PROXY_KEY` (la misma llave secreta en Vercel y en el backend), el proxy manda además `X-Saberes-Proxy: <llave>`: así el backend sabe que puede confiar en la IP de `X-Forwarded-For` (quien llame directo al backend no la tiene).
Como el navegador habla solo con el proxy (mismo dominio), **no hace falta CORS** en el backend (si se agrega, restringirlo al dominio del frontend; nunca `*`).

## Reglas generales

- Todo es JSON (`Content-Type: application/json`), salvo `/api/voz`.
- **Errores:** `{ "error": "texto para leerle a la persona" }` con status 4xx. El frontend **lee ese texto en voz alta**, así que debe ser corto, amable y en "usted" (ej. *"No encontré una cuenta con ese nombre y esa palabra clave."*). Nunca mensajes técnicos.
- **5xx o sin respuesta:** el frontend muestra *"Sin conexión"* y ofrece reintentar. Nunca inventa datos.
- **Sesión:** `registro`, `entrar`, `verificar-codigo` y `estado-entrada` devuelven un `token`. Desde ahí el frontend manda `Authorization: Bearer <token>` en **todas** las llamadas. Si el token no sirve → **401**, y el frontend le pide a la persona entrar de nuevo.
- **Nunca** confiar en un `usuarioId` que venga en el cuerpo: la persona se identifica **solo por el token**.
- **Nunca** devolver `palabra_clave` (ni su hash) al navegador.

## Datos

### Usuario (lo que se devuelve al navegador)
```json
{
  "id": "u-1a2b3c", "token": "solo en registro/entrar",
  "nombre": "Rosa Pérez", "comuna": "Maipú", "edad": 72,
  "oficio": "Costurera", "sueno": "Ser profesora",
  "intereses": ["hacer videollamadas"], "saberes": ["pan amasado"],
  "telefono": "+56912345678 o vacío (la pantalla promete el WhatsApp solo si hay número)",
  "ensenados": 1,
  "leccion": true,
  "bienvenida": "solo en registro: texto que se le lee (ver abajo)"
}
```
Se guarda además (sin devolverlo nunca): `palabra_clave` **con hash** (bcrypt/scrypt/argon2). El `telefono` solo se devuelve a su dueña (en registro/entrar), nunca dentro de una guía.

`leccion`: `true` si ya compartió al menos una lección de vida (la pantalla *Mi historia* lo muestra como logrado).

### Guía
```json
{
  "id": "g-1a2b3c", "titulo": "Pan amasado", "categoria": "cocina",
  "autor": "Rosa Pérez", "autorId": "u-1a2b3c", "edad": 72, "comuna": "Maipú", "foto": null,
  "materiales": ["Harina", "Manteca"],
  "pasos": ["Ponga la harina en el mesón…", "…"],
  "ayudas": ["el mismo paso explicado más simple, uno por paso", "…"],
  "consejos": ["…"], "advertencias": ["…"],
  "claves": ["pan", "amasado", "harina"],
  "riesgo": "bajo | alto",
  "estado": "borrador | en revisión | publicada",
  "aprendieron": 34,
  "resumen_voz": "Muy bien, Rosa. Ordené su guía «Pan amasado» en 6 pasos.",
  "media": { "tipo": "audio | video", "url": "/media/… o https://…" },
  "origen": "web | whatsapp | subida"
}
```
- `categoria`: `cocina | oficios | huerto | hogar | digital | historias`.
- `ayudas` tiene el **mismo largo** que `pasos`.
- `media` (opcional): audio o video de quien enseña (cursos por WhatsApp o subidos). La página lo reproduce si `url` empieza con `/media/` o es `https://`. `origen: "whatsapp"` muestra la insignia «Creado por WhatsApp».
- Nunca devolver `telefono` ni `relato`/`transcripcion` crudos dentro de una guía.
- Ciclo de vida: `ensenar` la crea como **borrador** → la autora toca "Publicar" → `publicar` la deja **publicada** (o **en revisión** si los agentes piden que la apruebe una persona: ver [`AGENTES.md`](AGENTES.md)).
  - Las guías `en revisión` solo se le devuelven a su autora, con `aviso` (por qué espera, para leérselo) y `dudas` (preguntas del agente revisor).
  - Mientras es borrador, `estado` puede devolverse como `"en revisión"` cuando `riesgo = "alto"` (la pantalla avisa que será revisada) o `"borrador"`.
  - Borradores no publicados en 24 h se pueden borrar.

### Certificado
```json
{ "id": "c-…", "codigo": "SAB-1A2B3C4D", "guiaId": "g-…", "usuarioId": "u-… o null",
  "aprendiz": "Tomás", "cursoTitulo": "Pan amasado", "autor": "Rosa Pérez", "emitidoEn": "2026-12-02T15:00:00Z" }
```
Uno por (`guiaId`, `propietarioClave`). `propietarioClave` es `usuario:<id>` (con sesión) o `navegador:<uuid>` (vista pública, guardado en el navegador).

## Rutas

| Ruta | Sesión | IA |
|---|---|---|
| `POST /api/registro` | — | no |
| `POST /api/entrar` | — | no |
| `POST /api/pedir-codigo` | — | no (WhatsApp) |
| `POST /api/verificar-codigo` | — | no |
| `POST /api/pedir-entrada` | — | no (WhatsApp) |
| `POST /api/estado-entrada` | — | no |
| `GET /api/guias` | opcional | no |
| `POST /api/buscar` | — | no |
| `POST /api/ayuda` | — | **sí** |
| `POST /api/ensenar` | **obligatoria** | **sí** |
| `POST /api/publicar` | **obligatoria** | no |
| `POST /api/descartar` | **obligatoria** | no |
| `POST /api/completar` | opcional | no (WhatsApp) |
| `POST /api/agradecer` | — | no (WhatsApp) |
| `POST /api/certificados` | opcional | no |
| `GET /api/gracias` | **obligatoria** | no |
| `GET /api/hogar` | **obligatoria** | no |
| `GET /api/lecciones` | — | no |
| `POST /api/lecciones` | **obligatoria** | **sí** |
| `POST /api/publicar-leccion` | **obligatoria** | no |
| `POST /api/subir-curso` | **obligatoria** | **sí** |
| `GET /api/historias` | opcional | no |
| `POST /api/subir-historia` | **obligatoria** | **sí** |
| `POST /api/publicar-historia` | **obligatoria** | solo si cambia el título |
| `POST /api/borrar-historia` | **obligatoria** | no |
| `POST /api/me-gusta` | opcional | no (WhatsApp) |
| `POST /api/preguntas-autor` | opcional | no |
| `POST /api/preguntar` | **obligatoria** | **sí** |
| `GET /api/mis-preguntas` | **obligatoria** | no |
| `POST /api/responder` | **obligatoria** | **sí** |
| `POST /api/voz` | — | opcional |
| `POST /api/salir` | **obligatoria** | no |
| `POST /api/condiciones` | **obligatoria** (también sin pago) | no |
| `GET /api/cuenta` | **obligatoria** | no |
| `POST /api/perfil` | **obligatoria** | no |
| `GET /api/mis-datos` | **obligatoria** | no |
| `POST /api/cambiar-clave` | **obligatoria** | no |
| `POST /api/borrar-cuenta` | **obligatoria** | no |
| `POST /api/medir` | opcional (no la renueva) | no |
| `POST /api/medicion` | **obligatoria** | no |
| `POST /api/preguntas-guia` | **obligatoria** | no |
| `POST /api/responder-guia` | **obligatoria** | no |
| `GET /api/seguimiento` | **obligatoria** | no |
| `GET /api/bienestar` | **obligatoria** | no |
| `POST /api/bienestar` | **obligatoria** | no |
| `POST /api/bienestar-permiso` | **obligatoria** | no |
| `POST /api/error` | — | no |
| `GET /api/admin` | **llave del equipo** | no |
| `POST /api/admin-accion` | **llave del equipo** | no |
| `POST /api/admin-cuentas` | **llave del equipo** | no |
| `POST /api/admin-pago` | **llave del equipo** | no |
| `POST /api/admin-cuenta` | **llave del equipo** | no |
| `GET /api/admin-bienestar` | **llave del equipo** | no |

### Acceso solo con pago

Entra solo quien tiene un pago registrado por el equipo (`usuarios.estado_acceso = 'activo'` y `acceso_hasta` en el futuro). Con `ACCESO_LIBRE=1` (variable del backend) todo queda abierto, como antes.
- Crear la cuenta (registro, código o mensaje de WhatsApp) la deja `pendiente`: `403 { error, sinPago: true, cuentaCreada: true, estado: "pendiente" }`, **sin** token.
- Entrar sin pago vigente: `403 { error, sinPago: true, estado: "pendiente" | "vencido" | "bloqueado" }`. Con una palabra clave equivocada sigue siendo `404` (no revela que la cuenta existe).
- Toda ruta con sesión revisa el acceso en cada llamada: si venció, `403 sinPago` y la página muestra la pantalla «Su cuenta todavía no está activa».
- Sin cuenta: la portada, los títulos del catálogo (`bloqueada: true`, `numPasos`) y **una** guía de muestra completa (`muestra = true`, la elige el equipo en el panel).
- Sesiones: 30 días que se renuevan con el uso. En un aparato compartido (`compartido: true` al entrar) la sesión se cierra tras 30 minutos sin uso. `POST /api/salir` borra la sesión en la base.

### Cuenta de la persona
- `GET /api/cuenta` → Usuario (con `estadoAcceso`, `accesoHasta`, `consentimiento`, `mostrarDatos`, `medicion`, `condiciones`: la versión de las condiciones de uso que aceptó, o `null`).
- `POST /api/condiciones` `{ version }` → `{ ok, condiciones }`. La persona marcó «Leí y acepto»: se guarda la versión, la fecha y que fue en la página. Si `version` no es la vigente (`CONDICIONES_VIGENTES` en `backend/src/acceso.js`), `400` con `vigente`. Mientras la cuenta no tenga la versión vigente, la página muestra la casilla al entrar y WhatsApp no publica sus audios hasta que responda ACEPTO.
- `POST /api/perfil` `{ nombre?, comuna?, edad?, oficio?, sueno?, saberes?, mostrarDatos? }` → Usuario. El teléfono no se cambia aquí (es su forma de entrar).
- `POST /api/cambiar-clave` `{ clave }` → `{ ok }`. Mínimo 4 letras y no de las fáciles de adivinar (`backend/src/palabras.js`): `400` con `campo: "clave"`. Cierra la sesión en los demás aparatos.
- `GET /api/mis-datos` → todo lo que se guarda de la persona, en un JSON descargable (derecho de acceso y portabilidad). Sin hashes, tokens ni datos de otras personas. Máximo 10 por hora. **Si se agrega una tabla con `usuario_id`, va también en `backend/src/rutas/datos.js`** (lo exige `test/privacidad.test.js`).
- `POST /api/borrar-cuenta` `{ confirmo: true, guias: "borrar" | "anonimas" }` → `{ ok }`. Borra la cuenta, sus sesiones, pagos y certificados. Las guías con las que alguien ya aprendió quedan siempre, solo con los pasos: sin nombre, voz, video ni relato. Sus preguntas a otros autores: las contestadas quedan sin su nombre; las demás se borran. Los audios y videos se borran del almacenamiento; si falla, quedan en `media_por_borrar` y se reintenta cada hora.

### `POST /api/registro`
```json
{ "respuestas": { "nombre": "rosa pérez", "comuna": "maipú", "oficio": "Costurera", "sueno": "Ser profesora",
                  "ensenar": "pan amasado", "telefono": "+56912345678 | ninguno", "clave": "clavel" } }
```
→ Usuario + `token` + `bienvenida`. Reglas:
- Nombre, comuna, oficio, sueño, lo que enseña y palabra clave: **solo letras** (se quitan números y símbolos). Un nombre con menos de 2 letras → `400 { error, campo: "nombre" }`.
- `nombre` obligatorio (`400 { error: "Me faltó su nombre." }`). Nombre y comuna con mayúscula inicial ("de", "la", "y" en minúscula).
- `telefono`: `"ninguno"` = no dejó número → guardar vacío. Aceptar `9XXXXXXXX`, `569…`, `+569…` y normalizar a `+569XXXXXXXX`.
- `clave`: una palabra, minúsculas, sin puntuación. Guardar **solo el hash**. Si ya la usa alguien con quien se podría confundir por el nombre → `400 { error: "Esa palabra clave ya la usa otra persona con su nombre. Diga otra palabra, por favor.", campo: "clave" }`.
- Si 8 o más personas ya se podrían llamar como lo que dijo ("María" a secas, "María González"), no se podría reconocer a la persona al entrar → `400 { error: "Para reconocerle cuando entre, dígame su nombre con su apellido, por favor.", campo: "nombre" }` (o `con sus dos apellidos`, si ya dijo uno). Con tres palabras o más en el nombre ya no se pide.
- `bienvenida` (se lee en voz alta): `"Así quedó su perfil: Rosa Pérez, de Maipú. Se dedicó a costurera y soñaba con ser profesora. Puede enseñar pan amasado. ¿Está todo bien?"`
- Límite: ~60 registros por IP por hora (en un centro todos comparten el mismo WiFi).

### `POST /api/entrar`
```json
{ "nombre": "Rosa", "clave": "clavel" }
```
→ Usuario + `token`, o `404 { error: "No encontré una cuenta con ese nombre y esa palabra clave." }`. Si dijo menos de tres palabras en el nombre, el mensaje agrega `Pruebe con su nombre y sus apellidos.` (depende solo de lo que dijo: no revela si el nombre existe).
- **Muchas personas con el mismo nombre:** el nombre tal como se registró siempre sirve, sean cuantas sean. Solo el primer nombre ("Rosa" por "Rosa Pérez") sirve mientras haya hasta 8 cuentas que calcen; con más, se responde el mismo `404` y hay que decir los apellidos (no cuenta como intento fallido, porque no se probó ninguna palabra). Si lo que dijo calza con dos cuentas que tienen la misma palabra clave, no se entra a ninguna: tiene que decir el nombre tal como se registró. Un apellido escrito un poco distinto ("Gonzales") también sirve.
- La comparación es tolerante porque viene de la voz: sin tildes ni mayúsculas, vale solo el primer nombre (con el límite de arriba), y la clave puede venir dentro de una frase ("es clavel" → se quita el relleno y se prueban a lo más 4 palabras; **cada una cuenta como un intento**).
- Si su palabra es de las fáciles de adivinar, entra igual y la respuesta trae `claveDebil: true`: la página le propone cambiarla.
- **Límite de intentos:** estricto **por nombre** (~20 fallos cada 10 min; los aciertos no cuentan, para que nadie adivine la palabra clave de otra persona) y amplio **por IP** (~100 cada 10 min: en un centro todos comparten el mismo WiFi) (`429 { error: "Hubo muchos intentos. Espere unos minutos y vuelva a probar." }`).
- Además, 60 intentos por nombre al día desde una misma conexión.
- Token: aleatorio (≥ 32 bytes), guardar su hash. Dura 180 días como máximo aunque se use a diario (12 horas en un aparato compartido).

### Entrar mandando un mensaje: `POST /api/pedir-entrada` y `POST /api/estado-entrada`
La forma principal de entrar: la página abre WhatsApp con un mensaje ya escrito, la persona toca Enviar y la página entra sola. Nadie escribe un número ni un código. Si es la primera vez, se pide **solo el nombre**, como con el código.

#### `POST /api/pedir-entrada`
Sin cuerpo → `{ "id": "x7Gq…(22)", "clave": "482193", "numero": "+18053605329", "vence": "2026-12-19T15:10:00.000Z" }`
- `id`: secreto de 128 bits que guarda solo el navegador (en la base va su hash). `clave`: 6 números, distinta de las otras entradas vigentes. `numero`: el WhatsApp de SABERES (`WHATSAPP_NUMERO`). Dura 10 min.
- La página abre `https://wa.me/<numero sin +>?text=Hola SABERES, quiero entrar (código 482193)`.
- Límite: 120 por IP cada hora (`429`).
- Sin `WHATSAPP_NUMERO`, o en producción sin `ZAVUDEV_API_KEY` o sin `ZAVU_WEBHOOK_SECRET` → `503 { error, sinWhatsapp: true }`. La página pasa al código.

#### El mensaje (webhook de Zavu)
Un texto con 6 números seguidos y «entrar» o «código» (o solo los 6 números) es un intento de entrar, aunque la persona cambie el resto. Si la clave es de una entrada pendiente y vigente, queda **confirmada** con el número que la mandó, y se le responde: «✅ ¡Listo, Rosa! Ya entró a SABERES. Vuelva aquí: `URL_PUBLICA`» y «Si no fue usted, responda NO.». Clave equivocada, vencida o ya usada → «Ese código ya no sirve…», y no cambia nada. Cada número puede probar 10 claves por hora.
- **NO** (un «no» corto) en los 10 minutos después del mensaje anula esa entrada y cierra la sesión que se entregó con ella.

#### `POST /api/estado-entrada`
```json
{ "id": "x7Gq…", "nombre": "rosa del carmen (solo si se lo pidió)" }
```
La página pregunta cada 3 s, después de tocar el botón. Respuestas (status 200):
1. Todavía no llega el mensaje → `{ "estado": "pendiente" }`. No dice nada del número ni de la cuenta.
2. Llegó, y ese WhatsApp ya tiene cuenta → Usuario + `token` (igual que `verificar-codigo`).
3. Llegó, sin cuenta y sin `nombre` → `{ "necesitaNombre": true }`; con `nombre` → cuenta nueva, con las mismas reglas y respuestas que `verificar-codigo` (incluida la cuenta con palabra clave y ese número, y lo que mandó por WhatsApp sin cuenta).

La entrada sirve **una vez**: después, o si venció (10 min), o si respondió NO, o con un `id` inventado → `400 { error: "Esa entrada ya no sirve. Toque otra vez «Entrar con WhatsApp».", vencida: true }`. Límite: 600 por IP cada 10 min. Guardado: `entradas_whatsapp` (`pendiente` → `confirmada` → `usada`, o `anulada`).

### Entrar con WhatsApp: `POST /api/pedir-codigo` y `POST /api/verificar-codigo`
La segunda forma de entrar («Prefiero que me manden un código»): la persona escribe su celular, le llega un código de 6 números por WhatsApp, lo escribe y queda adentro. Si es la primera vez, se le pregunta **solo el nombre**; comuna, oficio, sueño y lo que enseña se completan después en *Mi perfil*.
`registro` y `entrar` (nombre + palabra clave) siguen iguales, como respaldo para quien no tiene WhatsApp.

#### `POST /api/pedir-codigo`
```json
{ "telefono": "9 1234 5678" }
```
→ `{ "ok": true, "telefono": "+56 9 1234 5678", "minutos": 10, "espera": 45 }`
- `telefono`: solo **celulares de Chile**. Acepta `9 1234 5678`, `912345678`, `+56 9 1234 5678`, `56912345678`, con o sin espacios, guiones o paréntesis. Otro número → `400 { error: "Ese número no me sirve. Escríbalo con el 9 adelante, por ejemplo: 9 1234 5678.", campo: "telefono" }`.
- La respuesta es **la misma haya o no cuenta** con ese número, y **nunca** trae el código. `telefono` es para leérselo («Le mandé un código al +56 9 1234 5678»); `minutos`: cuánto dura el código; `espera`: segundos antes de poder pedir otro.
- El código: 6 números al azar (`crypto.randomInt`), se guarda solo su hash, dura 10 min y sirve para 5 intentos. Pedir otro reemplaza al anterior.
- Límites (`429`):
  - Otro código antes de 45 s → `"Ya le mandé un código. Espere un momento antes de pedir otro."` (no se manda otro WhatsApp).
  - 5 códigos por número cada hora → `"Ya le mandé varios códigos. Espere un rato y vuelva a pedir uno."`
  - 60 por IP cada hora (amplio: un centro comparte el WiFi).
- Sin WhatsApp → `503 { error, sinWhatsapp: true }`. La página ofrece entrar con nombre y palabra clave.
  - En producción sin `ZAVUDEV_API_KEY` o sin `ZAVU_PLANTILLA_CODIGO`: `"Ahora no puedo mandar códigos por WhatsApp. Entre con su nombre y su palabra clave."`
  - Si Zavu no lo acepta: `"No pude mandarle el código por WhatsApp. Pruebe de nuevo en un rato, o entre con su nombre y su palabra clave."` (puede pedir otro al tiro).
  - Fuera de producción, sin llave o sin plantilla, el código **sale en la consola del backend** (`[código para entrar → +569…] 123456`) y la respuesta es la normal.

#### `POST /api/verificar-codigo`
```json
{ "telefono": "9 1234 5678", "codigo": "123456", "nombre": "rosa del carmen (solo la segunda vez, si se lo pidió)" }
```
Tres respuestas posibles (status 200):
1. **Ya tiene cuenta** con ese WhatsApp → Usuario + `token`.
2. **No tiene cuenta y no vino `nombre`** → `{ "necesitaNombre": true }`. El código **no se gasta**: la página pregunta el nombre y vuelve a llamar con el mismo `telefono`, `codigo` y `nombre` (tiene 15 min).
3. **Con `nombre`** → crea la cuenta: Usuario + `token` + `"nueva": true` + `bienvenida` (`"¡Listo, Rosa! Ya tiene su cuenta en SABERES. Cuando quiera, en Mi perfil puede contar de dónde es y qué sabe hacer."`). El nombre sigue las reglas de `registro` (solo letras, mayúscula inicial); sin letras → `400 { error: "Me faltó su nombre. Dígalo con letras, por favor.", campo: "nombre" }` y el código sigue sirviendo.
   - Si ya tenía una cuenta con palabra clave y **ese número y ese primer nombre**, entra a esa misma (sin `nueva`). Con otro nombre se crea una nueva: un número dicho al registrarse no está verificado y podría tener un dígito mal.

Errores (`400`, `campo: "codigo"`; la página vuelve a pedir el código):
- No son 6 números → `"El código tiene 6 números. Mírelo en su WhatsApp y escríbalo otra vez."` (no gasta intentos).
- Equivocado → `"Ese código no es el que le mandé. Mírelo en su WhatsApp y escríbalo otra vez."`
- Vencido, ya usado o 5 equivocados → `{ error: "Ese código ya no sirve. Pídame uno nuevo.", campo: "codigo", vencido: true }` (al 5.º equivocado: `"Ese código no es. Ya no sirve: pídame uno nuevo."`, también con `vencido: true`). La página ofrece pedir otro.
- Sin `telefono` válido → `400 { error: "Me faltó su número de WhatsApp.", campo: "telefono" }`.
- Límite: 100 por IP cada 10 min (`429`).

Lo que la persona mandó **por WhatsApp sin cuenta** (guías e historias con ese teléfono y sin autor) pasa a la cuenta al verificar el código, porque el código prueba que el número es suyo. Suma `ensenados`, la respuesta trae `"traspasadas": { "guias": 2, "historias": 1 }` y le llega un aviso por WhatsApp (si no llega, lo ve igual en Mis guías).

Guardado: `usuarios.telefono_verificado = true` en las cuentas que entraron con código. Cada número verificado abre una sola cuenta (índice único). Los códigos viven en `codigos_whatsapp` (uno por número, solo el hash).

### `GET /api/guias`
→ `Guía[]`, **más nuevas primero**. Solo **publicadas**. Con token, también los borradores y las que esperan revisión **de esa persona**. Nunca las de otros.

### `POST /api/buscar`
```json
{ "pregunta": "quiero aprender a hacer pan" }
```
→ La guía publicada que mejor calce, o `{ "error": "Todavía no tengo una guía sobre eso.", "noHay": true }` (status 200 o 404). `noHay` distingue «no existe» de una falla: solo eso cuenta como búsqueda sin resultado.
Sin IA: palabras en común con `titulo`, `categoria` y `claves`, ignorando "quiero, aprender, como, hacer, para…" (ver `buscar()` en `backend/src/rutas/guias.js`).

### `POST /api/ayuda` (IA)
Dos usos:
```json
{ "guia": { "id": "g-…" }, "paso": "Ponga la harina…", "duda": "No entendí" }
{ "guia": { "id": "g-…" }, "paso": "", "duda": "¿Puedo usar aceite en vez de manteca?" }
```
→ `{ "texto": "…" }` y, en preguntas, opcionalmente `"guiaRelacionada": { "id", "titulo", "autor" }`.
- **Usar la guía guardada en la base** (buscarla por `guia.id`), nunca la que manda el navegador.
- Con `paso`: `explicarPaso()`. Sin `paso`: `responderPregunta()` con hasta 2 guías relacionadas. Ambas en `supabase/functions/api/ia.js`.
- Si la IA falla, respaldo sin IA (la `ayuda` guardada de ese paso). Nunca dejar a la persona sin respuesta.

### `POST /api/ensenar` (IA, sesión obligatoria)
```json
{ "relato": "Ya, mijo, mire: primero se pone la harina…" }
```
→ Guía en **borrador**, con `resumen_voz`.
- Relato: máx. 6000 caracteres; menos de 4 palabras → `400 { error: "El relato es muy corto." }`.
- `ordenarGuia(relato, nombre)` de `ia.js` (ya valida: no inventa números, sin teléfonos ni links).
- Además de la IA, marcar `riesgo = "alto"` si el relato o el título calzan con la lista `DELICADO` (gas, electricidad, remedios, escaleras…) y agregar una advertencia si no tiene.
- Si la IA falla: `guiaSinIA()` (divide el relato en frases).
- Límite: ~10 por persona por hora (la IA cuesta).
- Tema prohibido → `422 { error, politica: true }`: `error` es el mensaje para la persona. No se guarda la guía; queda una alarma interna. Igual en `subir-curso` y `lecciones`.

### `POST /api/publicar` (sesión obligatoria)
```json
{ "id": "g-…" }
```
→ `{ "ok": true, "estado": "publicada" | "en revisión" }`. Solo la autora y solo si está en borrador. Suma 1 a `ensenados` de la autora.
- **Permiso (Ley 19.628):** la primera vez hay que mandar `"consentimiento": { "mostrarDatos": true | false }`. Sin él, y si la persona nunca lo dio → `409 { error, pedirConsentimiento: true }`. Se guarda en `usuarios.consentimiento_en` y `mostrar_datos` (edad y comuna junto a sus guías, solo si es `true`).

### `POST /api/descartar` (sesión obligatoria)
```json
{ "id": "g-…" }
```
→ `{ "ok": true }`. Borra la guía solo si es de esa persona y nadie ha aprendido con ella (`aprendieron = 0`). Si es suya pero ya tiene aprendices → `409 { error: "Esa guía ya ayudó a alguien a aprender, por eso no se puede borrar." }`; si no es suya o no existe → `404`. Se llama cuando la autora elige "Cambiar algo".

### `POST /api/completar`
```json
{ "guiaId": "g-…", "aprendiz": "Tomás", "propietarioClave": "navegador:…", "mensaje": "¡Me quedó rico!", "agradecer": true }
```
→ `{ "ok": true, "aprendieron": 35, "certificado": Certificado, "yaEmitido": false }`.
- Con token, el nombre del certificado sale **de la cuenta**, no de `aprendiz`.
- Si ya existía certificado para (`guiaId`, `propietarioClave`) → devolverlo con `yaEmitido: true` y **no** sumar.
- Sumar `aprendieron` como máximo **1 vez por IP y guía cada 10 min** (en una transacción: dos toques simultáneos no cuentan doble).
- Si `agradecer` y sí sumó → WhatsApp al autor (ver abajo), **sin esperar** a que se envíe para responder.

### `POST /api/agradecer`
```json
{ "guiaId": "g-…", "aprendiz": "Rosa", "mensaje": "¡Gracias por enseñarme!" }
```
→ `{ "ok": true }`. Manda el WhatsApp con el total actual (solo sale si es hito). Limitar por IP.

### `POST /api/certificados`
```json
{ "propietarioClave": "usuario:u-… | navegador:…" }
```
→ `Certificado[]`, más nuevos primero. Si la clave es `usuario:<id>`, exigir que el token sea de ese usuario.

### `GET /api/gracias` (sesión obligatoria)
Los agradecimientos que recibió la persona (se muestran en *Inicio* y en *Mis guías y gracias*).
→ `Gracia[]`, más nuevos primero:
```json
[{ "nombre": "Tomás", "edad": 19, "comuna": "La Florida", "guia": "Pan amasado",
   "mensaje": "Me quedó igual al de mi abuela.", "cuando": "2026-12-02T15:00:00Z" }]
```
- Se guarda uno cada vez que `completar` (con `agradecer: true`) o `agradecer` reciben un `mensaje` para una guía de esta persona. `edad` y `comuna` son opcionales (solo si quien aprende tiene cuenta).
- `mensaje` con el mismo filtro que el WhatsApp: máx. 200 caracteres, sin links ni teléfonos.
- `cuando` en ISO; el frontend lo muestra como "Hoy", "Ayer", "Lunes"…

### `GET /api/hogar` (sesión obligatoria)
Para *Tu hogar*: lo que la persona ha enseñado, aprendido y contado, de lo más antiguo a lo más nuevo (las 200 cosas más nuevas).
```json
{ "nombre": "Rosa Pérez", "cosas": [
  { "id": "guia:g-…", "modo": "enseñó", "titulo": "Pan amasado", "categoria": "cocina", "cuando": "2026-12-02T15:00:00.000Z",
    "con": null, "gente": 34, "nota": "Me quedó igual al de mi abuela.", "guiaId": "g-…", "historiaId": null,
    "aviso": { "nombre": "Tomás", "cuando": "2026-12-05T18:20:00.000Z" },
    "casas": [{ "nombre": "Tomás", "comuna": "Maipú", "nota": "Me quedó igual al de mi abuela.", "ensena": 2 }] }] }
```
| `modo` | `id` | `categoria` | `con` | `gente` | `nota` | `aviso` |
|---|---|---|---|---|---|---|
| `enseñó` | `guia:<id>` | la de la guía | `null` | cuántas personas aprendieron (al menos, cada cuenta con su certificado; ella misma no cuenta) | el último gracias | quién lo mandó y cuándo, o `null` |
| `aprendió` | `certificado:<id>` | la de la guía (`null` si se borró) | quien la enseñó | `null` | `null` | `null` |
| `contó` | `historia:<id>` | `historias` | `null` | cuántos me gusta | cómo empieza, con sus palabras | `null` |
- Solo lo publicado y solo lo propio. `nota` es siempre una cita de verdad o `null`: el saludo que pone SABERES cuando un gracias no pasa el filtro no cuenta.
- `guiaId` de algo aprendido es `null` si la guía se borró o ya no está publicada: el certificado queda, pero no hay guía que abrir.
- `casas` (solo en `enseñó`; en lo demás, `[]`): hasta 8 personas que aprendieron la guía **y dieron las gracias**, la más reciente primero. Quien no dio las gracias cuenta en `gente`, pero no se dice quién es. `comuna` va vacía si esa persona no comparte sus datos. `ensena`: cuántas personas aprendieron de las guías que ella publicó después.
- Qué cosas ya miró la persona lo recuerda la página en el aparato, con el `id`.
- Con `URL_PUBLICA`, los WhatsApp del gracias y de guía o historia publicada llevan el link `URL_PUBLICA/hogar`.

### Lecciones de vida
Una persona mayor cuenta un momento difícil y qué aprendió; la IA lo ordena en 4 partes y, si ella quiere, se comparte en *Por experiencia*.

**`POST /api/lecciones`** (sesión obligatoria, IA) `{ "relato": "…" }` → lección en **borrador**:
```json
{ "id": "l-…", "titulo": "Lento también se llega", "situacion": "…", "hice": "…", "aprendi": "…", "consejo": "…",
  "etiquetas": ["Estudio y trabajo"], "autor": "Rosa Muñoz", "edad": 72, "comuna": "Puente Alto" }
```
- `etiquetas[0]` debe ser una de: `Estudio y trabajo`, `Primera generación`, `Cambié de rumbo`, `Cuidé a mi familia`.
- El título, con las palabras de la persona. Mismas reglas que `ensenar`: no inventar, sin links ni teléfonos. Respaldo sin IA: ver `armarLeccion()` en `public/mock.js`.

**`POST /api/publicar-leccion`** (sesión obligatoria) `{ "id": "l-…", "consentimiento"? }` (la primera vez responde `409 { pedirConsentimiento: true }`, igual que `/api/publicar`) → `{ "ok": true, "estado": "publicada" | "en revisión" }`. Solo su autora. Si nunca se publica, el borrador se puede borrar a las 24 h.

**`GET /api/lecciones`** → lecciones publicadas, más nuevas primero:
```json
[{ "id": "l-…", "autor": "Héctor", "autorId": "u-…", "edad": 75, "comuna": "Temuco", "titulo": "Empecé de cero a los 50",
   "etiqueta": "Cambié de rumbo", "resumen": "(= situacion)", "consejo": "…", "minutos": "3 min", "nueva": true }]
```
`nueva: true` en las de los últimos 7 días. Trae también `hice` y `aprendi`. *Mi libro* usa `autorId` para poner solo las lecciones de su dueña (dos personas pueden llamarse igual).

### Historias (audios libres, como un podcast)
No son las lecciones de vida: aquí se escucha a la persona tal como lo contó. La IA solo transcribe, revisa que se pueda publicar y propone un título y una frase.

```json
{ "id": "h-…", "titulo": "La yegua que volvía sola", "resumen": "Un recuerdo del campo.", "texto": "lo que dijo, para leerla",
  "audio": "https://….mp3", "segundos": 251, "autor": "Rosa Díaz", "autorId": "u-…", "edad": 72, "comuna": "Maipú",
  "estado": "borrador | en revisión | publicada", "meGusta": 12, "leGusta": false, "nueva": true,
  "aviso": "solo a su autora: por qué espera a una persona" }
```

- **`POST /api/subir-historia`** `multipart/form-data` con `archivo` (audio; de un video se guarda solo la voz) → historia en **borrador**. Hasta **10 minutos** y, por Vercel, 4 MB. El detector lee la transcripción **completa**. Prohibida → `422 { error, politica: true }` y el audio se borra.
- **`POST /api/publicar-historia`** `{ "id", "titulo"?, "consentimiento"? }` (la primera vez, `409 { pedirConsentimiento: true }`) → `{ ok, estado }`. Si la persona cambió el título, también lo revisa el detector.
- **`POST /api/borrar-historia`** `{ "id" }` → `{ ok }`. Su autora la puede borrar siempre, también publicada. Borra el audio.
- **`GET /api/historias`** → las publicadas y, con token, las propias que esperan revisión. `leGusta` solo se sabe con cuenta; sin cuenta lo recuerda el navegador.
- **`POST /api/me-gusta`** `{ "historiaId", "propietarioClave", "gusta": true | false }` → `{ ok, meGusta, leGusta }`. Uno por persona (misma `propietarioClave` que los certificados) y se puede quitar. Nadie se da me gusta a sí mismo. Sin cuenta: máximo 5 por IP e historia cada hora. Avisa por WhatsApp a la autora en los mismos hitos que las guías (1, 10, 50, 100…), una sola vez por hito.
- Los borradores de más de 24 h se borran con su audio.

### Uso y aprendizaje (trackers)
Para el dashboard: cuánto se usa SABERES y cuánto se aprende. Diseño: [`superpowers/specs/2026-12-22-trackers-design.md`](superpowers/specs/2026-12-22-trackers-design.md). Nunca se guarda la IP, el user-agent ni lo que la persona dice o busca. Se guarda 13 meses y se borra con la cuenta.

- **`POST /api/medir`** → `{ ok: true }`. Totales **acumulados** de la visita: se guarda el mayor, así que repetir un envío o que llegue atrasado no cuenta doble.
  ```json
  { "visita": { "id": "<uuid>", "aparato": "celular | tablet | computador", "letra": 0, "voz": true, "vozLenta": false, "activoMs": 61000,
                "origen": "directo | buscador | redes | whatsapp | convenio | compartido | campana | otro", "campana": "feria-maipu" },
    "pantallas": { "inicio": 21000, "guia": 40000 },
    "guias": [{ "id": "<uuid>", "guiaId": "g-…", "activoMs": 40000, "pasosTotal": 6, "pasoMax": 3, "ayudas": 1, "terminada": false,
                "pasos": { "1": { "activoMs": 20000, "ayudas": 0 } } }],
    "historias": [{ "id": "<uuid>", "historiaId": "h-…", "escuchadoMs": 90000, "hastaPct": 55 }],
    "eventos": [{ "id": "<uuid>", "tipo": "registro_empezado | registro_terminado | ensenar_empezado | ensenar_publicado | busqueda_con_resultado | busqueda_sin_resultado | limite_gratis | microfono_fallo | sin_conexion | certificado_descargado" }] }
  ```
  - `origen`: por dónde llegó la visita; manda el primero. Un enlace con `?utm_source=whatsapp` (o `facebook`, `google`…) y `&utm_campaign=feria-maipu` queda con su origen y su campaña. Un origen o una campaña que no sirven se ignoran.
  - `400` solo si no viene `visita.id` (uuid) o el cuerpo no es JSON; `429` con más de 120 envíos por visita o 3.000 por IP cada 10 min. Un token que no sirve, o sin acceso pagado, **nunca** da 401/403: con el primero se responde igual, pero no se guarda nada (puede ser otra pestaña de una cuenta borrada). También `429` con más de 300 visitas distintas por IP; sin sesión se guardan hasta 200 pasos por envío.
  - **No renueva la sesión**, para no dejar abierta la de un aparato compartido.
  - La casa (`/hogar`) usa el mismo contador: `hogar-casa`, `hogar-cosa` (miró algo de cerca) y `hogar-barrio`. Nunca dice qué cosa. Ir a la casa y volver es la misma visita.
  - Lo que no sirve (una guía que no existe, un número raro, un id repetido o de otra visita) se ignora y el resto se guarda. Máximos: 40 pantallas (`^[a-z-]{1,40}$`), 30 guías de 60 pasos, 30 historias, 30 eventos.
  - Ningún tiempo pasa de 12 h ni del tiempo real desde el primer envío de la visita (+60 s).
  - Una visita con dueña solo la escribe su dueña (si no, `{ ok: true }` y no se guarda). Sin dueña y con sesión, pasa a su nombre con todo lo suyo. Con la medición apagada no se guarda nada.
- **Lo que mide el servidor solo** (sin ruta):
  - `mensajes_whatsapp`: por cada mensaje, el tipo, en qué terminó y cuánto demoró. Nunca lo que dice ni el número. De quien apagó la medición no se anota. 13 meses.
  - `movimientos_cuenta`: `convenio`, `pago_empezado`, `pago_anulado`, `pago_rechazado`, `tarjeta_inscrita`, `tarjeta_quitada`, `cuenta_borrada`, `pago_de_cuenta_borrada`. Al borrar la cuenta quedan sin la persona: así los ingresos siguen cuadrando.
  - `uso_ia.servicio` (`texto`, `voz`, `transcripcion`) y `uso_ia.unidades` (letras, o segundos de audio). ElevenLabs no informa su costo: `costo_usd` va en `null` y no suma al tope del día.
- **`POST /api/medicion`** `{ "activa": true | false }` → `{ ok, medicion }`. Apagarla borra también lo medido y lo respondido.
- **`POST /api/preguntas-guia`** `{ "guiaId" }` → `{ activas: true, antes, despues, comprension: [{ id, pregunta, opciones: [3 textos] }] }`: solo lo que falta por responder o saltar. Con la medición apagada, `{ activas: false }`. Hasta 2 preguntas, armadas con los pasos de la guía (sin IA). `antes` es `false` si ya terminó la guía, y una guía que es más bien una lista de consejos no tiene preguntas de orden; `[]` con menos de 4 pasos distintos. Nunca dice cuál es la correcta. Guía sin publicar: `404`.
- **`POST /api/responder-guia`** → `{ ok: true }`. Manda la primera respuesta.
  - `{ guiaId, momento: "antes" | "despues", valor: 1–5 }` · `{ guiaId, momento: "practica", valor: 0 | 1 }`
  - `{ guiaId, momento: "comprension" | "recuerdo7" | "recuerdo30", respuestas: [{ id, opcion: 0–2 }] }`, con **todas** las preguntas en la misma llamada → además `{ correctas, total, detalle: [{ id, correcta, acerto }] }`.
  - `{ guiaId, momento, saltar: true }`: «Ahora no». No se vuelve a preguntar.
  - `409`: falta el certificado de la guía (todo menos `antes`), todavía no llega el plazo, ya venció, o la guía se editó después de preguntar (no se corrige con otra versión). `400`: respuesta inválida o incompleta.
- **`GET /api/seguimiento`** → `{ pregunta: null }` o una sola `{ pregunta: { guiaId, titulo, momento: "practica" | "recuerdo7" | "recuerdo30", preguntas? } }`. Práctica a los 3 días del certificado y recuerdo a los 7 y 30; cada una se ofrece por 21 días. Máximo una respondida o saltada al día (hora de Chile); primero la que vence antes.

### Soledad (con un permiso aparte)
3 preguntas (UCLA), una vez al mes como máximo. Diseño y textos: [`superpowers/specs/2026-12-22-soledad-design.md`](superpowers/specs/2026-12-22-soledad-design.md). Es un dato sensible: sin permiso no se guarda nada, ninguna ruta devuelve las respuestas ni el puntaje de una persona, y los registros del servidor tampoco los incluyen. Es independiente de `medicion`. Se guarda 13 meses y se borra con la cuenta.

- **`GET /api/bienestar`** → `{ participa: bool, mostrar: null | "permiso" | "preguntas", conAcompana: bool }`.
  - `"permiso"`: no participa, su cuenta tiene 3 días o más y al menos un certificado, y no dijo «Ahora no» en los últimos 30 días, ni dos veces, ni «No, gracias».
  - `"preguntas"`: participa, no ha respondido en 28 días ni saltado en 30.
  - `conAcompana`: ya respondió antes, así que se agrega «¿SABERES le ha ayudado…?».
  - En un aparato compartido (`compartido: true` al entrar), `mostrar` es siempre `null`.
- **`POST /api/bienestar-permiso`** `{ "respuesta": "si" | "ahora-no" | "no" }` → `{ ok: true, participa }`. `"no"` retira el permiso y borra todas sus respuestas. `"ahora-no"` no le cambia nada a quien ya participa, y repetido dentro de los 30 días cuenta una vez. Otra cosa: `400`.
- **`POST /api/bienestar`** `{ "faltaCompania": 1–3, "dejadoDeLado": 1–3, "lejos": 1–3, "acompana"?: 1–3 }` → `{ ok: true, apoyoPrimero: bool }` (`true` con 6 o más: los teléfonos van primero). O `{ "saltar": true }` → `{ ok: true }`: no se pregunta por 30 días.
  - `403` sin permiso (también al saltar; sin `sinPago`) · `409` antes de 28 días desde la última · `400` respuesta inválida o incompleta. `acompana` en la primera respuesta se ignora.

### Preguntarle al autor
La ayuda con IA (`/api/ayuda`) contesta al tiro. Esto es otra cosa: **contesta la persona que hizo la guía**, cuando pueda, y su respuesta queda en la guía para todos.

Tabla `preguntas`. Cada pregunta está en **un solo estado**:

| `estado` | `oculta_por` | Quién la ve | Pasa a |
|---|---|---|---|
| `esperando` | — | el autor de la guía y quien preguntó | `respondida` · `oculta` |
| `respondida` | — | todos los que pueden abrir la guía | `oculta` (la oculta el equipo) |
| `oculta` | `revision` | el equipo (la pregunta o la respuesta es dudosa, o falló la IA) | `esperando` o `respondida` si la aprueban · `equipo` si la rechazan |
| `oculta` | `autor` | nadie: el autor prefirió no contestar | final |
| `oculta` | `equipo` | nadie: el equipo la rechazó | final |

La base no deja guardar combinaciones imposibles (una `respondida` sin respuesta, una `oculta` sin motivo). No se guarda quién es el autor: es siempre el de la guía (`guias.autor_id`).

```json
{ "id": "q-1a2b3c", "guiaId": "g-…", "guia": "Pan amasado", "de": "Tomás", "pregunta": "¿Sirve la harina integral?",
  "respuesta": "Sirve, pero échele un poquito más de agua.", "autor": "Rosa Pérez",
  "creadaEn": "2026-12-22T15:00:00Z", "respondidaEn": "2026-12-22T18:00:00Z" }
```
`de` es **solo el primer nombre**. Nunca sale el id, el teléfono, la edad ni la comuna de quien preguntó.

- **`POST /api/preguntas-autor`** `{ "guiaId" }` (sesión opcional, igual que `/api/ayuda`: sin cuenta solo la guía de muestra) → `{ "puedePreguntar": true, "preguntas": Pregunta[], "mia": { "pregunta", "estado", "ocultaPor", "conRespuesta" } | null }`.
  - `preguntas`: las `respondida`, más nuevas primero (máx. 50).
  - `puedePreguntar`: `false` en las guías del Equipo SABERES, en las de alguien sin cuenta para entrar (o suspendida) y en las propias.
  - `mia`: la última pregunta de esta persona en esta guía, si todavía no está publicada.
  - Al pedirla, quien preguntó ya vio las respuestas: dejan de salir en `respuestasNuevas`.
- **`POST /api/preguntar`** (sesión obligatoria, IA) `{ "guiaId", "texto" }` → `{ "ok": true, "estado": "esperando" | "oculta", "ocultaPor": null | "revision", "aviso"? }`. Hasta 300 letras.
  - Una pregunta sin contestar por persona y guía (`409`) y **5 en 24 horas** por persona (`429`).
- **`GET /api/mis-preguntas`** (sesión obligatoria) → `{ "porResponder": Pregunta[], "respuestasNuevas": Pregunta[] }`. `porResponder`: las que esperan a esta persona, la más antigua primero. `respuestasNuevas`: le contestaron y todavía no las ve.
- **`POST /api/responder`** (sesión obligatoria, IA) `{ "id", "texto" }` → `{ "ok": true, "estado", "ocultaPor", "aviso"? }`, o `{ "id", "noContesta": true }` → queda `oculta` por `autor`. Hasta 800 letras. Solo el autor de la guía: para cualquier otra persona es `404`.

**Seguridad** (`revisarEntrePersonas` en `backend/src/seguridad.js`, igual para la pregunta y la respuesta):
1. **Filtro fijo, sin IA** (`senales(texto, { entrePersonas: true })` en `agentes.js`): teléfonos (también dictados: «nueve ochenta y siete…»), links, correos («arroba»), direcciones, plata, bancos y claves → `422 { error }`, con la explicación para quien escribió. No se guarda y nunca llega a la otra persona. Si pedía plata o claves queda además una alarma para el equipo.
2. **Los dos detectores de IA.** Prohibido → `422 { error, politica: true }` y alarma. Dudoso → `oculta` por `revision` hasta que lo mire una persona del equipo.
3. **Sin IA** el filtro fijo sigue igual, y todo lo demás queda `oculta` por `revision`: nada se muestra sin revisar.

**Al borrar:** si se borra la guía, se van sus preguntas. Si quien preguntó borra su cuenta, lo ya contestado queda en la guía sin su nombre («Una persona de SABERES») y lo demás se borra. Si borra su cuenta el autor, lo contestado sigue la suerte de la guía (se borra con ella, o queda sin su nombre) y lo pendiente se borra.

**Próximo paso, sin hacer:** avisar por WhatsApp («Tomás le hizo una pregunta sobre su pan amasado»). Necesita plantillas nuevas aprobadas por Meta (ver [`WHATSAPP.md`](WHATSAPP.md)). Hoy las preguntas se ven solo en la página.

### Indicadores del equipo (dashboard de `/admin.html`)
**`POST /api/admin-indicadores`** (llave del equipo, o una que solo mira) `{ "dias": 7 | 30 | 90 | 365, "region"?, "comuna"?, "edad"?, "plan"?, "aparato"?, "tema"?, "convenio"?: "<organización>", "ejemplo"?: bool }` → las cifras del período, ya resumidas (`backend/src/indicadores.js`). Un filtro que no existe: `400`.
- **Solo cifras.** Nunca nombres, teléfonos ni ids de personas. Si un filtro deja 1 a 4 personas activas: `{ pocas: true }` y nada más. En las listas, un grupo así viene con `personas: null`; si entre los reservados suman menos de 5, se reserva también el siguiente más chico (si no, se deduce restando). Ninguna cifra de aprendizaje sale de menos de 5 personas, y una guía que abrieron menos de 5 trae `pocas: true` sin detalle. Límite conocido: quien tiene la llave puede comparar consultas con filtros distintos.
- **`null` es «sin dato», no cero.** `antes` (el período anterior) viene solo si se medía desde antes de que empezara. «Vuelven» cuenta solo cuentas creadas desde que se mide, y con 5 o más.
- **Índice de aprendizaje** (0 a 100, propuesta por validar): comprensión 40, práctica 30, recuerdo 20, avance 10. Si falta una parte, las demás se reparten su peso; con menos de la mitad del peso, `null`.
- «Terminan» es por persona y guía (al segundo intento también vale); el tiempo y las ayudas son por cada vez que se abre.
- **«Típico» es la mediana** (visitas, guías, pasos, demoras): la mitad está por encima y la mitad por debajo. Una visita larguísima no la mueve.
- **Recordar** compara a las mismas personas en las mismas guías, al terminar y a los 7 o 30 días. **Activación:** de quienes crearon su cuenta hace 7 días o más, quiénes terminaron una guía en sus primeros 7 días.
- **Ingresos:** suman también los pagos de cuentas borradas (`movimientos_cuenta`), salvo con filtros. `mensual`: lo vigente hoy, repartido por mes. `renuevan`: de a quienes se les venció lo pagado (con 3 días de margen), quiénes pagaron de nuevo.
- **¿Ven su hogar?** (`hogar`): personas que abrieron su casa y, de ellas, cuántas volvieron en otra visita, miraron algo de cerca o vieron su barrio. Si son 1 a 4, o se podría deducir restando, viene `null`.
- **Convenios** (`convenios`, `organizaciones`): por nombre de la organización. El código para entrar nunca sale.
- El costo de la IA no se anota por persona: no cambia con los filtros. La voz y la transcripción (ElevenLabs) no informan su costo: vienen en `sinPrecio`, o estimadas con `VOZ_USD_MIL_LETRAS` y `AUDIO_USD_HORA`.
- Las cuentas de la semilla no cuentan, ni las de `CUENTAS_EQUIPO` (teléfonos o ids separados por coma).
- `ejemplo: true`: personas inventadas (`backend/src/ejemplo.js`) por el mismo cálculo, sin tocar la base. La página lo rotula siempre.
- La soledad viene de `GET /api/admin-bienestar`, en grupos de 10 o más, y no se filtra.
- Queda anotado en `auditoria` quién los miró. Pruebas: `backend/test/indicadores.test.js`, `backend/test/tablero.test.js` y `npm run probar-indicadores`.


### `POST /api/subir-curso` (sesión obligatoria, IA)
Plan B de *Enseñar*: la persona sube un audio o video ya grabado.
`multipart/form-data` con `archivo` (audio/* o video/*), y opcionales `titulo`, `autor`, `comuna` (la cuenta sale del token).
→ Guía en **borrador** (igual que `ensenar`), con `media`. Después la página llama a `publicar` o `descartar`.
- **Tamaño:** por Vercel, la página solo deja subir hasta **4 MB**; lo más grande se manda por WhatsApp. Si se quiere subir más, el backend puede entregar una URL firmada de subida directa al almacenamiento.
- Transcribir con ElevenLabs Scribe (`ELEVENLABS_MODELO_AUDIO`; si falla, Gemini con `OPENROUTER_MODEL_AUDIO`), luego `estructurarGuia`. Si no se entendió nada, responder `400 { error: "No alcancé a entender la grabación. ¿La intentamos de nuevo?" }`: **no** inventar un relato.
- Referencia: `crearCurso()` en `backend-referencia/whatsapp/curso.js`.

### Guías e historias por WhatsApp (webhook de Zavu, no pasa por la página)
Zavu llama **directo al backend** (no al frontend): `POST https://<backend>/webhooks/zavu`, evento `message.inbound`.
1. La persona manda un **audio o video**. Se descarga, se transcribe, y el agente clasificador decide si es **guía** o **historia** (ver [`AGENTES.md`](AGENTES.md)).
2. Sigue el mismo camino que en la página y se guarda con `origen: "whatsapp"` y `telefono` (para el «gracias» o el «me gusta»). De una historia en video se guarda solo la voz.
3. Se le responde con el link: `URL_PUBLICA/?guia=<id>` o `URL_PUBLICA/?historia=<id>`.
4. Si el agente se equivocó, responde **CAMBIAR**.
- Lo que escriba antes del audio queda como título solo si sirve. Si el teléfono es de una cuenta, queda a su nombre.
- **Teléfono verificado:** el teléfono del registro no se verifica. Lo que llega por WhatsApp queda a nombre de una cuenta solo si esa cuenta **verificó** el teléfono (`usuarios.telefono_verificado`). Si no, queda con el nombre del perfil de WhatsApp y su teléfono (le llegan igual los avisos). Si hay una cuenta sin verificar con ese teléfono, se le pregunta por WhatsApp si es suya: al registrarse y, como mucho una vez al día, después de un audio o en vez del saludo. Si responde algo que empieza con **sí** («Sí, gracias», «Si po»), la cuenta queda verificada y todo pasa a ella.
- **Firma obligatoria** en producción: `X-Zavu-Signature` = `t=<unix>,v2=<HMAC-SHA256("t." + cuerpo crudo, ZAVU_WEBHOOK_SECRET)>`, con 5 min de tolerancia (`firmaValida()` en `zavu-entrada.js`).
- Responder **200 al tiro** y procesar en segundo plano (Zavu corta a los 30 s).
- Atender cada `messageId` **una sola vez**.
- Los temas delicados quedan `en revisión` igual que en la web.
- Referencia completa: `backend-referencia/whatsapp/zavu-entrada.js`. La versión de la hackatón revisaba Zavu cada 1,5 s en vez de usar el webhook; en producción, **usar el webhook**.

### `POST /api/voz` (opcional)
`{ "texto": "…" }` → audio (`audio/mpeg`). La página la usa **por defecto**; si responde error dos veces seguidas (o con `?voz=navegador`) usa la voz del navegador.
Implementada con OpenRouter (`POST /api/v1/audio/speech`, `sintetizarVoz()` en `ia.js`): `OPENROUTER_MODEL_VOZ` (por defecto `openai/gpt-4o-mini-tts-2025-12-15`) y `OPENROUTER_VOZ` (por defecto `coral`). Máx. 600 caracteres; si falla responde JSON y la página vuelve a la voz del navegador.

## IA: OpenRouter

- Código listo para usar: `supabase/functions/api/ia.js` (funciona en Node y Deno). Exporta `ordenarGuia`, `explicarPaso`, `responderPregunta`, `hayIA`, `tipoNombre`.
- Variables: `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` (por defecto `google/gemini-3.8-flash`), `OPENROUTER_MODEL_RESPALDO` (opcional).
- Probar los prompts: `npm run probar-ia` (lee `.env`).

## WhatsApp: Zavu

- Código listo: `supabase/functions/api/avisos.js` → `avisarGracias({ telefono, autor, titulo, aprendiz, aprendieron, nota })`. Nunca lanza errores.
- Solo avisa en **hitos**: 1, 10, 50, 100 y luego cada 100 (`AVISAR_SIEMPRE=1` avisa siempre, solo para demos).
- `telefono` = el del autor; si no tiene, `NUMERO_DEMO`.
- `nota` (mensaje del aprendiz): máx. 200 caracteres y **sin links ni teléfonos** (si los trae, se manda vacía).
- **Plantillas:** con llave `zv_live_`, WhatsApp solo entrega texto libre si la persona escribió en las últimas 24 h. Con `ZAVU_PLANTILLA_GRACIAS` y `ZAVU_PLANTILLA_ME_GUSTA` (IDs `tpl_…` aprobados) el aviso sale siempre como plantilla: `{{1}}` = primer nombre del autor, `{{2}}` = la frase del medio (sin saltos de línea). Sin ellas, va como texto libre.
  - Gracias (UTILITY, es): `¡Hola, {{1}}! {{2}} ¡Gracias por enseñar en SABERES! 💛`
  - Me gusta (UTILITY, es): `¡Hola, {{1}}! {{2}} ¡Gracias por contarla en SABERES! 💛`
- El código para entrar (`/pedir-codigo`) va siempre con una plantilla de **autenticación** (`ZAVU_PLANTILLA_CODIGO`), código `mandarCodigo()` en `backend/src/zavu.js`. Cómo crearla: [`WHATSAPP.md`](WHATSAPP.md).

## Plan Gratis (mientras `PAGO_TARJETA` no sea `1`)

Toda cuenta que no esté suspendida entra, sin fecha de término (`acceso.js`: `modoGratis`, `enGratis`). `datosDeAcceso` devuelve `estadoAcceso: "gratis"` y `gratis: { guias, historias, guiasQuedan, historiasQuedan }`. Lo que gasta IA tiene límite: **2 guías** (`prueba_guias`), **1 historia o lección de vida** (`gratis_historias`) y **10 preguntas a la IA por día** (después responde la ayuda escrita). Pasado el límite: `403 { error, limiteGratis: true }` (no cierra la sesión). Las cuentas con convenio o pago no tienen límites. **La página y WhatsApp usan la misma cuenta (la del número verificado) y los mismos contadores**: por WhatsApp se avisa lo que queda en el saludo y después de cada guía o historia, sin nada disponible no se baja el audio, y CAMBIAR devuelve lo anterior y descuenta lo nuevo. Pruebas: `backend/test/wsp-gratis.test.js`. `GET /api/planes` (sin sesión) → `{ pagoActivo, precio, gratis, prueba }`: la portada ajusta sus textos. El pago con tarjeta responde `503` hasta que `PAGO_TARJETA=1`. **Tope diario de IA:** `IA_TOPE_DIA_USD` (por defecto 3 en el plan Gratis); pasado el tope, toda llamada a la IA falla y se usan los respaldos sin IA hasta el día siguiente (hora de Chile).

## Pago con tarjeta: Webpay Oneclick (Transbank)

La persona inscribe su tarjeta **una vez** en la página de Transbank; SABERES guarda solo el `tbk_user`, el tipo y los 4 últimos números. Código: `backend/src/tarjeta.js` y `backend/src/rutas/tarjeta.js`.

- `POST /api/tarjeta-inscribir` `{ pase? }` (con sesión o con el pase de una cuenta sin pago) → `{ url, token }`. La página manda un formulario POST a `url` con `TBK_TOKEN=token` (por eso la CSP permite `form-action` a `webpay3g.transbank.cl` y `webpay3gint.transbank.cl`).
- `GET|POST /api/tarjeta-vuelta?TBK_TOKEN=…`: Transbank devuelve aquí a la persona (`URL_PUBLICA/api/tarjeta-vuelta`). Se termina la inscripción (Transbank da 60 s), se cobra el primer mes si no tenía el mes pagado, y se responde `303` a `/?pago=ok|tarjeta|cancelado|rechazado|error`. Si el primer cobro no pasa, la tarjeta no queda inscrita. El proxy (`lib/reenviar.js`) reenvía la consulta y la redirección solo para esta ruta.
- `POST /api/tarjeta-listo` `{ pase? }` → la cuenta al día (con sesión nueva si entró con el pase) o `{ activo: false, … }` con lo que necesita la pantalla «Active su cuenta».
- `POST /api/tarjeta-quitar` (con sesión): deja el cobro automático; la tarjeta se borra también en Transbank. Borrar la cuenta hace lo mismo.
- **Cobro de cada mes:** el backend revisa cada 30 minutos a quien tiene tarjeta y le vence el acceso en menos de un día, y cobra `MONTO_MENSUAL` (9.990). El mes nuevo cuenta desde el vencimiento. Si el banco rechaza, reintenta una vez al día, hasta 3 veces; Mi plan avisa «Revise su tarjeta». Cada cobro queda en `public.cobros` antes de pedirlo: si Transbank no responde, se le pregunta después cómo terminó (nunca se cobra sin dar el mes, ni se da el mes dos veces).
- **Variables:** `TBK_COMERCIO`, `TBK_COMERCIO_TIENDA`, `TBK_CLAVE`, `TBK_AMBIENTE=produccion`, `TBK_CORREO` (ver `backend/.env.example`). Sin ellas, fuera de producción se usa el ambiente de integración; en producción el pago queda apagado (`503`).
- **Probar:** `DATABASE_URL=… node --test test/tarjeta.test.js` (Transbank simulado). A mano, en integración: VISA `4051 8856 0044 6623`, CVV `123`, cualquier fecha; si pide RUT y clave: `11.111.111-1` / `123`. Mastercard `5186 0595 5959 0568` es rechazada.

## Moderación: panel del equipo (`/admin.html`)

Las guías y lecciones `en revisión` no las ve nadie hasta que alguien del equipo las aprueba. Se hace en **`/admin.html`**, con la llave `ADMIN_CLAVE` (variable de Render, mínimo 20 caracteres; sin ella el panel responde `503`).

- Llaves: `ADMIN_CLAVES=nombre:llave,nombre:llave`, una por persona, o una sola `ADMIN_CLAVE`. Lo que hace cada una queda en la tabla `auditoria` (24 meses; no se puede modificar).
- `INDICADORES_CLAVES=nombre:llave,nombre:llave`: solo miran los indicadores (`admin-indicadores` y `admin-bienestar`), con todas sus secciones. En el resto del panel reciben `403` con `soloIndicadores: true`, y la página les muestra solo eso.
- Cabecera: `Authorization: Admin <llave>`. Llave equivocada → `401`; 10 fallos en 15 min desde una IP → `429`.
- `GET /api/admin` → `{ cifras, guias, lecciones, alarmas, publicadas, preguntas, errores }`: las guías y lecciones en revisión (con `revision`, `dudas`, `media`, `relato`, `transcripcion` y `telefono`, que solo ve el equipo), las alarmas sin atender («persona en riesgo» primero), las 100 guías publicadas más recientes, las preguntas al autor y los errores abiertos (el último en pasar, primero).
- `POST /api/admin-accion` `{ accion, tipo, id }`:
  - `aprobar` (`tipo`: `guia` | `leccion`): `en revisión` → `publicada`.
  - `rechazar`: borra la guía o lección en revisión (y su audio o video). Una guía con la que ya aprendió alguien no se borra (`409`): queda oculta.
  - `ocultar`: una guía o lección publicada vuelve a `en revisión` (deja de verse en la página).
  - `atender` (sin `tipo`): marca la alarma `id` como atendida.
  - `resolver` (sin `tipo`): marca el error `id` como resuelto. Si vuelve a pasar, se abre solo (`reabierto_en`).
  - `muestra` (`tipo`: `guia`): esa guía publicada pasa a ser la única que se ve completa sin cuenta.
  - `tipo: "pregunta"` (preguntas al autor): `aprobar` y `rechazar` las que esperan revisión, `ocultar` una visible (vuelve a revisión). `GET /api/admin` las trae en `preguntas`, primero las que esperan.
  - Si ya alguien lo decidió → `404`.
  - Al aprobar una guía se le avisa por WhatsApp a quien la escribió (solo a su número verificado).
- `cifras` también trae: `cuentas_pendientes`, `cuentas_activas`, `vencen_en_7_dias`, `revision_mas_antigua` (el panel alerta pasadas 48 h) y el costo de la IA (`ia_hoy_usd`, `ia_7d_usd`, `ia_7d_fallas`, `guias_creadas_7d`; cada llamada queda en la tabla `uso_ia`).
- `POST /api/admin-cuentas` `{ buscar?, filtro: "pendientes" | "vencen" | "todas" }` → cuentas (nombre, comuna, estado, acceso hasta, último pago).
- `POST /api/admin-pago` `{ usuarioId, monto, medio, referencia?, meses: 1–24 }` → `{ ok, cuenta }`. Activa la cuenta y suma los meses desde hoy o desde que vence, lo que sea más tarde.
- `POST /api/admin-cuenta` `{ usuarioId, estado: "bloqueado" | "activo" }`: suspender (cierra sus sesiones) o reactivar.
- `GET /api/admin-bienestar` → soledad, solo en grupos de 10 o más personas, con la última respuesta de cada una:
  ```json
  { "minimo": 10, "participantes": 84, "promedio": 5.1, "conSoledad": 38,
    "cambio": { "personas": 40, "promedioPrimera": 5.6, "promedioUltima": 5.0 },
    "acompana": { "personas": 40, "nada": 10, "unPoco": 35, "mucho": 55 },
    "porEdad": [{ "grupo": "60 a 69", "personas": 41, "promedio": 5.0, "conSoledad": 34 }],
    "porRegion": [{ "grupo": "Metropolitana", "personas": null, "promedio": null, "conSoledad": null }],
    "historia": [{ "dia": "2026-12-22", "participantes": 84, "promedio": 5.1, "conSoledad": 38 }],
    "actualizado": "2026-12-22" }
  ```
  - **No es en vivo.** Se guarda lo mostrado (`bienestar_resumen`) y se renueva solo con respuestas nuevas de 10 personas o más; si algún grupo de `porEdad` o `porRegion` (o el resto oculto) cambió por 1 a 9 personas, no se renueva nada todavía: todo cambia junto o no cambia. `historia`: el total de cada renovación, para mostrar la evolución. Así, mirar antes y después de una respuesta no dice qué respondió esa persona. `actualizado`: el día de lo que se muestra (`null` si aún no hay nada).
  - `participantes`: personas con al menos una respuesta. `conSoledad` (6 o más), `nada`, `unPoco` y `mucho` son porcentajes de 0 a 100. `cambio`: solo quienes respondieron dos veces o más; dice que cambió, no que SABERES lo produjo.
  - Las listas traen siempre los mismos grupos y en el mismo orden: 5 de edad (`Menos de 60`, `60 a 69`, `70 a 79`, `80 o más`, `Sin dato`), las 16 regiones de norte a sur más `Sin dato` (según la comuna del perfil).
  - **`null` = «muy pocas personas»**, de 0 a 9: no se distingue un grupo vacío. También se oculta un grupo de 10 o más si, restándolo del total o de otra cifra visible, se sabría de 1 a 9 personas. Por eso, cuando los ocultos de una lista suman menos de 10, se oculta además el visible más chico; y `cambio` va en `null` si quienes respondieron una sola vez son 1 a 9.

## Errores: `POST /api/error`

La página avisa sola cuando algo le falla a la persona (`public/vigia.js`). No pide sesión.

```json
{ "tipo": "codigo", "nombre": "TypeError", "mensaje": "guia.pasos is not iterable", "archivo": "app.js", "linea": 2101,
  "pantalla": "guia", "version": "<commit>", "navegador": "Safari en iPhone o iPad" }
{ "tipo": "api", "ruta": "ensenar", "estado": "500 a 599 | tiempo | red", "pantalla": "…", "version": "…", "navegador": "…" }
{ "tipo": "microfono", "codigo": "not-allowed", "pantalla": "…", "version": "…", "navegador": "…" }
```
→ `{ ok: true }`. Si no se entiende → `400`; más de 2 KB → `413`; más de 60 por IP en una hora → `429`.

- **Privacidad:** nunca se guarda lo que la persona dijo o escribió, ni nombres, teléfonos, códigos, llaves o la parte «?…» de una dirección. Del texto de un error se guarda solo la parte que calza con un mensaje conocido del navegador, de Node o de Postgres (`backend/src/errores.js`). Si no calza ninguno, queda «sin texto», con el archivo y la línea.
- **Repetidos:** el mismo mensaje en el mismo lugar es una sola fila de la tabla `errores`, con `veces`, `primera_vez` y `ultima_vez`. La página avisa cada error una vez por visita y a lo más 10 en total, así que `veces` cuenta visitas con problemas, no clics.
- Los errores `500` del backend quedan en la misma tabla (`origen: "servidor"`), con la ruta en `pantalla`.

## Implementación

**`backend/`** es el backend de producción que cumple este contrato (Node + Express + Postgres). Cómo correrlo, probarlo y desplegarlo: [`backend/README.md`](../backend/README.md). El esquema está en `supabase/migrations/` y las 5 guías de ejemplo en `supabase/seed.sql`.
