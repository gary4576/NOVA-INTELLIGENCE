# Publicar NOVA Intelligence y compartirla con amigos

## Diferencia importante

**GitHub** almacena código, no ejecuta PostgreSQL, Express ni Python por sí solo. **GitHub Pages** solo sirve sitios estáticos: no sirve para el inicio de sesión real ni el dashboard conectado. Necesitas desplegar este proyecto en un servicio que ejecute contenedores/Node y una base de datos PostgreSQL accesible.

## 1. Antes de subir código

- Copia el proyecto en una carpeta nueva para revisar; conserva la instalación local que funciona.
- **NO incluyas** `.env`, `backups/`, `.venv/`, `node_modules/`, `uploads/` ni exportaciones de base de datos. Comprueba los cambios con `git status --short` y `git ls-files`.
- El repositorio tendrá `database/seed*.sql` con datos **ficticios** y no tus usuarios reales.
- **No subas tu PBIX local**: puede contener datos/importaciones y/o información de conexión. `.gitignore` excluye `*.pbix`.
- Publica un repositorio con código, nunca claves ni archivos de secretos.

## 2. Subir el repositorio desde Windows (PowerShell)

Instala Git (ya lo tienes) y abre una terminal en la carpeta raíz del proyecto actualizado.

```powershell
git init
git add .
git status --short
# Revisa los archivos ANTES de crear el primer commit.
git commit -m "NOVA Intelligence: version para compartir"
```

Crea un repositorio VACÍO desde GitHub (por ejemplo `NOVA-INTELLIGENCE`) y copia su URL HTTPS. Sin agregar README inicial, ejecuta:

```powershell
git branch -M main
git remote add origin https://github.com/TU_USUARIO/NOVA-INTELLIGENCE.git
git push -u origin main
```

Si ya tienes `origin`, usa `git remote -v` antes de modificarlo. **Subir código a GitHub NO publica la aplicación.**

## 3. Despliegue recomendado: Railway u otro proveedor compatible con Docker

**No uses una copia de tu base local con tus contraseñas reales** en un servidor público. Empieza con una base nueva que contenga únicamente datos ficticios. Evita cargar allí nombres, correos o datos personales reales de pruebas.

1. En Railway crea proyecto y añade una instancia PostgreSQL administrada. Anota la contraseña, host/puerto, nombre de base (elige `nova_intelligence` si puedes) y restricciones de acceso. El despliegue puede tener costo.
2. Conecta el repositorio GitHub a un nuevo servicio web. El `Dockerfile` en la raíz permite construir Node + FastAPI juntos; **solo** Node se expone a internet, Python escucha en 127.0.0.1:8001 dentro del contenedor.
3. Antes de dar tráfico público, en la BD remota instala SQL **una sola vez** con `database/install.sql` ejecutado por `psql` sobre una BD vacía. Este script crea `auth`, `dw`, `etl`, `analytics`, `bi`, roles y datos de demostración. Requiere permisos `CREATE ROLE`, `CREATE EXTENSION`, `CREATE SCHEMA` del usuario de instalación; algunos proveedores restringen estos permisos. Si se rechaza, **no lo fuerces ni ejecutes reset**: adapta la instalación al proveedor.
4. Define las contraseñas de los roles `nova_app` y `nova_etl` en la BD remota mediante `database/passwords.sql` usando `psql` interactivo, sin pegarlas en código ni comandos. El rol `nova_bi` debe existir si utilizarás la pantalla de comprobación Power BI; puedes dejar de usarlo para conectarte desde Desktop si no publicarás Power BI.
5. Configura variables del servicio web **en la interfaz privada del hosting**, nunca en GitHub. Usa un host/puerto/BD remotos válidos y contraseña de `nova_app` (PGUSER/PGPASSWORD) y `NOVA_ETL_PASSWORD` para Python.
6. Configura `REGISTRATION_ENABLED=true` para que los amigos se registren como analistas. **Opcional recomendado:** `REGISTRATION_INVITE_CODE=un_codigo_largo_privado` para compartir solamente a tus amigos. `ALLOW_ADMIN_CREATION=false` para que no puedan aparecer otros administradores desde formularios.
7. Define `NODE_ENV=production`, `HOST=0.0.0.0`, `TRUST_PROXY=1` cuando tu servicio esté detrás del proxy de Railway, `PORT` según el servicio, `PUBLIC_ORIGIN=https://DOMINIO_REAL`, `NOVA_PYTHON_URL=http://127.0.0.1:8001`, `PGSSL` según la configuración de certificado y el proveedor, claves `JWT_SECRET`, `NOVA_SERVICE_KEY` **distintas y aleatorias** (64 dígitos hex). En producción el sitio debe estar bajo HTTPS.
8. Ejecuta el script de bootstrap de administrador **una sola vez** contra la base REMOTA, desde una consola protegida que tenga acceso autorizado a esa BD (p. ej., consola del proveedor o equipo con túnel): `cd server && npm run create-admin`. Esa cuenta será tuya. **El registro público no puede crear administradores.**
9. Verifica `GET https://TU_DOMINIO/api/health`, abre la web, crea una cuenta analista de prueba y confirma que no ve Usuarios ni Importación ETL y que intentar `POST /api/admin/usuarios` responde 403. Comprueba que Dashboard, ABC y Anomalías leen datos.
10. Genera una copia de seguridad de la base remota mediante las herramientas del proveedor, configura monitoreo y conserva un plan de restauración. Las sesiones JWT se invalidan al cambiar `JWT_SECRET`; no cambies esta clave sin intención.

**Importante:** las funciones de ETL dependen de un archivo temporal accesible por Node y Python; este Dockerfile los ejecuta juntos para que compartan `/app/uploads`. No escales este contenedor a varias réplicas sin mover los archivos a almacenamiento persistente compartido y los rate limits a almacenamiento central. El registro público NO verifica correos ni ofrece recuperación por correo; no debe considerarse listo para uso comercial con datos personales reales sin implementar estas funciones y pruebas de seguridad específicas.

## 4. Prueba de registro y permisos

Con `REGISTRATION_ENABLED=true`, el formulario ofrece `Crear cuenta de analista`. Las cuentas creadas por esa vía obtienen el rol `analista` **decidido por el servidor**, aunque intenten enviar `rol=admin`. Un analista puede consultar el dashboard, ventas, productos, Pareto, anomalías, pronósticos ya calculados e Inteligencia Comercial, pero **NO** puede crear usuarios, importar CSV ni ejecutar un nuevo pronóstico. Tu administrador se crea desde `create-admin` o ya existe en tu BD local.

Para limitar registros a amigos, activa el código de invitación. La limitación de solicitudes actual es por proceso (memoria); para un servicio grande o varias réplicas usa Redis/almacenamiento compartido.

## 5. Estrategia de publicación y privacidad

- Publica solo datos SIMULADOS en la demo. No uses correos ni documentos reales de compradores.
- Antes de publicar el código, revisa que no haya credenciales incrustadas en archivos ni historial de Git.
- Desactiva `REGISTRATION_ENABLED` si se reciben registros abusivos.
- No publiques Power BI Desktop local como un embedding sin una cuenta y licencias de Microsoft configuradas.
- TLS/HTTPS, copias de seguridad, protección de contraseñas y monitoreo son obligatorios para operar una app pública.
- El diseño y las pruebas unitarias no sustituyen pruebas end-to-end con tu dominio real.

