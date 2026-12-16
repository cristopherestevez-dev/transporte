# Revisión de seguridad — 16/12/2026

Revisión del repositorio, pruebas integradas con MongoDB real y revisión autorizada del VPS de atlasops.com.ar. Los cambios de la aplicación están preparados localmente: no se publicaron ni se rotaron credenciales. Con autorización explícita se aplicó únicamente el endurecimiento de SSH/firewall descrito más abajo. No equivale a un pentest ni garantiza ausencia de vulnerabilidades.

## Hallazgos corregidos

| Hallazgo | Corrección |
| --- | --- |
| `backend/.env` estaba versionado con una contraseña de ejemplo de MongoDB local. | Retirado del índice de Git conservando el archivo local. Se ignoran entornos privados, claves, certificados privados y respaldos. |
| Dependencias vulnerables en backend y herramientas raíz, incluidas alertas críticas. | Mongoose 9.13.6 y actualizaciones de los lockfiles. Se adaptaron los tipos y los hooks de pruebas a Mongoose 9. Node mínimo: 20.19; Docker usa Node 22. |
| Operadores MongoDB podían llegar en los cuerpos de algunos CRUD. | Rechazo recursivo de claves con `$`, puntos y claves de prototipo, además de límites de profundidad y cantidad de campos. |
| CORS de backend permitía cualquier origen. | El navegador debe usar el proxy autenticado de Next.js; no se conceden permisos CORS directos. |
| El proxy leía cuerpos completos sin un límite propio. | Límite real de 8 MiB, incluso sin Content-Length, JSON obligatorio cuando hay cuerpo, rechazo de rutas ambiguas/orígenes externos y tiempo máximo de conexión. |
| Faltaban cabeceras de seguridad en la web publicada. | CSP para marcos, objetos y base; SAMEORIGIN, nosniff, Referrer-Policy y HSTS en producción. Se mantiene la vista previa de documentos del mismo origen. |
| La entrada por credenciales solo limitaba intentos por cuenta. | Se agrega límite por dirección en frontend, se acota la memoria de ambos limitadores y se valida el tipo y longitud de la identidad. |
| Valores privados débiles podían llegar al arranque/despliegue. | Producción exige JWT de al menos 32 bytes; NextAuth rechaza un secreto corto. El despliegue comprueba los secretos y la coincidencia del JWT entre servicios antes de modificar archivos o reiniciar servicios. No imprime valores. |
| Caché financiera antigua en localStorage sin separación por usuario. | Se elimina su uso y se limpian las dos claves heredadas al iniciar la aplicación. La planilla usa los datos autorizados del backend y conserva el guardado por API. |
| Errores de MongoDB podían devolver detalles técnicos. | Respuestas genéricas para validación/casteo; manejo explícito de JSON inválido, tamaño excesivo y codificación no admitida. |
| MongoDB y Mongo Express locales publicaban puertos en todas las interfaces, con contraseña fija y panel sin autenticación. | Puertos limitados a loopback, contraseña obtenida del entorno y panel opcional con autenticación. No se modificó ninguna base existente. |
| La publicación no tenía una barrera de seguridad previa. | Workflow reutilizable: revisión de archivos privados/claves, auditoría de dependencias con umbral alto, TypeScript y pruebas. El despliegue depende de su aprobación. |
| El controlador nuevo envuelve el error de transacciones no disponibles y provocaba un 500 al crear una factura con viaje en MongoDB standalone. | Se reconoce el error original específico, incluso envuelto; se conserva la recuperación con identificadores estables y no se ocultan errores de otra naturaleza. Verificado contra MongoDB real en ambas topologías. |

La firma de tokens del frontend está marcada `server-only`; se desactivan explícitamente los mapas de código del navegador y la cabecera que identifica Next.js.

## Verificaciones

- Backend: 62 pruebas aprobadas, incluyendo aislamiento entre empresas, perfiles, documentos, facturación, inyección de operadores/prototipos y compatibilidad con errores del controlador nuevo. TypeScript sin errores.
- Frontend: 53 pruebas aprobadas, incluyendo origen, límites del proxy, rutas e intentos de acceso. Compilación de producción correcta.
- Preflight del despliegue: prueba aprobada para configuración válida, secreta débil, ausente o distinta entre servicios. Servidor Next de producción iniciado temporalmente en loopback: cabeceras presentes, entornos privados 404, API sin sesión 401, solicitud de otro origen 403 y autenticación configurada operativa. Docker Compose local validado sin iniciar servicios.
- Auditorías npm completas de raíz, backend y frontend: cero vulnerabilidades conocidas al momento de la revisión.
- Escaneo de archivos versionados e historial: no se detectaron los formatos de tokens de GitHub, claves AWS/Google o claves privadas revisados. El historial de entornos no mostró asignaciones privadas no identificadas como vacías/ejemplos según las reglas aplicadas. Estos escaneos no detectan todos los formatos posibles de secretos.
- Los 55 archivos examinados de los recursos generados para navegador y públicos no contenían los cinco valores privados configurados que se compararon; no había mapas de código generados.
- Web publicada: `/login` responde 200; `/.env`, `/.git/config`, `/db.json` responden 404; `/api/backend/proveedores` sin sesión responde 401. Las cabeceras nuevas todavía requieren publicar estos cambios.
- MongoDB 7 real: 12 escenarios aprobados con réplica y 11 sin réplica; el escenario de rollback transaccional se omite deliberadamente en standalone. Las pruebas usan la aplicación HTTP completa, autenticación y modelos reales, sin dobles de base de datos. Cubren aislamiento CRUD/agregaciones/concurrencia, escalada de perfiles, documentos y PDF, facturas relacionadas, creación de viaje desde factura, rechazo de duplicados, pagos agrupados, migración repetible de datos antiguos, cierre/reapertura de planillas y revocación de acceso. Bases temporales con datos sintéticos, sin copiar ni leer registros de producción.
- Estas pruebas integradas y la compilación del frontend quedan incluidas en el workflow que bloquea el despliegue ante fallos. La suite se ejecuta con `npm run test:integration --prefix backend` y exige `SECURITY_MONGODB_URI` explícita, host loopback, puerto de pruebas y nombre de base aleatorio; la limpieza solo elimina esa base temporal.

## VPS revisado y endurecido con autorización

- Los únicos puertos públicos observados son SSH/HTTP/HTTPS. MongoDB, backend y frontend no están publicados directamente. El archivo `.env.production` pertenece a root y tiene permisos `600`.
- `JWT_SECRET` y `NEXTAUTH_SECRET` tienen 64 bytes y 16 caracteres distintos; no coinciden con los ejemplos conocidos. El JWT coincide entre frontend y backend. Las contraseñas MongoDB revisadas no coinciden con los ejemplos identificados. No se mostraron valores privados.
- MongoDB usa réplica. El usuario de aplicación tiene `readWrite` sobre `transporte` y `transporte_prueba`, sin rol root/admin observado. Conviene separar credenciales por entorno. El backend publicado apunta actualmente a `transporte_prueba`; el script de publicación conserva la base activa y no cambia su destino.
- Google OAuth está configurado. La clave de Maps no está configurada en el despliegue; la captura del usuario tampoco muestra claves de API en ese proyecto. No hay una clave de Maps de esta aplicación que restringir en ese estado.
- Se detectaron acceso SSH por contraseña habilitado, root admitido por SSH y UFW inactivo con política INPUT ACCEPT. Con autorización explícita se aplicó `deploy/harden-vps.sh`: contraseñas SSH desactivadas, root solo por clave, UFW activo con entrada denegada por defecto y reglas 22/80/443 para IPv4 e IPv6. Se guardó el estado del archivo de configuración modificado en un directorio privado de root.
- Estado actualizado tras la recuperación: UFW permanece inactivo porque una prueba controlada volvió a bloquear conexiones SSH nuevas; su temporizador revirtió el cambio. Con autorización explícita se creó y activó el firewall administrado de Hostinger «AtlasOps SSH y Web»: acepta TCP 22/80/443 e ICMP y descarta el resto. Se verificó el interruptor activo, sin cambios pendientes, y una conexión SSH nueva por clave después de sincronizar las reglas. `/login` responde 200; backend, frontend y MongoDB permanecen saludables. No se desplegó la aplicación ni se reinició el servidor.
- El servidor indica reinicio pendiente. Inicialmente no se pudo confirmar un respaldo de MongoDB. Después, con autorización explícita, se creó y verificó el respaldo indicado abajo.

## Respaldo real y restauración verificada — 16/12/2026

- Base activa respaldada: `transporte_prueba`. Archivo en el VPS: `/opt/atlasops/backups/transporte_prueba-20261216T153539Z.6g5k4DIs/database.archive.gz` (6.458.846 bytes).
- Directorio privado de root con permisos `700`; archivo con permisos `600`. Las credenciales se utilizaron mediante un archivo temporal privado dentro del contenedor y se eliminaron después; no se imprimieron ni se guardaron en el respaldo del proyecto.
- Se comprobaron los manifiestos del origen antes y después del dump para detectar cambios durante la copia. Se restauró el archivo en un contenedor temporal con la misma imagen MongoDB del servidor, sin red ni puertos publicados.
- Resultado: coinciden 24 colecciones, 370 documentos, 68 índices, opciones de colección y hashes de contenido. Archivo comprimido validado y checksum SHA-256 comprobado después de la restauración. El directorio contiene `RESTORE_VERIFIED`, los manifiestos y `SHA256SUMS`.
- Se eliminó el contenedor temporal con sus volúmenes. La base original no se modificó; backend, frontend y MongoDB siguen saludables y `/login` responde 200. No se publicó a main.
- Procedimiento reutilizable: `scripts/backup-verify-vps.sh`. La prueba se limita a restaurar en un contenedor desechable; no restaura sobre la base activa. Si los datos cambian durante el dump o la restauración difiere, finaliza con error y no genera la marca de verificación.
- Esta copia permanece en el mismo VPS. No se configuró una programación periódica ni una copia externa; esos controles de recuperación ante pérdida del servidor siguen pendientes.

## Pendientes del entorno antes de producción

1. Respaldo recuperable de la base activa: completado y verificado como se detalla arriba. Repetir si hay cambios importantes antes de publicar. Configurar copias periódicas y una copia externa protegida para cubrir pérdida del VPS.
2. Planificar el reinicio pendiente y la actualización del sistema/imágenes en una ventana controlada. No se ejecutaron como parte de la revisión de solo lectura ni del endurecimiento autorizado.
3. Mantener los secretos fuera de Git. Quitar un archivo no borra sus versiones antiguas; no se reescribió el historial. No se detectó una credencial real que reutilizara los ejemplos revisados. En MongoDB con volumen existente, cambiar `MONGO_INITDB_ROOT_PASSWORD` no cambia la contraseña del usuario ya creado.
4. Si se habilita Maps más adelante, restringir la clave pública por dominios y API utilizadas y establecer cuotas. Las claves `NEXT_PUBLIC_*` y el JavaScript del frontend son visibles por diseño; JWT, OAuth privado y URI de base deben permanecer en servidor.
5. Separar los usuarios MongoDB por entorno y mantener copias externas protegidas. El usuario actual puede leer/escribir las dos bases mencionadas.
6. El limitador de login es por proceso y depende de que el proxy reemplace las cabeceras de IP no confiables. Para varias réplicas o protección frente a ataques de volumen, usar un límite compartido o en el proxy/CDN. La CSP agregada no implementa nonces de scripts. La validación de archivos comprueba tipo, tamaño y firma, y no es un antivirus.

## Desarrollo local

Configurar `MONGO_ROOT_PASSWORD` y `MONGO_EXPRESS_PASSWORD` en un `.env` local ignorado antes de usar Docker Compose; ver `.env.example`. Para abrir Mongo Express, habilitar el perfil `tools`. Mantener las credenciales de la URI local sincronizadas con el usuario real de MongoDB. La migración heredada requiere `MONGODB_URI` explícita y ya no incluye una contraseña fija.

Ejecutar `node scripts/security-check.cjs`, las auditorías npm y las pruebas antes de publicar. Nunca copiar secretos a archivos de `public`, código cliente, issues, logs ni descripciones de cambios.

## Recuperación del VPS y documentación internacional

Se observó un evento OOM que terminó procesos, incluido mongod, durante el incidente. Se habilitó swap de 2 GiB con permisos 600 para reducir ese riesgo. La configuración local limita la generación de páginas a un trabajador y el script de despliegue compila los servicios secuencialmente. El script de endurecimiento ya no activa UFW: la protección de red se administra en Hostinger. No se restableció SSH ni se reinició el VPS al recuperarse el acceso.

Hostinger muestra respaldos periódicos del proveedor; no se comprobó su restauración. El archivo MongoDB y su restauración aislada sí se verificaron como se detalla arriba.

Las facturas antiguas sin viaje asociado pueden conservar documentación independiente mediante rutas autenticadas del comprobante. La identidad del documento se deriva del comprobante y de la empresa operadora; no del cuerpo enviado. Agregar estos documentos no crea viajes ni altera importes y siguen disponibles al vincular después un viaje. La corrección de aplicación requiere publicación.
