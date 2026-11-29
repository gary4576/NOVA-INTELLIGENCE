-- =============================================================================
-- NOVA Intelligence | database/reset.sql
-- BORRA todos los esquemas del proyecto y sus datos. SOLO DESARROLLO.
-- Protecciones: solo funciona en la base nova_intelligence y exige escribir una frase.
-- No lo invoca ningún otro script. Los roles nova_* y sus contraseñas NO se borran.
-- =============================================================================
\set ON_ERROR_STOP on

SELECT current_database() = 'nova_intelligence' AS db_ok \gset
\if :db_ok
\else
  \echo 'ERROR: este script solo opera sobre la base nova_intelligence. No se hizo nada.'
  \quit
\endif

\echo '*** ADVERTENCIA: se eliminarán los esquemas auth, dw, etl, analytics y bi con TODOS sus datos. ***'
\prompt 'Escribe exactamente  BORRAR NOVA  y pulsa Enter (cualquier otra cosa cancela): ' confirmacion

SELECT (:'confirmacion' = 'BORRAR NOVA') AS confirmado \gset
\if :confirmado
  DROP SCHEMA IF EXISTS bi, analytics, etl, dw, auth CASCADE;
  \echo 'Esquemas eliminados. Para reinstalar: database/install.sql'
\else
  \echo 'Cancelado. No se borró nada.'
\endif
