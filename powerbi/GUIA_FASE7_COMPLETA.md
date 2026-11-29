# FASE 7 — Power BI Desktop para NOVA Intelligence

**Resultado local verificable:** un informe Power BI Desktop (`.pbix`) conectado a PostgreSQL 19 mediante el usuario read-only `nova_bi`. El `.pbix` no se puede construir ni abrir automáticamente en este entorno: debes crearlo/guardarlo en Power BI Desktop de Windows. Los archivos de este paquete son scripts y materiales listos para usar, no un informe previamente publicado.

## 1. Preparación y comprobación
1. Inicia `postgresql-x64-19` (si está detenido) y comprueba `pg_isready -h localhost -p 5432`.
2. En la web NOVA → **Power BI** → **Comprobar vistas y permisos**. Las tablas deben aparecer disponibles. No significa que un informe Power BI esté conectado.
3. Opcional para páginas de calidad ETL y predicciones: desde raíz, abre terminal y ejecuta:

```powershell
& "C:\Program Files\PostgreSQL\19\bin\psql.exe" -X -v ON_ERROR_STOP=1 -U postgres -h localhost -p 5432 -d nova_intelligence -f powerbi/sql/vistas_fase7.sql
```

Este script crea/actualiza cinco vistas **no destructivas** y concede `SELECT` a `nova_bi` y `nova_app`. No modifica ventas, roles ni contraseñas. No lo ejecutes contra otro servidor sin revisión.

## 2. Conexión real en Power BI Desktop
- **Inicio → Obtener datos → Base de datos PostgreSQL**.
- Servidor `localhost:5432`, base `nova_intelligence`, modo **Importar**.
- Tipo de autenticación **Base de datos**. Usuario `nova_bi` y su propia contraseña (no `postgres`).
- Elige `bi.v_fact_ventas`, `bi.v_dim_calendario`, `bi.v_dim_producto`, `bi.v_dim_cliente`, `bi.v_dim_vendedor`, `bi.v_dim_region`.
- Si hiciste el paso opcional, agrega también `bi.v_ventas_mensuales_origen`, `bi.v_series_semanales_origen`, `bi.v_evaluacion_modelos`, `bi.v_predicciones`, `bi.v_resumen_etl`.
- **Transformar datos**: comprueba tipos `fecha`/`periodo` como Fecha, importes como Decimal fijo o Decimal, IDs como Entero, `origen_dato` como Texto.
- **Cerrar y aplicar** y guardar como `powerbi/NOVA_Intelligence_ExpoTec.pbix`.

## 3. Modelo en estrella (obligatorio)
Vista de Modelo → relaciones **1 a muchos (1:*)**, filtro **único desde dimensión hacia hechos**:

| Dimensión (1) | Hechos (*) |
|---|---|
| `v_dim_calendario[id_fecha]` | `v_fact_ventas[id_fecha]` |
| `v_dim_producto[id_producto]` | `v_fact_ventas[id_producto]` |
| `v_dim_cliente[id_cliente]` | `v_fact_ventas[id_cliente]` |
| `v_dim_vendedor[id_vendedor]` | `v_fact_ventas[id_vendedor]` |
| `v_dim_region[id_region]` | `v_fact_ventas[id_region]` |

**Evita** crear relaciones de las vistas agregadas adicionales contra la tabla de hechos en la misma página sin diseñar su granularidad. Usa páginas de modelo separadas o relaciones cuidadosamente documentadas para impedir duplicaciones. Marca `v_dim_calendario[fecha]` como tabla de fechas, y ordena `nombre_mes` con `mes`.

## 4. Medidas
- Copia cada medida de `powerbi/medidas_avanzadas.dax` por separado desde Modelado → Nueva medida.
- Moneda PEN `S/`, números de unidades enteros, tasas de crecimiento en porcentaje.
- `WAPE` almacenado en 0–100 (ej. 18.24): mostrar unidad `puntos porcentuales` o dividir por 100 si se formatea como `%`.
- `Transacciones = DISTINCTCOUNT(numero_documento)` solo se calcula sobre la vista de hechos al filtro aplicado, **no sumes** los conteos ya agrupados entre categorías o regiones.

## 5. Páginas listas para diseñar
1. **Resumen ejecutivo**: tarjetas Ventas Netas, Transacciones, Ticket Promedio, Var Mensual %, unidades; gráfico de líneas por `v_dim_calendario[inicio_mes]`; segmentadores fecha/origen.
2. **Concentración y territorio**: barras por categoría/región, tabla Top productos con ranking y participación, tabla de no vendidos. Advierte que ventas ≠ rentabilidad.
3. **Calidad del ETL**: usando `v_resumen_etl`, importaciones, aceptadas/rechazadas por mes, tasa de rechazo; interpretaciones sin suponer causa.
4. **Modelos y predicción**: usando `v_evaluacion_modelos`, comparativa MAE/RMSE/WAPE por corrida, modelo y producto; usando `v_predicciones` gráfico Real vs Pronosticado para `tipo='PRUEBA'` y una tabla de FUTURO. Filtra `fuente='SIMULADO'`, metodología cronológica, fechas de corte. Advierte que 8 observaciones no garantizan precisión futura.
5. **Decisiones y conclusiones**: hallazgos Pareto ABC y anomalías de la web, capturas con fechas/fuente/metodología y recomendaciones etiquetadas como hipótesis. No afirmes que Power BI calculó las anomalías si solo las muestra NOVA web.

## 6. Validación cruzada para exposición
- En fecha 2026-01-01 a 2026-10-31 con solo SIMULADO, referencia web: `S/ 3,885,643.46`, `28/30` productos con ventas, `12` artículos A, `80.10 %` ingresos grupo A. **No mezcles** los registros importados.
- En el histórico inicial completo (2024-01-01 a 2026-10-31), referencia: `185,344` líneas, `S/ 11,803,524.15`. Tras las importaciones, el total global de la base cambia; filtra `SIMULADO` para comparar.
- Actualiza Power BI Desktop mediante **Inicio → Actualizar** luego de ETL. En modo Importar no es actualización automática.

## 7. Publicación web (limitación real)
- La web NOVA muestra un **diagnóstico del origen PostgreSQL**, no un informe embebido.
- Para incrustar un informe privado, se requiere Power BI Service, Microsoft Entra ID, una modalidad `embed for your organization` o `embed for your customers`, permisos y licencias/capacidad compatibles. Los tokens deben emitirse en backend, nunca guardarse en JS público.
- No uses **Publish to web** para datos que deban permanecer privados.
- Sin cuenta/licencia/capacidad, la demostración más honesta es abrir el `.pbix` en Power BI Desktop y la web NOVA en paralelo.

**Documentación oficial:**
- https://learn.microsoft.com/es-es/power-query/connectors/postgresql
- https://learn.microsoft.com/en-us/power-bi/developer/embedded/embedded-capacity
- https://learn.microsoft.com/en-us/power-bi/developer/embedded/register-app
