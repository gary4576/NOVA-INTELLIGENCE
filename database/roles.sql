-- =============================================================================
-- NOVA Intelligence | database/roles.sql
-- Roles de BD con mínimo privilegio. NO contiene ni maneja contraseñas
-- (eso lo hace database/passwords.sql). Se puede re-ejecutar sin riesgo.
-- NO abre transacción (la abre install.sql).
-- =============================================================================

-- 1. Crear roles SIN LOGIN y sin contraseña (se habilitan en passwords.sql)
SELECT format('CREATE ROLE %I NOLOGIN', r)
FROM unnest(ARRAY['nova_app', 'nova_etl', 'nova_bi']) AS r
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) \gexec

ALTER ROLE nova_app NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
ALTER ROLE nova_etl NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
ALTER ROLE nova_bi  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;

-- Power BI: solo lectura y con tiempo máximo por consulta
ALTER ROLE nova_bi SET default_transaction_read_only = on;
ALTER ROLE nova_bi SET statement_timeout = '120s';

-- 2. Solo estos roles pueden conectarse a esta base
SELECT format('REVOKE ALL ON DATABASE %I FROM PUBLIC', current_database()) \gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO nova_app, nova_etl, nova_bi', current_database()) \gexec

-- 3. Partir de cero (así el resultado no depende de ejecuciones anteriores)
REVOKE ALL ON ALL TABLES    IN SCHEMA auth, dw, etl, analytics, bi FROM nova_app, nova_etl, nova_bi;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA auth, dw, etl, analytics, bi FROM nova_app, nova_etl, nova_bi;
REVOKE ALL ON SCHEMA auth, dw, etl, analytics, bi FROM nova_app, nova_etl, nova_bi;

-- ---------------- nova_app: backend Node.js ----------------
GRANT USAGE ON SCHEMA auth, dw, etl, analytics, bi TO nova_app;
GRANT SELECT                 ON auth.roles    TO nova_app;
GRANT SELECT, INSERT, UPDATE ON auth.usuarios TO nova_app;          -- sin DELETE: baja lógica (activo)
GRANT SELECT ON ALL TABLES IN SCHEMA dw, analytics, bi TO nova_app;
GRANT SELECT, INSERT, UPDATE ON etl.historial_importaciones TO nova_app;
GRANT SELECT                 ON etl.errores_importacion     TO nova_app;
SELECT format('GRANT USAGE ON SEQUENCE %s TO nova_app', pg_get_serial_sequence('auth.usuarios', 'id_usuario')) \gexec
SELECT format('GRANT USAGE ON SEQUENCE %s TO nova_app', pg_get_serial_sequence('etl.historial_importaciones', 'id_importacion')) \gexec

-- ---------------- nova_etl: servicio Python (ETL y pronóstico) ----------------
GRANT USAGE ON SCHEMA dw, etl, analytics, bi TO nova_etl;
GRANT SELECT, INSERT, UPDATE ON dw.dim_categoria, dw.dim_producto, dw.dim_cliente,
                                dw.dim_vendedor, dw.dim_region TO nova_etl;
GRANT SELECT          ON dw.dim_calendario TO nova_etl;
GRANT SELECT, INSERT  ON dw.fact_ventas    TO nova_etl;             -- sin UPDATE/DELETE de hechos
GRANT SELECT, INSERT, UPDATE ON etl.historial_importaciones TO nova_etl;
GRANT SELECT, INSERT         ON etl.errores_importacion     TO nova_etl;
GRANT SELECT, INSERT, DELETE ON etl.stg_ventas              TO nova_etl;   -- limpieza del staging
GRANT SELECT, INSERT, UPDATE ON analytics.corridas_modelo   TO nova_etl;
GRANT SELECT, INSERT         ON analytics.metricas_modelo, analytics.predicciones TO nova_etl;
-- Solo las vistas necesarias para validación, pronóstico y comparación mensual:
GRANT SELECT ON bi.v_ventas_semanales_producto, bi.v_ventas_mensuales, bi.v_resumen_mensual TO nova_etl;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA dw, etl, analytics TO nova_etl;

-- ---------------- nova_bi: Power BI Desktop ----------------
GRANT USAGE  ON SCHEMA bi TO nova_bi;
GRANT SELECT ON ALL TABLES IN SCHEMA bi TO nova_bi;                 -- incluye vistas

-- Nota: no se usan ALTER DEFAULT PRIVILEGES a propósito. Cada vista nueva requiere un GRANT
-- explícito aquí y re-ejecutar este archivo.
