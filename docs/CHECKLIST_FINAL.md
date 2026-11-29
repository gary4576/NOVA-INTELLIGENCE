# Checklist de cierre / validación ExpoTec

## Antes de comenzar
- [ ] Copia del proyecto y de la base de datos (si es necesario). El instalador ZIP protege solo archivos; **no hace backup de PostgreSQL**.
- [ ] `.env` presente (nunca subirlo a Git ni adjuntarlo en un chat).
- [ ] PostgreSQL 19 `5432` atendiendo conexiones. Base `nova_intelligence` existe.
- [ ] Node.js 24 y Python 3.14 funcionando, `server/node_modules` y `.venv` presentes.

## Automáticas
- [ ] `cd server; npm test` (esperadas al menos **16**).
- [ ] `cd ..; .\.venv\Scripts\python.exe -m pytest analytics\tests -q` (esperadas **12**, si se conservaron las correcciones F5-F6).
- [ ] `cd server; npm run check-db` (prueba en PostgreSQL real, solo lectura).

## Integración en navegador (cuenta admin)
- [ ] Dashboard KPI, filtros de fechas/categoría/región y totales.
- [ ] Buscador de ventas, paginación y CSV respetando filtros.
- [ ] ETL: CSV nuevo con 2 líneas del mismo documento, aceptadas sin duplicado; no reusar el mismo documento.
- [ ] Pronóstico: nueva corrida con fuente `SIMULADO`, fecha de corte correcta y métricas de evaluación.
- [ ] Pareto ABC: 01/01/2026–31/10/2026 con Simulados muestra `12` productos A, `80.10 %`, 28 productos con ventas.
- [ ] Anomalías: fuente SIMULADO y semanas completas; selector de producto modifica serie.
- [ ] **Inteligencia Comercial**: muestra tabla de acciones; hacer clic en producto cambia la ficha; filtros importados desactivan cruces de pronóstico simulado; exportaciones JSON y CSV.
- [ ] Power BI: diagnóstico de vistas y permisos en web; las vistas 10 existentes + opcionales si se instaló Fase7.
- [ ] Con usuario **Analista**: dashboard, Pareto y vistas permitidas; no crear usuarios, importar CSV ni ejecutar pronósticos.
- [ ] Confirmar que el backend devuelve HTTP 403 a POST de analista (ocultar botón no es suficiente).

## Power BI Desktop (pasos manuales)
- [ ] Conectar como `nova_bi`, importar vistas del esquema `bi`.
- [ ] Crear relaciones 1:* y medidas DAX, visuales y páginas según `powerbi/GUIA_FASE7_COMPLETA.md`.
- [ ] Guardar `powerbi/NOVA_Intelligence_ExpoTec.pbix` **localmente**.
- [ ] Validar que el periodo SIMULADO 2026 produce S/ 3,885,643.46 (sin sumar otros orígenes).

## Verificaciones de seguridad
- [ ] `.env` no está en ZIP ni en Git.
- [ ] Base `nova_bi` solo lee vistas y no lee auth.
- [ ] Puerto 8001 enlazado solo a `127.0.0.1`; no abrirlo a Internet.
- [ ] PostgreSQL protegido y contraseñas diferentes para cada rol.

## Criterios para declarar proyecto «terminado»
El código fuente y materiales están entregados. La validación funcional completa **depende de las comprobaciones locales**. El informe Power BI (`.pbix`) es un paso manual obligatorio: no se incluye un archivo `.pbix` probado y no existe embedding en la web sin configurar Microsoft Entra y licencias.
