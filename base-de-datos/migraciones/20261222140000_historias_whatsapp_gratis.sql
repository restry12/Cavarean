-- =========================================================
-- SABERES · Plan Gratis: cuentan también las historias que ya se mandaron por WhatsApp
--   Hasta ahora WhatsApp no las descontaba. Una sola vez: quien ya contó una por WhatsApp queda con su historia usada.
--   No borra ni cambia ninguna historia. Las cuentas con pago o convenio al día no se tocan.
-- =========================================================
update public.usuarios u set gratis_historias = 1
where u.gratis_historias = 0
  and not (u.estado_acceso = 'activo' and u.acceso_hasta is not null and u.acceso_hasta > now())
  and exists (select 1 from public.historias h where h.autor_id = u.id and h.origen = 'whatsapp');
