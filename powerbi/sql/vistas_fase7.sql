-- NOVA Intelligence Fase 7 | vistas de Power BI complementarias, NO DESTRUCTIVAS.
-- Ejecutar solo en nova_intelligence mediante psql -U postgres -h localhost -d nova_intelligence -f powerbi/sql/vistas_fase7.sql
\set ON_ERROR_STOP on
SELECT current_database() = 'nova_intelligence' AS db_ok \gset
\if :db_ok
\else
  \echo 'ERROR: este script solo es valido en nova_intelligence.'
  \quit 1
\endif
BEGIN;
CREATE OR REPLACE VIEW bi.v_ventas_mensuales_origen AS
SELECT c.inicio_mes, c.anio, c.mes, f.origen_dato,
       p.id_categoria, k.nombre AS categoria, f.id_region,r.nombre AS region,
       COUNT(*) AS lineas, SUM(f.cantidad) AS unidades,
       SUM(f.importe_total) AS ingresos_netos,
       SUM(f.cantidad*f.precio_unitario) AS ingresos_brutos,
       SUM(f.descuento) AS descuentos
FROM dw.fact_ventas f
JOIN dw.dim_calendario c ON c.id_fecha=f.id_fecha
JOIN dw.dim_producto p ON p.id_producto=f.id_producto
JOIN dw.dim_categoria k ON k.id_categoria=p.id_categoria
JOIN dw.dim_region r ON r.id_region=f.id_region
GROUP BY c.inicio_mes,c.anio,c.mes,f.origen_dato,p.id_categoria,k.nombre,f.id_region,r.nombre;
COMMENT ON VIEW bi.v_ventas_mensuales_origen IS 'Ingresos mensuales por categoria, region y origen; no calcular transacciones sumando grupos.';

CREATE OR REPLACE VIEW bi.v_series_semanales_origen AS
SELECT c.inicio_semana,p.id_producto,p.sku,p.nombre AS producto,
       f.origen_dato,SUM(f.cantidad) AS unidades, SUM(f.importe_total) AS ingresos_netos,
       COUNT(*) AS lineas
FROM dw.fact_ventas f
JOIN dw.dim_calendario c ON c.id_fecha=f.id_fecha
JOIN dw.dim_producto p ON p.id_producto=f.id_producto
GROUP BY c.inicio_semana,p.id_producto,p.sku,p.nombre,f.origen_dato;
COMMENT ON VIEW bi.v_series_semanales_origen IS 'Semanas con ventas observadas; las semanas sin registros no estan materializadas.';

CREATE OR REPLACE VIEW bi.v_evaluacion_modelos AS
SELECT c.id_corrida,c.nivel,c.granularidad,c.estado,c.fecha_corte,
       c.horizonte,COALESCE(c.parametros->>'fuente','NO_DECLARADA') AS fuente,
       c.parametros->>'backtesting' AS metodologia,
       m.id_producto,p.sku,p.nombre AS producto,
       m.id_categoria,k.nombre AS categoria,m.modelo,m.es_linea_base,
       m.datos_suficientes,m.n_prueba,m.mae,m.rmse,m.wape,m.mape,m.supera_linea_base
FROM analytics.metricas_modelo m JOIN analytics.corridas_modelo c ON m.id_corrida=c.id_corrida
LEFT JOIN dw.dim_producto p ON p.id_producto=m.id_producto
LEFT JOIN dw.dim_categoria k ON k.id_categoria=m.id_categoria;
COMMENT ON VIEW bi.v_evaluacion_modelos IS 'Metricas historicas de evaluacion, sin inferir precision futura.';

CREATE OR REPLACE VIEW bi.v_predicciones AS
SELECT c.id_corrida,c.nivel,c.granularidad,c.estado,c.fecha_corte,
       COALESCE(c.parametros->>'fuente','NO_DECLARADA') AS fuente,
       pr.id_producto,p.sku,p.nombre AS producto,
       pr.id_categoria,k.nombre AS categoria,pr.modelo,pr.tipo,pr.periodo,
       pr.valor_real,pr.valor_predicho,pr.limite_inferior,pr.limite_superior
FROM analytics.predicciones pr JOIN analytics.corridas_modelo c ON pr.id_corrida=c.id_corrida
LEFT JOIN dw.dim_producto p ON p.id_producto=pr.id_producto
LEFT JOIN dw.dim_categoria k ON k.id_categoria=pr.id_categoria;
COMMENT ON VIEW bi.v_predicciones IS 'Predicciones por corrida y modelo; tipo PRUEBA o FUTURO.';

CREATE OR REPLACE VIEW bi.v_resumen_etl AS
SELECT date_trunc('month',iniciado_en)::date AS mes,estado,
       COUNT(*) AS importaciones,
       SUM(total_procesados)::bigint AS procesados,
       SUM(total_aceptados)::bigint AS aceptados,
       SUM(total_rechazados)::bigint AS rechazados
FROM etl.historial_importaciones GROUP BY date_trunc('month',iniciado_en)::date,estado;
COMMENT ON VIEW bi.v_resumen_etl IS 'Resultados ETL agregados; sin exponer nombre de archivo ni usuario.';

GRANT SELECT ON bi.v_ventas_mensuales_origen,bi.v_series_semanales_origen,
 bi.v_evaluacion_modelos,bi.v_predicciones,bi.v_resumen_etl TO nova_bi,nova_app;
COMMIT;
\echo 'FASE 7: vistas complementarias creadas y permisos de solo lectura concedidos.'
SELECT table_name FROM information_schema.views WHERE table_schema='bi' ORDER BY table_name;
