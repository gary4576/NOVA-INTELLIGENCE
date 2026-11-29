-- NOVA Intelligence | Bootstrap seguro de contrasenas para Neon
-- Ejecutar SOLO en la base remota nova_intelligence despues de install_neon.sql.
-- CORRECCION: psql \password envia un hash SCRAM; Neon REQUIERE plaintext en ALTER ROLE.
-- Este script genera UNA CLAVE TEMPORAL ALEATORIA DESCONOCIDA para cada rol NOLOGIN
-- y permite LOGIN. NO muestra ni almacena la clave; hay que ROTARLA en Neon Console.
-- Neon Console -> proyecto -> rama production -> Roles -> Reset password.
-- La contrasena definitiva se revela SOLO en el panel de Neon, nunca en GitHub.
-- Seguro de re-ejecutar: omite roles que ya tengan LOGIN (no rota credenciales existentes).
\set ON_ERROR_STOP on
\set ECHO none

SELECT current_database() = 'nova_intelligence' AS db_ok \gset
\if :db_ok
\else
  \echo 'ERROR: debes usar la base nova_intelligence. No se hizo nada.'
  \quit 3
\endif

SELECT count(*) = 3 AS roles_ok
FROM pg_roles WHERE rolname IN ('nova_app','nova_etl','nova_bi') \gset
\if :roles_ok
\else
  \echo 'ERROR: faltan roles. Primero instala database/install_neon.sql.'
  \quit 3
\endif

\echo 'Inicializando roles NOLOGIN con claves temporales aleatorias de un solo uso...'
-- gen_random_uuid() es una funcion incorporada de PostgreSQL moderno.
-- Dos UUID aleatorios producen una clave hexadecimal de alta entropia; la clave
-- temporal no se imprime y debe invalidarse en el panel de Neon inmediatamente.
-- \gexec envia el ALTER ROLE resultante con el literal en claro que Neon exige.
SELECT format(
  'ALTER ROLE %I WITH LOGIN PASSWORD %L',
  rolname,
  md5(gen_random_uuid()::text) || md5(gen_random_uuid()::text)
)
FROM pg_roles
WHERE rolname IN ('nova_app','nova_etl','nova_bi')
  AND NOT rolcanlogin
ORDER BY rolname
\gexec

\echo 'Comprobando que los roles pueden iniciar sesion (claves temporales NO USABLES):'
SELECT rolname, rolcanlogin
FROM pg_roles
WHERE rolname IN ('nova_app','nova_etl','nova_bi')
ORDER BY rolname;

\echo 'OBLIGATORIO: en Neon Console -> Roles -> Reset password, rota los TRES roles.'
\echo 'Guarda sus claves definitivas privadas. No copies credenciales a chats ni GitHub.'
