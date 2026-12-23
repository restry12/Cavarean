-- =========================================================
-- SABERES · Seguridad y datos personales
-- Solo agrega (se puede repetir): registro de lo que hace el equipo, cola de archivos por borrar,
-- versión del permiso aceptado y límites que duran lo que dicen durar.
-- =========================================================

-- ---------- Lo que hace el equipo queda anotado (quién, qué, cuándo) ----------
create table if not exists public.auditoria (
  id bigint generated always as identity primary key,
  creado_en timestamptz not null default now(),
  quien text not null,                       -- el nombre de la llave del panel (ADMIN_CLAVES), nunca la llave
  accion text not null,
  objeto text not null default '',           -- id de la guía, cuenta o alarma. Nunca nombres ni teléfonos
  detalle text not null default ''
);
create index if not exists auditoria_creado_idx on public.auditoria (creado_en desc);
alter table public.auditoria enable row level security;
revoke all on public.auditoria from anon, authenticated;

-- No se corrige ni se borra a mano: solo sale por antigüedad (24 meses)
create or replace function public.auditoria_intocable()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and old.creado_en < now() - interval '24 months' then return old; end if;
  raise exception 'La auditoría no se modifica';
end $$;
drop trigger if exists auditoria_intocable on public.auditoria;
create trigger auditoria_intocable before update or delete on public.auditoria
  for each row execute function public.auditoria_intocable();

-- La lista de migraciones aplicadas la crea scripts/migrar.js: era la única tabla sin seguridad por filas
do $$ begin
  if to_regclass('public._migraciones') is not null then
    alter table public._migraciones enable row level security;
    revoke all on public._migraciones from anon, authenticated;
  end if;
end $$;

-- ---------- Archivos por borrar: si el almacenamiento falla, se vuelve a intentar ----------
create table if not exists public.media_por_borrar (
  url text primary key,
  intentos int not null default 0,
  creado_en timestamptz not null default now()
);
alter table public.media_por_borrar enable row level security;
revoke all on public.media_por_borrar from anon, authenticated;

-- ---------- Qué texto aceptó la persona al dar su permiso para publicar ----------
alter table public.usuarios add column if not exists consentimiento_version text;

-- ---------- Quién dio las gracias: para respetar su edad y comuna, y quitar su nombre si borra su cuenta ----------
alter table public.gracias add column if not exists de_usuario_id text references public.usuarios(id) on delete set null;
create index if not exists gracias_de_usuario_idx on public.gracias (de_usuario_id) where de_usuario_id is not null;

-- ---------- Límites: cada intento se guarda lo que dura su ventana (había límites de 24 h y 30 días que se borraban a las 2 h) ----------
alter table public.limites add column if not exists guardar_hasta timestamptz not null default now() + interval '2 hours';
-- Los intentos de entrar se anotan antes de probar; si acierta, se quitan los de ese intento
alter table public.limites add column if not exists intento uuid;
create index if not exists limites_guardar_idx on public.limites (guardar_hasta);

-- ---------- Limpieza cada hora ----------
-- Los borradores de guías los borra el backend (también hay que borrar su audio o video).
create or replace function public.limpiar_saberes()
returns void language sql security invoker set search_path = '' as $$
  delete from public.lecciones where estado = 'borrador' and creado_en < now() - interval '24 hours';
  delete from public.sesiones where vence_en < now() or creado_en < now() - interval '180 days';
  delete from public.limites where guardar_hasta < now();
  delete from public.aprendizajes where creado_en < now() - interval '1 day';
  delete from public.zavu_pendientes where actualizado_en < now() - interval '7 days';
  delete from public.zavu_vistos where creado_en < now() - interval '7 days';
  delete from public.zavu_traspasos where preguntado_en < now() - interval '30 days';
  delete from public.alarmas where creado_en < now() - interval '90 days';
  delete from public.codigos_whatsapp where vence_en < now();
  delete from public.entradas_whatsapp where vence_en < now();
  delete from public.auditoria where creado_en < now() - interval '24 months';
$$;
revoke execute on function public.limpiar_saberes() from public, anon, authenticated;
