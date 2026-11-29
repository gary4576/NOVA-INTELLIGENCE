# NOVA Intelligence — ENTREGA INTEGRADA ExpoTec 2026

Esta carpeta integra las fases 1–8 del **código fuente local** (conservando los parches anteriores) y añade el módulo **Inteligencia Comercial**. Las pruebas del paquete comprueban lógica JavaScript y Python; la integración real con PostgreSQL, el navegador y Power BI Desktop debe validarse en Windows.

## Entrega y actualización
- Si ya tienes `D:\PROGRAMACION\NOVA-INTELLIGENCE` funcionando, usa `ACTUALIZAR_NOVA.ps1` en el ZIP. Copia los archivos nuevos con respaldo automático. **No reemplaza** `.env`, usuarios, PostgreSQL, la carpeta `.venv`, `uploads` ni un archivo `.pbix` existente.
- Si se trata de una instalación nueva, sigue `README.md` desde cero, crea `.env`, ejecuta `database/install.sql`, `database/passwords.sql`, etc. **No vuelvas a ejecutar** instalación SQL si ya tienes los esquemas.

## Arranque desde PowerShell
```
cd D:\PROGRAMACION\NOVA-INTELLIGENCE\server
npm run dev
```
En otra terminal:
```
cd D:\PROGRAMACION\NOVA-INTELLIGENCE
.\.venv\Scripts\python.exe -m uvicorn analytics.api:app --host 127.0.0.1 --port 8001
```
Abre `http://localhost:3000`.

## Archivos principales
- `frontend/`: dashboard, Pareto, Anomalías y nueva página Inteligencia Comercial.
- `server/src/routes/inteligencia.js` y `server/src/services/inteligencia.js`: recomendaciones fundamentadas y evidencias.
- `analytics/`: ETL + modelos corregidos, política de semanas completas.
- `database/`: scripts originales; no modifican tus 185 mil ventas sin que ejecutes SQL explícitamente.
- `powerbi/`: vistas complementarias opcionales, DAX y guía de construcción del PBIX.
- `docs/FASE7_Y_CIERRE.md`: alcance real y limitaciones.
- `docs/CHECKLIST_FINAL.md`: comprobación local.
- `docs/GUIA_EXPOSICION.md`: guion de defensa académica.

## Lo que NO incluye automáticamente
- Credenciales ni usuarios reales.
- Un `.pbix` ya creado por Power BI Desktop, ni la capacidad de publicarlo embebido sin licencias.
- Datos reales del comercio ni pruebas de causas comerciales.

**Importante:** para seguridad, no compartas `.env` ni contraseñas. Haz una copia de la base PostgreSQL antes de modificar esquemas manualmente.
