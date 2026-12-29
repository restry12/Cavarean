-- =========================================================
-- SABERES · Medición de uso y de aprendizaje (docs/superpowers/specs/2026-12-22-trackers-design.md)
--   - El navegador manda totales acumulados por visita; la base guarda el mayor (repetir no cuenta doble).
--   - Nunca se guarda la IP, el user-agent completo ni lo que la persona dice o busca.
--   - Quien no quiere participar: usuarios.medicion = false (y se borra lo suyo).
--   - Se guarda 13 meses y se borra con la cuenta.
-- =========================================================
alter table public.usuarios add column if not exists medicion boolean not null default true;

-- ---------- Uso ----------
create table if not exists public.visitas (
  id uuid primary key,                       -- lo inventa el navegador
  usuario_id text references public.usuarios(id) on delete cascade,   -- null: sin sesión (se adopta al entrar)
  inicio timestamptz not null default now(),
  ultimo timestamptz not null default now(), -- última vez que creció el tiempo activo
  activo_ms int not null default 0 check (activo_ms >= 0),
  aparato text check (aparato in ('celular', 'tablet', 'computador')),
  letra smallint not null default 0 check (letra between 0 and 2),
  voz boolean,
  voz_lenta boolean
);
create index if not exists visitas_inicio_idx on public.visitas (inicio);
create index if not exists visitas_usuario_idx on public.visitas (usuario_id, inicio desc);
alter table public.visitas enable row level security;

create table if not exists public.visita_pantallas (
  visita_id uuid not null references public.visitas(id) on delete cascade,
  pantalla text not null,
  activo_ms int not null default 0 check (activo_ms >= 0),
  primary key (visita_id, pantalla)
);
alter table public.visita_pantallas enable row level security;

create table if not exists public.guia_sesiones (
  id uuid primary key,
  visita_id uuid not null references public.visitas(id) on delete cascade,
  usuario_id text references public.usuarios(id) on delete cascade,
  guia_id text not null references public.guias(id) on delete cascade,
  inicio timestamptz not null default now(),
  ultimo timestamptz not null default now(),
  activo_ms int not null default 0 check (activo_ms >= 0),
  pasos_total smallint not null default 0,
  paso_max smallint not null default 0,
  ayudas smallint not null default 0,
  terminada_en timestamptz
);
create index if not exists guia_sesiones_inicio_idx on public.guia_sesiones (inicio);
create index if not exists guia_sesiones_visita_idx on public.guia_sesiones (visita_id);
create index if not exists guia_sesiones_usuario_idx on public.guia_sesiones (usuario_id, inicio desc);
create index if not exists guia_sesiones_guia_idx on public.guia_sesiones (guia_id, inicio desc);
alter table public.guia_sesiones enable row level security;

create table if not exists public.guia_pasos (
  sesion_id uuid not null references public.guia_sesiones(id) on delete cascade,
  paso smallint not null check (paso >= 1),  -- se numeran desde 1
  activo_ms int not null default 0 check (activo_ms >= 0),
  ayudas smallint not null default 0,
  primary key (sesion_id, paso)
);
alter table public.guia_pasos enable row level security;

create table if not exists public.historia_sesiones (
  id uuid primary key,
  visita_id uuid not null references public.visitas(id) on delete cascade,
  usuario_id text references public.usuarios(id) on delete cascade,
  historia_id text not null references public.historias(id) on delete cascade,
  inicio timestamptz not null default now(),
  ultimo timestamptz not null default now(),
  escuchado_ms int not null default 0 check (escuchado_ms >= 0),
  hasta_pct smallint not null default 0 check (hasta_pct between 0 and 100)
);
create index if not exists historia_sesiones_inicio_idx on public.historia_sesiones (inicio);
create index if not exists historia_sesiones_visita_idx on public.historia_sesiones (visita_id);
create index if not exists historia_sesiones_usuario_idx on public.historia_sesiones (usuario_id, inicio desc);
create index if not exists historia_sesiones_historia_idx on public.historia_sesiones (historia_id, inicio desc);
alter table public.historia_sesiones enable row level security;

create table if not exists public.eventos_uso (
  id uuid primary key,
  visita_id uuid not null references public.visitas(id) on delete cascade,
  usuario_id text references public.usuarios(id) on delete cascade,
  tipo text not null check (tipo in ('registro_empezado', 'registro_terminado', 'ensenar_empezado', 'ensenar_publicado', 'busqueda_sin_resultado')),
  creado_en timestamptz not null default now()
);
create index if not exists eventos_uso_tipo_idx on public.eventos_uso (tipo, creado_en);
create index if not exists eventos_uso_visita_idx on public.eventos_uso (visita_id);
create index if not exists eventos_uso_usuario_idx on public.eventos_uso (usuario_id, creado_en desc);
alter table public.eventos_uso enable row level security;

-- ---------- Aprendizaje ----------
-- antes/despues: 1 a 5 · comprension/recuerdo*: 0 a 100 · practica: 0 o 1. Manda la primera respuesta.
create table if not exists public.respuestas_aprendizaje (
  id text primary key default 'r-' || gen_random_uuid(),
  usuario_id text not null references public.usuarios(id) on delete cascade,
  guia_id text not null references public.guias(id) on delete cascade,
  momento text not null check (momento in ('antes', 'despues', 'comprension', 'practica', 'recuerdo7', 'recuerdo30')),
  valor smallint not null check (valor between 0 and 100),
  creado_en timestamptz not null default now(),
  unique (usuario_id, guia_id, momento)
);
create index if not exists respuestas_aprendizaje_fecha_idx on public.respuestas_aprendizaje (creado_en);
create index if not exists respuestas_aprendizaje_guia_idx on public.respuestas_aprendizaje (guia_id, momento);
alter table public.respuestas_aprendizaje enable row level security;

-- Lo que respondió «Ahora no»: no se insiste
create table if not exists public.seguimiento_saltado (
  usuario_id text not null references public.usuarios(id) on delete cascade,
  guia_id text not null references public.guias(id) on delete cascade,
  momento text not null check (momento in ('antes', 'despues', 'comprension', 'practica', 'recuerdo7', 'recuerdo30')),
  creado_en timestamptz not null default now(),
  primary key (usuario_id, guia_id, momento)
);
create index if not exists seguimiento_saltado_guia_idx on public.seguimiento_saltado (guia_id);
alter table public.seguimiento_saltado enable row level security;

-- ---------- Limpieza (cada hora, servidor.js) ----------
-- Las filas hijas de cada visita se van con ella
create or replace function public.limpiar_medicion()
returns void language sql security invoker set search_path = '' as $$
  delete from public.visitas where inicio < now() - interval '13 months';
  delete from public.respuestas_aprendizaje where creado_en < now() - interval '13 months';
  delete from public.seguimiento_saltado where creado_en < now() - interval '13 months';
$$;
revoke execute on function public.limpiar_medicion() from public, anon, authenticated;
