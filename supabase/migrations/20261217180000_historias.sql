-- =========================================================
-- SABERES · Historias: audios libres, para escuchar como un podcast, con «me gusta»
-- (No son las lecciones de vida: esas la IA las ordena en 4 partes. Aquí se escucha a la persona.)
-- =========================================================
create table if not exists public.historias (
  id text primary key default 'h-' || substr(md5(random()::text), 1, 12),
  autor_id text references public.usuarios(id) on delete cascade,   -- null: llegó por WhatsApp de alguien sin cuenta
  autor text not null,
  edad int,
  comuna text not null default '',
  titulo text not null,
  resumen text not null default '',
  texto text not null,                       -- lo que dijo, para leerla
  media_url text not null,
  segundos int not null default 0,
  origen text not null default 'web' check (origen in ('web', 'whatsapp')),
  telefono text not null default '',          -- quién la mandó por WhatsApp. Nunca sale al navegador
  estado text not null default 'borrador' check (estado in ('borrador', 'en revisión', 'publicada')),
  revision jsonb,                            -- por qué espera a una persona (igual que en guias). null = se publica sola
  me_gusta int not null default 0,
  avisado int not null default 0,            -- hasta qué total ya se le avisó a la autora (quitar y poner no repite el aviso)
  creado_en timestamptz not null default now(),
  publicada_en timestamptz
);
create index if not exists historias_publicadas_idx on public.historias (estado, publicada_en desc);
create index if not exists historias_autor_idx on public.historias (autor_id);
create index if not exists historias_telefono_idx on public.historias (telefono, creado_en desc) where telefono <> '';
alter table public.historias enable row level security;

-- Uno por persona: «usuario:<id>» con cuenta, «navegador:<uuid>» sin cuenta (como los certificados)
create table if not exists public.historias_me_gusta (
  historia_id text not null references public.historias(id) on delete cascade,
  propietario_clave text not null,
  creado_en timestamptz not null default now(),
  primary key (historia_id, propietario_clave)
);
create index if not exists historias_me_gusta_propietario_idx on public.historias_me_gusta (propietario_clave);
alter table public.historias_me_gusta enable row level security;

-- El reinicio de la demo también limpia las historias
create or replace function public.reiniciar_demo()
returns void language sql security invoker set search_path = '' as $$
  delete from public.certificados;
  delete from public.aprendizajes;
  delete from public.gracias;
  delete from public.lecciones;
  delete from public.historias;
  delete from public.sesiones;
  delete from public.guias where id not in ('g-videollamada','g-estafa','g-pan-amasado','g-tomates','g-boton');
  delete from public.usuarios where id not in ('u-rosa','u-equipo','u-luis','u-carmen');
  update public.guias g set aprendieron = v.n
    from (values ('g-videollamada',58),('g-estafa',41),('g-pan-amasado',34),('g-tomates',21),('g-boton',12)) v(id, n)
    where g.id = v.id;
  update public.usuarios set ensenados = 1;
$$;
revoke execute on function public.reiniciar_demo() from public, anon, authenticated;
