# Despliegue gratuito: NOVA + Neon + Render

## Estado y consideraciones

Repositorio: `gary4576/NOVA-INTELLIGENCE`.
La app usa un Dockerfile para ejecutar Express (publico) + FastAPI (interno).
Render Free puede suspender el servidor por inactividad y tiene RAM limitada;
el pronostico Random Forest puede necesitar mas memoria. Neon Free tiene cuotas.
**No se garantiza disponibilidad continua ni cero cargos si cambias de plan**.

## A. Base Neon aislada

1. En `console.neon.tech`, abre el proyecto `NOVA-INTELLIGENCE`, rama `production`.
2. Crea en **Databases -> Add database** una base **nova_intelligence**,
   owner `neondb_owner`. No borres `neondb`.
3. En **Connect**, elige `nova_intelligence`, rol `neondb_owner`,
   *Connection pooling OFF* (sin `-pooler`). Nunca compartas la cadena.
4. Desde Windows PowerShell en la raiz del repo, emplea psql 19:
   ```powershell
   cd D:\PROGRAMACION\NOVA-INTELLIGENCE
   $psql = "C:\Program Files\PostgreSQL\19\bin\psql.exe"
   # Sustituye SOLO el host por el que te ofrece Neon; no copies contrasenas aqui:
   $hostNeon = "ep-REEMPLAZAR.us-east-2.aws.neon.tech"
   & $psql "host=$hostNeon port=5432 dbname=nova_intelligence user=neondb_owner sslmode=require" -v ON_ERROR_STOP=1 -f "database/install_neon.sql"
   if ($LASTEXITCODE -ne 0) { throw "Instalacion fallida. Revisa salida; NO ejecutes reset.sql." }
   & $psql "host=$hostNeon port=5432 dbname=nova_intelligence user=neondb_owner sslmode=require" -v ON_ERROR_STOP=1 -f "database/neon_passwords.sql"
   if ($LASTEXITCODE -ne 0) { throw "Configuracion de roles fallida." }
   ```
   `psql` pedira la contrasena de `neondb_owner` cuando sea necesario.
   El segundo script **NO solicita claves definitivas**: inicia cada rol NOLOGIN
   con una clave temporal aleatoria desconocida, valida LOGIN y termina.
   **Accion obligatoria inmediata:** abre Neon Console > rama production > Roles,
   selecciona **Reset password** para cada rol: `nova_app`, `nova_etl`, `nova_bi`.
   Guarda las tres nuevas claves generadas por Neon en un gestor de contrasenas.
   No publiques contrasenas ni URLs completas en capturas, chats ni GitHub.
   No utilices `\\password` de psql con Neon: envia hash SCRAM y causa error HTTP 400.

`install_neon.sql` esta protegido para no ejecutarse dos veces: verifica el
nombre de la base y que aun no existan los esquemas.
Las vistas e indices se crean con el usuario propietario de Neon.
Si falla por falta de permisos (por ejemplo, CREATE ROLE), detente.

## B. Render, una vez que la BD este lista

1. En Render: **New -> Blueprint**, autoriza acceso al repositorio privado,
   selecciona `gary4576/NOVA-INTELLIGENCE`. Detectara `render.yaml`.
2. El archivo solicita el plan `free`, `PGHOST`, `PGPASSWORD`,
   `NOVA_ETL_PASSWORD`, genera claves aleatorias y mantiene registro cerrado.
   Introduce datos remotos: `PGHOST` (host sin `-pooler`),
   `PGDATABASE=nova_intelligence`, `PGUSER=nova_app`.
   Elige un secreto privado de invitacion largo para `REGISTRATION_INVITE_CODE`.
   No uses `neondb_owner` como cuenta de aplicacion.
3. Configura `PUBLIC_ORIGIN` con el dominio HTTPS real cuando Render lo asigne,
   sin barra final, y comprueba `/api/health`.
4. Crea el admin **UNA sola vez** con el script interactivo
   `server/scripts/create-admin.js`, contra la base REMOTA utilizando
   `nova_app`. Antes de ejecutarlo, comprueba el destino con
   `SELECT current_database(), inet_server_addr()` y confirma que no es local.
   Nunca compartas credenciales.
5. Cambia en Render `REGISTRATION_ENABLED` de `false` a `true`.
   Invita a tus amigos con el codigo (sin publicarlo en GitHub).
6. Haz una prueba de analista: `/api/auth/register`, login, lectura de
   dashboard, y rechazo 403 de `/api/admin/usuarios`.

## Limitaciones de la demo

- Render Free suspende tras inactividad y el primer acceso puede demorar.
- Random Forest puede fallar por memoria: revisar logs de Render antes de
  habilitar pronosticos con datos numerosos.
- Sesiones y limitadores de solicitudes se gestionan en un solo proceso.
- Los uploads CSV son temporales dentro de un contenedor efimero.
- Power BI Desktop no se incrusta automaticamente como sitio publico.
- Solo utiliza datos simulados, **nunca datos reales de personas**.
