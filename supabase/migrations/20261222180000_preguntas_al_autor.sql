-- =========================================================
-- SABERES · Preguntarle al autor: contesta la persona que hizo la guía, y la respuesta queda en la guía
-- Cada pregunta está en un solo estado (ver docs/API.md). El autor es siempre el de la guía: no se repite aquí.
-- =========================================================
create table if not exists public.preguntas (
  id text primary key default 'q-' || substr(md5(random()::text), 1, 12),
  guia_id text not null references public.guias(id) on delete cascade,
  de_id text references public.usuarios(id) on delete set null,   -- null: borró su cuenta y la respuesta quedó sin su nombre
  pregunta text not null check (pregunta <> ''),
  respuesta text not null default '',
  estado text not null default 'esperando' check (estado in ('esperando', 'respondida', 'oculta')),
  oculta_por text check (oculta_por in ('revision', 'autor', 'equipo')),
  revision jsonb,                                                 -- por qué la mira el equipo (igual que en guias)
  creado_en timestamptz not null default now(),
  respondida_en timestamptz,
  vista_en timestamptz,                                           -- cuándo quien preguntó vio la respuesta
  check ((estado = 'oculta') = (oculta_por is not null)),
  check (estado <> 'esperando' or respuesta = ''),
  check (estado <> 'respondida' or respuesta <> '')
);
-- Una sola pregunta sin contestar por persona y guía (también si dos toques llegan a la vez)
create unique index if not exists preguntas_una_sin_contestar_idx on public.preguntas (guia_id, de_id)
  where respuesta = '' and (estado = 'esperando' or oculta_por = 'revision');
create index if not exists preguntas_guia_idx on public.preguntas (guia_id, estado, respondida_en desc);
create index if not exists preguntas_de_idx on public.preguntas (de_id, creado_en desc);
alter table public.preguntas enable row level security;

-- El reinicio de la demo también limpia las preguntas
create or replace function public.reiniciar_demo()
returns void language sql security invoker set search_path = '' as $$
  delete from public.preguntas;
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
