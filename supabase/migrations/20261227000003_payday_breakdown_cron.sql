-- Aviso del desglose completo de pago (sueldo semanal, descuento por
-- retardo y total a pagar) 2 horas antes de que termine la jornada, en el
-- último día de trabajo de la semana de cada quien — 1 hora más temprano
-- que el aviso de solo retardos (farmalem_retardos_*), para darles más
-- tiempo de verlo con calma. Mismo "kind" para los 4 horarios: la función
-- decide a qué turno le toca según la hora real en que corre (ver
-- paydayShiftForNow en src/lib/cron-notifications.ts). Horarios en UTC —
-- Ciudad de México es UTC-6 fijo (sin horario de verano desde 2022).
select cron.schedule(
  'farmalem_payday_matutino',
  '0 19 * * 1-5', -- lunes a viernes 1:00pm CDMX (termina 3:00pm)
  $$
  select net.http_post(
    url := 'https://farmalem.netlify.app/api/cron/notificaciones?kind=payday_breakdown',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', '8e65bf8d12edc8903d6f56acea929b68c55bec315e8b0bab7cc950ef8205ed20'),
    body := '{}'::jsonb
  );
  $$
);

select cron.schedule(
  'farmalem_payday_vespertino',
  '0 2 * * 2-6', -- lunes a viernes 8:00pm CDMX (termina 10:00pm; martes-sábado 02:00 UTC)
  $$
  select net.http_post(
    url := 'https://farmalem.netlify.app/api/cron/notificaciones?kind=payday_breakdown',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', '8e65bf8d12edc8903d6f56acea929b68c55bec315e8b0bab7cc950ef8205ed20'),
    body := '{}'::jsonb
  );
  $$
);

select cron.schedule(
  'farmalem_payday_finde_sabado',
  '30 1 * * 0', -- sábado 7:30pm CDMX (termina 9:30pm; domingo 01:30 UTC)
  $$
  select net.http_post(
    url := 'https://farmalem.netlify.app/api/cron/notificaciones?kind=payday_breakdown',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', '8e65bf8d12edc8903d6f56acea929b68c55bec315e8b0bab7cc950ef8205ed20'),
    body := '{}'::jsonb
  );
  $$
);

select cron.schedule(
  'farmalem_payday_finde_domingo',
  '0 1 * * 1', -- domingo 7:00pm CDMX (termina 9:00pm; lunes 01:00 UTC)
  $$
  select net.http_post(
    url := 'https://farmalem.netlify.app/api/cron/notificaciones?kind=payday_breakdown',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', '8e65bf8d12edc8903d6f56acea929b68c55bec315e8b0bab7cc950ef8205ed20'),
    body := '{}'::jsonb
  );
  $$
);
