-- Marca manual de "ya se descontó" por empleado y semana de retardos. Si una
-- semana no se marca, su monto se sigue arrastrando (se suma) a las semanas
-- siguientes hasta que administración la marque — para cuando una semana se
-- pagó completa por error y no se quiere perder ese descuento.
create table farmalem.lateness_discounts (
  employee_id uuid not null references farmalem.profiles(id) on delete cascade,
  week_start date not null,
  discounted boolean not null default true,
  discounted_by uuid references farmalem.profiles(id),
  discounted_at timestamptz not null default now(),
  primary key (employee_id, week_start)
);
