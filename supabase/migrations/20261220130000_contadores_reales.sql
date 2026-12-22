-- Auditoría dic. 2026 (#28): la portada mostraba «aprendieron» inventados de las guías de ejemplo.
-- Las guías de ejemplo cuentan solo a quienes de verdad recibieron su certificado.
update public.guias g
set aprendieron = (select count(*) from public.certificados c where c.guia_id = g.id)
where g.autor_id in ('u-rosa', 'u-luis', 'u-carmen', 'u-equipo') or g.autor = 'Equipo SABERES';
