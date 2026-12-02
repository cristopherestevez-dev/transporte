# Mi perfil del chofer

La navegación del chofer incorpora Mi perfil (`/mi-perfil`), junto a Mis viajes y Mi camión, con el mismo diseño adaptable a celulares.

- Consulta de nombre, DNI, teléfono y número operativo de la ficha vinculada a la cuenta.
- Licencia: fecha de vencimiento, días restantes y estado (vigente, por vencer dentro de 90 días, vence hoy, vencida o sin fecha).
- El vencimiento se interpreta como fecha calendario de Argentina; el día de vencimiento se muestra como “Vence hoy”.
- El chofer puede editar nombre, DNI, teléfono y vencimiento de licencia. El número operativo sigue siendo automático. El formulario permite guardar o cancelar y conserva los cambios al volver de otra pestaña.
- `GET /api/mi-operacion/perfil` obtiene la ficha a partir de la sesión y dentro de la empresa autenticada; no acepta un identificador de chofer para seleccionar otra ficha.
- `PATCH /api/mi-operacion/perfil` actualiza únicamente esos cuatro campos de la misma ficha. Valida datos obligatorios y fechas reales, y rechaza cambios de empresa, camión, permisos o identificadores.
- Nuevo permiso `mi-perfil`, incluido en el perfil Chofer predeterminado y configurable desde Seguridad. Los perfiles con permisos personalizados deben habilitarlo allí.
- Si la cuenta no está vinculada a una ficha o esta ya no existe, se muestra el error y la opción de reintentar.
- Se verifican permisos, aislamiento de ficha/empresa y fechas límite de la licencia.
