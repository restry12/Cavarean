-- =========================================================
-- SABERES · Prueba gratis al crear la cuenta (21-12-2026)
--   - Cada cuenta nueva puede usar SABERES gratis 3 días o 2 guías, lo que pase primero.
--   - Después: $9.990 al mes (plan persona) o gratis con el código de su municipalidad o club.
--   - prueba_hasta: hasta cuándo dura la prueba (null = la cuenta no tuvo prueba).
--   - prueba_guias: guías que ya ordenó durante la prueba (solo sube: borrar una guía no la devuelve).
--   - Las cuentas que ya existían no reciben prueba.
-- =========================================================
alter table public.usuarios add column if not exists prueba_hasta timestamptz;
alter table public.usuarios add column if not exists prueba_guias integer not null default 0;
alter table public.usuarios drop constraint if exists usuarios_prueba_guias_check;
alter table public.usuarios add constraint usuarios_prueba_guias_check check (prueba_guias >= 0);
