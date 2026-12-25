-- =========================================================
-- SABERES · Saber cómo está, por WhatsApp (backend/src/cuidado.js)
-- Una persona mayor acepta que cada mañana le preguntemos cómo está y que se lo contemos a UN familiar.
-- Los dos escribieron primero. Lo que ella dijo se manda y se borra; de cada día queda solo sí, no o no dijo, por 30 días.
-- =========================================================
create table if not exists public.cuidados (
  id uuid primary key default gen_random_uuid(),
  clave text not null unique,                     -- va en el link que el familiar le reenvía
  familiar_tel text not null,
  familiar_nombre text not null default '',
  mayor_tel text,
  mayor_nombre text not null default '',
  estado text not null default 'invitado' check (estado in ('invitado', 'preguntando', 'activo', 'terminado')),
  hora smallint not null default 10 check (hora between 8 and 19), -- hora de Chile
  paso text check (paso in ('como', 'comida', 'remedios', 'converso')), -- qué se le preguntó y falta que conteste
  paso_en timestamptz,
  recordado boolean not null default false,
  callar boolean not null default false,          -- hoy pidió que no se contara
  callar_dia date,                                -- lo pidió antes del saludo de ese día
  aviso_dia date,                                 -- último día en que salió un aviso urgente
  dichos jsonb not null default '{}',             -- lo de hoy, solo hasta que se manda
  mayor_escribio_en timestamptz,                  -- WhatsApp deja texto libre 24 h desde su último mensaje
  familiar_escribio_en timestamptz not null default now(),
  pendiente jsonb not null default '[]',          -- novedades que esperan a que el familiar escriba: [{texto, urgente, en}]
  publicar_hasta timestamptz,                     -- hasta cuándo sus audios van a SABERES y no a esto (escribió PUBLICAR)
  aceptado_en timestamptz,                        -- se le escribe desde el día siguiente
  terminado_en timestamptz,
  creado_en timestamptz not null default now(),
  check (mayor_tel is null or mayor_tel <> familiar_tel)
);
-- A una persona la acompaña un solo vínculo a la vez
create unique index if not exists cuidados_mayor_idx on public.cuidados (mayor_tel) where mayor_tel is not null;
create index if not exists cuidados_familiar_idx on public.cuidados (familiar_tel);

create table if not exists public.cuidado_dias (
  cuidado_id uuid not null references public.cuidados(id) on delete cascade,
  dia date not null,
  contesto boolean not null default false,
  contado boolean not null default false,         -- false: ella no quiso que se contara; el familiar solo sabe que contestó
  comida text not null default 'no dijo' check (comida in ('sí', 'no', 'no dijo')),
  remedios text not null default 'no dijo' check (remedios in ('sí', 'no', 'no se acuerda', 'no dijo')),
  converso text not null default 'no dijo' check (converso in ('sí', 'no', 'no dijo')),
  primary key (cuidado_id, dia)
);
-- Terminó hace poco: por 24 horas sus audios no se publican sin que escriba PUBLICAR (puede venir en camino una respuesta)
create table if not exists public.cuidado_despedidas (telefono text primary key, hasta timestamptz not null);
alter table public.cuidado_despedidas enable row level security;
alter table public.cuidados enable row level security;
alter table public.cuidado_dias enable row level security;
revoke all on public.cuidados, public.cuidado_dias, public.cuidado_despedidas from anon, authenticated;
