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

## El «gracias» al autor (issue #10)

El código ya está listo para las dos opciones. Solo hay que decidir una.

- **Opción A, apagado en el MVP:**
  - Se deja `ZAVU_PLANTILLA_GRACIAS` vacía y el «gracias» sale como texto libre.
  - Solo llega si el autor escribió por WhatsApp en las últimas 24 horas, por ejemplo justo después de crear su curso.
  - Si no, Zavu lo rechaza y queda anotado en la consola. No cuesta nada.
- **Opción B, con plantilla:**
  - Llega siempre y cuesta unos US$0,02 cada uno, que se pagan a Meta con tarjeta.
  - Pasos:
    1. En Zavu, entrar a Senders → el número de SABERES → Templates → Create Template.
    2. Ponerle nombre `saberes_gracias`, idioma español y categoría **Utility**.
    3. Escribir este cuerpo:
       > Hola {{1}}, {{2}} aprendió «{{3}}» gracias a usted. Ya son {{4}} personas. ¡Gracias por enseñar en SABERES!
    4. Usar estos ejemplos para Meta: María, Pedro, Pan amasado, 10.
    5. Enviarla con «Submit for Approval». Meta tarda entre 24 y 72 horas en aprobarla.
    6. Ya aprobada, copiar su id (`tpl_…`) en Render, en la variable `ZAVU_PLANTILLA_GRACIAS`.
  - Ojo: Meta puede considerar que un «gracias» es **marketing**, que cuesta unos US$0,09. Si la rechaza como utilidad, hay que decidir de nuevo.

## Número y accesos

Completar cuando se haga el issue #15.

- **Número de SABERES:** _(por completar)_. Es un chip prepago, sin WhatsApp instalado, y hay que recargarlo para que no se venza.
- **Quién tiene acceso a Zavu:** _(por completar)_
- **Quién tiene acceso a Meta (Business Manager):** _(por completar)_
- **Variables en Render:**
  - `ZAVUDEV_API_KEY`: la clave de producción, que empieza con `zv_live_`.
  - `ZAVU_WEBHOOK_SECRET`: el secreto del webhook.
  - `URL_PUBLICA`: el link que se manda por WhatsApp. Ya está en `https://saberesdetodos.cl`.
  - `ZAVU_PLANTILLA_GRACIAS`: el id de la plantilla del «gracias». Es opcional (ver arriba).
- **Webhook:**
  - Configuración: evento `message.inbound` hacia `https://saberes-api.onrender.com/webhooks/zavu`.
  - Debe quedar con la **firma v2**. Es la que trae por defecto un webhook nuevo, y el backend solo acepta esa ([formato de la firma](https://docs.zavu.dev/guides/receiving-messages/security)).

## Cómo cambiar de proveedor

Todo lo de WhatsApp vive en dos archivos:

1. **`backend/src/zavu.js`** (para recibir):
   - Verifica la firma (`firmaValida`).
   - Lee el evento: `data.from`, `data.messageType`, `data.text` y `data.messageId`.
   - Descarga el audio (`bajarArchivo`) y responde (`responder`).
   - Al cambiar de proveedor hay que adaptar esas cuatro partes. La lógica del curso (`procesar`) no cambia.
2. **`supabase/functions/api/avisos.js`** (el «gracias»): hay que cambiar `enviarZavu`.
3. Mover el número:
   - Un número registrado en WhatsApp Business sirve para un solo proveedor a la vez.
   - Para cambiarlo, hay que desconectarlo en Zavu y registrarlo en el nuevo proveedor con un código por SMS. Por eso el chip tiene que seguir vivo.
