-- =========================================================
-- SABERES · Cuentas pagadas por una municipalidad, centro o club
--   - Cada organización tiene un código (ej. LAREINA) con cupos y una fecha de término.
--   - La persona llega con el link saberesdetodos.cl/?codigo=LAREINA, o escribe el código.
--   - Usar el código activa la cuenta hasta la fecha del convenio y gasta un cupo.
--   - Cuando el convenio termina, la cuenta queda «vencida» y puede pagar por su cuenta.
-- =========================================================

create table if not exists public.codigos_acceso (
  codigo text primary key check (codigo ~ '^[A-Z0-9]{3,20}$'),
  organizacion text not null check (length(organizacion) between 2 and 80),
  cupos int not null check (cupos > 0),
  usados int not null default 0 check (usados >= 0),
  acceso_hasta timestamptz not null,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  check (usados <= cupos)
);
alter table public.codigos_acceso enable row level security;

-- Quién paga la cuenta: null = la persona; si no, el código de su organización
alter table public.usuarios add column if not exists codigo_acceso text references public.codigos_acceso(codigo) on delete set null;
create index if not exists usuarios_codigo_idx on public.usuarios (codigo_acceso);
