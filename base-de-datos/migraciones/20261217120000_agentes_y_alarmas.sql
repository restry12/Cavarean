-- =========================================================
-- SABERES · Agentes de IA: alarmas internas y revisión humana
-- =========================================================

-- Por qué una guía espera a una persona: { motivos, aviso, detalle, categoria }. null = se puede publicar sola.
alter table public.guias add column if not exists revision jsonb;
-- Preguntas del agente revisor para la autora ("¿Quiso decir un kilo de harina?")
alter table public.guias add column if not exists dudas text[] not null default '{}';

-- Las lecciones de vida también pueden esperar revisión
alter table public.lecciones add column if not exists revision jsonb;
alter table public.lecciones drop constraint if exists lecciones_estado_check;
alter table public.lecciones add constraint lecciones_estado_check check (estado in ('borrador', 'en revisión', 'publicada'));

-- Alarmas internas: lo que se intentó publicar y no se debía. Solo las ve el equipo, nunca la página.
create table if not exists public.alarmas (
  id text primary key default 'a-' || substr(md5(random()::text), 1, 12),
  nivel text not null check (nivel in ('prohibido', 'sospecha', 'persona en riesgo')),
  categoria text not null default 'otro',
  motivo text not null default '',
  donde text not null default 'guia',
  contenido text not null default '',
  usuario_id text references public.usuarios(id) on delete set null,
  telefono text not null default '',
  atendida_en timestamptz,
  creado_en timestamptz not null default now()
);
create index if not exists alarmas_pendientes_idx on public.alarmas (creado_en desc) where atendida_en is null;
create index if not exists alarmas_usuario_idx on public.alarmas (usuario_id, creado_en desc);
create index if not exists alarmas_telefono_idx on public.alarmas (telefono, creado_en desc) where telefono <> '';
alter table public.alarmas enable row level security;

-- La limpieza de cada hora también borra las alarmas de más de 90 días (guardan lo que dijo una persona)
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
$$;
revoke execute on function public.limpiar_saberes() from public, anon, authenticated;
