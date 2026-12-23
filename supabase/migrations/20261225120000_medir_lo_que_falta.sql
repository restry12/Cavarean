-- =========================================================
-- SABERES · Lo que no se estaba midiendo (lo que no se mide no se recupera hacia atrás)
--   - Por dónde llega cada visita, y algunos momentos más de la página.
--   - Qué pasa con cada mensaje de WhatsApp. Nunca lo que dice ni el número.
--   - Cambios de las cuentas: convenio, tarjeta, pago a medias, cuenta borrada.
--   - La voz y la transcripción (ElevenLabs), que no se anotaban junto al resto de la IA.
-- =========================================================

-- ---------- Por dónde llegó ----------
alter table public.visitas add column if not exists origen text;
alter table public.visitas add column if not exists campana text;
alter table public.visitas drop constraint if exists visitas_origen_check;
alter table public.visitas add constraint visitas_origen_check
  check (origen in ('directo', 'buscador', 'redes', 'whatsapp', 'convenio', 'compartido', 'campana', 'otro'));
alter table public.visitas drop constraint if exists visitas_campana_check;
alter table public.visitas add constraint visitas_campana_check check (campana ~ '^[a-z0-9_-]{1,40}$');

-- ---------- Más momentos ----------
alter table public.eventos_uso drop constraint if exists eventos_uso_tipo_check;
alter table public.eventos_uso add constraint eventos_uso_tipo_check check (tipo in (
  'registro_empezado', 'registro_terminado', 'ensenar_empezado', 'ensenar_publicado', 'busqueda_sin_resultado',
  'busqueda_con_resultado', 'limite_gratis', 'microfono_fallo', 'sin_conexion', 'certificado_descargado'));

-- ---------- WhatsApp: un mensaje recibido, qué era y en qué terminó ----------
create table if not exists public.mensajes_whatsapp (
  id uuid primary key default gen_random_uuid(),
  usuario_id text references public.usuarios(id) on delete cascade,   -- null: sin cuenta verificada
  tipo text not null check (tipo in ('texto', 'audio', 'video', 'otro')),
  resultado text not null check (resultado in ('guia', 'historia', 'entrar', 'saludo', 'cambio', 'traspaso',
    'sin_cuenta', 'limite', 'no_se_entendio', 'no_permitido', 'error')),
  ms int check (ms >= 0),                    -- cuánto demoró SABERES en responder
  creado_en timestamptz not null default now()
);
create index if not exists mensajes_whatsapp_fecha_idx on public.mensajes_whatsapp (creado_en);
create index if not exists mensajes_whatsapp_usuario_idx on public.mensajes_whatsapp (usuario_id, creado_en desc);
alter table public.mensajes_whatsapp enable row level security;

-- ---------- Cambios de las cuentas ----------
-- Si la persona borra su cuenta, la fila queda sin ella: solo la fecha, qué pasó, la organización y el monto.
create table if not exists public.movimientos_cuenta (
  id uuid primary key default gen_random_uuid(),
  usuario_id text references public.usuarios(id) on delete set null,
  tipo text not null check (tipo in ('convenio', 'pago_empezado', 'pago_anulado', 'pago_rechazado',
    'tarjeta_inscrita', 'tarjeta_quitada', 'cuenta_borrada', 'pago_de_cuenta_borrada')),
  codigo text references public.codigos_acceso(codigo) on delete set null,
  plan text check (plan in ('Gratis', 'Convenio', 'Persona')),
  monto int check (monto >= 0),
  creado_en timestamptz not null default now()
);
create index if not exists movimientos_cuenta_fecha_idx on public.movimientos_cuenta (creado_en);
create index if not exists movimientos_cuenta_usuario_idx on public.movimientos_cuenta (usuario_id);
alter table public.movimientos_cuenta enable row level security;

do $$ begin
  revoke all on public.mensajes_whatsapp, public.movimientos_cuenta from anon, authenticated;
end $$;

-- ---------- IA: qué servicio fue ----------
-- unidades: letras que se pasaron a voz, o segundos de audio que se pasaron a texto
alter table public.uso_ia add column if not exists servicio text not null default 'texto';
alter table public.uso_ia add column if not exists unidades int;
alter table public.uso_ia drop constraint if exists uso_ia_servicio_check;
alter table public.uso_ia add constraint uso_ia_servicio_check check (servicio in ('texto', 'voz', 'transcripcion'));

-- ---------- Limpieza (cada hora, servidor.js) ----------
create or replace function public.limpiar_medicion()
returns void language sql security invoker set search_path = '' as $$
  delete from public.visitas where inicio < now() - interval '13 months';
  delete from public.respuestas_aprendizaje where creado_en < now() - interval '13 months';
  delete from public.seguimiento_saltado where creado_en < now() - interval '13 months';
  delete from public.mensajes_whatsapp where creado_en < now() - interval '13 months';
$$;
revoke execute on function public.limpiar_medicion() from public, anon, authenticated;
