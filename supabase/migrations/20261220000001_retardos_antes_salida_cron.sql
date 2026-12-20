-- Aviso de "cuánto se te va a descontar por retardos" 1 hora antes de que
-- termine la jornada, en el último día de trabajo de la semana de cada
-- quien (mismo cálculo que el popup de /admin/reloj) — para que ya lo sepan
-- antes de empezar su corte, no hasta que entren a marcar su Salida.
-- Mismo "kind" para los 4 horarios: la función decide a qué turno le toca
-- según la hora real en que corre (ver retardosShiftForNow en
-- src/lib/cron-notifications.ts). Horarios en UTC — Ciudad de México es
-- UTC-6 fijo (sin horario de verano desde 2022).
select cron.schedule(
  'farmalem_retardos_matutino',
  '0 20 * * 1-5', -- lunes a viernes 2:00pm CDMX (termina 3:00pm)
  $$
  select net.http_post(
    url := 'https://farmalem.netlify.app/api/cron/notificaciones?kind=retardos_antes_salida',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', '8e65bf8d12edc8903d6f56acea929b68c55bec315e8b0bab7cc950ef8205ed20'),
    body := '{}'::jsonb
  );
  $$
);

select cron.schedule(
  'farmalem_retardos_vespertino',
  '0 3 * * 2-6', -- lunes a viernes 9:00pm CDMX (termina 10:00pm; martes-sábado 03:00 UTC)
  $$
  select net.http_post(
    url := 'https://farmalem.netlify.app/api/cron/notificaciones?kind=retardos_antes_salida',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', '8e65bf8d12edc8903d6f56acea929b68c55bec315e8b0bab7cc950ef8205ed20'),
    body := '{}'::jsonb
  );
  $$
);

select cron.schedule(
  'farmalem_retardos_finde_sabado',
  '30 2 * * 0', -- sábado 8:30pm CDMX (termina 9:30pm; domingo 02:30 UTC)
  $$
  select net.http_post(
    url := 'https://farmalem.netlify.app/api/cron/notificaciones?kind=retardos_antes_salida',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', '8e65bf8d12edc8903d6f56acea929b68c55bec315e8b0bab7cc950ef8205ed20'),
    body := '{}'::jsonb
  );
  $$
);

select cron.schedule(
  'farmalem_retardos_finde_domingo',
  '0 2 * * 1', -- domingo 8:00pm CDMX (termina 9:00pm; lunes 02:00 UTC)
  $$
  select net.http_post(
    url := 'https://farmalem.netlify.app/api/cron/notificaciones?kind=retardos_antes_salida',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', '8e65bf8d12edc8903d6f56acea929b68c55bec315e8b0bab7cc950ef8205ed20'),
    body := '{}'::jsonb
  );
  $$
);
