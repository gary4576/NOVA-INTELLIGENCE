-- =============================================================================
-- NOVA Intelligence | database/seed.sql
-- Catálogos y dimensiones. TODOS LOS DATOS SON SIMULADOS (Comercial Nova S.A.C. es ficticia).
-- No crea usuarios: el primer admin se crea con un script de backend (Fase 3).
-- NO abre transacción (la abre install.sql). Re-ejecutable (ON CONFLICT DO NOTHING).
-- =============================================================================
SET client_encoding = 'UTF8';

INSERT INTO auth.roles (nombre, descripcion) VALUES
  ('admin',    'Administra usuarios, importaciones y pronósticos; incluye permisos de analista'),
  ('analista', 'Consulta dashboard, ventas, productos, análisis y predicciones')
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO dw.dim_region (nombre) VALUES
  ('Lima Metropolitana'), ('Costa Norte'), ('Costa Sur'),
  ('Sierra Centro'), ('Sierra Sur'), ('Selva')
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO dw.dim_categoria (nombre) VALUES
  ('Abarrotes'), ('Bebidas'), ('Lácteos y Derivados'),
  ('Limpieza del Hogar'), ('Cuidado Personal'), ('Snacks y Golosinas')
ON CONFLICT (nombre) DO NOTHING;

-- 30 productos genéricos (sin marcas reales). Precios en PEN, ficticios.
INSERT INTO dw.dim_producto (sku, nombre, id_categoria, precio_lista, stock_actual, estado)
SELECT v.sku, v.nombre, k.id_categoria, v.precio,
       CASE WHEN v.estado = 'DESCONTINUADO' THEN 0
            ELSE (20 + floor(etl.fn_pseudo_aleatorio('stock|' || v.sku) * 480))::int END,
       v.estado
FROM (VALUES
  ('NOV-ABA-001', 'Arroz Extra 5 kg',               'Abarrotes',           24.90, 'ACTIVO'),
  ('NOV-ABA-002', 'Aceite Vegetal 1 L',             'Abarrotes',            9.50, 'ACTIVO'),
  ('NOV-ABA-003', 'Azúcar Rubia 1 kg',              'Abarrotes',            4.20, 'ACTIVO'),
  ('NOV-ABA-004', 'Fideos Spaghetti 500 g',         'Abarrotes',            3.80, 'ACTIVO'),
  ('NOV-ABA-005', 'Atún en Aceite 170 g',           'Abarrotes',            6.50, 'ACTIVO'),
  ('NOV-BEB-001', 'Agua Mineral 625 ml',            'Bebidas',              1.80, 'ACTIVO'),
  ('NOV-BEB-002', 'Gaseosa Cola 1.5 L',             'Bebidas',              6.90, 'ACTIVO'),
  ('NOV-BEB-003', 'Jugo de Naranja 1 L',            'Bebidas',              5.60, 'ACTIVO'),
  ('NOV-BEB-004', 'Bebida Energizante 473 ml',      'Bebidas',              5.90, 'DESCONTINUADO'),
  ('NOV-BEB-005', 'Té Helado Durazno 500 ml',       'Bebidas',              3.20, 'ACTIVO'),
  ('NOV-LAC-001', 'Leche Evaporada 400 g',          'Lácteos y Derivados',  4.30, 'ACTIVO'),
  ('NOV-LAC-002', 'Yogurt Natural 1 L',             'Lácteos y Derivados',  8.90, 'ACTIVO'),
  ('NOV-LAC-003', 'Queso Fresco 250 g',             'Lácteos y Derivados',  9.80, 'ACTIVO'),
  ('NOV-LAC-004', 'Mantequilla 200 g',              'Lácteos y Derivados',  8.40, 'ACTIVO'),
  ('NOV-LAC-005', 'Leche Entera UHT 1 L',           'Lácteos y Derivados',  5.10, 'ACTIVO'),
  ('NOV-LIM-001', 'Detergente en Polvo 2 kg',       'Limpieza del Hogar',  19.90, 'ACTIVO'),
  ('NOV-LIM-002', 'Lavavajilla 750 ml',             'Limpieza del Hogar',   7.50, 'ACTIVO'),
  ('NOV-LIM-003', 'Lejía 1 L',                      'Limpieza del Hogar',   4.50, 'ACTIVO'),
  ('NOV-LIM-004', 'Limpiatodo 900 ml',              'Limpieza del Hogar',   6.20, 'INACTIVO'),
  ('NOV-LIM-005', 'Papel Higiénico 12 rollos',      'Limpieza del Hogar',  14.90, 'ACTIVO'),
  ('NOV-CUI-001', 'Shampoo 400 ml',                 'Cuidado Personal',    15.90, 'ACTIVO'),
  ('NOV-CUI-002', 'Jabón de Tocador x3',            'Cuidado Personal',     7.90, 'ACTIVO'),
  ('NOV-CUI-003', 'Pasta Dental 100 ml',            'Cuidado Personal',     6.80, 'ACTIVO'),
  ('NOV-CUI-004', 'Desodorante Roll-on 50 ml',      'Cuidado Personal',    11.50, 'ACTIVO'),
  ('NOV-CUI-005', 'Crema Corporal 400 ml',          'Cuidado Personal',    18.90, 'ACTIVO'),
  ('NOV-SNA-001', 'Galletas de Vainilla Pack x6',   'Snacks y Golosinas',   5.50, 'ACTIVO'),
  ('NOV-SNA-002', 'Papas Fritas 150 g',             'Snacks y Golosinas',   6.00, 'ACTIVO'),
  ('NOV-SNA-003', 'Chocolate en Barra 100 g',       'Snacks y Golosinas',   4.80, 'ACTIVO'),
  ('NOV-SNA-004', 'Caramelos Surtidos 400 g',       'Snacks y Golosinas',   9.20, 'ACTIVO'),
  ('NOV-SNA-005', 'Maní Salado 200 g',              'Snacks y Golosinas',   7.40, 'ACTIVO')
) AS v(sku, nombre, categoria, precio, estado)
JOIN dw.dim_categoria k ON k.nombre = v.categoria
ON CONFLICT (sku) DO NOTHING;

-- 200 clientes simulados
INSERT INTO dw.dim_cliente (codigo, nombre, tipo)
SELECT 'CLI-' || lpad(g::text, 4, '0'),
       'Cliente Simulado ' || lpad(g::text, 4, '0'),
       CASE WHEN etl.fn_pseudo_aleatorio('tipo|' || g) < 0.70 THEN 'MINORISTA'
            WHEN etl.fn_pseudo_aleatorio('tipo|' || g) < 0.92 THEN 'MAYORISTA'
            ELSE 'CORPORATIVO' END
FROM generate_series(1, 200) AS g
ON CONFLICT (codigo) DO NOTHING;

-- 12 vendedores simulados
INSERT INTO dw.dim_vendedor (codigo, nombre)
SELECT 'VEN-' || lpad(g::text, 2, '0'),
       'Vendedor Simulado ' || lpad(g::text, 2, '0')
FROM generate_series(1, 12) AS g
ON CONFLICT (codigo) DO NOTHING;

-- Calendario 2023-01-01 .. 2027-12-31
INSERT INTO dw.dim_calendario
  (id_fecha, fecha, anio, trimestre, mes, nombre_mes, anio_mes, dia_mes,
   dia_semana, nombre_dia, semana_iso, anio_iso, inicio_semana, inicio_mes, es_fin_de_semana)
SELECT to_char(d, 'YYYYMMDD')::int,
       d::date,
       extract(year    FROM d)::smallint,
       extract(quarter FROM d)::smallint,
       extract(month   FROM d)::smallint,
       (ARRAY['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto',
              'Septiembre','Octubre','Noviembre','Diciembre'])[extract(month FROM d)::int],
       to_char(d, 'YYYYMM')::int,
       extract(day     FROM d)::smallint,
       extract(isodow  FROM d)::smallint,
       (ARRAY['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'])[extract(isodow FROM d)::int],
       extract(week    FROM d)::smallint,
       extract(isoyear FROM d)::smallint,
       date_trunc('week',  d)::date,
       date_trunc('month', d)::date,
       extract(isodow FROM d) IN (6, 7)
FROM generate_series(TIMESTAMP '2023-01-01', TIMESTAMP '2027-12-31', INTERVAL '1 day') AS g(d)
ON CONFLICT (id_fecha) DO NOTHING;
