-- NOVA Intelligence | comprobaciones de integracion (aplican tambien despues de importaciones)
-- No modifica datos. No sustituye al verify.sql original de Fase 2.
\set ON_ERROR_STOP on
\pset pager off
\echo '=== Integridad general ==='
SELECT count(*) AS lineas_total,
       count(*) FILTER (WHERE origen_dato = 'SIMULADO') AS lineas_simuladas,
       count(*) FILTER (WHERE origen_dato = 'IMPORTADO') AS lineas_importadas,
       count(DISTINCT numero_documento) AS documentos,
       sum(importe_total) AS ventas_netas,
       sum(cantidad) AS unidades
FROM dw.fact_ventas;
\echo '=== Integridad: cero inconsistencias ==='
WITH checks AS (
  SELECT
  (SELECT count(*) FROM dw.fact_ventas WHERE importe_total <> round(cantidad*precio_unitario-descuento,2)) AS importes_erroneos,
  (SELECT count(*) FROM dw.fact_ventas WHERE origen_dato='IMPORTADO' AND id_importacion IS NULL) AS importados_sin_origen,
  (SELECT count(*) FROM (SELECT numero_documento,linea,count(*) FROM dw.fact_ventas GROUP BY numero_documento,linea HAVING count(*)>1)x) AS lineas_duplicadas,
  (SELECT count(*) FROM (SELECT numero_documento FROM dw.fact_ventas GROUP BY numero_documento HAVING count(DISTINCT id_cliente)>1 OR count(DISTINCT id_fecha)>1 OR count(DISTINCT id_region)>1 OR count(DISTINCT id_vendedor)>1) x) AS documentos_inconsistentes,
  (SELECT abs((SELECT sum(importe_total) FROM dw.fact_ventas)-(SELECT sum(ventas_netas) FROM bi.v_resumen_mensual))) AS diferencia_kpi
)
SELECT *,CASE WHEN importes_erroneos=0 AND importados_sin_origen=0 AND lineas_duplicadas=0 AND documentos_inconsistentes=0 AND diferencia_kpi=0 THEN 'OK' ELSE 'FALLO' END AS veredicto FROM checks;
DO $$
BEGIN
 IF EXISTS(SELECT 1 FROM dw.fact_ventas WHERE importe_total<>round(cantidad*precio_unitario-descuento,2))
 OR EXISTS(SELECT 1 FROM dw.fact_ventas WHERE origen_dato='IMPORTADO' AND id_importacion IS NULL)
 OR EXISTS(SELECT 1 FROM (SELECT numero_documento,linea FROM dw.fact_ventas GROUP BY numero_documento,linea HAVING count(*)>1)x)
 OR EXISTS(SELECT 1 FROM (SELECT numero_documento FROM dw.fact_ventas GROUP BY numero_documento HAVING count(DISTINCT id_cliente)>1 OR count(DISTINCT id_fecha)>1 OR count(DISTINCT id_region)>1 OR count(DISTINCT id_vendedor)>1)x)
 OR (SELECT sum(importe_total) FROM dw.fact_ventas) IS DISTINCT FROM (SELECT sum(ventas_netas) FROM bi.v_resumen_mensual)
 THEN RAISE EXCEPTION 'Verificación de integración fallida'; END IF;
END $$;
\echo '=== Importaciones recientes ==='
SELECT id_importacion,archivo_nombre,estado,total_aceptados,total_rechazados FROM etl.historial_importaciones ORDER BY id_importacion DESC LIMIT 5;
\echo '=== Pronósticos recientes ==='
SELECT id_corrida,nivel,estado,fecha_corte FROM analytics.corridas_modelo ORDER BY id_corrida DESC LIMIT 5;
\echo 'VEREDICTO: INTEGRIDAD GENERAL OK'
