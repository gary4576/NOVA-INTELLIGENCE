# NOVA Intelligence — Cierre de fases 6–8

**Producto académico funcional:** web HTML/CSS/JS + API Node/Express + PostgreSQL + FastAPI/Python + ETL + predicción + Pareto ABC + anomalías + nuevo centro Inteligencia Comercial.

## Funciones implementadas
- Autenticación con cookies httpOnly, tokens CSRF, validación de origen y roles `admin`/`analista`.
- Consultas KPI, filtros, ventas paginadas y exportación CSV, catálogo, administración.
- ETL de CSV con trazabilidad, campos inválidos y documentos con varias líneas.
- Predicción de demanda comparando Promedio 4 vs Random Forest; la versión corregida distingue fuente SIMULADO y evalúa solo períodos completos con backtesting temporal.
- Pareto ABC dinámico por período y origen; etiquetas A/B/C sin inventar datos de rentabilidad.
- Anomalías semanales mediante mediana y MAD, con semanas completas y aviso de insuficiencia importada.
- Inteligencia Comercial: cruza 30 productos y su contribución, hasta 50 alertas destacadas y métricas compatibles con fuente; propone *investigaciones*, no acciones automáticas de compras.
- Power BI: vistas de base, rol de solo lectura, documentación de conexión, DAX y Power Query; sin prometer `.pbix` o embedding automático.

## Lo que falta validar en la PC
**No se ejecutó PostgreSQL, Power BI Desktop ni el flujo completo de los nuevos endpoints desde el entorno de construcción.** El usuario tiene PostgreSQL local y deberá ejecutar las pruebas indicadas en `CHECKLIST_FINAL.md`.

## Cómo arrancar en Windows
En PowerShell administradora, solo si el servicio se detuvo:
```
Start-Service postgresql-x64-19
```
Comprobar puerto:
```
& "C:\Program Files\PostgreSQL\19\bin\pg_isready.exe" -h localhost -p 5432
```
Primera terminal:
```
cd D:\PROGRAMACION\NOVA-INTELLIGENCE\server
npm run dev
```
Segunda terminal:
```
cd D:\PROGRAMACION\NOVA-INTELLIGENCE
.\.venv\Scripts\python.exe -m uvicorn analytics.api:app --host 127.0.0.1 --port 8001
```
Abrir http://localhost:3000 (usuario administrador previamente creado). Si puerto 3000 ya ocupado, detén la terminal anterior en lugar de ejecutar un segundo servidor.

## Reglas de interpretación
1. El conjunto inicial es SIMULADO: no es evidencia sobre un negocio real.
2. Separa SIMULADO/IMPORTADO al comparar; un CSV pequeño no representa un histórico completo.
3. Correlación, picos y caídas no implican causalidad; no hay campo de promociones ni stock histórico.
4. Prioridad ALTA = artículo A con caída entre las 50 alertas destacadas ocurrida en los 28 días previos al filtro; no significa pérdida garantizada.
5. Métrica WAPE <=25 % sobre >=8 puntos se muestra como orientativa. No sirve sola para decidir inventario.
6. Power BI Desktop usa sus propias credenciales `nova_bi`, jamás `postgres` ni claves frontend.

## Estructura de rutas
| Ruta | Rol | Función |
|---|---|---|
| `/api/dashboard/overview` | Autenticado | Indicadores y tendencias |
| `/api/analisis/abc` | Autenticado | Pareto ABC |
| `/api/anomalias` | Autenticado | Detector semanal |
| `/api/inteligencia/resumen` | Autenticado | Centro de decisiones y evidencias |
| `/api/predicciones/resultados` | Autenticado | Consulta resultados |
| `/api/predicciones/ejecutar` | Admin | Crea nueva corrida (Python) |
| `/api/importaciones` | Admin | Historial y procesamiento ETL |
| `/api/powerbi/estado` | Autenticado | Estado del esquema BI, NO Power BI Online |
| `/api/admin/usuarios` | Admin | Gestión de cuentas |

Ver guías `docs/CHECKLIST_FINAL.md` y `powerbi/GUIA_FASE7_COMPLETA.md`.
