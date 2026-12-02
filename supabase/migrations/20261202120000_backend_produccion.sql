-- =========================================================
-- SABERES · Backend de producción (contrato docs/API.md)
-- Sesiones con token, palabra clave con hash, borradores,
-- gracias, lecciones de vida, límites de intentos y WhatsApp.
-- =========================================================

-- ---------- Palabra clave: solo el hash (scrypt, lo calcula el backend) ----------
alter table public.usuarios add column if not exists clave_hash text not null default '';
alter table public.usuarios drop column if exists palabra_clave;
-- Para entrar se compara solo el primer nombre, sin tildes ni mayúsculas
alter table public.usuarios add column if not exists nombre_busqueda text not null default '';
update public.usuarios set nombre_busqueda = trim(regexp_replace(lower(translate(nombre, 'ÁÉÍÓÚÜáéíóúü', 'AEIOUUaeiouu')), '[^a-z0-9ñ ]+', ' ', 'g'))
  where nombre_busqueda = '';
create index if not exists usuarios_nombre_busqueda_idx on public.usuarios (nombre_busqueda);

-- ---------- Sesiones: se guarda el hash del token, nunca el token ----------
create table if not exists public.sesiones (
  token_hash text primary key,
  usuario_id text not null references public.usuarios(id) on delete cascade,
  creado_en timestamptz not null default now(),
  vence_en timestamptz not null default now() + interval '180 days'
);
create index if not exists sesiones_usuario_idx on public.sesiones (usuario_id);
alter table public.sesiones enable row level security;

-- ---------- Guías: borrador → publicada / en revisión ----------
alter table public.guias drop constraint if exists guias_estado_check;
alter table public.guias add constraint guias_estado_check
  check (estado in ('borrador', 'en revisión', 'publicada'));
alter table public.guias alter column estado set default 'borrador';
alter table public.guias add column if not exists publicada_en timestamptz;
create index if not exists guias_estado_idx on public.guias (estado, creado_en desc);

-- ---------- Gracias que recibe quien enseña ----------
create table if not exists public.gracias (
  id text primary key default 'gr-' || substr(md5(random()::text), 1, 12),
  autor_id text not null references public.usuarios(id) on delete cascade,
  guia_id text references public.guias(id) on delete set null,
  guia text not null,
  nombre text not null,
  edad int,
  comuna text not null default '',
  mensaje text not null,
  creado_en timestamptz not null default now()
);
create index if not exists gracias_autor_idx on public.gracias (autor_id, creado_en desc);
alter table public.gracias enable row level security;

-- ---------- Lecciones de vida ----------
create table if not exists public.lecciones (
  id text primary key default 'l-' || substr(md5(random()::text), 1, 10),
  autor_id text references public.usuarios(id) on delete cascade,
  autor text not null,
  edad int,
  comuna text not null default '',
  titulo text not null,
  situacion text not null,
  hice text not null default '',
  aprendi text not null default '',
  consejo text not null default '',
  etiquetas text[] not null default '{}',
  relato text,
  estado text not null default 'borrador' check (estado in ('borrador', 'publicada')),
  creado_en timestamptz not null default now(),
  publicada_en timestamptz
);
create index if not exists lecciones_publicadas_idx on public.lecciones (estado, publicada_en desc);
create index if not exists lecciones_autor_idx on public.lecciones (autor_id);
alter table public.lecciones enable row level security;

-- ---------- Límites de intentos (registro, entrar, IA, agradecer) ----------
create table if not exists public.limites (
  clave text not null,
  creado_en timestamptz not null default now()
);
create index if not exists limites_clave_idx on public.limites (clave, creado_en desc);
alter table public.limites enable row level security;

-- ---------- WhatsApp (Zavu): estado que antes vivía en memoria ----------
create table if not exists public.zavu_pendientes (
  telefono text primary key,
  titulo text not null default '',
  autor text not null default '',
  actualizado_en timestamptz not null default now()
);
create table if not exists public.zavu_vistos (
  message_id text primary key,
  creado_en timestamptz not null default now()
);
alter table public.zavu_pendientes enable row level security;
alter table public.zavu_vistos enable row level security;

-- ---------- Limpieza (la llama el backend cada hora) ----------
create or replace function public.limpiar_saberes()
returns void language sql security invoker set search_path = '' as $$
  delete from public.guias where estado = 'borrador' and aprendieron = 0 and creado_en < now() - interval '24 hours';
  delete from public.lecciones where estado = 'borrador' and creado_en < now() - interval '24 hours';
  delete from public.sesiones where vence_en < now();
  delete from public.limites where creado_en < now() - interval '2 hours';
  delete from public.aprendizajes where creado_en < now() - interval '1 day';
  delete from public.zavu_pendientes where actualizado_en < now() - interval '7 days';
  delete from public.zavu_vistos where creado_en < now() - interval '7 days';
$$;
revoke execute on function public.limpiar_saberes() from public, anon, authenticated;

-- El reinicio de la demo también limpia lo nuevo
create or replace function public.reiniciar_demo()
returns void language sql security invoker set search_path = '' as $$
  delete from public.certificados;
  delete from public.aprendizajes;
  delete from public.gracias;
  delete from public.lecciones;
  delete from public.sesiones;
  delete from public.guias where id not in ('g-videollamada','g-estafa','g-pan-amasado','g-tomates','g-boton');
  delete from public.usuarios where id not in ('u-rosa','u-equipo','u-luis','u-carmen');
  update public.guias g set aprendieron = v.n
    from (values ('g-videollamada',58),('g-estafa',41),('g-pan-amasado',34),('g-tomates',21),('g-boton',12)) v(id, n)
    where g.id = v.id;
  update public.usuarios set ensenados = 1;
$$;
revoke execute on function public.reiniciar_demo() from public, anon, authenticated;

-- ---------- Almacenamiento de audios y videos (solo en Supabase) ----------
-- Bucket público "media": la página reproduce los cursos con su URL https.
do $$ begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public) values ('media', 'media', true) on conflict (id) do nothing;
  end if;
end $$;
