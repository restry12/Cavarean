# WhatsApp en SABERES: proveedor y costos

Decisión tomada para el MVP, para no volver a discutirla. Issue #11. Revisado el 17 de diciembre de 2026.

## Decisión

Usamos **Zavu, plan gratis**, con un **número prepago chileno solo para SABERES** (issue #15).

- Para el MVP sale prácticamente gratis y el código ya está hecho (`backend/src/zavu.js` y `supabase/functions/api/avisos.js`).
- **Plan B si Zavu falla o se encarece:** Meta directo (Cloud API). No hay intermediario, pero hay que reescribir `zavu.js` y `avisos.js`.
- **Descartados:**
  - Twilio: US$0,005 por mensaje, incluso por los recibidos.
  - 360dialog: unos €49 al mes.
  - Las APIs no oficiales (Baileys, Evolution API, WAHA): pueden bloquear el número.
- Kapso queda como otra alternativa, gratis hasta 2.000 mensajes al mes.

## Cuánto cobra cada uno

**Zavu (plan gratis)**
- 2.000 mensajes al mes, enviados y recibidos.
- Después, US$4 por cada 1.000 mensajes.
- Lo que cobra Meta lo traspasa sin recargo.

**Meta** (cobra por mensaje entregado desde el 1 de julio de 2025)
- **Mensajes que nos mandan:** gratis.
- **Respuestas de texto libre** dentro de las 24 horas desde el último mensaje de la persona:
  - Cada número trae **1.000 gratis al mes**. No se acumulan de un mes a otro.
  - Desde la respuesta 1.001 se cobran, porque desde el 1 de octubre de 2026 Meta volvió a cobrar los mensajes de servicio.
  - Si no hay tarjeta en Meta, los mensajes por encima de las 1.000 gratis no se entregan.
- **Plantillas** (el «gracias» al autor fuera de las 24 horas, issue #10):
  - Se cobran desde la primera, incluso dentro de las 24 horas, desde el 1 de octubre de 2026.
  - Se pagan directo a Meta.
- **Tarifa de Chile:** varios proveedores reportan **US$0,02** por mensaje de servicio o de utilidad, y unos US$0,089 por los de marketing.
  - ⚠️ **Falta confirmarla en el tarifario oficial.** Meta publica las tarifas en un CSV enlazado desde [su página de precios](https://developers.facebook.com/docs/whatsapp/pricing), pero no lo pudimos abrir.
  - Meta solo cambia precios el primer día de cada trimestre.

## Costo estimado por mes

Un curso creado por WhatsApp usa unos **6 mensajes**:
- La persona manda **2**: el nombre del curso y el audio o video.
- SABERES responde **3**: «Ahora mándeme un audio», «Recibido» y «Listo, aquí está el link».
- Se suma más o menos **1** extra por saludos o reintentos.

| Cursos al mes | Mensajes en Zavu | Pago a Zavu | Respuestas cobradas por Meta | Pago a Meta (US$0,02) | **Total aprox.** |
|---|---|---|---|---|---|
| 100   | 600    | US$0   | 0 de 300 (dentro de las 1.000 gratis) | US$0   | **US$0** |
| 500   | 3.000  | US$4   | 500 de 1.500   | US$10  | **US$14** |
| 2.000 | 12.000 | US$40  | 5.000 de 6.000 | US$100 | **US$140** |

Notas:
- Con Meta directo se pagaría solo la columna de Meta, sin Zavu.
- El «gracias» al autor suma unos US$0,02 por aviso, si se activa (issue #10). Se manda solo en los hitos 1, 10, 50, 100 y después cada 100, así que son pocos mensajes.
- Si se pasa de unos 330 cursos al mes, se acaban los 2.000 mensajes gratis de Zavu y empieza a cobrarse.
- Si se pasa de unos 330 cursos al mes, también se acaban las 1.000 respuestas gratis de Meta.
- Por eso, para ese volumen **hay que tener tarjeta en Meta** o las respuestas dejan de llegar.

## El «gracias» y el «me gusta» al autor (issue #10)

Van con **plantilla de Meta**, así llegan siempre (unos US$0,02 cada uno, que se pagan a Meta). Sin las variables, salen como texto libre y solo llegan si la persona escribió en las últimas 24 horas.

Las dos plantillas ya se mandaron a Meta el 17 de diciembre de 2026 (categoría **Utility**, español), en el sender del número de SABERES:

| Plantilla | Id en Zavu | Variable en Render | Cuerpo |
|---|---|---|---|
| `saberes_gracias` | `ks7a66gw4kcpmf52k71sv8a8qx8magam` | `ZAVU_PLANTILLA_GRACIAS` | ¡Hola, {{1}}! {{2}} ¡Gracias por enseñar en SABERES! 💛 |
| `saberes_me_gusta` | `ks7bcw4z3xgc7w6zh9k01tak958mbkac` | `ZAVU_PLANTILLA_ME_GUSTA` | ¡Hola, {{1}}! {{2}} ¡Gracias por contarla en SABERES! 💛 |

- `{{1}}` es el primer nombre del autor y `{{2}}` la frase del medio, la misma del texto libre (`partesGracias` y `partesMeGusta` en `avisos.js`). Así se mantienen el «primera persona», los hitos y la nota del aprendiz.
- Estado: `GET https://api.zavu.dev/v1/templates/<id>` (`pending` → `approved`). Si Meta la rechaza o la pasa a marketing, hay que decidir de nuevo.
- Mientras Meta no las apruebe (o si las rechaza), el aviso sale como texto libre: el backend pregunta el estado a Zavu (lo recuerda 10 minutos) y, si el envío con plantilla falla, reintenta como texto.
- Contenido aprobado no se puede editar: para cambiar el texto se crea otra plantilla y se cambia el id en Render.


## Preguntas al autor: falta el aviso (próximo paso)

Hoy «Preguntarle al autor» **no manda nada por WhatsApp**: la persona ve las preguntas en Mi inicio y en Mis guías y gracias. Para avisar hacen falta dos plantillas nuevas (Utility, español) aprobadas por Meta. Propuesta:

- Al autor: `¡Hola, {{1}}! {{2}} Puede contestarle con su voz en SABERES, cuando quiera.` ({{2}}: «Tomás le hizo una pregunta sobre su guía «Pan amasado».»)
- A quien preguntó: `¡Hola, {{1}}! {{2}} La puede leer en SABERES.` ({{2}}: «Rosa contestó su pregunta sobre «Pan amasado».»)

Sin el texto de la pregunta ni de la respuesta, solo a números verificados, y como mucho un aviso al día por persona.

## Entrar mandando un mensaje (la forma principal)

La página abre WhatsApp con «Hola SABERES, quiero entrar (código 482193)» ya escrito. La persona toca Enviar, el webhook ve el código, anota desde qué número llegó y le responde con texto libre («¡Listo! Ya entró… Si no fue usted, responda NO»); la página, que pregunta cada 3 s, entra sola (`/pedir-entrada` y `/estado-entrada`, ver [`API.md`](API.md)). Funciona con el Zavu de hoy: usa el mismo webhook `message.inbound` y la respuesta va dentro de las 24 h que abre su mensaje, así que no necesita plantilla. Solo falta poner `WHATSAPP_NUMERO` en Render (el número de SABERES, por ejemplo `+18053605329`); sin esa variable la página ofrece directo el código.

## Código para entrar con WhatsApp

La persona escribe su celular en la página, le llega un código de 6 números por WhatsApp y con eso entra o crea su cuenta (`/pedir-codigo` y `/verificar-codigo`, ver [`API.md`](API.md)). El backend genera y revisa el código. Zavu solo lo entrega, con una plantilla de **autenticación** aprobada por Meta.

- Siempre va con plantilla: la persona todavía no nos ha escrito, así que el texto libre no le llegaría.
- **Costo:** Meta cobra cada código entregado como mensaje de autenticación, y cada uno cuenta en los 2.000 mensajes gratis de Zavu. ⚠️ Falta confirmar la tarifa de Chile para autenticación en el tarifario oficial. Para que no se dispare, el backend manda como máximo 1 código cada 45 s y 5 por hora a cada número, y 60 por hora a cada IP.
- **Sin plantilla, para demos:** con `ZAVU_CODIGO_TEXTO_LIBRE=1` (y `ZAVU_PLANTILLA_CODIGO` vacía) el código va como texto libre. Solo llega si la persona le escribió a SABERES en las últimas 24 h: antes de la demo, mandar «Hola» al número desde ese celular. Apagarlo cuando la plantilla esté aprobada.
- **Sin plantilla:** en producción, `/pedir-codigo` responde `503` con `sinWhatsapp: true` y la página ofrece entrar con nombre y palabra clave. En desarrollo el código sale en la consola del backend.

Pasos:
1. En Zavu, entrar a Senders → el número de SABERES → Templates → Create Template.
2. Nombre `saberes_codigo`, idioma **español** (`es`) y categoría **Authentication**.
3. Botón: **Copy Code** (tipo `otp`, `COPY_CODE`), con el texto «Copiar código».
4. Marcar **Add security recommendation** y poner **10** minutos de vencimiento (`codeExpirationMinutes: 10`, igual que el backend).
5. El cuerpo no se escribe: en autenticación lo pone Meta y siempre trata de «tú». En español queda más o menos así:
   > *123456* es tu código de verificación. Por tu seguridad, no lo compartas.
   > Este código caduca en 10 minutos.
   > [Copiar código]
   - En Zavu el cuerpo se carga como `{{1}} es tu código de verificación.`, y `{{1}}` es el código.
6. Enviarla con «Submit for Approval». Según Zavu, Meta aprueba las de autenticación en 1 a 4 horas.
7. Ya aprobada, copiar su id (`tpl_…`) en Render, en la variable `ZAVU_PLANTILLA_CODIGO`. Desde ese momento la página deja entrar con WhatsApp.

Lo que recibe Zavu (`POST https://api.zavu.dev/v1/messages`, `mandarCodigo()` en `backend/src/zavu.js`):
```json
{ "to": "+56912345678", "messageType": "template",
  "content": { "templateId": "tpl_…", "templateVariables": { "1": "123456" } } }
```

## Saber cómo está (`CUIDADO=1`, apagado por defecto)
Una persona mayor acepta que SABERES le escriba cada mañana y que un familiar se entere. Código en `backend/src/cuidado.js`; cómo se lee cada respuesta, en `backend/src/cuidado-reglas.js`. No usa IA para decidir: la IA solo transcribe los audios.

1. El familiar, con cuenta activa, escribe `CUIDAR` y recibe un link de `wa.me` para reenviar. Vence en 7 días.
2. La persona mayor toca el link y manda el mensaje. SABERES dice que es un programa, qué pregunta y a quién se lo cuenta. Parte solo si responde SÍ.
3. Desde el día siguiente, a las 10 de Chile, le pregunta cómo amaneció, si comió, si se tomó los remedios y si habló con alguien. Contesta escribiendo o con un audio.
4. El familiar recibe lo que ella **dijo**, con sus palabras. Con `SEMANA` ve los últimos siete días.

- **Lo que ella controla:** «no le cuente» deja ese día solo en «me contestó»; si el resumen ya salió, se le dice. `PARAR` termina y borra todo. Si tiene cuenta, sus audios no se publican solos: tiene que escribir `PUBLICAR` antes.
- **Si no contesta:** un recordatorio a las 2 horas (solo si su ventana de 24 horas sigue abierta) y, 2 horas después, aviso al familiar.
- **Al terminar:** por 24 horas, un audio suyo no se publica sin que escriba `PUBLICAR`, porque puede ser la respuesta de esa mañana. Si alguien borra su cuenta, se le avisa a la otra persona, siempre que su ventana esté abierta.
- **Si dice algo urgente:** se le indica el 131 o *4141 y se avisa al familiar en el momento. Si su ventana de 24 horas está cerrada, el aviso sale solo con la plantilla `ZAVU_PLANTILLA_CUIDADO_AVISO`; sin ella espera, y a la persona mayor se le dice que no se pudo avisar. Se detecta con una lista de frases: puede fallar y no reemplaza un servicio de emergencia.
- **Remedios:** solo se pregunta. Nunca se le dice que tome o deje de tomar algo.
- **Qué se guarda:** sí, no o no dijo, por 30 días. Sus palabras se borran al mandar el resumen, y el audio, al transcribirlo. Si el familiar no ha escrito en 24 horas, el resumen queda guardado hasta que escriba.
- **Ventana de 24 horas:** WhatsApp permite texto libre solo hasta 24 h después del último mensaje de cada persona. El saludo de la mañana cae casi siempre en ese borde, así que para usarlo de verdad hace falta una plantilla aprobada por Meta: `ZAVU_PLANTILLA_CUIDADO`, con el nombre en `{{1}}`. Sin ella, se avisa al familiar que no se pudo escribir.

Antes de prenderlo falta: las dos plantillas aprobadas, que alguien que conozca la ley de datos revise el permiso, y probarlo con personas de verdad.

## Número y accesos

Completar cuando se haga el issue #15.

- **Número de SABERES:** +1 805-360-5329, comprado en Zavu (antes lo usaba otro proyecto, «Compás»). El nombre visible en WhatsApp todavía dice «Compás»: se cambia en WhatsApp Manager de Meta.
- **Quién tiene acceso a Zavu:** _(por completar)_
- **Quién tiene acceso a Meta (Business Manager):** _(por completar)_
- **Variables en Render:**
  - `ZAVUDEV_API_KEY`: la clave de producción, que empieza con `zv_live_`.
  - `ZAVU_WEBHOOK_SECRET`: el secreto del webhook.
  - `URL_PUBLICA`: el link que se manda por WhatsApp. Ya está en `https://saberesdetodos.cl`.
  - `ZAVU_PLANTILLA_GRACIAS` y `ZAVU_PLANTILLA_ME_GUSTA`: los ids de las plantillas (ver arriba). Opcionales.
  - `ZAVU_PLANTILLA_CODIGO`: el id de la plantilla del código para entrar. Sin ella no se puede entrar con el código (ver arriba).
  - `WHATSAPP_NUMERO`: el número de SABERES para «Entrar con WhatsApp» mandando un mensaje (ver arriba). Sin él, la página ofrece el código.
- **Webhook:**
  - Configuración: evento `message.inbound` hacia `https://saberes-api.onrender.com/webhooks/zavu`.
  - Debe quedar con la **firma v2**. Es la que trae por defecto un webhook nuevo, y el backend solo acepta esa ([formato de la firma](https://docs.zavu.dev/guides/receiving-messages/security)).

## Cómo cambiar de proveedor

Todo lo de WhatsApp vive en dos archivos:

1. **`backend/src/zavu.js`** (para recibir, y el código para entrar con `mandarCodigo`):
   - Verifica la firma (`firmaValida`).
   - Lee el evento: `data.from`, `data.messageType`, `data.text` y `data.messageId`.
   - Descarga el audio (`bajarArchivo`) y responde (`responder`).
   - Al cambiar de proveedor hay que adaptar esas cuatro partes. La lógica del curso (`procesar`) no cambia.
2. **`supabase/functions/api/avisos.js`** (el «gracias»): hay que cambiar `enviarZavu`.
3. Mover el número:
   - Un número registrado en WhatsApp Business sirve para un solo proveedor a la vez.
   - Para cambiarlo, hay que desconectarlo en Zavu y registrarlo en el nuevo proveedor con un código por SMS. Por eso el chip tiene que seguir vivo.
