-- =============================================================================
-- NOVA Intelligence | database/schema.sql
-- Esquemas, tablas, restricciones e índices.
-- NO abre transacción: la abre database/install.sql (instalación atómica).
-- No ejecutar suelto sobre una base con datos; usar install.sql.
-- =============================================================================
SET client_encoding = 'UTF8';

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;  -- búsqueda ILIKE '%...%' con índice

CREATE SCHEMA IF NOT EXISTS auth;         -- usuarios y roles
CREATE SCHEMA IF NOT EXISTS dw;           -- almacén dimensional (estrella)
CREATE SCHEMA IF NOT EXISTS etl;          -- importaciones, errores, staging
CREATE SCHEMA IF NOT EXISTS analytics;    -- resultados de modelos predictivos
CREATE SCHEMA IF NOT EXISTS bi;           -- vistas para backend, ETL y Power BI

-- ---------------------------------------------------------------------------
-- Utilidades
-- ---------------------------------------------------------------------------
-- Número pseudoaleatorio DETERMINISTA en [0,1) a partir de un texto semilla.
CREATE OR REPLACE FUNCTION etl.fn_pseudo_aleatorio(p_semilla text)
RETURNS double precision
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT (('x' || substr(md5(p_semilla), 1, 8))::bit(32)::bigint)::double precision / 4294967296.0
$$;

CREATE OR REPLACE FUNCTION public.fn_set_actualizado_en()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.actualizado_en := now();
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- AUTH
-- ---------------------------------------------------------------------------
CREATE TABLE auth.roles (
  id_rol      smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre      varchar(30)  NOT NULL,
  descripcion varchar(200),
  CONSTRAINT uq_roles_nombre UNIQUE (nombre),
  CONSTRAINT ck_roles_nombre CHECK (nombre IN ('admin', 'analista'))
);

CREATE TABLE auth.usuarios (
  id_usuario        integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email             varchar(254) NOT NULL,
  nombre            varchar(120) NOT NULL,
  password_hash     varchar(255) NOT NULL,            -- bcrypt; nunca texto plano
  id_rol            smallint     NOT NULL REFERENCES auth.roles (id_rol),
  activo            boolean      NOT NULL DEFAULT true,
  intentos_fallidos smallint     NOT NULL DEFAULT 0,
  bloqueado_hasta   timestamptz,
  ultimo_login      timestamptz,
  creado_en         timestamptz  NOT NULL DEFAULT now(),
  actualizado_en    timestamptz  NOT NULL DEFAULT now(),
  CONSTRAINT ck_usuarios_email    CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  CONSTRAINT ck_usuarios_intentos CHECK (intentos_fallidos >= 0)
);
CREATE UNIQUE INDEX ux_usuarios_email ON auth.usuarios (lower(email));
CREATE INDEX ix_usuarios_rol ON auth.usuarios (id_rol);
CREATE TRIGGER tg_usuarios_actualizado
  BEFORE UPDATE ON auth.usuarios
  FOR EACH ROW EXECUTE FUNCTION public.fn_set_actualizado_en();

-- ---------------------------------------------------------------------------
-- DW: dimensiones (SCD tipo 1)
-- ---------------------------------------------------------------------------
CREATE TABLE dw.dim_calendario (
  id_fecha         integer  PRIMARY KEY,               -- YYYYMMDD
  fecha            date     NOT NULL,
  anio             smallint NOT NULL,
  trimestre        smallint NOT NULL,
  mes              smallint NOT NULL,
  nombre_mes       varchar(12) NOT NULL,
  anio_mes         integer  NOT NULL,                  -- YYYYMM
  dia_mes          smallint NOT NULL,
  dia_semana       smallint NOT NULL,                  -- ISO: 1 = lunes ... 7 = domingo
  nombre_dia       varchar(12) NOT NULL,
  semana_iso       smallint NOT NULL,
  anio_iso         smallint NOT NULL,
  inicio_semana    date     NOT NULL,                  -- lunes de la semana
  inicio_mes       date     NOT NULL,
  es_fin_de_semana boolean  NOT NULL,
  CONSTRAINT uq_calendario_fecha UNIQUE (fecha),
  CONSTRAINT ck_calendario_id    CHECK (id_fecha = anio * 10000 + mes * 100 + dia_mes),
  CONSTRAINT ck_calendario_mes   CHECK (mes BETWEEN 1 AND 12),
  CONSTRAINT ck_calendario_trim  CHECK (trimestre BETWEEN 1 AND 4),
  CONSTRAINT ck_calendario_dsem  CHECK (dia_semana BETWEEN 1 AND 7)
);

CREATE TABLE dw.dim_categoria (
  id_categoria integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre       varchar(80) NOT NULL,
  CONSTRAINT uq_categoria_nombre UNIQUE (nombre)
);

CREATE TABLE dw.dim_region (
  id_region smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre    varchar(80) NOT NULL,
  CONSTRAINT uq_region_nombre UNIQUE (nombre)
);

CREATE TABLE dw.dim_producto (
  id_producto    integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sku            varchar(30)  NOT NULL,
  nombre         varchar(150) NOT NULL,
  id_categoria   integer      NOT NULL REFERENCES dw.dim_categoria (id_categoria),
  precio_lista   numeric(12,2) NOT NULL,
  stock_actual   integer      NOT NULL DEFAULT 0,      -- foto operativa, NO es un hecho histórico
  estado         varchar(20)  NOT NULL DEFAULT 'ACTIVO',
  creado_en      timestamptz  NOT NULL DEFAULT now(),
  actualizado_en timestamptz  NOT NULL DEFAULT now(),
  CONSTRAINT uq_producto_sku    UNIQUE (sku),
  CONSTRAINT ck_producto_precio CHECK (precio_lista >= 0),
  CONSTRAINT ck_producto_stock  CHECK (stock_actual >= 0),
  CONSTRAINT ck_producto_estado CHECK (estado IN ('ACTIVO', 'INACTIVO', 'DESCONTINUADO'))
);
CREATE INDEX ix_producto_categoria   ON dw.dim_producto (id_categoria);
CREATE INDEX ix_producto_nombre_trgm ON dw.dim_producto USING gin (nombre public.gin_trgm_ops);
CREATE TRIGGER tg_producto_actualizado
  BEFORE UPDATE ON dw.dim_producto
  FOR EACH ROW EXECUTE FUNCTION public.fn_set_actualizado_en();

CREATE TABLE dw.dim_cliente (
  id_cliente integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  codigo     varchar(30)  NOT NULL,
  nombre     varchar(150) NOT NULL,
  tipo       varchar(20)  NOT NULL DEFAULT 'MINORISTA',
  creado_en  timestamptz  NOT NULL DEFAULT now(),
  CONSTRAINT uq_cliente_codigo UNIQUE (codigo),
  CONSTRAINT ck_cliente_tipo   CHECK (tipo IN ('MINORISTA', 'MAYORISTA', 'CORPORATIVO'))
);
CREATE INDEX ix_cliente_nombre_trgm ON dw.dim_cliente USING gin (nombre public.gin_trgm_ops);

CREATE TABLE dw.dim_vendedor (
  id_vendedor integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  codigo      varchar(30)  NOT NULL,
  nombre      varchar(150) NOT NULL,
  activo      boolean      NOT NULL DEFAULT true,
  CONSTRAINT uq_vendedor_codigo UNIQUE (codigo)
);

-- ---------------------------------------------------------------------------
-- ETL (historial primero: la tabla de hechos lo referencia)
-- ---------------------------------------------------------------------------
CREATE TABLE etl.historial_importaciones (
  id_importacion   integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  archivo_nombre   varchar(255) NOT NULL,
  archivo_sha256   char(64)     NOT NULL,
  archivo_bytes    bigint,
  id_usuario       integer REFERENCES auth.usuarios (id_usuario) ON DELETE SET NULL,
  estado           varchar(20)  NOT NULL DEFAULT 'EN_PROCESO',
  total_procesados integer      NOT NULL DEFAULT 0,
  total_aceptados  integer      NOT NULL DEFAULT 0,
  total_rechazados integer      NOT NULL DEFAULT 0,
  mensaje_error    text,
  iniciado_en      timestamptz  NOT NULL DEFAULT now(),
  finalizado_en    timestamptz,
  CONSTRAINT ck_import_estado  CHECK (estado IN ('EN_PROCESO', 'COMPLETADA', 'FALLIDA')),
  CONSTRAINT ck_import_sha256  CHECK (archivo_sha256 ~ '^[0-9a-f]{64}$'),
  CONSTRAINT ck_import_totales CHECK (total_procesados >= 0 AND total_aceptados >= 0
                                      AND total_rechazados >= 0
                                      AND total_aceptados + total_rechazados <= total_procesados),
  CONSTRAINT ck_import_fechas  CHECK (finalizado_en IS NULL OR finalizado_en >= iniciado_en)
);
-- Impide reimportar el mismo archivo, pero permite reintentar si la importación FALLÓ.
CREATE UNIQUE INDEX ux_import_sha256_activo
  ON etl.historial_importaciones (archivo_sha256)
  WHERE estado IN ('EN_PROCESO', 'COMPLETADA');
CREATE INDEX ix_import_usuario ON etl.historial_importaciones (id_usuario);

CREATE TABLE etl.errores_importacion (
  id_error       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_importacion integer NOT NULL REFERENCES etl.historial_importaciones (id_importacion) ON DELETE CASCADE,
  fila_numero    integer NOT NULL,
  campo          varchar(60),
  codigo_error   varchar(40) NOT NULL,
  mensaje        text        NOT NULL,
  valor_original text,       -- al exportar a CSV, neutralizar fórmulas (=, +, -, @)
  CONSTRAINT ck_error_codigo CHECK (codigo_error IN (
    'CAMPO_NULO', 'FECHA_INVALIDA', 'CANTIDAD_INVALIDA', 'PRECIO_INVALIDO',
    'DESCUENTO_INVALIDO', 'IMPORTE_INCONSISTENTE', 'DUPLICADO_ARCHIVO',
    'DUPLICADO_BD', 'FORMATO_INVALIDO', 'OTRO'))
);
CREATE INDEX ix_errores_importacion ON etl.errores_importacion (id_importacion, fila_numero);

-- Staging: filas ya validadas, antes de resolver dimensiones y cargar el hecho.
-- Las columnas se ajustarán en la Fase 5 cuando fijemos el layout del CSV.
CREATE TABLE etl.stg_ventas (
  id_stg           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_importacion   integer NOT NULL REFERENCES etl.historial_importaciones (id_importacion) ON DELETE CASCADE,
  fila_numero      integer NOT NULL,
  numero_documento varchar(30)  NOT NULL,
  linea            smallint     NOT NULL,
  fecha            date         NOT NULL,
  sku              varchar(30)  NOT NULL,
  producto_nombre  varchar(150),
  categoria        varchar(80),
  cliente_codigo   varchar(30)  NOT NULL,
  cliente_nombre   varchar(150),
  cliente_tipo     varchar(20),
  vendedor_codigo  varchar(30)  NOT NULL,
  vendedor_nombre  varchar(150),
  region           varchar(80)  NOT NULL,
  cantidad         integer      NOT NULL,
  precio_unitario  numeric(12,2) NOT NULL,
  descuento        numeric(12,2) NOT NULL DEFAULT 0,
  importe_total    numeric(14,2) NOT NULL
);
CREATE INDEX ix_stg_importacion ON etl.stg_ventas (id_importacion);

-- ---------------------------------------------------------------------------
-- DW: tabla de hechos. GRANO: una fila por LÍNEA de producto de un documento.
-- ---------------------------------------------------------------------------
CREATE TABLE dw.fact_ventas (
  id_venta         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  numero_documento varchar(30)  NOT NULL,                  -- dimensión degenerada
  linea            smallint     NOT NULL,
  id_fecha         integer      NOT NULL REFERENCES dw.dim_calendario (id_fecha),
  id_producto      integer      NOT NULL REFERENCES dw.dim_producto  (id_producto),
  id_cliente       integer      NOT NULL REFERENCES dw.dim_cliente   (id_cliente),
  id_vendedor      integer      NOT NULL REFERENCES dw.dim_vendedor  (id_vendedor),
  id_region        smallint     NOT NULL REFERENCES dw.dim_region    (id_region),
  cantidad         integer      NOT NULL,
  precio_unitario  numeric(12,2) NOT NULL,
  descuento        numeric(12,2) NOT NULL DEFAULT 0,       -- monto total de la línea
  importe_total    numeric(14,2) NOT NULL,                 -- venta NETA = cantidad*precio - descuento
  id_importacion   integer REFERENCES etl.historial_importaciones (id_importacion),
  origen_dato      varchar(15)  NOT NULL,
  creado_en        timestamptz  NOT NULL DEFAULT now(),
  CONSTRAINT uq_fact_documento_linea UNIQUE (numero_documento, linea),
  CONSTRAINT ck_fact_linea           CHECK (linea > 0),
  CONSTRAINT ck_fact_cantidad        CHECK (cantidad > 0),
  CONSTRAINT ck_fact_precio          CHECK (precio_unitario >= 0),
  CONSTRAINT ck_fact_descuento       CHECK (descuento >= 0),
  CONSTRAINT ck_fact_descuento_max   CHECK (descuento <= cantidad * precio_unitario),
  CONSTRAINT ck_fact_importe         CHECK (importe_total = round(cantidad * precio_unitario - descuento, 2)),
  CONSTRAINT ck_fact_origen          CHECK (origen_dato IN ('SIMULADO', 'IMPORTADO')),
  CONSTRAINT ck_fact_origen_import   CHECK (origen_dato = 'SIMULADO' OR id_importacion IS NOT NULL)
);
CREATE INDEX ix_fact_fecha          ON dw.fact_ventas (id_fecha);
CREATE INDEX ix_fact_producto_fecha ON dw.fact_ventas (id_producto, id_fecha);
CREATE INDEX ix_fact_region_fecha   ON dw.fact_ventas (id_region, id_fecha);
CREATE INDEX ix_fact_vendedor_fecha ON dw.fact_ventas (id_vendedor, id_fecha);
CREATE INDEX ix_fact_cliente_fecha  ON dw.fact_ventas (id_cliente, id_fecha);
CREATE INDEX ix_fact_importacion    ON dw.fact_ventas (id_importacion) WHERE id_importacion IS NOT NULL;

-- ---------------------------------------------------------------------------
-- ANALYTICS: cada ejecución de pronóstico queda versionada (se llena en la Fase 6)
-- ---------------------------------------------------------------------------
CREATE TABLE analytics.corridas_modelo (
  id_corrida    integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nivel         varchar(12) NOT NULL,
  granularidad  varchar(10) NOT NULL,
  horizonte     smallint    NOT NULL,
  fecha_corte   date        NOT NULL,        -- último dato usado para entrenar
  estado        varchar(20) NOT NULL DEFAULT 'EN_PROCESO',
  parametros    jsonb       NOT NULL DEFAULT '{}'::jsonb,
  id_usuario    integer REFERENCES auth.usuarios (id_usuario) ON DELETE SET NULL,
  iniciado_en   timestamptz NOT NULL DEFAULT now(),
  finalizado_en timestamptz,
  mensaje_error text,
  CONSTRAINT ck_corrida_nivel   CHECK (nivel IN ('PRODUCTO', 'CATEGORIA', 'TOTAL')),
  CONSTRAINT ck_corrida_gran    CHECK (granularidad IN ('SEMANAL', 'MENSUAL')),
  CONSTRAINT ck_corrida_horiz   CHECK (horizonte > 0),
  CONSTRAINT ck_corrida_estado  CHECK (estado IN ('EN_PROCESO', 'COMPLETADA', 'FALLIDA'))
);

CREATE TABLE analytics.metricas_modelo (
  id_metrica         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_corrida         integer NOT NULL REFERENCES analytics.corridas_modelo (id_corrida) ON DELETE CASCADE,
  id_producto        integer REFERENCES dw.dim_producto (id_producto),
  id_categoria       integer REFERENCES dw.dim_categoria (id_categoria),
  modelo             varchar(40) NOT NULL,
  es_linea_base      boolean     NOT NULL DEFAULT false,
  datos_suficientes  boolean     NOT NULL DEFAULT true,
  n_prueba           integer,
  mae                numeric(18,6),
  rmse               numeric(18,6),
  wape               numeric(18,6),
  mape               numeric(18,6),          -- calculado solo sobre reales > umbral
  n_excluidos_mape   integer,
  supera_linea_base  boolean,
  CONSTRAINT ck_metricas_serie CHECK (id_producto IS NULL OR id_categoria IS NULL)  -- ambos NULL = total
);
CREATE INDEX ix_metricas_corrida ON analytics.metricas_modelo (id_corrida);

CREATE TABLE analytics.predicciones (
  id_prediccion   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_corrida      integer NOT NULL REFERENCES analytics.corridas_modelo (id_corrida) ON DELETE CASCADE,
  id_producto     integer REFERENCES dw.dim_producto (id_producto),
  id_categoria    integer REFERENCES dw.dim_categoria (id_categoria),
  modelo          varchar(40) NOT NULL,
  tipo            varchar(10) NOT NULL,       -- PRUEBA (real vs predicho) | FUTURO
  periodo         date        NOT NULL,       -- inicio de semana o de mes
  valor_real      numeric(14,2),              -- NULL en FUTURO
  valor_predicho  numeric(14,2) NOT NULL,
  limite_inferior numeric(14,2),
  limite_superior numeric(14,2),
  CONSTRAINT ck_pred_tipo  CHECK (tipo IN ('PRUEBA', 'FUTURO')),
  CONSTRAINT ck_pred_serie CHECK (id_producto IS NULL OR id_categoria IS NULL)
);
CREATE INDEX ix_pred_corrida_serie ON analytics.predicciones (id_corrida, id_producto, id_categoria, periodo);

-- ---------------------------------------------------------------------------
-- Documentación dentro de la BD
-- ---------------------------------------------------------------------------
COMMENT ON TABLE  dw.fact_ventas IS 'Hechos de venta. Grano: una fila por línea de producto de un documento.';
COMMENT ON COLUMN dw.fact_ventas.importe_total IS 'Venta NETA de la línea: cantidad * precio_unitario - descuento.';
COMMENT ON COLUMN dw.fact_ventas.origen_dato IS 'SIMULADO = dato sintético académico; IMPORTADO = cargado por ETL desde CSV.';
COMMENT ON COLUMN dw.dim_producto.stock_actual IS 'Foto operativa actual; no es un hecho histórico.';
COMMENT ON TABLE  etl.historial_importaciones IS 'Una fila por archivo CSV importado (trazabilidad del ETL).';
