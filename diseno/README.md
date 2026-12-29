# Diseño

Cómo se ve SABERES. Toda pantalla nueva sigue estas reglas.

| Carpeta | Qué hay |
|---|---|
| [`estandar/`](estandar/README.md) | El estándar de estilos: colores, letras, botones, espacios y tamaños (`tokens.css`), con sus reglas. Se ve en vivo en `http://localhost:3000/estandar/` con `npm start`. |
| `marca/` | El logo de SABERES (SVG) y el de WhatsApp. |

Los estilos que usa la página están en `public/estilos.css` y siguen `estandar/tokens.css`. Si algo no calza, se cambia primero el estándar y después la pantalla.

Los diseños de funciones nuevas (qué se mide, cómo se pregunta) están en [`docs/disenos/`](../docs/disenos/).
