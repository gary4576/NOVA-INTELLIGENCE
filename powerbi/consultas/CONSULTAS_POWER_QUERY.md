# Ejemplos Power Query (lenguaje M)

En Power BI Desktop: **Transformar datos → Editor avanzado**. Una consulta por vista. Se requiere conexión local con `nova_bi`.

## Hechos
```powerquery
let
 Origen=PostgreSQL.Database("localhost:5432", "nova_intelligence", [CreateNavigationProperties=false]),
 Datos=Origen{[Schema="bi",Item="v_fact_ventas"]}[Data]
in
 Datos
```
## Calendario
```powerquery
let
 Origen=PostgreSQL.Database("localhost:5432", "nova_intelligence", [CreateNavigationProperties=false]),
 Datos=Origen{[Schema="bi",Item="v_dim_calendario"]}[Data]
in
 Datos
```
## Productos
```powerquery
let
 Origen=PostgreSQL.Database("localhost:5432", "nova_intelligence", [CreateNavigationProperties=false]),
 Datos=Origen{[Schema="bi",Item="v_dim_producto"]}[Data]
in
 Datos
```
## Pronósticos y evaluación (tras instalar vistas opcionales)
```powerquery
let
 Origen=PostgreSQL.Database("localhost:5432", "nova_intelligence", [CreateNavigationProperties=false]),
 Datos=Origen{[Schema="bi",Item="v_evaluacion_modelos"]}[Data]
in
 Datos
```

No escribas contraseñas en el Editor avanzado. Usa el cuadro seguro de credenciales de Power BI Desktop, autenticación **Base de datos** y usuario `nova_bi`.
