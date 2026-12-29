# Pruebas

Las pruebas del backend están en `backend/test/` (`cd backend && npm test`). Aquí están las de la página y las de la IA.

## `pagina/`: la página en un Chrome sin ventana

| Comando | Qué revisa |
|---|---|
| `npm run probar-flujo` | Cada botón y enlace de cada pantalla, en modo simulado. |
| `npm run probar-recorrido` | El recorrido completo de dos personas contra el backend y un Postgres de verdad. Necesita `PRUEBA_DATABASE_URL=postgres://usuario@localhost:5432/una_base_de_prueba`. |
| `npm run probar-compania` | Las preguntas de compañía (`public/compania.js`). |
| `npm run probar-preguntas` | Las preguntas de aprendizaje (`public/preguntas.js`). |
| `npm run probar-libro` | Mi libro y el PDF que sale. |
| `npm run probar-medicion` | La medición de uso, con y sin permiso. |
| `npm run probar-indicadores` | Los indicadores del equipo (`public/admin-tablero.js`). |
| `npm run probar-certificado` | El PDF del certificado. |

`pagina/chrome.mjs` tiene las herramientas comunes (abrir Chrome, tocar, esperar). Todas corren en CI en cada push (`.github/workflows/pruebas.yml`).

## `ia/`: la IA contra OpenRouter (gastan saldo)

| Comando | Qué revisa |
|---|---|
| `npm run probar-ia` | Los prompts de ordenar y explicar, con `guias-ejemplo.json`. |
| `npm run probar-agentes` | Los agentes: clasificar, detectar temas delicados, revisar. |
| `npm run probar-casos -- casos-1.js` | Cientos de relatos reales y difíciles. Resultados en `casos/`, resumen en [`casos/RESUMEN.md`](ia/casos/RESUMEN.md). |
| `npm run probar-historias` | Historias que llegan por WhatsApp. |
| `npm run probar-transcripcion` | Transcribir audios. |

Necesitan `OPENROUTER_API_KEY` en `backend/.env`. No corren en CI.
