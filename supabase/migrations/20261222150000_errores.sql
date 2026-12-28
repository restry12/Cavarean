-- =========================================================
-- SABERES · Errores que le pasan a la gente (docs/API.md: /api/error). Los ve el equipo en el panel.
--   - Una fila por error, no por vez: los repetidos suman en «veces».
--   - Nunca guarda lo que la persona dijo o escribió, ni nombres, teléfonos, códigos o llaves
--     (lo limpia backend/src/errores.js antes de guardar).
-- =========================================================
create table if not exists public.errores (
  id text primary key,                      -- huella: el mismo error da siempre el mismo id
  origen text not null check (origen in ('pagina', 'servidor')),
  mensaje text not null check (length(mensaje) <= 300),
  donde text not null default '' check (length(donde) <= 120),      -- archivo:línea
  pantalla text not null default '' check (length(pantalla) <= 60), -- la pantalla, o la ruta si fue en el servidor
  version text not null default '',         -- commit que corría la última vez
  navegador text not null default '',
  veces integer not null default 1,
  primera_vez timestamptz not null default now(),
  ultima_vez timestamptz not null default now(),
  resuelto_en timestamptz,                  -- null = abierto
  reabierto_en timestamptz                  -- volvió a pasar después de «Resuelto»
);
create index if not exists errores_abiertos_idx on public.errores (ultima_vez desc) where resuelto_en is null;
alter table public.errores enable row level security;
