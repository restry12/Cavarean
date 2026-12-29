# Herramientas

| Comando | Para qué |
|---|---|
| `npm run vigia` | ¿La página y el backend de producción responden y corren lo último de `main`? GitHub lo corre después de cada subida y cada pocas horas (`.github/workflows/vigia.yml`). |
| `npm run revisar-csp` | La CSP de `vercel.json` permite los scripts en línea de `public/index.html`. Si cambia uno de esos scripts, dice qué hash agregar. También corre en CI. |
