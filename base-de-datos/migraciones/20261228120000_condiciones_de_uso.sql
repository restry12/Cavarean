-- =========================================================
-- SABERES · Aceptar las condiciones de uso
--   Qué versión de las condiciones (public/legal.html) aceptó cada cuenta, y cuándo.
--   Las cuentas de antes quedan sin versión: la página les pide aceptar la próxima vez que entren,
--   y WhatsApp no publica sus audios hasta que respondan ACEPTO.
-- =========================================================
alter table public.usuarios add column if not exists condiciones_version text;
alter table public.usuarios add column if not exists condiciones_en timestamptz;
-- Dónde la aceptó: marcando la casilla en la página o respondiendo ACEPTO por WhatsApp
alter table public.usuarios add column if not exists condiciones_por text check (condiciones_por in ('pagina', 'whatsapp'));

-- Un mensaje de WhatsApp puede terminar pidiendo (o recibiendo) la aceptación de las condiciones
alter table public.mensajes_whatsapp drop constraint if exists mensajes_whatsapp_resultado_check;
alter table public.mensajes_whatsapp add constraint mensajes_whatsapp_resultado_check check (resultado in ('guia', 'historia', 'entrar', 'saludo', 'cambio', 'traspaso',
  'sin_cuenta', 'limite', 'no_se_entendio', 'no_permitido', 'error', 'condiciones'));
