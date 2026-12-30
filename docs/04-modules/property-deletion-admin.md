# E4 — Admin de eliminación definitiva

Extiende E1/E2/E3B sin habilitar ejecución física. SU configura la capacidad por tenant
desde Plataforma, con confirmación, versión CAS y Toast. No se incluye en
Configuración del tenant. Sólo TENANT_ADMIN ve el acceso de eliminación en el
menú de acciones de la ficha archivada; la revisión se abre a pedido.
En el listado SU `/plataforma/tenants`, «Configurar eliminación» enlaza a la
sección E4 del detalle `/plataforma/tenants/:id#eliminacion-definitiva`;
«Editar» mantiene exclusivamente los datos generales de la inmobiliaria.

GET `/properties/:id/permanent-deletion-review` agrega inspección informativa
tenant-scoped: E1, historia/cobertura y manifiesto V2 reutilizan el motor; identidad,
destinos y operación más reciente se consultan sin preparar/marcar/escribir.
Se devuelven motivos y cantidades, nunca keys, recibos, URLs ni manifiesto.
`eligible` indica controles informativos aprobados; `executionAvailable=false`
y `executionBlock=E3_NOT_READY` permanecen constantes. La inspección no certifica
infraestructura externa ni sustituye revalidación transaccional futura.

GET `/properties/permanent-deletion-operations/:operationId` expone el resumen
E2, incluso sin raíz o con capacidad revocada; requiere TENANT_ADMIN activo en
tenant activo y permiso fijo. Operación ajena/inexistente devuelve 404.
POST `/properties/:id/permanent-deletion-request` exige TENANT_ADMIN, permiso fijo,
tenant activo, `{confirmation:"ELIMINAR",idempotencyKey}` (clave aleatoria 16–128
caracteres permitidos); llama a E2 `prepare` bajo locks. Revalida capacidad,
archivo, contratos e historia verificable, ownership/manifiesto, registra
PREPARED, recursos y auditoría; replays con misma clave devuelven misma operación.
PREPARED sólo reserva la raíz 15 minutos, no ejecuta DELETE. POST
`/properties/permanent-deletion-operations/:operationId/abort` permite cancelar
antes del commit, también después de revocar capacidad, y libera la marca.
Todos los comandos son privados/no-store y tenant-scoped.
POST `/properties/permanent-deletion-operations/:operationId/execute` exige
`{confirmation:"ELIMINAR"}` exacto y delega en E2 `execute`: revalida actor original,
capacidad, archivo, historia, manifiesto y expiración bajo locks. El ID durable
identifica el intento y el motor conserva idempotencia post-commit. La barrera
E3_NOT_READY continúa incondicional antes de DELETE, también en Development.
No hay retry HTTP ni worker/adapter físico conectado. No se concede ejecución por
header, tenant, variable local ni fixture. R2/Web acreditados siguen pendientes.

En ficha archivada, el menú de acciones permite abrir la revisión de eliminación
para TENANT_ADMIN. Con capacidad efectiva se ofrece «Eliminar definitivamente»
dentro del flujo específico; si existen bloqueos la confirmación queda deshabilitada.
ConfirmModal exige ELIMINAR exacto para preparar una
solicitud y enviar execute sobre su ID, y se deshabilita ante bloqueos/carga/error.
Un rechazo o timeout de execute conserva el enlace al seguimiento de la operación
preparada, sin declarar éxito ni perder la clave. Sólo COMPLETED permite mensaje
de finalización. Activas no ofrecen acción.
Se conservan Archivar/Restaurar. Seguimiento usa estado durable y sólo COMPLETED
declara finalización; actualización manual, accesible y sin polling automático.

UAT y gate de publicación: `docs/09-roadmap/property-permanent-deletion-e4.md`.
