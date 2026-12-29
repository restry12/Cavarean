-- =========================================================
-- SABERES · Entrar con WhatsApp (docs/API.md: /pedir-codigo y /verificar-codigo)
-- La persona escribe su celular, le llega un código por WhatsApp y con eso entra.
-- =========================================================

-- ---------- Teléfono verificado ----------
-- true = la persona probó que el número es suyo con un código. Solo esos números abren una cuenta,
-- y cada uno abre una sola (índice único). Los números que se dijeron al registrarse con palabra clave
-- quedan sin verificar y no se tocan: pueden repetirse o tener un dígito mal, y nunca abren una cuenta solos.
alter table public.usuarios add column if not exists telefono_verificado boolean not null default false;
create unique index if not exists usuarios_telefono_verificado_idx on public.usuarios (telefono) where telefono_verificado;
-- Para encontrar la cuenta sin verificar de esa persona la primera vez que entra con WhatsApp
create index if not exists usuarios_telefono_idx on public.usuarios (telefono) where telefono <> '';

-- ---------- Códigos: uno vigente por número; se guarda el hash, nunca el código ----------
create table if not exists public.codigos_whatsapp (
  telefono text primary key,                    -- +569XXXXXXXX
  codigo_hash text not null,
  intentos int not null default 0,              -- códigos equivocados; al 5.º deja de servir
  creado_en timestamptz not null default now(), -- para no mandar otro antes de 45 s
  vence_en timestamptz not null
);
alter table public.codigos_whatsapp enable row level security;

-- ---------- Limpieza (la llama el backend cada hora): lo mismo de antes + códigos vencidos ----------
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
$$;
revoke execute on function public.limpiar_saberes() from public, anon, authenticated;
