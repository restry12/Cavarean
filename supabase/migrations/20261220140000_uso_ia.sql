-- Cuánto cuesta la IA (auditoría dic. 2026, #18): una fila por llamada a OpenRouter.
-- El panel del equipo muestra el gasto de hoy, el de 7 días y el promedio por guía.
create table if not exists public.uso_ia (
  id bigserial primary key,
  creado_en timestamptz not null default now(),
  modelo text not null,
  ms integer,
  tokens_entrada integer,
  tokens_salida integer,
  costo_usd numeric(12, 6),   -- el que informa OpenRouter (usage.cost); null si no lo informó
  ok boolean not null default true
);
create index if not exists uso_ia_creado_en on public.uso_ia (creado_en);
alter table public.uso_ia enable row level security;
