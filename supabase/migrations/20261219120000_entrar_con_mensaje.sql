-- =========================================================
-- SABERES · Entrar mandando un mensaje por WhatsApp (docs/API.md: /pedir-entrada y /estado-entrada)
-- La página abre WhatsApp con «Hola SABERES, quiero entrar (código 482193)». La persona toca Enviar,
-- el webhook de Zavu ve el código y anota desde qué número llegó. La página, que pregunta cada
-- pocos segundos, entra con ese número. Nadie escribe un código.
-- =========================================================
create table if not exists public.entradas_whatsapp (
  id_hash text primary key,                 -- sha256 del id secreto que guarda solo el navegador
  clave text not null,                      -- los 6 números que van en el mensaje
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'confirmada', 'usada', 'anulada')),
  telefono text,                            -- de quién llegó el mensaje (+569XXXXXXXX)
  sesion_hash text,                         -- la sesión que se entregó: un «NO» por WhatsApp la cierra
  creado_en timestamptz not null default now(),
  vence_en timestamptz not null             -- 10 min; al confirmar, 10 min más (para entrar o responder NO)
);
-- Una clave apunta a una sola entrada. Una vencida se puede volver a usar (pedir-entrada la reemplaza)
create unique index if not exists entradas_whatsapp_clave_idx on public.entradas_whatsapp (clave);
create index if not exists entradas_whatsapp_telefono_idx on public.entradas_whatsapp (telefono) where telefono is not null;
alter table public.entradas_whatsapp enable row level security;

-- ---------- Limpieza (la llama el backend cada hora): lo mismo de antes + entradas vencidas ----------
create or replace function public.limpiar_saberes()
returns void language sql security invoker set search_path = '' as $$
  delete from public.guias where estado = 'borrador' and aprendieron = 0 and creado_en < now() - interval '24 hours';
  delete from public.lecciones where estado = 'borrador' and creado_en < now() - interval '24 hours';
  delete from public.sesiones where vence_en < now();
  delete from public.limites where creado_en < now() - interval '2 hours';
  delete from public.aprendizajes where creado_en < now() - interval '1 day';
  delete from public.zavu_pendientes where actualizado_en < now() - interval '7 days';
  delete from public.zavu_vistos where creado_en < now() - interval '7 days';
  delete from public.alarmas where creado_en < now() - interval '90 days';
  delete from public.codigos_whatsapp where vence_en < now();
  delete from public.entradas_whatsapp where vence_en < now();
$$;
revoke execute on function public.limpiar_saberes() from public, anon, authenticated;
