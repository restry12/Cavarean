-- =========================================================
-- SABERES · Plan Gratis (mientras el pago con tarjeta no esté activo: PAGO_TARJETA≠1)
--   - Aprender: sin límite. Enseñar: 2 guías (prueba_guias). Historias o lección de vida: 1 (esta columna).
--   - Solo sube: borrar una historia no la devuelve.
-- =========================================================
alter table public.usuarios add column if not exists gratis_historias integer not null default 0;
alter table public.usuarios drop constraint if exists usuarios_gratis_historias_check;
alter table public.usuarios add constraint usuarios_gratis_historias_check check (gratis_historias >= 0);
