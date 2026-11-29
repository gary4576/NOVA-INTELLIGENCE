# Estructura del CSV para importar

Archivo separado por **comas**, codificado como UTF-8; la plantilla está en `analytics/samples/demo_importacion.csv` y se puede descargar desde la plataforma. Encabezados exactos:

`numero_documento,linea,fecha,sku,producto_nombre,categoria,cliente_codigo,cliente_nombre,cliente_tipo,vendedor_codigo,vendedor_nombre,region,cantidad,precio_unitario,descuento,importe_total`

- `numero_documento`: identificador único de factura, máximo 30 caracteres. No utilizar prefijos `SIM-` ni `TEST-`.
- `linea`: número correlativo desde 1, sin saltos dentro del documento.
- `fecha`: ISO `AAAA-MM-DD`, entre 2023 y 2027 (límite actual de la dimensión calendario).
- `sku`: código del producto; los nuevos SKUs pueden crearse durante la carga.
- `cliente_codigo`, `vendedor_codigo`, `region`: dimensiones; todas las líneas de la misma factura comparten fecha, cliente, vendedor y región.
- `cliente_tipo`: `MINORISTA`, `MAYORISTA` o `CORPORATIVO`.
- `cantidad`: entero positivo.
- `precio_unitario`, `descuento`, `importe_total`: decimales con punto y hasta dos decimales; descuento = monto total de la línea.
- `importe_total` = cantidad × precio_unitario − descuento.
- Cualquier documento con una fila inválida se rechaza entero (no se generan facturas incompletas).
- El ETL es idempotente por hash SHA-256 de archivo: un archivo ya completado no se vuelve a importar.
- `SIMULADO`: ventas generadas por `seed_ventas.sql`. `IMPORTADO`: registros ingresados desde CSV; **importado no significa verificado contra facturas reales**.

**Validación después de importar:** usa `database/verify_integracion.sql`, no `verify.sql` de Fase 2 (este último asume el calendario de ventas semilla hasta octubre de 2026).
