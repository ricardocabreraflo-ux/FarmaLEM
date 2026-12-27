-- "Día festivo" ya existía como opción en el formulario de asistencia y en
-- el tipo AttendanceStatus, pero el check de la tabla nunca se actualizó
-- para incluirlo — nadie lo había usado hasta ahora, así que nunca falló
-- visiblemente. Lo agrega para que la sección de Días festivos (y cualquier
-- captura manual con ese estado) funcione.
alter table farmalem.attendance drop constraint attendance_status_check;
alter table farmalem.attendance add constraint attendance_status_check
  check (status = any (array['Asistió','Cubrió turno','Falta','Descanso','Cerrado','Día festivo']));
