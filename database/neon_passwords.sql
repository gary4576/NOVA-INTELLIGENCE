-- NOVA Intelligence | configuración interactiva de cuentas para Neon
-- EJECUTAR SOLO en la base REMOTA nova_intelligence, despues de install.sql:
-- psql "host=HOST_REMOTO port=5432 dbname=nova_intelligence user=neondb_owner sslmode=require" -f database/neon_passwords.sql
--
-- Las contrasenas se escriben en el prompt de psql (NO aqui, NO en GitHub).
-- A diferencia de passwords.sql, esta version no lee pg_authid, que es
-- una tabla de sistema con acceso restringido en algunos servicios gestionados.
\set ON_ERROR_STOP on

SELECT current_database() = 'nova_intelligence' AS db_ok \gset
\if :db_ok
\else
  \echo 'ERROR: conectate a la base remota nova_intelligence. No se cambiaron roles.'
  \quit 3
\endif

-- Estas tres cuentas ya deben existir como NOLOGIN tras install.sql.
SELECT count(*) = 3 AS roles_ok FROM pg_roles
WHERE rolname IN ('nova_app', 'nova_etl', 'nova_bi') \gset
\if :roles_ok
\else
  \echo 'ERROR: primero ejecuta database/install.sql para crear los roles.'
  \quit 3
\endif

\echo 'Introduce 3 contrasenas DISTINTAS y seguras. No las publiques.'
\echo '1/3: cuenta web nova_app'
\password nova_app
\echo '2/3: servicio de importacion/prediccion nova_etl'
\password nova_etl
\echo '3/3: cuenta de solo lectura opcional nova_bi'
\password nova_bi

ALTER ROLE nova_app LOGIN;
ALTER ROLE nova_etl LOGIN;
ALTER ROLE nova_bi LOGIN;

SELECT rolname, rolcanlogin
FROM pg_roles WHERE rolname IN ('nova_app', 'nova_etl', 'nova_bi')
ORDER BY rolname;
\echo 'Listo: guarda las claves en tu gestor de contrasenas, no en SQL.'
