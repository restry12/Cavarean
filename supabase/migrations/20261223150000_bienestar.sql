-- =========================================================
-- SABERES · Medir la soledad (docs/superpowers/specs/2026-12-22-soledad-design.md)
--   - Dato sensible: nada se guarda sin un permiso aparte (usuarios.bienestar_desde). «medicion» no lo da ni lo quita.
--   - Retirar el permiso o borrar la cuenta borra todas las respuestas.
--   - Nadie ve las respuestas de una persona: solo cifras de grupos de 10 o más (backend/src/rutas/bienestar.js).
-- =========================================================
alter table public.usuarios add column if not exists bienestar_desde timestamptz;          -- cuándo aceptó; null: no participa
alter table public.usuarios add column if not exists bienestar_preguntado_en timestamptz;  -- último «Ahora no» (o «No, gracias»)
alter table public.usuarios add column if not exists bienestar_saltos smallint not null default 0;
alter table public.usuarios add column if not exists bienestar_no_invitar boolean not null default false;

-- UCLA de 3 preguntas: 1 casi nunca, 2 a veces, 3 a menudo. Suma de 3 a 9.
create table if not exists public.bienestar (
  id text primary key default 'b-' || gen_random_uuid(),
  usuario_id text not null references public.usuarios(id) on delete cascade,
  falta_compania smallint not null check (falta_compania between 1 and 3),
  dejado_de_lado smallint not null check (dejado_de_lado between 1 and 3),
  lejos smallint not null check (lejos between 1 and 3),
  puntaje smallint not null generated always as (falta_compania + dejado_de_lado + lejos) stored,
  acompana smallint check (acompana between 1 and 3),   -- ¿SABERES le ha ayudado? Desde la segunda vez
  creado_en timestamptz not null default now()
);
create index if not exists bienestar_usuario_idx on public.bienestar (usuario_id, creado_en);
create index if not exists bienestar_fecha_idx on public.bienestar (creado_en);
alter table public.bienestar enable row level security;

-- El resumen que ve el equipo, guardado: se renueva solo con respuestas nuevas de 10 personas o más.
-- Si fuera en vivo, mirarlo antes y después de una respuesta mostraría lo que dijo esa persona.
create table if not exists public.bienestar_resumen (
  id boolean primary key default true check (id),   -- una sola fila
  datos jsonb not null,
  vistos jsonb not null,                            -- por grupo mostrado: cuántas personas y hasta cuándo
  hecho_en timestamptz not null default now()
);
alter table public.bienestar_resumen enable row level security;

-- ---------- Limpieza (cada hora, servidor.js) ----------
create or replace function public.limpiar_bienestar()
returns void language sql security invoker set search_path = '' as $$
  delete from public.bienestar where creado_en < now() - interval '13 months';
  delete from public.bienestar_resumen where hecho_en < now() - interval '13 months';
$$;
revoke execute on function public.limpiar_bienestar() from public, anon, authenticated;
