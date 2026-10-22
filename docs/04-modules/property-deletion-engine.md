# Motor durable de eliminación — E2

Fecha: 2026-10-15. Contrato aditivo a `property-permanent-deletion.md`.

**Extensión E3B.5:** `property-deletion-recovery.md` integra recuperación post-commit,
leases/CAS, validación V2 contra ledger/Resources, puertos exact-object y cachés,
outbox por operación y finalización auditada. No se registra un ejecutor productivo:
los puertos sólo se implementan en tests. La barrera fija permanece incondicional.
El usuario autorizó un harness Jest no desplegable que prueba DELETE de fixtures
nuevos allowlisted en Development, incluyendo cascadas/rollback; nunca datos previos.
El cast `property_identity_retire(...)::text` permite al adaptador Prisma leer el
retorno void sin cambiar la función 007. Antes del commit se compara también el
conjunto persistido de Resources con el manifiesto recién capturado.

**Extensión E3B.4:** `property-web-retirement.md` define outbox por sitio, revisión
de publicación tenant, 404/410, invalidación Next y verificación independiente del
ACK. `commitDeletion` encola después del retiro de identidad y antes del DELETE,
en la misma transacción dormida. Una constraint diferida exige outbox al commit.
El worker opt-in sólo toma tareas post-commit con raíz ausente; usa leases/CAS,
retry durable y evidencia por origen. No requiere autorización del actor original
para terminar trabajo técnico ya comprometido. Sólo actualiza webState; no marca
COMPLETED ni toca storage. La barrera fija sigue antes de todo efecto de ejecución.

**Extensión E3B.3:** `property-identity-retirement.md` define reservas durables de
ID/slug/origen. `commitDeletion` llama a `property_identity_retire` después de la
barrera fija y antes del DELETE, en la misma transacción. Conserva internalCode
histórico, retira aliases conocidos y vincula MSR a la Operation; una constraint
diferida rechaza el commit si la raíz sigue presente. La rama sigue inaccesible
en ejecución real. Archivado, restauración, preparación y aborto no retiran nada.

**Extensión E3B.2:** las nuevas preparaciones capturan recursos V2 conforme a
`property-image-ownership.md`. UNKNOWN, falta de cobertura storage e intents no
asentados deniegan con `OWNERSHIP_UNVERIFIED`. A autoriza sólo acción futura
DELETE_AFTER_DB_COMMIT; B/C/D RETAIN. Estado de tareas sigue NOT_STARTED.
Operaciones V1 existentes no se promueven: deben abortarse/reprepararse; el hash
V2 impide ejecución/retry de un snapshot V1. La barrera fija se conserva.

## Decisiones y límite de ejecución

E1 permanece vigente: tenant activo, actor activo TENANT_ADMIN, permiso fijo
`property.permanent_delete`, capacidad ON, propiedad propia y archivada.
SU no ejecuta. No se agregan rutas HTTP ni acciones Admin.

Decisión explícita de E2: **diferir protección de vínculos históricos**. Se cambia
la FK actual RentalContract→Property de SET NULL a RESTRICT, sin filtrar estados
y sin modificar contratos existentes. Se conserva simple: Development contiene
dos anomalías cross-tenant deliberadas de fixtures E1. Se agrega índice propertyId
para la FK y búsqueda defensiva global de dependencias. Las referencias actuales
cross-tenant también bloquean; no se divulga el contrato ajeno.

RESTRICT protege carreras con INSERT/UPDATE de referencias; un nuevo vínculo
concurrente no puede quedar desvinculado por DELETE. No reconstruye asociaciones
anteriores ni impide una desvinculación funcional actual. El historial legacy y
las reglas futuras de asociación requieren decisión posterior. No se modifica
la edición de contratos, sus snapshots, obligaciones o historial.

**E3B.1 (2026-10-15):** la política histórica ya registra en PostgreSQL cada
asociación futura Property–RentalContract de forma inmutable. Un trigger conserva
el vínculo tras desvinculación; otro marca observación desde el INSERT de Property.
Las propiedades anteriores tienen cobertura NULL y permanecen bloqueadas. Las
asociaciones actuales se copiaron a la tabla de historia sin alterar contratos;
las anomalías tenant legacy quedan registradas y nuevas asociaciones cross-tenant
se rechazan. El motor comprueba historia y cobertura al preparar y ejecutar.

**Revisión de cobertura E3B.1:** `contractHistoryTrackedSince` acredita únicamente
el comienzo de observación de una fila, no una identidad realmente nueva. El usuario
aprobó el bloqueo conservador: ninguna alta manual/import/seed se certifica por
INSERT ni por ausencia de contratos. Se agrega `PropertyContractHistoryEvidence`,
tenant-scoped e inmutable, con origen `VERIFIED_NEW_IDENTITY`, `IMPORTED`,
`HISTORICAL_RECREATION` o `UNKNOWN`, referencia y digest de evidencia y comienzo de
cobertura. Fila ausente equivale a UNKNOWN. Sólo VERIFIED_NEW_IDENTITY con evidencia
explícita que cubra desde el comienzo de observación puede pasar este control;
cualquier vínculo contractual conocido prevalece y bloquea.

El POST ordinario de Property emite evidencia únicamente para la raíz que acaba de
crear, dentro de la misma transacción: utiliza el timestamp observado por el trigger
003, una referencia técnica `property-create:v1:<id>` y un SHA-256 de la identidad,
actor técnico e inicio de observación. Exige además que el trigger 005 haya creado
la cobertura storage. Un fallo revierte la creación completa. Importaciones, seed,
bulk y raíces preexistentes no se certifican; tampoco se expone endpoint, DTO ni
configuración para certificar retrospectivamente.
No se implementa un emisor para las otras vías de creación.
Los casos positivos son fixtures sintéticos controlados. Un hash acredita integridad
de la evidencia referenciada, no demuestra por sí solo su veracidad: un futuro emisor
deberá acreditar origen y cobertura con un contrato aprobado antes de habilitarse.
Las filas previas no se recertifican ni se cambian sus timestamps. Asociaciones
históricas conocidas se conservan.

La evidencia se vincula a IDs técnicos de Property sin FK que desaparezca al borrar
la raíz; tiene FK RESTRICT a Tenant. Un trigger valida tenant, Property existente,
cobertura observada, ausencia de marca y fuentes importadas para evidencia nueva
verificada. Los refs raíz MigrationSourceRef y esa evidencia se serializan con el
mismo lock de Property: una importación no puede coexistir con certificación de
identidad nueva. Las demás clases no habilitan eliminación. Sin evidencia no se
infiere origen; con ref raíz se identifica importación pero sigue denegada.

La migración 003 se preserva; la nueva 004 añade la evidencia y sus constraints,
sin backfill ni cambios a Property/Rental preexistentes. Prisma mapea explícitamente
la FK histórica ya existente, sin renombrarla en PostgreSQL.

**E2/E3B.1 no permite ejecutar eliminación física**, ni siquiera de fixtures. Un gate
interno fijo falla con `E3_NOT_READY` dentro de la transacción antes del DELETE.
No es configurable mediante entorno, capability, DTO, SU ni parámetro de llamada.
E3 deberá reemplazar ese gate por verificación de ownership, retención histórica,
tombstones e invalidación Web durable. Sólo tests unitarios con persistencia
simulada pueden ejercitar la rama posterior; PostgreSQL real debe conservar filas.

Los métodos internos reciben la identidad autenticada del caller de confianza;
releen su rol/estado y tenant desde persistencia. No hay entrada HTTP/CLI para
preparar, ejecutar o recuperar. Ejecución/retry requieren el mismo actor de la
operación; lectura/aborto permiten otro TENANT_ADMIN autorizado del tenant. Lectura
y aborto admiten capacidad OFF para consultar/liberar una preparación revocada.

## Persistencia

- `PropertyDeletionOperation`: tenant, target Property ID técnico **sin FK a la
  raíz**, actor técnico sin FK User, hashes de idempotencia/request, estado,
  manifiesto JSON técnico y digest, fechas, expiración, intentos/versión, error
  normalizado y subestados storage/Web. Unique tenant/idempotency hash; índice
  parcial de una operación no terminal por tenant/Property.
- `PropertyDeletionResource`: imagen ID, key exacta, backend nullable (no acreditado
  en E2), clasificación UNVERIFIED, resultado de limpieza, intentos/error. FK
  compuesta tenant/operación; unique operación/imagen. No URL ni credenciales.
- `PropertyDeletionEvent`: append-only desde aplicación, tenant/operación opcional,
  actor técnico, tipo/código normalizados y fecha. Los rechazos autorizables pueden
  persistirse sin operación; identidad/contexto inválido se registra sanitizado
  en logging, sin crear filas para un tenant ajeno.
- `Property.pendingDeletionOperationId`: FK compuesta tenant/operación; sobrevive
  sólo hasta aborto o DELETE raíz. La operación, recursos/eventos no dependen de
  Property mediante cascada. Tenant usa RESTRICT para conservar evidencia.

Manifiesto: IDs de listings/precios/imágenes/features/accesos/referencias raíz de
importación, counts implícitos y storageKey por recurso; nunca ficha, dirección,
descripción, precio, email, token ni URL firmada. Keys con sintaxis de URL/query,
controles o longitud excesiva bloquean preparación; key válida no acredita ownership.
Las keys requieren acceso técnico restringido y política de retención en E3.
Se limita cada colección a 1000 filas (lectura de 1001 para detectar exceso);
superar el límite falla cerrado. Transacción de hasta 15 s, espera de conexión
de hasta 5 s. Retry pre-DB sólo para `TRANSACTION_FAILED`, hasta cinco intentos
contabilizados y con espera mínima de un segundo. Rechazos de política no son
reintentos automáticos. No se hacen llamadas de proveedores en el motor.

## Estado y recuperación

`PREPARED → DB_DELETED → STORAGE_PENDING → COMPLETED` es el camino futuro.
E2 alcanza PREPARED y puede pasar a FAILED (fallo transaccional recuperable) o
ABORTED antes de DB; `dbDeletedAt` distingue fallos posteriores irreversibles.
La limpieza permanece NOT_STARTED en E2. No hay worker ni transición ficticia a
COMPLETED. Recursos e identidad de operación sobreviven a reinicios.

Preparación/ejecución/reintento/aborto son métodos internos. Cada llamada relee E1
en la misma transacción y no confía en una preview anterior. Idempotency key se
almacena como SHA-256: mismo tenant/key/request devuelve la operación existente;
otro target/actor devuelve conflicto. Distintas keys no crean dos operaciones
activas. El resultado de commit ambiguo se resuelve consultando el mismo key.

Lock order: Tenant → User → Property → Operation. Tenant FOR UPDATE serializa
con configuración SU/revocación; User FOR SHARE con cambio de rol/estado;
Property FOR UPDATE con writers. No efectos de red dentro de transacciones.
Control de versión protege transiciones tardías tras un error; fallos no revierten
DB_DELETED. Errores persistidos provienen de una allowlist, nunca de error.message.

Preparación vence a los 15 minutos. Abort/recovery interno libera la marca bajo
lock, preservando manifiesto/eventos. Revocación no impide liberar una operación
pre-DB mediante recuperación técnica; no habilita a eliminar. No hay scheduler:
E3 deberá conectar un ejecutor recuperable antes de habilitar uso real.

## Coordinación PostgreSQL

Triggers nuevos protegen actualizaciones/restauración/borrado de Property marcada
y escrituras de Listing, Price, Image, FeatureAssignment y AgentAccess. Cada writer
toma lock padre y verifica marca en DB; incluye writers bulk/import sin modificar
su código. Price resuelve y bloquea su listing padre antes de Property. El orden
de locks de escrituras legacy puede producir un deadlock detectado por PostgreSQL;
la transacción falla completa, nunca pierde recursos. Se reintenta explícitamente.

El marcador sólo se instala sobre Property archivada, operación PREPARED del mismo
tenant/target; sólo se libera tras ABORTED. DELETE coordinado exige estado durable
DB_DELETED dentro de la misma transacción. El gate fijo E2 impide alcanzar ese estado
por el motor. PostgreSQL RESTRICT protege contratos independientemente del motor.

Antes del futuro DELETE: releer actor/flag/archivado/dependencias, verificar marca,
manifest hash y tenant de hijos; preparar resultado DB/evento y borrar raíz en una
transacción. Cualquier fallo revierte todo. No se cambia comercialización durante
preparación. R2, tombstones e invalidación quedan pendientes de E3.

### Alcance pendiente de coordinación

La coordinación E2 cubre filas PostgreSQL de Property y sus hijos actuales. No
acredita ownership de objetos, no coordina PUT/DELETE externos y no bloquea writers
de `MigrationSourceRef` (referencia polimórfica sin FK). Esos refs se capturan por
ID y se comparan al ejecutar, pero el manifiesto no sustituye tombstones ni evita
un import futuro. E3 debe cerrar esa carrera antes de retirar la barrera fija.
La FK RESTRICT permanece necesaria incluso con estos locks. Un SQL privilegiado
que altere operación/trigger no es una interfaz de autorización soportada.
