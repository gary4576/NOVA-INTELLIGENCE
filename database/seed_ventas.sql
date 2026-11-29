-- =============================================================================
-- NOVA Intelligence | database/seed_ventas.sql
-- Ventas 100 % SIMULADAS, deterministas (hash md5, sin random()).
-- Periodo: 2024-01-01 .. 2026-10-31. Documentos: SIM-AAAAMMDD-NNNN. origen_dato = 'SIMULADO'.
-- Patrones incluidos: tendencia general, estacionalidad por categoría, tendencia propia por
-- producto, fines de semana más bajos, cierre 25-dic y 1-ene, outliers (~0,2 %), productos
-- inactivos/descontinuados que dejan de venderse en 2026.
-- Volumen esperado: del orden de 150 mil a 250 mil líneas (el conteo exacto lo da verify.sql).
-- NO abre transacción (la abre install.sql). Re-ejecutable: ON CONFLICT DO NOTHING.
-- Nota: cos()/power() son punto flotante; entre plataformas distintas podría haber diferencias
-- mínimas. verify.sql imprime una huella del contenido para poder compararlo.
-- =============================================================================
SET client_encoding = 'UTF8';

DROP TABLE IF EXISTS pg_temp.tmp_prod;
DROP TABLE IF EXISTS pg_temp.tmp_cli;
DROP TABLE IF EXISTS pg_temp.tmp_ven;

-- Ranking de popularidad de productos (pseudoaleatorio pero fijo) y tendencia anual propia (-25 % .. +25 %)
CREATE TEMP TABLE tmp_prod AS
SELECT row_number() OVER (ORDER BY etl.fn_pseudo_aleatorio('rank|' || p.sku), p.sku) AS rk,
       p.id_producto,
       p.precio_lista,
       p.estado,
       k.nombre AS categoria,
       ((etl.fn_pseudo_aleatorio('tend|' || p.sku) - 0.5) * 0.5)::float8 AS tendencia_anual
FROM dw.dim_producto p
JOIN dw.dim_categoria k ON k.id_categoria = p.id_categoria;

CREATE TEMP TABLE tmp_cli AS
SELECT row_number() OVER (ORDER BY id_cliente) AS rk, id_cliente, tipo FROM dw.dim_cliente;

CREATE TEMP TABLE tmp_ven AS
SELECT row_number() OVER (ORDER BY id_vendedor) AS rk, id_vendedor FROM dw.dim_vendedor;

WITH params AS (
  SELECT (SELECT count(*) FROM tmp_prod)::int AS n_prod,
         (SELECT count(*) FROM tmp_cli)::int  AS n_cli,
         (SELECT count(*) FROM tmp_ven)::int  AS n_ven
),
-- 1) Documentos por día: base * día de semana * estacionalidad * tendencia * ruido
dias AS (
  SELECT c.id_fecha, c.fecha, c.mes,
         (c.fecha - DATE '2024-01-01') AS n_dia,
         CASE WHEN (c.mes = 12 AND c.dia_mes = 25) OR (c.mes = 1 AND c.dia_mes = 1) THEN 0
              ELSE round(
                     120
                     * (CASE c.dia_semana WHEN 7 THEN 0.40 WHEN 6 THEN 0.80 WHEN 5 THEN 1.10 ELSE 1.00 END)
                     * (1 + 0.15 * cos(2 * pi() * (c.mes - 12) / 12.0))
                     * (1 + 0.10 * (c.fecha - DATE '2024-01-01') / 365.0)
                     * (0.85 + 0.30 * etl.fn_pseudo_aleatorio('dia|' || c.id_fecha))
                   )::int
         END AS n_docs
  FROM dw.dim_calendario c
  WHERE c.fecha BETWEEN DATE '2024-01-01' AND DATE '2026-10-31'
),
docs AS (
  SELECT d.id_fecha, d.fecha, d.mes, d.n_dia,
         'SIM-' || to_char(d.fecha, 'YYYYMMDD') || '-' || lpad(g.n::text, 4, '0') AS numero_documento,
         etl.fn_pseudo_aleatorio('cli|' || d.id_fecha || '|' || g.n) AS u_cli,
         etl.fn_pseudo_aleatorio('ven|' || d.id_fecha || '|' || g.n) AS u_ven,
         etl.fn_pseudo_aleatorio('reg|' || d.id_fecha || '|' || g.n) AS u_reg,
         etl.fn_pseudo_aleatorio('nln|' || d.id_fecha || '|' || g.n) AS u_nl
  FROM dias d
  CROSS JOIN LATERAL generate_series(1, d.n_docs) AS g(n)
),
-- 2) Atributos a nivel de documento (cliente, vendedor y región iguales en todas sus líneas)
docs_attr AS (
  SELECT dc.*, pa.n_prod,
         (1 + floor(pa.n_cli * power(dc.u_cli, 1.5)))::int AS rk_cli,
         (1 + floor(pa.n_ven * power(dc.u_ven, 1.3)))::int AS rk_ven,
         CASE WHEN dc.u_reg < 0.38 THEN 'Lima Metropolitana'
              WHEN dc.u_reg < 0.55 THEN 'Costa Norte'
              WHEN dc.u_reg < 0.68 THEN 'Costa Sur'
              WHEN dc.u_reg < 0.80 THEN 'Sierra Centro'
              WHEN dc.u_reg < 0.91 THEN 'Sierra Sur'
              ELSE 'Selva' END AS region_nombre,
         (1 + floor(6 * dc.u_nl))::int AS n_lineas
  FROM docs dc CROSS JOIN params pa
),
-- 3) Líneas candidatas (1..6 por documento); luego se adelgazan según estacionalidad y tendencia
lineas AS (
  SELECT da.*, l.n AS linea_cand,
         LEAST((1 + floor(da.n_prod * power(
               etl.fn_pseudo_aleatorio('prd|' || da.numero_documento || '|' || l.n), 1.8)))::int,
               da.n_prod) AS rk_prod,
         etl.fn_pseudo_aleatorio('qty|' || da.numero_documento || '|' || l.n) AS u_qty,
         etl.fn_pseudo_aleatorio('prc|' || da.numero_documento || '|' || l.n) AS u_prc,
         etl.fn_pseudo_aleatorio('dsc|' || da.numero_documento || '|' || l.n) AS u_dsc,
         etl.fn_pseudo_aleatorio('kee|' || da.numero_documento || '|' || l.n) AS u_keep,
         etl.fn_pseudo_aleatorio('out|' || da.numero_documento || '|' || l.n) AS u_out
  FROM docs_attr da
  CROSS JOIN LATERAL generate_series(1, da.n_lineas) AS l(n)
)
INSERT INTO dw.fact_ventas
  (numero_documento, linea, id_fecha, id_producto, id_cliente, id_vendedor, id_region,
   cantidad, precio_unitario, descuento, importe_total, id_importacion, origen_dato)
SELECT li.numero_documento,
       (row_number() OVER (PARTITION BY li.numero_documento ORDER BY li.linea_cand))::smallint AS linea,
       li.id_fecha,
       p.id_producto,
       c.id_cliente,
       v.id_vendedor,
       r.id_region,
       q.cantidad,
       q.precio_unitario,
       d.descuento,
       round(q.cantidad * q.precio_unitario - d.descuento, 2) AS importe_total,
       NULL::integer AS id_importacion,
       'SIMULADO'    AS origen_dato
FROM lineas li
JOIN tmp_prod p ON p.rk = li.rk_prod
JOIN tmp_cli  c ON c.rk = li.rk_cli
JOIN tmp_ven  v ON v.rk = li.rk_ven
JOIN dw.dim_region r ON r.nombre = li.region_nombre
-- factor = estacionalidad por categoría * tendencia propia del producto
CROSS JOIN LATERAL (
  SELECT (CASE p.categoria
            WHEN 'Bebidas'             THEN 1 + 0.35 * cos(2 * pi() * (li.mes - 2)  / 12.0)   -- pico en verano
            WHEN 'Snacks y Golosinas'  THEN 1 + 0.30 * cos(2 * pi() * (li.mes - 12) / 12.0)   -- pico en diciembre
            WHEN 'Abarrotes'           THEN 1 + 0.12 * cos(2 * pi() * (li.mes - 12) / 12.0)
            WHEN 'Lácteos y Derivados' THEN 1 + 0.05 * cos(2 * pi() * (li.mes - 7)  / 12.0)
            WHEN 'Limpieza del Hogar'  THEN 1 + 0.08 * cos(2 * pi() * (li.mes - 4)  / 12.0)
            ELSE 1.0::float8
          END)
         * GREATEST(0.2::float8, 1 + p.tendencia_anual * li.n_dia / 365.0) AS factor
) f
CROSS JOIN LATERAL (
  SELECT GREATEST(1,
           round( (1 + floor(power(li.u_qty, 2) * 12))
                  * (CASE c.tipo WHEN 'MAYORISTA' THEN 3 WHEN 'CORPORATIVO' THEN 2 ELSE 1 END)
                  * (CASE WHEN li.u_out < 0.002 THEN 8 ELSE 1 END) ))::int AS cantidad,
         round((p.precio_lista * (1 + 0.03 * li.n_dia / 365.0)           -- inflación simulada 3 % anual
                * (0.97 + 0.06 * li.u_prc))::numeric, 2)                 AS precio_unitario,
         (CASE c.tipo WHEN 'MAYORISTA' THEN 0.04 WHEN 'CORPORATIVO' THEN 0.07 ELSE 0.0 END
          + CASE WHEN li.u_dsc < 0.10 THEN 0.05 ELSE 0.0 END)             AS tasa_desc
) q
CROSS JOIN LATERAL (
  SELECT round(q.cantidad * q.precio_unitario * q.tasa_desc, 2) AS descuento
) d
WHERE li.u_keep < f.factor / 2.5
  AND (p.estado = 'ACTIVO' OR li.fecha < DATE '2026-01-01')   -- inactivos/descontinuados dejan de venderse en 2026
ON CONFLICT DO NOTHING;

DROP TABLE IF EXISTS pg_temp.tmp_prod;
DROP TABLE IF EXISTS pg_temp.tmp_cli;
DROP TABLE IF EXISTS pg_temp.tmp_ven;
