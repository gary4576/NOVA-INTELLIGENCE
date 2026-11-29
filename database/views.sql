-- =============================================================================
-- NOVA Intelligence | database/views.sql
-- Capa bi: usada por backend (lecturas), ETL/predicción (3 vistas) y Power BI.
-- Convención: importe_total = venta NETA (después de descuento).
-- Las vistas se ejecutan con los permisos de su dueño (comportamiento por defecto),
-- por eso los roles de lectura no necesitan acceso a las tablas base.
-- NO abre transacción (la abre install.sql).
-- =============================================================================
SET client_encoding = 'UTF8';

-- ---- Vistas en estrella para Power BI (una por tabla, sin columnas técnicas) ----
CREATE OR REPLACE VIEW bi.v_fact_ventas AS
SELECT f.id_venta, f.numero_documento, f.linea, f.id_fecha, f.id_producto, f.id_cliente,
       f.id_vendedor, f.id_region, f.cantidad, f.precio_unitario, f.descuento,
       (f.cantidad * f.precio_unitario) AS importe_bruto,
       f.importe_total, f.origen_dato
FROM dw.fact_ventas f;

CREATE OR REPLACE VIEW bi.v_dim_calendario AS
SELECT id_fecha, fecha, anio, trimestre, mes, nombre_mes, anio_mes, dia_mes, dia_semana,
       nombre_dia, semana_iso, anio_iso, inicio_semana, inicio_mes, es_fin_de_semana
FROM dw.dim_calendario;

CREATE OR REPLACE VIEW bi.v_dim_producto AS
SELECT p.id_producto, p.sku, p.nombre, p.id_categoria, k.nombre AS categoria,
       p.precio_lista, p.stock_actual, p.estado
FROM dw.dim_producto p
JOIN dw.dim_categoria k ON k.id_categoria = p.id_categoria;

CREATE OR REPLACE VIEW bi.v_dim_cliente AS
SELECT id_cliente, codigo, nombre, tipo FROM dw.dim_cliente;

CREATE OR REPLACE VIEW bi.v_dim_vendedor AS
SELECT id_vendedor, codigo, nombre, activo FROM dw.dim_vendedor;

CREATE OR REPLACE VIEW bi.v_dim_region AS
SELECT id_region, nombre FROM dw.dim_region;

-- ---- Vista desnormalizada: listado/detalle de ventas del backend ----
CREATE OR REPLACE VIEW bi.v_ventas_detalle AS
SELECT f.id_venta, f.numero_documento, f.linea,
       c.fecha, c.anio, c.trimestre, c.mes, c.nombre_mes, c.anio_mes, c.semana_iso, c.inicio_semana,
       p.id_producto, p.sku, p.nombre AS producto,
       k.id_categoria, k.nombre AS categoria,
       cl.id_cliente, cl.codigo AS cliente_codigo, cl.nombre AS cliente, cl.tipo AS tipo_cliente,
       v.id_vendedor, v.nombre AS vendedor,
       r.id_region, r.nombre AS region,
       f.cantidad, f.precio_unitario, f.descuento,
       (f.cantidad * f.precio_unitario) AS importe_bruto,
       f.importe_total, f.origen_dato
FROM dw.fact_ventas f
JOIN dw.dim_calendario c  ON c.id_fecha     = f.id_fecha
JOIN dw.dim_producto   p  ON p.id_producto  = f.id_producto
JOIN dw.dim_categoria  k  ON k.id_categoria = p.id_categoria
JOIN dw.dim_cliente    cl ON cl.id_cliente  = f.id_cliente
JOIN dw.dim_vendedor   v  ON v.id_vendedor  = f.id_vendedor
JOIN dw.dim_region     r  ON r.id_region    = f.id_region;

-- ---- Agregado mensual por categoría y región (gráficos y pronóstico mensual) ----
-- No incluye "transacciones": COUNT(DISTINCT documento) no es aditivo entre grupos.
CREATE OR REPLACE VIEW bi.v_ventas_mensuales AS
SELECT c.anio_mes, c.inicio_mes, c.anio, c.mes,
       k.id_categoria, k.nombre AS categoria,
       r.id_region,    r.nombre AS region,
       count(*)                            AS lineas,
       sum(f.cantidad)                     AS unidades,
       sum(f.cantidad * f.precio_unitario) AS ventas_brutas,
       sum(f.descuento)                    AS descuentos,
       sum(f.importe_total)                AS ventas_netas
FROM dw.fact_ventas f
JOIN dw.dim_calendario c ON c.id_fecha     = f.id_fecha
JOIN dw.dim_producto   p ON p.id_producto  = f.id_producto
JOIN dw.dim_categoria  k ON k.id_categoria = p.id_categoria
JOIN dw.dim_region     r ON r.id_region    = f.id_region
GROUP BY c.anio_mes, c.inicio_mes, c.anio, c.mes, k.id_categoria, k.nombre, r.id_region, r.nombre;

-- ---- KPI mensuales globales con crecimiento (JOIN por mes: no supone meses continuos) ----
CREATE OR REPLACE VIEW bi.v_resumen_mensual AS
WITH m AS (
  SELECT c.anio_mes, c.inicio_mes, c.anio, c.mes,
         sum(f.importe_total)               AS ventas_netas,
         sum(f.cantidad)                    AS unidades,
         count(DISTINCT f.numero_documento) AS transacciones
  FROM dw.fact_ventas f
  JOIN dw.dim_calendario c ON c.id_fecha = f.id_fecha
  GROUP BY c.anio_mes, c.inicio_mes, c.anio, c.mes
)
SELECT m.anio_mes, m.inicio_mes, m.anio, m.mes,
       m.ventas_netas, m.unidades, m.transacciones,
       round(m.ventas_netas / NULLIF(m.transacciones, 0), 2) AS ticket_promedio,
       round(100.0 * (m.ventas_netas - pm.ventas_netas) / NULLIF(pm.ventas_netas, 0), 2) AS crec_mensual_pct,
       round(100.0 * (m.ventas_netas - pa.ventas_netas) / NULLIF(pa.ventas_netas, 0), 2) AS crec_interanual_pct
FROM m
LEFT JOIN m pm ON pm.inicio_mes = (m.inicio_mes - INTERVAL '1 month')::date
LEFT JOIN m pa ON pa.inicio_mes = (m.inicio_mes - INTERVAL '1 year')::date;

-- ---- Serie semanal por producto: insumo del módulo de pronóstico ----
-- OJO: las semanas sin ventas NO aparecen; Python debe reindexar con ceros.
CREATE OR REPLACE VIEW bi.v_ventas_semanales_producto AS
SELECT c.inicio_semana,
       p.id_producto, p.sku, p.nombre AS producto,
       k.id_categoria, k.nombre AS categoria,
       sum(f.cantidad)      AS unidades,
       sum(f.importe_total) AS ventas_netas,
       count(*)             AS lineas
FROM dw.fact_ventas f
JOIN dw.dim_calendario c ON c.id_fecha     = f.id_fecha
JOIN dw.dim_producto   p ON p.id_producto  = f.id_producto
JOIN dw.dim_categoria  k ON k.id_categoria = p.id_categoria
GROUP BY c.inicio_semana, p.id_producto, p.sku, p.nombre, k.id_categoria, k.nombre;

COMMENT ON VIEW bi.v_resumen_mensual IS 'KPI mensuales globales: ventas netas, unidades, transacciones, ticket y crecimiento.';
COMMENT ON VIEW bi.v_ventas_semanales_producto IS 'Serie semanal por producto (sin semanas vacías). Insumo de pronóstico.';
