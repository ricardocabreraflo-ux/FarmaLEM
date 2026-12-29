-- NIP corto de administración, aparte de la contraseña de /admin/login —
-- para confirmar acciones sensibles (p. ej. corregir la hora de un
-- marcaje del reloj checador) sin tener que volver a teclear la contraseña.
alter table farmalem.profiles add column if not exists confirm_pin_hash text;
