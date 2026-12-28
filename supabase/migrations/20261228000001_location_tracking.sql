-- Ubicación y datos del equipo al marcar Entrada/Salida y al iniciar sesión
-- (solo empleadas, no administración) — GPS del navegador si lo autorizan;
-- si no, se intenta por IP como respaldo (ciudad aproximada, sin pedir
-- permiso). Ninguno de los dos bloquea el marcaje/login si falla.
alter table farmalem.time_clock_events
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists location_accuracy_m double precision,
  add column if not exists location_source text check (location_source in ('gps','ip')),
  add column if not exists ip_address text,
  add column if not exists ip_city text,
  add column if not exists ip_region text;

create table farmalem.login_history (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references farmalem.profiles(id) on delete cascade,
  occurred_at timestamptz not null default now(),
  method text not null check (method in ('pin','password')),
  latitude double precision,
  longitude double precision,
  location_accuracy_m double precision,
  location_source text check (location_source in ('gps','ip')),
  ip_address text,
  ip_city text,
  ip_region text,
  user_agent text,
  device_label text
);

create index login_history_employee_occurred_idx on farmalem.login_history (employee_id, occurred_at desc);
