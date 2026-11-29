# Pruebas de aceptación

1. `database/verify.sql`: todas las pruebas automáticas en `OK` sobre la base recién sembrada.
2. `npm run check-db`: consulta base, rol y cantidad de ventas.
3. `npm test`: pruebas de filtros y defensa ante inyección SQL.
4. `py -3.14 -m pytest analytics/tests -q` desde la raíz: decimal, validaciones, métricas y baseline.
5. `http://localhost:3000/api/health`: `status: ok`.
6. Inicio de sesión incorrecto: debe dar error. Inicio válido: cargar dashboard.
7. Filtros de fecha/categoría/región: cambian tarjetas, series y tablas.
8. Exportación CSV: encabezados y registros consistentes con filtros (máx. 10k líneas).
9. Crear usuario analista (admin); comprobar que no ve Usuarios ni puede ejecutar carga o entrenamiento.
10. Cargar `analytics/samples/demo_importacion.csv`: verificar historial con 3 aceptadas. Repetir archivo: debe rechazar duplicado.
11. Ejecutar pronóstico PRODUCTO y CATEGORIA: verificar registro en `analytics.corridas_modelo`, métricas y gráfico de prueba/futuro.
12. Power BI Desktop: conectar como `nova_bi`, crear modelo estrella, comparar `SUM(importe_total)` y `DISTINCTCOUNT(numero_documento)` con dashboard.
13. Revisar que los datos semilla se identifiquen como `SIMULADO` y los importados como `IMPORTADO`.

Las pruebas 1, 2, 5-13 dependen del PostgreSQL y el entorno Windows del usuario. Deben registrarse con fechas y capturas: **no se dan por aprobadas automáticamente**.
