# EDICIÓN PUBLICABLE: consulta primero [README_PUBLICAR.md](README_PUBLICAR.md) y [docs/PUBLICACION_GITHUB_Y_WEB.md](docs/PUBLICACION_GITHUB_Y_WEB.md).

# EDICIÓN PUBLICABLE: consulta primero [README_PUBLICAR.md](README_PUBLICAR.md) y [docs/PUBLICACION_GITHUB_Y_WEB.md](docs/PUBLICACION_GITHUB_Y_WEB.md).

# NOVA Intelligence — Proyecto web completo (ExpoTec)

**Plataforma Web de Análisis de Ventas y Predicción de Demanda Comercial** para la empresa **ficticia Comercial Nova S.A.C.** Incluye frontend HTML/CSS/JS, backend Node.js/Express, PostgreSQL 19, servicio Python/FastAPI para ETL y pronósticos, y guía/DAX para Power BI Desktop.

> **Estado:** código fuente integrado, preparado para instalar y probar en tu PC. Los SQL provienen de la Fase 2 de Claude, revisados estáticamente; no han sido ejecutados contra tu PostgreSQL desde aquí. No se incluye `.pbix` ni reporte web incrustado. No presentes las funciones como comprobadas hasta realizar las pruebas descritas.

## Requisitos

- Windows 10/11, VS Code.
- PostgreSQL 19, pgAdmin 4. Base `nova_intelligence` **ya creada**.
- Node.js 24 y npm 11 (o Node.js 20+).
- Python 3.14.4 con `pip` (si alguna biblioteca no ofrece paquete para Python 3.14, usar Python 3.13 en entorno virtual).
- Power BI Desktop para la fase de visualización externa.

## INSTALACIÓN — paso a paso (PowerShell)

### 1. Extraer el ZIP

Descomprime en una ubicación como `D:\PROGRAMACION\NOVA-INTELLIGENCE`, abre **esa carpeta** en VS Code y abre una terminal en su raíz. **No lo mezcles con `enzo-producciones`.**

### 2. Instalar la base de datos existente

Si aún no instalaste los esquemas y datos de la Fase 2, primero **verifica** que en `nova_intelligence` no existan esquemas `auth`, `dw`, `etl`, `analytics` ni `bi`:

```powershell
& "C:\Program Files\PostgreSQL\19\bin\psql.exe" -U postgres -h localhost -p 5432 -d nova_intelligence -c "\dn"
```

Si solo aparece `public`, instala:

```powershell
& "C:\Program Files\PostgreSQL\19\bin\psql.exe" -X -v ON_ERROR_STOP=1 -U postgres -h localhost -p 5432 -d nova_intelligence -f database/install.sql
```

**No ejecutes `reset.sql`: borra tablas y datos del proyecto.** Si ya aparecen los esquemas, **no reinstales**: revisa primero lo que existe.

### 3. Configurar contraseñas de los tres roles de BD

```powershell
& "C:\Program Files\PostgreSQL\19\bin\psql.exe" -X -v ON_ERROR_STOP=1 -U postgres -h localhost -d nova_intelligence -f database/passwords.sql
```

Se solicitarán seis entradas invisibles (contraseña y confirmación para `nova_app`, `nova_etl`, `nova_bi`). Guárdalas en un gestor seguro. Nunca me envíes tus claves.

### 4. Verificar la base de datos ANTES de importar CSV

```powershell
& "C:\Program Files\PostgreSQL\19\bin\psql.exe" -X -v ON_ERROR_STOP=1 -U postgres -h localhost -d nova_intelligence -f database/verify.sql
```

El veredicto final debe indicar que **todas las comprobaciones automáticas pasaron**. Si aparece un fallo, registra el error y detente. El script `verify.sql` asume solo datos semilla (antes de nuevas importaciones posteriores a octubre de 2026).

### 5. Crear `.env` desde el ejemplo

```powershell
Copy-Item .env.example .env
code .env
```

En `.env` reemplaza `PGPASSWORD` por la contraseña de **nova_app** y `NOVA_ETL_PASSWORD` por la de **nova_etl**. Crea dos claves aleatorias **distintas** para `JWT_SECRET` y `NOVA_SERVICE_KEY`; en PowerShell:

```powershell
[Convert]::ToHexString([System.Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
```

Ejecuta el comando dos veces. La clave de `nova_bi` se usa solo en Power BI Desktop y **no** debe estar en `.env`. Nunca subas `.env` a repositorios.

### 6. Instalar Node.js

```powershell
cd server
npm install
npm run check-db
npm run create-admin
cd ..
```

`create-admin` pregunta nombre, correo y contraseña de **la web** (12+ caracteres). **No es la contraseña de postgres**. Deberás iniciar sesión con ese correo.

### 7. Instalar Python 3.14

Desde la raíz del proyecto:

```powershell
py -3.14 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r analytics\requirements.txt
python -m pytest analytics\tests -q
```

Si PowerShell bloquea `Activate.ps1`, no hace falta cambiar la política: usa `\.venv\Scripts\python.exe` en los comandos siguientes.

### 8. Iniciar ambos servidores (dos terminales de VS Code)

**Terminal 1 — Node.js** (desde raíz):

```powershell
cd server
npm run dev
```

**Terminal 2 — Python** (desde raíz, la que contiene `.env`):

```powershell
.\.venv\Scripts\python.exe -m uvicorn analytics.api:app --host 127.0.0.1 --port 8001
```

Abre **http://localhost:3000**. Ingresa con la cuenta creada por `create-admin`. API Node: `http://localhost:3000/api/health`. Python: `http://127.0.0.1:8001/health`.

### 9. Probar las funciones y conectar Power BI

- Dashboard de ventas: consultas reales a PostgreSQL, con filtros de fecha/categoría/región.
- Ventas: tabla paginada y exportación CSV.
- Productos: catálogo/stock del almacén dimensional.
- ETL: usuario administrador → Importación ETL → prueba `analytics/samples/demo_importacion.csv`.
- Pronósticos: usuario administrador → Predicción → seleccionar producto/categoría → ejecutar. Incluir métricas MAE, RMSE y WAPE en tu exposición.
- Power BI Desktop: consulta `powerbi/GUIA.md` y `powerbi/medidas.dax`.
- Pruebas: consulta `docs/PRUEBAS.md`. Tras una importación también puedes ejecutar `database/verify_integracion.sql` (no destructivo).

## Organización del proyecto

```text
NOVA-INTELLIGENCE/
├── .env.example               (copiar a .env, no subir)
├── README.md
├── database/                  (9 scripts SQL de Claude + verificación integrada)
├── server/
│   ├── package.json
│   ├── src/                   (API Express, autenticación y módulos)
│   ├── scripts/               (administrador inicial y check-db)
│   └── tests/
├── frontend/
│   ├── index.html
│   └── assets/                (CSS, JS, icono, plantilla CSV)
├── analytics/
│   ├── api.py                 (FastAPI interna)
│   ├── etl.py                 (importación y validación)
│   ├── forecast.py            (baseline vs RandomForest)
│   ├── core.py                (utilidades evaluables)
│   ├── tests/
│   └── samples/
├── powerbi/                   (guía y medidas DAX; no hay .pbix)
├── docs/                      (arquitectura y plan de pruebas)
└── uploads/                   (CSV temporal; vacío en el ZIP)
```

## Importante para la exposición

Este proyecto **no pretende demostrar Big Data distribuido**. Demuestra un proceso de datos de extremo a extremo, con arquitectura ampliable: ingestion/ETL → almacén de datos → API REST → dashboard → pronóstico/evaluación → BI. Las ventas iniciales son **simuladas** y no corresponden a una empresa real. La exactitud del modelo se debe sustentar con las métricas obtenidas al ejecutar el módulo, no con cifras inventadas.

## Problemas comunes

- **`psql` no se reconoce:** usa la ruta completa indicada en los comandos.
- **`Password for user postgres:` sin caracteres visibles:** normal; escribe la clave y pulsa Enter.
- **`password authentication failed`:** verifica si usas la contraseña de `postgres`, `nova_app` o `nova_etl` según el servicio.
- **`relation auth.roles does not exist`:** la Fase 2 aún no quedó instalada.
- **`permission denied`:** comprueba que corriste `roles.sql` desde `install.sql` y que usas el rol adecuado.
- **`Cannot find module`:** ejecuta `npm install` dentro de `server`.
- **`ModuleNotFoundError`:** instala `analytics/requirements.txt` usando el Python de `.venv`.
- **`Servicio de predicción Python no disponible`:** inicia la Terminal 2; confirma llave interna en `.env`.
- **`Este archivo ya está importándose...`:** hash SHA256 duplicado, esperado para prevenir cargas repetidas.

## Pruebas efectuadas al generar este paquete

Se comprueba la estructura de archivos, sintaxis JavaScript y Python, y pruebas unitarias disponibles en este entorno. **No** se pudieron instalar dependencias npm ni abrir una conexión real a PostgreSQL 19 de tu equipo en el entorno de generación. Los resultados deben confirmarse en tu Windows y anotarse en la bitácora.
