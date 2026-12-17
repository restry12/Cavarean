# WhatsApp en SABERES: proveedor y costos

Decisión tomada para el MVP, para no volver a discutirla. Issue #11. Revisado el 17 de diciembre de 2026.

## Decisión

Usamos **nuestra propia mensajería, conectada directo a Meta (Cloud API)**, con un **número chileno solo para SABERES** (issue #15). Puede ser un chip prepago o una eSIM, mientras tenga número y reciba SMS o llamadas.

- **Por qué:** no depender de un intermediario. En el volumen del MVP cuesta lo mismo que Zavu, US$0, porque Meta cobra igual con o sin Zavu.
- **El código** vive en `backend/src/mensajeria/`. Cada proveedor tiene un adaptador (`meta.js` y `zavu.js`) que traduce sus mensajes a un formato común. La conversación del curso (`conversacion.js`) no sabe con qué proveedor habla.
- **Zavu queda de respaldo** mientras se configura Meta. Los dos webhooks funcionan a la vez.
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
- Con Meta directo, que es la decisión, se paga solo la columna de Meta. La de Zavu aplica solo si se usa el respaldo.
- El «gracias» al autor suma unos US$0,02 por aviso, si se activa (issue #10). Se manda solo en los hitos 1, 10, 50, 100 y después cada 100, así que son pocos mensajes.
- Si se pasa de unos 330 cursos al mes, se acaban los 2.000 mensajes gratis de Zavu y empieza a cobrarse.
- Si se pasa de unos 330 cursos al mes, también se acaban las 1.000 respuestas gratis de Meta.
- Por eso, para ese volumen **hay que tener tarjeta en Meta** o las respuestas dejan de llegar.

## El «gracias» al autor (issue #10)

El código ya está listo para las dos opciones. Solo hay que decidir una.

- **Opción A, apagado en el MVP:**
  - Se deja `META_PLANTILLA_GRACIAS` vacía y el «gracias» sale como texto libre.
  - Solo llega si el autor escribió por WhatsApp en las últimas 24 horas, por ejemplo justo después de crear su curso.
  - Si no, Meta lo rechaza y queda anotado en la consola. No cuesta nada.
- **Opción B, con plantilla:**
  - Llega siempre y cuesta unos US$0,02 cada uno, que se pagan a Meta con tarjeta.
  - Pasos:
    1. En el administrador de WhatsApp de Meta, entrar a Plantillas de mensajes → Crear plantilla.
    2. Ponerle nombre `saberes_gracias`, idioma español (`es`) y categoría **Utilidad**.
    3. Escribir este cuerpo:
       > Hola {{1}}, {{2}} aprendió «{{3}}» gracias a usted. Ya son {{4}} personas. ¡Gracias por enseñar en SABERES!
    4. Usar estos ejemplos: María, Pedro, Pan amasado, 10.
    5. Enviarla a revisión. Meta tarda entre 24 y 72 horas en aprobarla.
    6. Ya aprobada, poner su nombre (`saberes_gracias`) en Render, en la variable `META_PLANTILLA_GRACIAS`. Si el idioma no es `es`, ponerlo en `META_PLANTILLA_IDIOMA`.
    - Con el respaldo de Zavu es lo mismo, pero se crea en Zavu y su id `tpl_…` va en `ZAVU_PLANTILLA_GRACIAS`.
  - Ojo: Meta puede considerar que un «gracias» es **marketing**, que cuesta unos US$0,09. Si la rechaza como utilidad, hay que decidir de nuevo.

## Cómo configurar Meta

Se hace una sola vez. Las contraseñas y los códigos los pone quien sea dueño de las cuentas.

1. **Portafolio empresarial** en business.facebook.com:
   - Se crea con una cuenta personal de Facebook, con el nombre «SABERES» y un correo del proyecto.
   - Conviene sumar a una segunda persona del equipo como administradora.
   - No hace falta verificar la empresa para empezar. Sin verificación, el límite es de 250 personas distintas al día en mensajes que inicia SABERES, y las respuestas a quien escribe primero no cuentan.
2. **App** en developers.facebook.com:
   - Crear una app de tipo empresa, unida al portafolio, y agregarle el producto **WhatsApp**.
3. **Número:**
   - En WhatsApp → Configuración de la API, agregar el número de SABERES y registrarlo con el código que llega por SMS o llamada.
   - Poner el nombre visible «SABERES», que Meta revisa.
   - Copiar el **id del número** (no el número) a `META_WA_PHONE_ID`.
4. **Token permanente:**
   - En el portafolio, ir a Usuarios del sistema, crear uno, darle acceso a la app y a la cuenta de WhatsApp, y generar un token con los permisos `whatsapp_business_messaging` y `whatsapp_business_management`.
   - Copiarlo a `META_WA_TOKEN`. El token temporal de la página de prueba vence en 24 horas y no sirve para producción.
5. **Secreto de la app:**
   - En la app, ir a Configuración → Básica → Clave secreta de la app.
   - Copiarla a `META_APP_SECRET`. Con ella el backend comprueba que cada mensaje viene de Meta.
6. **Webhook:**
   - Inventar un texto cualquiera y ponerlo en Render como `META_VERIFY_TOKEN`.
   - Desplegar el backend con esas variables.
   - En la app, ir a WhatsApp → Configuración → Webhook. La URL es `https://saberes-api.onrender.com/webhooks/meta` y el token de verificación es el mismo texto.
   - Suscribirse al campo **messages**.
7. **Tarjeta:** solo si se pasan las 1.000 respuestas gratis al mes o se activa la plantilla del «gracias».
8. **Prueba real:** desde un celular cualquiera, mandar «Pan amasado» y después un audio. Debe llegar el link y el curso debe aparecer en la página con la insignia «Creado por WhatsApp».

## Número y accesos

Completar cuando se haga el issue #15.

- **Número de SABERES:** _(por completar)_. Es un chip prepago, sin WhatsApp instalado, y hay que recargarlo para que no se venza.
- **Quién tiene acceso a Meta (portafolio y app):** _(por completar)_
- **Quién tiene acceso a Zavu (respaldo):** _(por completar)_
- **Variables en Render para Meta:** `META_WA_TOKEN`, `META_WA_PHONE_ID`, `META_APP_SECRET` y `META_VERIFY_TOKEN` (ver arriba).
  - Opcionales: `META_PLANTILLA_GRACIAS` y `META_PLANTILLA_IDIOMA`, para el «gracias», y `META_GRAPH_VERSION`, que por defecto es `v27.0`.
- **`URL_PUBLICA`:** el link que se manda por WhatsApp. Ya está en `https://saberesdetodos.cl`.
- **Respaldo con Zavu:**
  - Variables: `ZAVUDEV_API_KEY` (la de producción empieza con `zv_live_`), `ZAVU_WEBHOOK_SECRET` y, opcional, `ZAVU_PLANTILLA_GRACIAS`.
  - Webhook: evento `message.inbound` hacia `https://saberes-api.onrender.com/webhooks/zavu`, con **firma v2** ([formato de la firma](https://docs.zavu.dev/guides/receiving-messages/security)).

## Cómo cambiar de proveedor

Para sumar otro proveedor:

1. **Recibir:** crear un adaptador en `backend/src/mensajeria/`, como `meta.js`. Debe hacer cuatro cosas:
   - Verificar la firma del proveedor.
   - Traducir cada mensaje al formato común que describe `comun.js`.
   - Descargar el audio o video.
   - Responder.
   Después se monta su webhook en `index.js`. La conversación del curso no cambia.
2. **El «gracias»:** en `supabase/functions/api/avisos.js`, agregar su función de envío a `CANALES` y a `canales()`.
3. Mover el número:
   - Un número registrado en WhatsApp Business sirve para un solo proveedor a la vez.
   - Para cambiarlo, hay que desconectarlo del proveedor anterior y registrarlo en el nuevo con un código por SMS. Por eso el chip o la eSIM tiene que seguir activo.
