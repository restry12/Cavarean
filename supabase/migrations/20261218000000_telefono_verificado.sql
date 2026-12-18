-- El teléfono que se escribe al registrarse no se verifica. Se verifica cuando la persona responde «SÍ»
-- desde ese teléfono por WhatsApp. Hasta entonces, lo que mande por WhatsApp no queda a nombre de la cuenta.
alter table public.usuarios add column if not exists telefono_verificado boolean not null default false;

-- A qué cuenta se le ofreció el traspaso y cuándo (para no preguntar más de una vez al día)
create table if not exists public.zavu_traspasos (
  telefono text primary key,
  cuenta_id text references public.usuarios(id) on delete cascade,
  preguntado_en timestamptz not null default now()
);
alter table public.zavu_traspasos enable row level security;
