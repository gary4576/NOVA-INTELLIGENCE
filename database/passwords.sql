-- =============================================================================
-- NOVA Intelligence | database/passwords.sql
-- Asigna contraseñas a nova_app, nova_etl y nova_bi de forma interactiva.
-- \password pide la clave SIN mostrarla, la cifra en el cliente (SCRAM-SHA-256) y envía el hash:
-- la contraseña no queda en el historial de PowerShell, ni en scripts, ni en logs del servidor.
-- Requisitos: ejecutarlo con psql en una terminal interactiva, después de install.sql.
-- =============================================================================
\set ON_ERROR_STOP on

\echo 'Se pedirán 3 contraseñas (cada una dos veces). No se verán al escribirlas.'
\echo 'Usa 20+ caracteres y guárdalas en un gestor de contraseñas. NUNCA las pegues en el chat ni en Git.'

\password nova_app
\password nova_etl
\password nova_bi

-- Solo se habilita LOGIN si los tres roles quedaron con contraseña SCRAM
SELECT count(*) = 3 AS passwords_ok
FROM pg_authid
WHERE rolname IN ('nova_app', 'nova_etl', 'nova_bi')
  AND rolpassword LIKE 'SCRAM-SHA-256$%' \gset

\if :passwords_ok
  ALTER ROLE nova_app LOGIN;
  ALTER ROLE nova_etl LOGIN;
  ALTER ROLE nova_bi  LOGIN;
  \echo 'OK: los tres roles tienen contraseña SCRAM y LOGIN habilitado.'
\else
  \echo 'ERROR: algún rol quedó sin contraseña SCRAM. LOGIN NO se habilitó. Vuelve a ejecutar este archivo.'
\endif
