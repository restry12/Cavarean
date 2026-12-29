# SABERES 🎓🎙️

**Aprenda, enseñe y deje su huella.**
Una enciclopedia por voz donde las personas de 50+ **aprenden paso a paso con una IA paciente**, **enseñan lo que saben solo hablando** y los jóvenes **aprenden de ellas**.

Proyecto desarrollado en **Hack4Seniors UDD 2026** (1 de octubre, La Nave – Plaza_i, Universidad del Desarrollo).
Eje: **Vida diaria de la persona mayor**: autonomía, propósito y relación con los demás.

---

## 🧭 El problema

Las personas de 50+ en Chile **quieren aprender, pero nadie tiene tiempo ni paciencia para enseñarles**. Al mismo tiempo, **lo que ellas saben no tiene dónde quedar**, y muchas se sienten solas y sin un rol.

| Qué pasa | El dato |
|---|---|
| El país envejece rápido | El **14%** de la población tiene 65+ y ya hay **79 personas de 65+ por cada 100 menores de 15** (Censo 2024) |
| Quieren aprender | El **82%** de las personas de 60+ quiere desarrollar más habilidades digitales y el **66%** se siente obligado a aprender tecnología para no quedar excluido |
| Pero no logran hacerlo solas | El **88%** tiene internet en casa, pero solo el **42%** lo usa y apenas el **17%** hace trámites digitales de forma independiente |
| Casi nadie les enseña | Solo el **5%** ha recibido capacitación digital formal |
| Se sienten solas | El **49,2%** siente soledad no deseada y el **32%** no tiene ni un amigo |
| Quieren seguir siendo útiles | El **49%** de las personas mayores que trabaja lo hace por bienestar o para mantenerse activa |

> *"Conectar no es incluir. La inclusión comienza cuando alguien puede usar la tecnología para tomar decisiones de manera autónoma."* — Paulina Núñez, presidenta del Senado

---

## 💡 La solución

Todo se usa **hablando**, incluso el registro.

| Parte | Qué hace |
|---|---|
| **🗣️ Registro por voz** | La app pregunta nombre, comuna, a qué se dedicó, qué soñaba, qué sabe enseñar y una palabra clave, y arma el perfil sin que la persona teclee nada. |
| **🎓 Aprendo** | La persona pide una guía hablando y la IA la da **paso a paso**: espera a que diga *"listo"* y entiende *"repita"*, *"más lento"* y *"no entendí"*. Al completar el curso recibe un **certificado en la plataforma**, listo para descargar en PDF. |
| **🎙️ Enseño** | La persona explica algo hablando o escribiendo, como si se lo contara a un nieto, y la IA lo convierte en una **guía ordenada** (materiales, pasos, consejos y advertencias) que se publica con su nombre. Si el dictado tiene errores o muletillas, la IA los corrige en silencio. |
| **🤝 Conecto** | Los jóvenes buscan guías y aprenden de quien sabe. Al terminar dan las gracias y **al autor le llega un WhatsApp**: *"Tomás aprendió su pan amasado gracias a usted"*. |

**Por qué es preventiva:** da **propósito**, mantiene la **mente activa**, crea **vínculos entre generaciones** y aumenta la **autonomía**.

---

## 🎬 Demo

1. **Registro por voz:** la "señora Rosa" responde 4 preguntas hablando y la app le lee su perfil.
2. **Enseñar:** Rosa explica en 40 segundos cómo hace sopaipillas y aparece la guía ordenada con su nombre.
3. **Aprender:** un joven sigue esa guía paso a paso; dice *"no entendí"* y la IA se lo explica de otra forma.
4. **El gracias:** el joven toca *"¡Aprendí!"* y el celular de Rosa recibe el mensaje.

> En el paso 3 hay que abrir **la guía nueva de Rosa** (la que parte en 0, marcada *Nueva* y primera en la lista): el WhatsApp sale en los hitos 1, 10, 50 y 100.

| Bienvenida | Explorar guías | Guía paso a paso |
|---|---|---|
| ![Bienvenida](docs/capturas/1-bienvenida.jpg) | ![Explorar guías](docs/capturas/2-explorar-guias.jpg) | ![Guía paso a paso](docs/capturas/3-guia-paso-a-paso.jpg) |

Las 22 pantallas, en [computador](docs/capturas/etapa-3-escritorio.jpg) y en [celular](docs/capturas/etapa-3-celular.jpg).

> 🎥 Video de la demo: _[agregar link]_

---

## 🏗️ Arquitectura

```
[Navegador]  ──►  server.js (Express)  ──►  Backend (SABERES_API)  ──► OpenRouter (IA: ordenar y explicar)
 voz + botones     sirve /public y          contrato: docs/API.md   ──► Zavu (WhatsApp de "gracias")
 gigantes          reenvía /api/*
```

| Componente | Tecnología |
|---|---|
| Frontend | HTML, CSS y JavaScript; Web Speech API (voz a texto y texto a voz del navegador) |
| Servidor web | **Vercel** (`vercel.json` + `api/[ruta].js`) en producción; `server.js` (Express) en local. Ambos reenvían `/api/*` con `lib/reenviar.js` |
| Backend | **Express en Render** (`backend/`), contrato en [`docs/API.md`](docs/API.md). Base de datos Postgres en Supabase (`base-de-datos/`) |
| IA | **OpenRouter** (por defecto `google/gemini-3.8-flash`), código en `backend/src/ia/ia.js` |
| Mensajería | **Zavu** (WhatsApp), solo en hitos (1, 10, 50, 100…), código en `backend/src/ia/avisos.js` |

### La IA hace solo dos cosas

| Ruta | Qué hace la IA |
|---|---|
| `/api/ensenar` | **Ordena** el relato (voz o texto) en una guía. Corrige errores del dictado y muletillas sin avisar, no inventa pasos, cantidades ni consejos, y marca los temas delicados para revisión. |
| `/api/ayuda` | **Explica** un paso cuando alguien dice "no entendí" o pregunta algo, usando **solo** la guía guardada en la base. |

Registro, entrar, buscar y "¡Aprendí!" funcionan sin IA. Si la IA falla, cada ruta tiene un respaldo. Si el backend no responde, la página avisa *"Sin conexión"* y ofrece reintentar: **nunca** inventa datos ni pasa sola al modo simulado.

---

## 🚀 Cómo correrlo

### Requisitos
- Node.js 20 o superior
- Google Chrome (para voz y reconocimiento de voz)

### Ejecutar

```bash
git clone https://github.com/restry12/Cavarean.git
cd Cavarean
npm install
cp .env.example .env      # y poner SABERES_API=<url del backend>
npm start
```

Abre **http://localhost:3000** en Chrome y toca "Empezar" (el navegador necesita un clic para permitir el audio).
Si el puerto está ocupado: `PORT=3001 npm start`.

| Dirección | Para qué |
|---|---|
| `/` | La app real (necesita backend en `SABERES_API`) |
| `/?mock=1` | Modo simulado: funciona sin backend, con datos ficticios. Para mostrarla o diseñar. Cuenta de prueba: **Rosa**, palabra clave **copihue** |
| `/?mock=1&demo=1` | Igual, con el menú de demo (tecla **D**) para saltar entre pantallas |
| `/?voz=navegador` | Usa la voz del navegador en vez de la de SABERES (ElevenLabs, vía `/api/voz`) |
| `/salud` | Dice si el servidor tiene backend configurado |

### Publicar en Vercel

1. En vercel.com → *Add New → Project* → importar `restry12/Cavarean`. No hay que cambiar nada: `vercel.json` ya dice que se publique `public/` y la función `api/[ruta].js`.
2. *Settings → Environment Variables* → `SABERES_API` = URL del backend → *Redeploy*.
3. *Settings → Domains* → agregar `saberesdetodos.cl` y `www.saberesdetodos.cl`; en Cloudflare, el registro que Vercel indique, en modo **DNS only** (nube gris).

Cada push a `main` se publica solo.

### Llaves

Van en el **backend** (nunca en el repo ni en el navegador):

| Variable | Para qué |
|---|---|
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | La IA (ordenar y explicar) |
| `ZAVUDEV_API_KEY`, `NUMERO_DEMO` | El WhatsApp de "gracias" |
| `ACCESO_LIBRE=1` | Abre todo sin pago (por defecto, solo entra quien tiene un pago registrado) |
| `VOZ_MAX_HORA` | Tope de frases nuevas de voz por hora para todo SABERES (por defecto 1500): controla el gasto de ElevenLabs |
| `OPENROUTER_URL` | Solo para pruebas: apunta la IA a `backend/test/ia-falsa.js` |

En este repo, `.env` (copia de `.env.example`) se usa para `SABERES_API` y para `npm run probar-ia`.

### Herramientas para el equipo

```bash
npm run probar-flujo         # toca cada botón de la página en un Chrome sin ventana (modo simulado)
npm run probar-recorrido     # recorrido completo contra el backend y un Postgres local (PRUEBA_DATABASE_URL)
npm run probar-ia            # prueba los prompts de la IA contra OpenRouter
npm run probar-certificado   # genera un PDF de prueba y valida su estructura
npm run revisar-csp          # la CSP de vercel.json permite los scripts de la página
npm run vigia                # ¿la página y el backend responden y corren lo último de main?
```

---

## 📱 Guías e historias por WhatsApp

Una persona mayor participa **solo con WhatsApp**: manda un audio y nada más. El backend lo transcribe (ElevenLabs), un agente decide si está **enseñando algo** (guía) o **contando algo** (historia), y le responde con el link. Si el agente se equivocó, escribe **CAMBIAR**.

- **Frontend (listo):** las guías con audio o video muestran el reproductor; Explorar y la portada revisan `/api/guias` cada 5 s y avisan «¡Nuevo curso!»; `/?guia=<id>` y `/?historia=<id>` abren esa guía o historia directo; en Enseñar, «Subir un audio o video» usa `POST /api/subir-curso`.
- **Backend (listo):** el webhook de Zavu (`backend/src/zavu.js`), la transcripción (`backend/src/cursos.js`) y la subida. El contrato, en [`docs/API.md`](docs/API.md).

## 📁 Estructura

Cada carpeta tiene su README. Si busca algo, empiece aquí:

| Busco… | Está en |
|---|---|
| La página que ve la gente (pantallas, estilos, voz) | `public/` |
| El servidor, las rutas `/api/*`, pagos, WhatsApp | `backend/src/` |
| La IA (ordenar guías, explicar, agentes, avisos) | `backend/src/ia/` |
| Las tablas y sus cambios | `base-de-datos/migraciones/` |
| Colores, letras, botones y el logo | `diseno/` |
| El hogar 3D (`/hogar`) | `casa/` |
| Pruebas de la página y de la IA | `pruebas/` |
| Vigía de producción y revisión de la CSP | `herramientas/` |
| Contrato de la API, WhatsApp, agentes, piloto | `docs/` |

```
Caravean/
├─ public/                 # LA PÁGINA (Vercel la publica tal cual)
│  ├─ index.html           # todas las pantallas
│  ├─ app.js               # pantallas, voz, registro, guía paso a paso, enseñar
│  ├─ estilos.css          # estilos (siguen diseno/estandar/)
│  ├─ mock.js              # modo simulado (/?mock=1), imita docs/API.md
│  ├─ 404.html             # «Esta página no existe»
│  ├─ legal.html           # condiciones de uso
│  └─ hogar/               # el hogar 3D ya armado (sale de casa/)
├─ api/[ruta].js           # (Vercel) reenvía /api/<ruta> al backend
├─ lib/reenviar.js         # rutas permitidas y reenvío (Vercel y server.js)
├─ server.js               # desarrollo local: sirve public/ y reenvía /api/*
├─ vercel.json             # producción: cabeceras de seguridad (CSP) y caché
├─ backend/                # EL SERVIDOR (Render, render.yaml)
│  ├─ src/                 # servidor.js, sesión, acceso y pagos, zavu.js (WhatsApp)
│  │  ├─ rutas/            # un archivo por grupo de rutas /api/*
│  │  └─ ia/               # ia.js (OpenRouter), agentes.js, guias.js, avisos.js
│  ├─ test/                # pruebas del backend (node --test)
│  └─ scripts/migrar.js    # aplica base-de-datos/ sobre DATABASE_URL
├─ base-de-datos/
│  ├─ migraciones/         # tablas, funciones y RLS, en orden de fecha
│  └─ datos-de-ejemplo.sql # guías precargadas y la cuenta de Rosa (--semilla)
├─ diseno/
│  ├─ estandar/            # el estándar de estilos (tokens.css) y su página en vivo (/estandar/)
│  └─ marca/               # logos
├─ casa/                   # código fuente del hogar 3D (npm run armar → public/hogar/)
├─ pruebas/
│  ├─ pagina/              # Chrome sin ventana: flujo, recorrido, compañía, libro…
│  └─ ia/                  # prompts y agentes contra OpenRouter; casos/ con los resultados
├─ herramientas/           # vigia-produccion.mjs y revisar-csp.js
└─ docs/
   ├─ API.md               # contrato entre la página y el backend
   ├─ WHATSAPP.md, AGENTES.md
   ├─ disenos/             # diseños aprobados (medición, soledad)
   ├─ piloto/              # hoja de permiso para el piloto
   ├─ capturas/            # pantallas para el README
   └─ historia/            # documentos de la hackatón (ya no vigentes)
```

---

## ♿ Accesibilidad

- Letra base de 24 px en computador (20 px en celular), ajustable con A / A+ / A++; ningún texto bajo 18 px y todo crece con A+ y A++.
- Voz y texto siempre juntos: todo lo que la app dice aparece como subtítulo.
- Un paso a la vez, sin límites de tiempo que apuren.
- Si el micrófono falla, siempre aparece un campo para escribir.
- Todo se usa con teclado: el foco nunca se pierde cuando cambian los botones y va al título de cada pantalla nueva.
- Sin desplazamiento horizontal en celular (probado a 360 px), áreas de toque de 48 px y contraste AA en todo el texto.
- La guía con voz tiene «Paso anterior» y guarda el avance; sin reconocimiento de voz (algunos iPhone) se graba y se envía el audio.

## 🔒 Seguridad

- La IA **no inventa pasos**: ordena lo que la persona dijo. Si un paso trae un número que la persona no dijo, se descarta.
- Ninguna guía puede llevar **teléfonos ni links** (el formato típico de las estafas), aunque vengan en el relato.
- Las guías sobre temas delicados (electricidad, gas, salud, remedios) llevan advertencias y quedan **en revisión** antes de publicarse.
- Solo entra quien tiene un pago registrado por el equipo (panel → Cuentas). Ver «Acceso solo con pago» en `docs/API.md`.
- Registro con nombre y palabra clave (guardada con hash y con límite de intentos), o con WhatsApp.
- Antes de publicar se pide el permiso de la persona; puede borrar su cuenta y cambiar su palabra clave en Mi perfil. Política en `public/privacidad.html`.
- Content-Security-Policy y fuentes servidas desde el propio sitio (sin terceros en la página).
- Las palabras clave nunca llegan al navegador.
- Sesión con token: publicar o borrar una guía exige el token de su autora (nunca un id enviado por el navegador).
- Si no hay IA, cada ruta tiene un respaldo; si el backend no responde, la página lo dice y ofrece reintentar.

> ⚠️ Prototipo de hackatón con datos y autores ficticios.

---

## 🗺️ Próximos pasos

- [ ] Piloto con un club de adulto mayor y una universidad (vinculación con el medio)
- [ ] Clases por videollamada entre autores y jóvenes
- [ ] Moderación comunitaria de guías
- [ ] App móvil y versión para parlantes inteligentes

---

## 👥 Equipo

| Nombre | Rol |
|---|---|
| _[Nombre]_ | P1 – Interfaz |
| _[Nombre]_ | P2 – IA y backend |
| _[Nombre]_ | P3 – Integraciones |
| _[Nombre]_ | P4 – Pitch y contenido |

---

## 📚 Fuentes

- [Censo 2024 – Forbes Chile](https://forbes.cl/actualidad/2025-03-27/sigue-en-aumento-el-envejecimiento-poblacional-en-chile-mayores-de-65-anos-alcanzaron-el-14-en-2024)
- [Radiografía Digital Senior Tech, ClaroVTR y Criteria (2024)](https://www.gerontologia.org/chile-personas-mayores-66-se-ha-sentido-presionada-por-adoptar-nuevas-tecnologias/)
- [Infogate – Brecha digital en adultos mayores persiste pese a mayor acceso (2026)](https://infogate.cl/2026/04/brecha-digital-en-adultos-mayores-persiste-pese-a-mayor-acceso/)
- [El Mostrador – Brecha digital en Chile (2025)](https://www.elmostrador.cl/agenda-pais/agenda-digital/2025/09/24/brecha-digital-en-chile-el-desafio-de-los-adultos-mayores-en-la-era-tecnologica/)
- [UC – Soledad no deseada (2025)](https://www.uc.cl/noticias/soledad-no-deseada-casi-la-mitad-de-la-poblacion-mayor-declara-sentirse-en-soledad/)
- [UC – El 32% de los adultos mayores no tiene amigos](https://www.uc.cl/academia-en-los-medios/el-32-de-los-adultos-mayores-en-chile-no-tienen-amigos/)
- [ASIMET / Cipem – Motivos para trabajar de las personas mayores](https://www.asimet.cl/estudio-27-de-los-adultos-mayores-trabaja-porque-sus-pensiones-son-bajas/)
- [La Tercera – Inclusión digital de las personas mayores](https://www.latercera.com/tendencias/noticia/como-incluir-a-las-personas-mayores-en-un-estado-cada-vez-mas-digitalizado-el-desafio-que-enfrenta-chile/)

---

Hecho con ❤️ en Hack4Seniors UDD 2026.
