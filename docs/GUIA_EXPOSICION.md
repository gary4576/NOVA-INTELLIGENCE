# NOVA Intelligence — guion natural para ExpoTec (5 minutos)

**0:00–0:40 | Problema**
“Las empresas no solo necesitan saber cuánto venden. Necesitan descubrir qué productos generan más ingresos, cuándo cambian las ventas y qué información sirve para tomar decisiones. Para demostrarlo construimos NOVA Intelligence con una empresa ficticia y datos simulados identificados como tales”.

**0:40–1:30 | Arquitectura**
“La aplicación utiliza HTML, CSS y JavaScript; Node.js ofrece las API; PostgreSQL almacena ventas con claves, validaciones y roles; Python procesa archivos y evalúa los pronósticos. También preparamos la conexión de Power BI Desktop a vistas de solo lectura”.

**1:30–2:20 | Calidad**
“En ETL un documento con varios productos entra como varias líneas; las cantidades, importes y duplicados se validan. En una prueba importamos dos líneas del mismo documento y ambas fueron aceptadas”.

**2:20–3:10 | ABC / Pareto**
“Entre enero y octubre de 2026, 12 productos de 30 acumulan el 80.10 % de los ingresos simulados. Eso no prueba que sean los más rentables; para saberlo necesitaríamos costos”.

**3:10–4:00 | Anomalías y pronóstico**
“La aplicación detecta variaciones semanales usando mediana y MAD, pero no dice que sean fraudes ni identifica automáticamente sus causas. Para predecir demanda comparamos un promedio móvil con Random Forest mediante periodos completos y evaluación cronológica. Para Aceite Vegetal, Random Forest tuvo WAPE de 18.24 % frente a 38.03 % del promedio móvil en ocho observaciones de prueba. La muestra es pequeña, no prometemos precisión futura”.

**4:00–4:40 | Decisiones explicables**
“Inteligencia Comercial cruza el grupo ABC, las señales del detector y los modelos que corresponden a la misma fuente. Si un producto A tiene una caída reciente, propone investigarla, no comprar o eliminar stock a ciegas. Cada acción muestra su evidencia”.

**4:40–5:00 | Conclusión**
“Nuestro aporte es pasar del dato a la interpretación y la decisión. Dejamos claro qué hallazgos están respaldados y cuáles son hipótesis que requieren información adicional”.

## Preguntas que podrían hacer
- **¿Son datos reales?** No; Comercial Nova es una empresa ficticia y el histórico inicial es simulado. Las importaciones se distinguen por origen.
- **¿Por qué Random Forest?** No se elige por moda: se compara contra una línea base mediante WAPE, MAE y RMSE fuera de muestra.
- **¿Por qué no usar simplemente 80/20?** La distribución observada fue 40/80: 12 de 30 artículos explican ~80 % de ingresos, por lo que 80/20 no es exacto.
- **¿Anomalía implica error?** No; es una señal estadística. La explicación necesita evidencia externa.
- **¿Power BI está embebido?** No; Power BI Desktop se conecta al esquema bi con permisos read-only. Embedding privado requiere Entra y licencias/capacidad.
