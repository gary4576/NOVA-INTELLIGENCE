# Arquitectura de NOVA Intelligence

Plataforma de analítica comercial desarrollada para una **empresa ficticia**; los datos iniciales son **sintéticos**. Es un prototipo avanzado de analítica y predicción, no un clúster de Big Data.

```text
Navegador (HTML/CSS/JS + Chart.js local)
        |
        | HTTPS en producción / HTTP localhost para desarrollo
        v
Node.js + Express (puerto 3000, 127.0.0.1)
  |- Autenticación JWT httpOnly, CSRF, roles admin/analista
  |- Dashboard: agregaciones SQL, consultas filtradas
  |- Ventas: paginación y CSV de descarga
  |- Importaciones: guarda CSV y crea historial
  |- Pronósticos: consulta ejecuciones y resultados
  +----> PostgreSQL 19 (nova_app: permisos mínimos)
        |
        | API interna autenticada (x-nova-service-key)
        v
Python + FastAPI (puerto 8001, SOLO localhost)
  |- ETL CSV: validación + staging + dimensión + fact_ventas
  |- Forecast: baseline de 4 periodos vs RandomForest
  +----> PostgreSQL 19 (nova_etl: permisos mínimos)

Power BI Desktop ----> PostgreSQL 19 (nova_bi: vistas solo lectura)
```

## Data warehouse (esquema estrella)

- Grano: una línea de producto por documento de venta.
- Tabla de hechos: `dw.fact_ventas`.
- Dimensiones: calendario, producto, cliente, vendedor, región y categoría (categoría a través de producto).
- `importe_total` es **venta neta**. La cantidad y precio viven en la línea.
- `COUNT(DISTINCT numero_documento)` define transacciones; no sumar conteos distintos por segmento.
- Los hechos nuevos del ETL llevan `origen_dato='IMPORTADO'` e `id_importacion`.
- El archivo semilla produce registros etiquetados `SIMULADO`, no datos reales.

## Predicción

- Unidad a pronosticar: **unidades**, no dinero.
- Series producto/semanal (top 10 por facturación), categoría/mensual (6 categorías).
- Semanas/meses sin ventas se rellenan con cero; no se interpolan.
- Entrenamiento temporal y prueba final fuera de muestra (8 semanas o 6 meses).
- Línea base media móvil de 4 periodos y RandomForest con características de calendario; sin variables del futuro.
- Selección del ganador según menor WAPE, con respaldo MAE cuando WAPE no es definido.
- Guarda métricas MAE, RMSE, WAPE y MAPE, excluyendo ceros de MAPE.
- NO se incluyen intervalos de confianza probabilísticos; las columnas límites se mantienen NULL para no dar falsa precisión.
- Una mejora sobre la línea base **no garantiza** buen rendimiento futuro: inspeccionar las métricas y evaluar estabilidad.

## Seguridad y límites

- Uso local: Express y FastAPI escuchan solo `127.0.0.1`; en producción hace falta TLS y proxy.
- Contraseñas de aplicación: bcrypt; contraseñas de PostgreSQL: SCRAM-SHA-256.
- `JWT_SECRET`, contraseñas DB y llave interna solo en `.env` (no compartir/subir).
- Cookie httpOnly, SameSite=Strict, CSRF firmado, validación de origen, rate limit de login.
- Consultas parametrizadas; `LIMIT` y filtros validados; CSV exportado neutraliza fórmula en hojas de cálculo.
- CSV máximo 10 MB y 40 000 filas por archivo. Es un ETL de demostración; no apto para flujos masivos continuos.
- Roles separados: `nova_app` para el servidor, `nova_etl` para Python, `nova_bi` solo lectura.
- Sin autoservicio de registro; administrador inicial creado desde CLI.
- No asumir que una base instalada implica sistema probado: ejecutar SQL, HTTP y E2E en Windows.

## Limitaciones conocidas

- No hay despliegue cloud ni alta disponibilidad, caché distribuida, particionamiento de hechos ni pipelines Spark.
- No se genera un `.pbix` por no contar con el Power BI Desktop del usuario en este entorno; se entrega guía y DAX.
- El backend y los servicios deben iniciarse en dos terminales; el proceso Python no está expuesto públicamente.
- `verify.sql` de Fase 2 evalúa supuestos del seed (ej. solo 34 meses y fechas hasta 2026-10). Ejecútalo ANTES de importar datos nuevos; sus reglas de calendario histórico no aplican luego de las importaciones.
- Si un ETL falla tras aceptar parcialmente varios documentos, la auditoría conserva esas inserciones: no se retrocede todo el archivo; las filas se rastrean por `id_importacion`. Para operaciones grandes, diseñar lotes y recuperación transaccional.
