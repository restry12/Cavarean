-- =========================================================
-- SABERES · Acceso solo con pago (auditoría 20-12-2026, fase 2)
--   - Cada cuenta tiene un estado de acceso y una fecha «pagado hasta».
--   - Los pagos los registra el equipo desde el panel (primera etapa: pago manual).
--   - Sesiones de 30 días que se renuevan al usarlas; en un aparato compartido
--     se cierran tras 30 minutos sin uso.
--   - Una guía de muestra queda abierta para quien todavía no tiene cuenta.
-- =========================================================

-- ---------- Acceso de cada cuenta ----------
alter table public.usuarios add column if not exists acceso_hasta timestamptz;
alter table public.usuarios add column if not exists estado_acceso text not null default 'pendiente';
alter table public.usuarios drop constraint if exists usuarios_estado_acceso_check;
alter table public.usuarios add constraint usuarios_estado_acceso_check
  check (estado_acceso in ('pendiente', 'activo', 'bloqueado'));
-- Las cuentas que ya existían no quedan afuera de un día para otro: 30 días para regularizar su pago
update public.usuarios set estado_acceso = 'activo', acceso_hasta = now() + interval '30 days'
  where acceso_hasta is null and estado_acceso = 'pendiente' and creado_en < now();
create index if not exists usuarios_acceso_idx on public.usuarios (estado_acceso, acceso_hasta);

-- ---------- Pagos (los anota el equipo; nunca la persona) ----------
create table if not exists public.pagos (
  id text primary key default 'pg-' || substr(md5(random()::text), 1, 12),
  usuario_id text not null references public.usuarios(id) on delete cascade,
  monto int not null check (monto >= 0),
  medio text not null default 'transferencia',
  referencia text not null default '',
  periodo_desde timestamptz not null,
  periodo_hasta timestamptz not null,
  registrado_por text not null default 'equipo',
  creado_en timestamptz not null default now(),
  check (periodo_hasta > periodo_desde)
);
create index if not exists pagos_usuario_idx on public.pagos (usuario_id, creado_en desc);
alter table public.pagos enable row level security;

-- ---------- Sesiones: 30 días que se renuevan, y aparatos compartidos ----------
alter table public.sesiones alter column vence_en set default now() + interval '30 days';
alter table public.sesiones add column if not exists ultimo_uso timestamptz not null default now();
alter table public.sesiones add column if not exists compartida boolean not null default false;
-- Las sesiones de 180 días que ya existían quedan en 30
update public.sesiones set vence_en = least(vence_en, now() + interval '30 days');

-- ---------- Guía de muestra: la única que se ve completa sin cuenta ----------
alter table public.guias add column if not exists muestra boolean not null default false;
update public.guias set muestra = true
  where id = 'g-pan-amasado' and not exists (select 1 from public.guias where muestra);
create unique index if not exists guias_una_muestra_idx on public.guias (muestra) where muestra;

-- ---------- Privacidad: edad y comuna junto a las guías solo si la persona lo permite ----------
alter table public.usuarios add column if not exists mostrar_datos boolean not null default false;
alter table public.usuarios add column if not exists consentimiento_en timestamptz;
