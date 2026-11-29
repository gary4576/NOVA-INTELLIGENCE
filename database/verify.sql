-- =============================================================================
-- NOVA Intelligence | database/verify.sql
-- Comprobaciones de la Fase 2. Ejecutar como postgres DESPUÉS de install.sql y passwords.sql.
-- Termina con un veredicto explícito. Si algo falla, psql sale con error (código ≠ 0).
-- Las pruebas con filas de prueba (TEST-...) limpian sus datos al terminar.
-- =============================================================================
\set ON_ERROR_STOP on
\set QUIET on
\pset pager off
\pset null '(NULL)'
\encoding UTF8

\echo '=== 0. Contexto ==='
SELECT current_database() AS base, current_user AS usuario,
       current_setting('server_version') AS version_servidor,
       current_setting('server_encoding') AS codificacion_servidor;

-- Limpieza de restos de una ejecución anterior interrumpida
DELETE FROM dw.fact_ventas WHERE numero_documento LIKE 'TEST-%';
DELETE FROM auth.usuarios WHERE email LIKE '%@verify.test';
DELETE FROM etl.historial_importaciones WHERE archivo_nombre LIKE 'TEST-%';

DROP TABLE IF EXISTS pg_temp.resultados;
CREATE TEMP TABLE resultados (
  id       integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  seccion  text    NOT NULL,
  prueba   text    NOT NULL,
  esperado text,
  obtenido text,
  ok       boolean NOT NULL
);

-- ---------------------------------------------------------------------------
-- Funciones auxiliares (temporales, desaparecen al cerrar la sesión)
-- ---------------------------------------------------------------------------
-- La sentencia DEBE ser rechazada con ese SQLSTATE y (opcional) esa restricción exacta.
CREATE FUNCTION pg_temp.probar_rechazo(p_prueba text, p_sql text, p_sqlstate text, p_constraint text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql AS $fn$
DECLARE
  v_state text;
  v_cons  text;
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_cons = CONSTRAINT_NAME;
  END;
  INSERT INTO pg_temp.resultados (seccion, prueba, esperado, obtenido, ok)
  VALUES ('4-restricciones', p_prueba,
          p_sqlstate || coalesce(' / ' || p_constraint, ''),
          coalesce(v_state || coalesce(' / ' || v_cons, ''), 'ACEPTADA (debía rechazarse)'),
          coalesce(v_state = p_sqlstate AND (p_constraint IS NULL OR v_cons = p_constraint), false));
END
$fn$;

-- La sentencia DEBE ser aceptada.
CREATE FUNCTION pg_temp.probar_aceptacion(p_prueba text, p_sql text)
RETURNS void LANGUAGE plpgsql AS $fn$
DECLARE
  v_err text;
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    v_err := SQLSTATE || ' ' || SQLERRM;
  END;
  INSERT INTO pg_temp.resultados (seccion, prueba, esperado, obtenido, ok)
  VALUES ('4-restricciones', p_prueba, 'ACEPTADA',
          coalesce('RECHAZADA: ' || v_err, 'ACEPTADA'), v_err IS NULL);
END
$fn$;

-- Ejecuta una consulta COMO el rol indicado; registra si pudo o si recibió "permission denied".
-- Cualquier otro error (tabla inexistente, sintaxis...) corta el script: es un fallo real.
CREATE FUNCTION pg_temp.probar_permiso(p_rol text, p_prueba text, p_sql text, p_esperado boolean)
RETURNS void LANGUAGE plpgsql AS $fn$
DECLARE
  v_puede boolean;
BEGIN
  BEGIN
    EXECUTE format('SET LOCAL ROLE %I', p_rol);
    EXECUTE p_sql;
    v_puede := true;
  EXCEPTION WHEN insufficient_privilege THEN
    v_puede := false;
  END;
  RESET ROLE;
  INSERT INTO pg_temp.resultados (seccion, prueba, esperado, obtenido, ok)
  VALUES ('5-permisos', p_rol || ': ' || p_prueba,
          CASE WHEN p_esperado THEN 'PERMITIDO' ELSE 'DENEGADO' END,
          CASE WHEN v_puede    THEN 'PERMITIDO' ELSE 'DENEGADO' END,
          v_puede = p_esperado);
END
$fn$;

-- Genera un INSERT válido en fact_ventas con valores por defecto correctos; se sobrescribe lo que se prueba.
CREATE FUNCTION pg_temp.insert_fact(p_doc text, p_linea int, p_cant int, p_precio numeric, p_desc numeric,
                                    p_importe numeric, p_origen text DEFAULT 'SIMULADO',
                                    p_id_producto int DEFAULT NULL, p_id_fecha int DEFAULT NULL)
RETURNS text LANGUAGE sql AS $fn$
  SELECT format(
    'INSERT INTO dw.fact_ventas (numero_documento, linea, id_fecha, id_producto, id_cliente, id_vendedor, id_region, cantidad, precio_unitario, descuento, importe_total, origen_dato) VALUES (%L, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %L)',
    p_doc, p_linea,
    coalesce(p_id_fecha,    (SELECT min(id_fecha)    FROM dw.dim_calendario)),
    coalesce(p_id_producto, (SELECT min(id_producto) FROM dw.dim_producto)),
    (SELECT min(id_cliente)  FROM dw.dim_cliente),
    (SELECT min(id_vendedor) FROM dw.dim_vendedor),
    (SELECT min(id_region)   FROM dw.dim_region),
    p_cant, p_precio, p_desc, p_importe, p_origen)
$fn$;

CREATE FUNCTION pg_temp.insert_usuario(p_email text)
RETURNS text LANGUAGE sql AS $fn$
  SELECT format('INSERT INTO auth.usuarios (email, nombre, password_hash, id_rol) VALUES (%L, %L, %L, %s)',
                p_email, 'Usuario de prueba', 'hash-de-prueba', (SELECT min(id_rol) FROM auth.roles))
$fn$;

CREATE FUNCTION pg_temp.insert_historial(p_archivo text, p_sha text, p_estado text DEFAULT 'EN_PROCESO',
                                         p_proc int DEFAULT 0, p_acep int DEFAULT 0, p_rech int DEFAULT 0)
RETURNS text LANGUAGE sql AS $fn$
  SELECT format('INSERT INTO etl.historial_importaciones (archivo_nombre, archivo_sha256, estado, total_procesados, total_aceptados, total_rechazados) VALUES (%L, %L, %L, %s, %s, %s)',
                p_archivo, p_sha, p_estado, p_proc, p_acep, p_rech)
$fn$;

-- ---------------------------------------------------------------------------
-- 1. Estructura
-- ---------------------------------------------------------------------------
INSERT INTO resultados (seccion, prueba, esperado, obtenido, ok)
SELECT '1-estructura', t.prueba, t.esperado::text, t.obtenido::text, t.esperado = t.obtenido
FROM (VALUES
  ('Tablas en auth',      2, (SELECT count(*) FROM information_schema.tables WHERE table_schema = 'auth'      AND table_type = 'BASE TABLE')),
  ('Tablas en dw',        7, (SELECT count(*) FROM information_schema.tables WHERE table_schema = 'dw'        AND table_type = 'BASE TABLE')),
  ('Tablas en etl',       3, (SELECT count(*) FROM information_schema.tables WHERE table_schema = 'etl'       AND table_type = 'BASE TABLE')),
  ('Tablas en analytics', 3, (SELECT count(*) FROM information_schema.tables WHERE table_schema = 'analytics' AND table_type = 'BASE TABLE')),
  ('Vistas en bi',       10, (SELECT count(*) FROM information_schema.tables WHERE table_schema = 'bi'        AND table_type = 'VIEW')),
  ('Claves foráneas (esquemas del proyecto)', 18,
     (SELECT count(*) FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace
      WHERE c.contype = 'f' AND n.nspname IN ('auth', 'dw', 'etl', 'analytics'))),
  ('Índices requeridos que faltan', 0,
     (SELECT count(*) FROM unnest(ARRAY[
        'dw.ix_fact_fecha', 'dw.ix_fact_producto_fecha', 'dw.ix_fact_region_fecha',
        'dw.ix_fact_vendedor_fecha', 'dw.ix_fact_cliente_fecha', 'dw.ix_fact_importacion',
        'dw.uq_fact_documento_linea', 'dw.ix_producto_categoria', 'dw.ix_producto_nombre_trgm',
        'dw.ix_cliente_nombre_trgm', 'auth.ux_usuarios_email', 'auth.ix_usuarios_rol',
        'etl.ux_import_sha256_activo', 'etl.ix_import_usuario', 'etl.ix_errores_importacion',
        'etl.ix_stg_importacion', 'analytics.ix_metricas_corrida', 'analytics.ix_pred_corrida_serie'
      ]) AS x(nombre) WHERE to_regclass(x.nombre) IS NULL))
) AS t(prueba, esperado, obtenido);

-- ---------------------------------------------------------------------------
-- 2. Conteos de catálogos
-- ---------------------------------------------------------------------------
INSERT INTO resultados (seccion, prueba, esperado, obtenido, ok)
SELECT '2-catalogos', t.prueba, t.esperado::text, t.obtenido::text, t.esperado = t.obtenido
FROM (VALUES
  ('Roles de aplicación',                 2,    (SELECT count(*) FROM auth.roles)),
  ('Categorías',                          6,    (SELECT count(*) FROM dw.dim_categoria)),
  ('Productos',                           30,   (SELECT count(*) FROM dw.dim_producto)),
  ('Clientes',                            200,  (SELECT count(*) FROM dw.dim_cliente)),
  ('Vendedores',                          12,   (SELECT count(*) FROM dw.dim_vendedor)),
  ('Regiones',                            6,    (SELECT count(*) FROM dw.dim_region)),
  ('Días en calendario (2023-2027)',      1826, (SELECT count(*) FROM dw.dim_calendario))
) AS t(prueba, esperado, obtenido);

-- ---------------------------------------------------------------------------
-- 3. Datos, integridad y coherencia de KPI
-- ---------------------------------------------------------------------------
WITH tot AS (
  SELECT sum(importe_total) AS ventas, sum(cantidad) AS unidades,
         count(*) AS lineas, count(DISTINCT numero_documento) AS docs
  FROM dw.fact_ventas
)
INSERT INTO resultados (seccion, prueba, esperado, obtenido, ok)
SELECT '3-datos', t.prueba, t.esperado::text, t.obtenido::text, t.esperado IS NOT DISTINCT FROM t.obtenido
FROM tot, LATERAL (VALUES
  ('Hay filas en fact_ventas (1 = sí)', 1, (tot.lineas > 0)::int),
  ('Importes inconsistentes', 0,
     (SELECT count(*) FROM dw.fact_ventas WHERE importe_total <> round(cantidad * precio_unitario - descuento, 2))),
  ('Duplicados (documento, línea)', 0,
     (SELECT count(*) FROM (SELECT 1 FROM dw.fact_ventas GROUP BY numero_documento, linea HAVING count(*) > 1) x)),
  ('Documentos con líneas no contiguas', 0,
     (SELECT count(*) FROM (SELECT 1 FROM dw.fact_ventas GROUP BY numero_documento HAVING max(linea) <> count(*)) x)),
  ('Documentos con más de un cliente/fecha/vendedor/región', 0,
     (SELECT count(*) FROM (SELECT 1 FROM dw.fact_ventas GROUP BY numero_documento
                            HAVING count(DISTINCT id_cliente) > 1 OR count(DISTINCT id_fecha) > 1
                                OR count(DISTINCT id_vendedor) > 1 OR count(DISTINCT id_region) > 1) x)),
  ('Filas SIMULADO sin prefijo SIM-', 0,
     (SELECT count(*) FROM dw.fact_ventas WHERE origen_dato = 'SIMULADO' AND numero_documento NOT LIKE 'SIM-%')),
  ('Filas fuera de 2024-01-01 .. 2026-10-31', 0,
     (SELECT count(*) FROM dw.fact_ventas f JOIN dw.dim_calendario c USING (id_fecha)
      WHERE c.fecha NOT BETWEEN DATE '2024-01-01' AND DATE '2026-10-31')),
  ('Ventas de productos no activos durante 2026', 0,
     (SELECT count(*) FROM dw.fact_ventas f JOIN dw.dim_producto p USING (id_producto)
      JOIN dw.dim_calendario c USING (id_fecha) WHERE p.estado <> 'ACTIVO' AND c.fecha >= DATE '2026-01-01')),
  ('Líneas vendidas el 25-dic o el 1-ene (cierre)', 0,
     (SELECT count(*) FROM dw.fact_ventas f JOIN dw.dim_calendario c USING (id_fecha)
      WHERE (c.mes = 12 AND c.dia_mes = 25) OR (c.mes = 1 AND c.dia_mes = 1))),
  -- Coherencia entre vistas: todas deben sumar lo mismo que la tabla de hechos
  ('Ventas netas: v_resumen_mensual = fact_ventas',        tot.ventas,   (SELECT sum(ventas_netas) FROM bi.v_resumen_mensual)),
  ('Ventas netas: v_ventas_mensuales = fact_ventas',       tot.ventas,   (SELECT sum(ventas_netas) FROM bi.v_ventas_mensuales)),
  ('Ventas netas: v_ventas_semanales_producto = fact_ventas', tot.ventas, (SELECT sum(ventas_netas) FROM bi.v_ventas_semanales_producto)),
  ('Ventas netas: v_ventas_detalle = fact_ventas',         tot.ventas,   (SELECT sum(importe_total) FROM bi.v_ventas_detalle)),
  ('Ventas netas: v_fact_ventas = fact_ventas',            tot.ventas,   (SELECT sum(importe_total) FROM bi.v_fact_ventas)),
  ('Unidades: v_resumen_mensual = fact_ventas',            tot.unidades, (SELECT sum(unidades) FROM bi.v_resumen_mensual)),
  ('Unidades: v_ventas_semanales_producto = fact_ventas',  tot.unidades, (SELECT sum(unidades) FROM bi.v_ventas_semanales_producto)),
  ('Filas: v_ventas_detalle = fact_ventas',                tot.lineas,   (SELECT count(*) FROM bi.v_ventas_detalle)),
  ('Transacciones: suma mensual = documentos distintos',   tot.docs,     (SELECT sum(transacciones) FROM bi.v_resumen_mensual)),
  ('v_ventas_mensuales: neto = bruto - descuentos (diferencia)', 0,
     (SELECT sum(ventas_brutas) - sum(descuentos) - sum(ventas_netas) FROM bi.v_ventas_mensuales)),
  ('Ticket promedio global = ventas / transacciones',
     round(tot.ventas / tot.docs, 2), (SELECT round(sum(ventas_netas) / sum(transacciones), 2) FROM bi.v_resumen_mensual)),
  ('Meses en v_resumen_mensual (2024-01 .. 2026-10)', 34, (SELECT count(*) FROM bi.v_resumen_mensual)),
  -- Crecimiento: recalculado de forma independiente desde la tabla de hechos
  ('Crec. mensual 2026-10 vs 2026-09 (%)',
     (SELECT round(100.0 * (sum(CASE WHEN c.anio_mes = 202610 THEN f.importe_total END)
                          - sum(CASE WHEN c.anio_mes = 202609 THEN f.importe_total END))
                   / NULLIF(sum(CASE WHEN c.anio_mes = 202609 THEN f.importe_total END), 0), 2)
      FROM dw.fact_ventas f JOIN dw.dim_calendario c USING (id_fecha) WHERE c.anio_mes IN (202609, 202610)),
     (SELECT crec_mensual_pct FROM bi.v_resumen_mensual WHERE anio_mes = 202610)),
  ('Crec. interanual 2026-10 vs 2025-10 (%)',
     (SELECT round(100.0 * (sum(CASE WHEN c.anio_mes = 202610 THEN f.importe_total END)
                          - sum(CASE WHEN c.anio_mes = 202510 THEN f.importe_total END))
                   / NULLIF(sum(CASE WHEN c.anio_mes = 202510 THEN f.importe_total END), 0), 2)
      FROM dw.fact_ventas f JOIN dw.dim_calendario c USING (id_fecha) WHERE c.anio_mes IN (202610, 202510)),
     (SELECT crec_interanual_pct FROM bi.v_resumen_mensual WHERE anio_mes = 202610)),
  ('Crec. mensual del primer mes es NULL (1 = sí)', 1,
     (SELECT (crec_mensual_pct IS NULL)::int FROM bi.v_resumen_mensual WHERE anio_mes = 202401)),
  ('Crec. interanual de 2024-12 es NULL (no hay 2023) (1 = sí)', 1,
     (SELECT (crec_interanual_pct IS NULL)::int FROM bi.v_resumen_mensual WHERE anio_mes = 202412)),
  ('Crec. interanual de 2025-01 existe (1 = sí)', 1,
     (SELECT (crec_interanual_pct IS NOT NULL)::int FROM bi.v_resumen_mensual WHERE anio_mes = 202501)),
  -- Plausibilidad de los patrones simulados
  ('Ventas 2025 > ventas 2024 (1 = sí)', 1,
     (SELECT (sum(ventas_netas) FILTER (WHERE anio = 2025) > sum(ventas_netas) FILTER (WHERE anio = 2024))::int
      FROM bi.v_resumen_mensual)),
  ('Venta diaria media del domingo < lunes-viernes (1 = sí)', 1,
     (SELECT (avg(v) FILTER (WHERE dow = 7) < avg(v) FILTER (WHERE dow BETWEEN 1 AND 5))::int
      FROM (SELECT c.dia_semana AS dow, c.fecha, sum(f.importe_total) AS v
            FROM dw.fact_ventas f JOIN dw.dim_calendario c USING (id_fecha)
            GROUP BY c.dia_semana, c.fecha) d)),
  ('Bebidas: febrero 2025 > agosto 2025 (estacionalidad) (1 = sí)', 1,
     (SELECT (sum(ventas_netas) FILTER (WHERE mes = 2) > sum(ventas_netas) FILTER (WHERE mes = 8))::int
      FROM bi.v_ventas_mensuales WHERE categoria = 'Bebidas' AND anio = 2025))
) AS t(prueba, esperado, obtenido);

-- ---------------------------------------------------------------------------
-- 4. Restricciones: cada rechazo debe venir del código y la restricción EXACTOS
-- ---------------------------------------------------------------------------
DO $do$
DECLARE
  v_doc text := (SELECT numero_documento FROM dw.fact_ventas WHERE origen_dato = 'SIMULADO' AND linea = 1 LIMIT 1);
BEGIN
  PERFORM pg_temp.probar_aceptacion('Fila de venta válida es aceptada',
            pg_temp.insert_fact('TEST-VALIDO', 1, 2, 10.00, 0, 20.00));
  PERFORM pg_temp.probar_rechazo('fact: cantidad = 0',
            pg_temp.insert_fact('TEST-0001', 1, 0, 10, 0, 0), '23514', 'ck_fact_cantidad');
  PERFORM pg_temp.probar_rechazo('fact: importe inconsistente',
            pg_temp.insert_fact('TEST-0002', 1, 2, 10, 0, 25), '23514', 'ck_fact_importe');
  PERFORM pg_temp.probar_rechazo('fact: descuento mayor al importe bruto',
            pg_temp.insert_fact('TEST-0003', 1, 1, 10, 15, -5), '23514', 'ck_fact_descuento_max');
  PERFORM pg_temp.probar_rechazo('fact: línea = 0',
            pg_temp.insert_fact('TEST-0004', 0, 1, 10, 0, 10), '23514', 'ck_fact_linea');
  PERFORM pg_temp.probar_rechazo('fact: (documento, línea) duplicado',
            pg_temp.insert_fact(v_doc, 1, 1, 10, 0, 10), '23505', 'uq_fact_documento_linea');
  PERFORM pg_temp.probar_rechazo('fact: producto inexistente (FK)',
            pg_temp.insert_fact('TEST-0005', 1, 1, 10, 0, 10, 'SIMULADO', -1), '23503', 'fact_ventas_id_producto_fkey');
  PERFORM pg_temp.probar_rechazo('fact: fecha inexistente (FK)',
            pg_temp.insert_fact('TEST-0006', 1, 1, 10, 0, 10, 'SIMULADO', NULL, 19000101), '23503', 'fact_ventas_id_fecha_fkey');
  PERFORM pg_temp.probar_rechazo('fact: IMPORTADO sin id_importacion',
            pg_temp.insert_fact('TEST-0007', 1, 1, 10, 0, 10, 'IMPORTADO'), '23514', 'ck_fact_origen_import');

  PERFORM pg_temp.probar_rechazo('usuarios: email inválido',
            pg_temp.insert_usuario('no-es-un-correo'), '23514', 'ck_usuarios_email');
  PERFORM pg_temp.probar_aceptacion('usuarios: email válido es aceptado',
            pg_temp.insert_usuario('Dup@verify.test'));
  PERFORM pg_temp.probar_rechazo('usuarios: email duplicado ignorando mayúsculas',
            pg_temp.insert_usuario('dup@verify.test'), '23505', 'ux_usuarios_email');

  PERFORM pg_temp.probar_rechazo('importación: totales inconsistentes',
            pg_temp.insert_historial('TEST-a.csv', repeat('b', 64), 'EN_PROCESO', 1, 1, 1), '23514', 'ck_import_totales');
  PERFORM pg_temp.probar_rechazo('importación: sha256 inválido',
            pg_temp.insert_historial('TEST-b.csv', 'xyz'), '23514', 'ck_import_sha256');
  PERFORM pg_temp.probar_aceptacion('importación: primer archivo COMPLETADA es aceptado',
            pg_temp.insert_historial('TEST-c.csv', repeat('c', 64), 'COMPLETADA'));
  PERFORM pg_temp.probar_rechazo('importación: mismo archivo COMPLETADA otra vez',
            pg_temp.insert_historial('TEST-d.csv', repeat('c', 64), 'COMPLETADA'), '23505', 'ux_import_sha256_activo');
  PERFORM pg_temp.probar_aceptacion('importación: mismo archivo FALLIDA sí se permite (reintento)',
            pg_temp.insert_historial('TEST-e.csv', repeat('c', 64), 'FALLIDA'));

  PERFORM pg_temp.probar_rechazo('calendario: id_fecha no coincide con la fecha',
            'INSERT INTO dw.dim_calendario (id_fecha, fecha, anio, trimestre, mes, nombre_mes, anio_mes, dia_mes, dia_semana, nombre_dia, semana_iso, anio_iso, inicio_semana, inicio_mes, es_fin_de_semana) VALUES (99990101, DATE ''2030-01-01'', 2030, 1, 1, ''Enero'', 203001, 1, 2, ''Martes'', 1, 2030, DATE ''2029-12-31'', DATE ''2030-01-01'', false)',
            '23514', 'ck_calendario_id');
  PERFORM pg_temp.probar_rechazo('producto: estado inválido',
            'INSERT INTO dw.dim_producto (sku, nombre, id_categoria, precio_lista, estado) VALUES (''TEST-SKU'', ''x'', (SELECT min(id_categoria) FROM dw.dim_categoria), 1, ''XX'')',
            '23514', 'ck_producto_estado');
  PERFORM pg_temp.probar_rechazo('producto: precio negativo',
            'INSERT INTO dw.dim_producto (sku, nombre, id_categoria, precio_lista) VALUES (''TEST-SKU'', ''x'', (SELECT min(id_categoria) FROM dw.dim_categoria), -1)',
            '23514', 'ck_producto_precio');
  PERFORM pg_temp.probar_rechazo('región: nombre duplicado',
            'INSERT INTO dw.dim_region (nombre) VALUES (''Selva'')', '23505', 'uq_region_nombre');
  PERFORM pg_temp.probar_rechazo('cliente: tipo inválido',
            'INSERT INTO dw.dim_cliente (codigo, nombre, tipo) VALUES (''TEST-CLI'', ''x'', ''VIP'')', '23514', 'ck_cliente_tipo');
  PERFORM pg_temp.probar_rechazo('roles: nombre de rol inválido',
            'INSERT INTO auth.roles (nombre) VALUES (''superadmin'')', '23514', 'ck_roles_nombre');
END
$do$;

-- Limpieza de las filas de prueba
DELETE FROM dw.fact_ventas WHERE numero_documento LIKE 'TEST-%';
DELETE FROM auth.usuarios WHERE email LIKE '%@verify.test';
DELETE FROM etl.historial_importaciones WHERE archivo_nombre LIKE 'TEST-%';

-- ---------------------------------------------------------------------------
-- 5. Permisos reales: cada consulta se ejecuta COMO el rol (SET LOCAL ROLE)
-- ---------------------------------------------------------------------------
DO $do$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('nova_bi',  'leer bi.v_ventas_detalle',              'SELECT 1 FROM bi.v_ventas_detalle LIMIT 1',                            true),
    ('nova_bi',  'leer bi.v_fact_ventas',                 'SELECT 1 FROM bi.v_fact_ventas LIMIT 1',                               true),
    ('nova_bi',  'leer dw.fact_ventas (tabla base)',      'SELECT 1 FROM dw.fact_ventas LIMIT 1',                                 false),
    ('nova_bi',  'leer auth.usuarios',                    'SELECT 1 FROM auth.usuarios LIMIT 1',                                  false),
    ('nova_bi',  'leer etl.historial_importaciones',      'SELECT 1 FROM etl.historial_importaciones LIMIT 1',                    false),
    ('nova_app', 'leer dw.fact_ventas',                   'SELECT 1 FROM dw.fact_ventas LIMIT 1',                                 true),
    ('nova_app', 'leer bi.v_resumen_mensual',             'SELECT 1 FROM bi.v_resumen_mensual LIMIT 1',                           true),
    ('nova_app', 'leer auth.usuarios',                    'SELECT 1 FROM auth.usuarios LIMIT 1',                                  true),
    ('nova_app', 'actualizar auth.usuarios',              'UPDATE auth.usuarios SET activo = activo WHERE false',                 true),
    ('nova_app', 'borrar auth.usuarios',                  'DELETE FROM auth.usuarios WHERE false',                                false),
    ('nova_app', 'insertar en dw.fact_ventas',            'INSERT INTO dw.fact_ventas (numero_documento) SELECT NULL::varchar WHERE false', false),
    ('nova_app', 'actualizar dw.dim_producto',            'UPDATE dw.dim_producto SET estado = estado WHERE false',               false),
    ('nova_app', 'insertar en etl.historial_importaciones','INSERT INTO etl.historial_importaciones (archivo_nombre) SELECT NULL::varchar WHERE false', true),
    ('nova_app', 'insertar en etl.errores_importacion',   'INSERT INTO etl.errores_importacion (mensaje) SELECT NULL::text WHERE false', false),
    ('nova_app', 'leer etl.stg_ventas',                   'SELECT 1 FROM etl.stg_ventas LIMIT 1',                                 false),
    ('nova_app', 'leer analytics.predicciones',           'SELECT 1 FROM analytics.predicciones LIMIT 1',                         true),
    ('nova_app', 'insertar en analytics.predicciones',    'INSERT INTO analytics.predicciones (modelo) SELECT NULL::varchar WHERE false', false),
    ('nova_etl', 'leer bi.v_ventas_semanales_producto',   'SELECT 1 FROM bi.v_ventas_semanales_producto LIMIT 1',                 true),
    ('nova_etl', 'leer bi.v_ventas_mensuales',            'SELECT 1 FROM bi.v_ventas_mensuales LIMIT 1',                          true),
    ('nova_etl', 'leer bi.v_resumen_mensual',             'SELECT 1 FROM bi.v_resumen_mensual LIMIT 1',                           true),
    ('nova_etl', 'leer bi.v_ventas_detalle (no necesaria)','SELECT 1 FROM bi.v_ventas_detalle LIMIT 1',                           false),
    ('nova_etl', 'leer bi.v_fact_ventas (no necesaria)',  'SELECT 1 FROM bi.v_fact_ventas LIMIT 1',                               false),
    ('nova_etl', 'leer dw.fact_ventas',                   'SELECT 1 FROM dw.fact_ventas LIMIT 1',                                 true),
    ('nova_etl', 'insertar en dw.fact_ventas',            'INSERT INTO dw.fact_ventas (numero_documento) SELECT NULL::varchar WHERE false', true),
    ('nova_etl', 'actualizar dw.fact_ventas',             'UPDATE dw.fact_ventas SET cantidad = cantidad WHERE false',            false),
    ('nova_etl', 'borrar dw.fact_ventas',                 'DELETE FROM dw.fact_ventas WHERE false',                               false),
    ('nova_etl', 'actualizar dw.dim_producto',            'UPDATE dw.dim_producto SET estado = estado WHERE false',               true),
    ('nova_etl', 'leer auth.usuarios',                    'SELECT 1 FROM auth.usuarios LIMIT 1',                                  false),
    ('nova_etl', 'insertar en etl.errores_importacion',   'INSERT INTO etl.errores_importacion (mensaje) SELECT NULL::text WHERE false', true),
    ('nova_etl', 'borrar de etl.stg_ventas',              'DELETE FROM etl.stg_ventas WHERE false',                               true),
    ('nova_etl', 'borrar etl.historial_importaciones',    'DELETE FROM etl.historial_importaciones WHERE false',                  false),
    ('nova_etl', 'insertar en analytics.predicciones',    'INSERT INTO analytics.predicciones (modelo) SELECT NULL::varchar WHERE false', true),
    ('nova_etl', 'borrar analytics.predicciones',         'DELETE FROM analytics.predicciones WHERE false',                       false)
  ) AS t(rol, prueba, consulta, esperado)
  LOOP
    PERFORM pg_temp.probar_permiso(r.rol, r.prueba, r.consulta, r.esperado);
  END LOOP;
END
$do$;

-- ---------------------------------------------------------------------------
-- 6. Atributos de los roles (requiere haber ejecutado passwords.sql)
-- ---------------------------------------------------------------------------
INSERT INTO resultados (seccion, prueba, esperado, obtenido, ok)
SELECT '6-roles', t.prueba, t.esperado::text, t.obtenido::text, t.esperado = t.obtenido
FROM (VALUES
  ('Roles nova_* con LOGIN habilitado', 3,
     (SELECT count(*) FROM pg_roles WHERE rolname IN ('nova_app', 'nova_etl', 'nova_bi') AND rolcanlogin)),
  ('Roles nova_* con privilegios elevados (super/createdb/createrole/replication/bypassrls)', 0,
     (SELECT count(*) FROM pg_roles WHERE rolname IN ('nova_app', 'nova_etl', 'nova_bi')
        AND (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls))),
  ('Roles nova_* con contraseña SCRAM-SHA-256', 3,
     (SELECT count(*) FROM pg_authid WHERE rolname IN ('nova_app', 'nova_etl', 'nova_bi')
        AND rolpassword LIKE 'SCRAM-SHA-256$%')),
  ('PUBLIC sin permiso CONNECT en la base (1 = sí)', 1,
     (SELECT (d.datacl IS NOT NULL AND NOT EXISTS (SELECT 1 FROM aclexplode(d.datacl) a WHERE a.grantee = 0))::int
      FROM pg_database d WHERE d.datname = current_database())),
  ('nova_bi configurado como solo lectura (1 = sí)', 1,
     (SELECT count(*) FROM pg_db_role_setting s JOIN pg_roles r ON r.oid = s.setrole
      WHERE r.rolname = 'nova_bi' AND s.setconfig @> ARRAY['default_transaction_read_only=on']))
) AS t(prueba, esperado, obtenido);

-- ===========================================================================
-- INFORMACIÓN PARA REVISAR A OJO (no son pruebas automáticas)
-- ===========================================================================
\echo ''
\echo '=== Volumen y rango de las ventas SIMULADAS ==='
SELECT count(*) AS lineas, count(DISTINCT f.numero_documento) AS documentos,
       min(c.fecha) AS primera_fecha, max(c.fecha) AS ultima_fecha,
       count(DISTINCT f.id_producto) AS productos_vendidos, count(DISTINCT f.id_cliente) AS clientes_activos
FROM dw.fact_ventas f JOIN dw.dim_calendario c USING (id_fecha);

\echo '=== KPI globales ==='
SELECT sum(importe_total) AS ventas_netas_pen, sum(cantidad) AS unidades,
       count(DISTINCT numero_documento) AS transacciones,
       round(sum(importe_total) / count(DISTINCT numero_documento), 2) AS ticket_promedio
FROM dw.fact_ventas;

\echo '=== Resumen mensual con crecimiento ==='
SELECT anio_mes, ventas_netas, unidades, transacciones, ticket_promedio, crec_mensual_pct, crec_interanual_pct
FROM bi.v_resumen_mensual ORDER BY anio_mes;

\echo '=== Ventas por año (2026 es parcial: enero a octubre) ==='
SELECT anio, sum(ventas_netas) AS ventas_netas, sum(unidades) AS unidades
FROM bi.v_resumen_mensual GROUP BY anio ORDER BY anio;

\echo '=== Ventas por categoría ==='
SELECT categoria, sum(ventas_netas) AS ventas_netas, sum(unidades) AS unidades
FROM bi.v_ventas_mensuales GROUP BY categoria ORDER BY ventas_netas DESC;

\echo '=== Ventas por región ==='
SELECT region, sum(ventas_netas) AS ventas_netas
FROM bi.v_ventas_mensuales GROUP BY region ORDER BY ventas_netas DESC;

\echo '=== Top 10 productos por ventas netas ==='
SELECT producto, categoria, sum(importe_total) AS ventas_netas, sum(cantidad) AS unidades
FROM bi.v_ventas_detalle GROUP BY producto, categoria ORDER BY ventas_netas DESC LIMIT 10;

\echo '=== 5 productos de menor rendimiento ==='
SELECT producto, categoria, sum(importe_total) AS ventas_netas, sum(cantidad) AS unidades
FROM bi.v_ventas_detalle GROUP BY producto, categoria ORDER BY ventas_netas ASC LIMIT 5;

\echo '=== Bebidas 2025 por mes (debe subir en verano: dic-mar) ==='
SELECT mes, sum(ventas_netas) AS ventas_netas
FROM bi.v_ventas_mensuales WHERE categoria = 'Bebidas' AND anio = 2025 GROUP BY mes ORDER BY mes;

\echo '=== Plan de ejecución: enero 2026 (debería usar ix_fact_fecha u otro índice si resulta más barato) ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT f.id_producto, sum(f.importe_total)
FROM dw.fact_ventas f
WHERE f.id_fecha BETWEEN 20260101 AND 20260131
GROUP BY f.id_producto;

\echo '=== Huella de reproducibilidad (anótala; si reinstalas en otra base y sale igual, los datos son idénticos) ==='
SELECT count(*) AS lineas,
       sum(importe_total) AS ventas_netas,
       md5(string_agg(numero_documento || '|' || linea || '|' || id_producto || '|' || id_cliente || '|' || cantidad || '|' || importe_total,
                      ',' ORDER BY numero_documento COLLATE "C", linea)) AS huella_md5
FROM dw.fact_ventas;

-- ===========================================================================
-- RESULTADO DE TODAS LAS COMPROBACIONES AUTOMÁTICAS
-- ===========================================================================
\echo ''
\echo '=== RESULTADOS ==='
SELECT id, seccion, prueba, esperado, obtenido, CASE WHEN ok THEN 'OK' ELSE 'FALLO' END AS resultado
FROM resultados ORDER BY id;

SELECT count(*) AS pruebas, count(*) FILTER (WHERE ok) AS ok, count(*) FILTER (WHERE NOT ok) AS fallos
FROM resultados;

SELECT (count(*) FILTER (WHERE NOT ok) = 0) AS todo_ok FROM resultados \gset
\if :todo_ok
  \echo '>>> VEREDICTO: TODAS LAS COMPROBACIONES AUTOMÁTICAS PASARON'
\else
  \echo '>>> VEREDICTO: HAY FALLOS. Revisa las filas con resultado FALLO.'
  DO $$ BEGIN RAISE EXCEPTION 'verify.sql: una o más comprobaciones fallaron'; END $$;
\endif
