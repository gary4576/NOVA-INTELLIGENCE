# Power BI Desktop — conexión a NOVA Intelligence

1. Abre Power BI Desktop → **Obtener datos → Base de datos PostgreSQL**.
2. Servidor: `localhost:5432`. Base: `nova_intelligence`. Modo: **Importar**.
3. Autenticación «Base de datos»: usuario **nova_bi**, contraseña configurada por `database/passwords.sql`. No uses `postgres`.
4. Selecciona las seis vistas: `bi.v_fact_ventas`, `bi.v_dim_calendario`, `bi.v_dim_producto`, `bi.v_dim_cliente`, `bi.v_dim_vendedor`, `bi.v_dim_region`.
5. Vista Modelo: crea relaciones **uno a varios**, desde dimensiones hacia hechos, para `id_fecha`, `id_producto`, `id_cliente`, `id_vendedor`, `id_region`. Dirección de filtro: sencilla.
6. Marca `v_dim_calendario` como tabla de fechas (`fecha`) y ordena `nombre_mes` por `mes`.
7. Crea las medidas de `medidas.dax` **una por una** (las fórmulas están preparadas para nombres de tabla `v_*`).
8. Construye páginas: Resumen ejecutivo (tarjetas KPI, ventas mensuales), Productos y categorías, Regiones, Clientes y Pronósticos si conectas las vistas correspondientes.
9. Para actualizar, pulsa **Actualizar** en Power BI. Desktop no requiere publicar el informe en internet.

**Integración web:** esta entrega NO contiene un informe `.pbix` configurado ni pretende incrustarlo sin credenciales. Para incrustar un reporte de Power BI Service habría que configurar Entra ID, capacidades/licencias compatibles y emitir tokens desde el backend. No se implementó esa variante; la conexión verificada se realiza en Desktop en la computadora del usuario.

**Privacidad:** el rol `nova_bi` solo puede consultar vistas en `bi`; no puede leer usuarios ni modificar hechos. Los datos generados por `seed_ventas.sql` son simulados.
