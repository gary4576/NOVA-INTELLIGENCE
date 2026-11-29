-- =============================================================================
-- NOVA Intelligence | database/install_neon.sql
-- Instalación atómica (una sola transacción: todo o nada).
-- Uso, desde la raíz del proyecto:
--   psql -U postgres -h localhost -d nova_intelligence -f database/install.sql
-- No crea la base de datos (ya existe). No contiene contraseñas.
-- Se niega a correr si ya hay una instalación: NO destruye ni modifica datos existentes.
-- =============================================================================
\set ON_ERROR_STOP on
\set QUIET on
\encoding UTF8

-- Guarda 1: base correcta
SELECT current_database() = 'nova_intelligence' AS db_ok \gset
\if :db_ok
\else
  \echo 'ERROR: debes conectarte a la base nova_intelligence (-d nova_intelligence). No se hizo nada.'
  \quit
\endif

-- Guarda 2: no pisar una instalación existente (ni parcial)
SELECT EXISTS (SELECT 1 FROM pg_namespace
               WHERE nspname IN ('auth', 'dw', 'etl', 'analytics', 'bi')) AS ya_instalada \gset
\if :ya_instalada
  \echo 'ERROR: ya existen esquemas de NOVA (auth/dw/etl/analytics/bi). No se modificó nada.'
  \echo 'Si quieres reinstalar desde cero (SE BORRAN LOS DATOS) usa database/reset.sql.'
  \quit
\endif

\echo '>> Instalando en una sola transacción (seed_ventas puede tardar de segundos a un par de minutos)...'
BEGIN;
\ir schema.sql
\echo '   [1/5] schema.sql ok'
\ir seed.sql
\echo '   [2/5] seed.sql ok'
\ir seed_ventas.sql
\echo '   [3/5] seed_ventas.sql ok'
\ir views.sql
\echo '   [4/5] views.sql ok'
\ir roles_neon.sql
\echo '   [5/5] roles_neon.sql ok'
COMMIT;

ANALYZE;

\echo '>> Instalación confirmada (COMMIT). Resumen rápido:'
SELECT (SELECT count(*) FROM dw.dim_producto)  AS productos,
       (SELECT count(*) FROM dw.dim_cliente)   AS clientes,
       (SELECT count(*) FROM dw.fact_ventas)   AS lineas_de_venta_simuladas;
\echo '>> Siguiente paso: psql ... -f database/neon_passwords.sql   y luego   database/verify.sql'
