# Base de datos

Postgres (en producción, en Supabase). El backend la cambia solo con estos archivos: nadie edita tablas a mano.

| Archivo | Para qué |
|---|---|
| `migraciones/*.sql` | Cada cambio a las tablas, funciones y permisos (RLS), con la fecha en el nombre. Se aplican en orden y una sola vez. |
| `datos-de-ejemplo.sql` | Guías precargadas y la cuenta de Rosa, para probar en local y en CI. |

```bash
cd backend
npm run migrar                    # aplica las migraciones que falten sobre DATABASE_URL
node scripts/migrar.js --semilla  # además, los datos de ejemplo
```

**Para cambiar una tabla:** cree un archivo nuevo en `migraciones/` con la fecha y hora de hoy (`AAAAMMDDhhmmss_que_cambia.sql`). Nunca edite una migración que ya se aplicó: la base la tiene anotada y no la vuelve a correr.
