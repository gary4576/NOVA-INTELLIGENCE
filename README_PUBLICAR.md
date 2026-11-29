# NOVA Intelligence · Edición para compartir (ExpoTec 2026)

Aplicación analítica web para un escenario académico SIMULADO de Comercial Nova S.A.C.: ventas, filtros, análisis ABC, anomalías, predicción evaluada, inteligencia comercial, importación CSV (solo admin) y documentación Power BI.

## Usuarios

- **Administrador**: solo la cuenta creada mediante `npm run create-admin`; gestiona usuarios, importa CSV y ejecuta predicciones.
- **Analista**: se registra desde la portada (`Crear cuenta de analista`), consulta los módulos de análisis y sus resultados. No obtiene privilegios de administrador.
- Registro público: `REGISTRATION_ENABLED=true` en `.env` (local) o en el hosting; código de invitación opcional (`REGISTRATION_INVITE_CODE`).

## Desarrollo local

La base `nova_intelligence` de PostgreSQL debe estar operativa y tener instalados los scripts SQL. NO vuelvas a ejecutar `install.sql` en tu base existente.

1. Copia `.env.example` como `.env`, rellena **solo en tu PC** claves de base y secretos. Define `REGISTRATION_ENABLED=true`.
2. Ejecuta en `server`: `npm install`, `npm test`, `npm run check-db`, `npm run dev`.
3. En una segunda terminal, desde raíz: `py -3.14 -m venv .venv`, instala `analytics/requirements.txt`, y ejecuta `python -m uvicorn analytics.api:app --host 127.0.0.1 --port 8001`.
4. Visita `http://localhost:3000`; comprueba el acceso de administrador y el registro de un nuevo analista.

**El puerto 3000 es solo local. Tus amigos NO pueden abrir `localhost:3000` desde sus propias casas.** Para obtener un enlace público, necesitas hosting + PostgreSQL remota.

## GitHub y web pública

Consulta la guía completa: **[docs/PUBLICACION_GITHUB_Y_WEB.md](docs/PUBLICACION_GITHUB_Y_WEB.md)**.
GitHub por sí solo no aloja el backend. Incluimos `Dockerfile` para un servicio web y `.github/workflows/ci.yml` para pruebas automatizadas de código.

## Qué no está incluido como servicio público listo para clientes

Verificación de email, recuperación segura de contraseña por email, sesiones distribuidas, rate limits distribuidos, copias automatizadas remotas, monitorización comercial y un reporte Power BI embebido con licencias. Se deben añadir antes de tratar datos comerciales personales reales.

