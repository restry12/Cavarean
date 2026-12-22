-- =========================================================
-- SABERES · Pago con tarjeta (Webpay Oneclick de Transbank)
--   - La persona inscribe su tarjeta UNA vez en la página de Transbank (SABERES nunca ve los números).
--   - Transbank nos devuelve un tbk_user: con él se cobra $9.990 cada mes, sin pedirle nada.
--   - Cada intento de cobro queda anotado (si el servidor se cae a mitad, se revisa con Transbank).
-- =========================================================

-- Inscripciones en curso: el token que Transbank entrega mientras la persona está en su página
create table if not exists public.tarjeta_inscripciones (
  token text primary key,
  usuario_id text not null references public.usuarios(id) on delete cascade,
  creado_en timestamptz not null default now()
);
alter table public.tarjeta_inscripciones enable row level security;

-- La tarjeta inscrita de cada cuenta (una por cuenta). Solo el tipo y los 4 últimos números.
create table if not exists public.tarjetas (
  usuario_id text primary key references public.usuarios(id) on delete cascade,
  tbk_user text not null,
  tipo text not null default '',
  ultimos4 text not null default '',
  fallos int not null default 0,          -- cobros seguidos que el banco rechazó
  proximo_intento timestamptz,             -- no antes de esta hora (reintentos y candado entre servidores)
  creado_en timestamptz not null default now()
);
alter table public.tarjetas enable row level security;

-- Cada cobro que se le pide a Transbank
create table if not exists public.cobros (
  orden text primary key,                  -- buy_order (máx. 26 caracteres)
  usuario_id text references public.usuarios(id) on delete set null,
  monto int not null,
  estado text not null default 'enviando' check (estado in ('enviando', 'pagado', 'rechazado', 'fallido')),
  codigo_respuesta int,
  autorizacion text not null default '',
  creado_en timestamptz not null default now()
);
create index if not exists cobros_estado_idx on public.cobros (estado, creado_en);
alter table public.cobros enable row level security;
