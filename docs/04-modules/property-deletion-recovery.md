# Integración recuperable — E3B.5

Extiende E2/E3B.1–4. E3_NOT_READY sigue incondicional. El comando execute HTTP
documentado en `property-deletion-admin.md` conserva esa barrera transaccional;
no hay flag, scheduler ni binding productivo de purga. El coordinador es interno y los puertos
storage/caché productivos no están vinculados. El coordinador no importa SDK S3.

## Transacción y estados

E2 conserva locks Tenant → User → Property → Operation, revalida E1, archivado,
contratos/historia/cobertura, marca, manifiesto V2/ownership/uploads. Dentro del
futuro commit: DB_DELETED, retiro de identidades/MSR, revisión/outbox y auditoría,
DELETE raíz con cascadas. Cualquier error revierte todo; no hay red en transacción.
Sólo el harness Jest test/ puede sustituir la barrera en memoria, para fixtures
nuevos allowlisted y con identidad Development real verificada. El usuario autorizó
expresamente DELETE de esos fixtures; nunca datos preexistentes.

Autorización posterior, 2026-10-20: ensayo local real sobre una única propiedad
sintética nueva y su objeto nuevo en `valorar-development`. El harness Jest
`property-deletion-r2.uat-spec.ts`, excluido del build y de las suites habituales,
reutiliza execute/recuperación y sustituye la barrera sólo en memoria bajo contexto
allowlisted. Verifica identidad Neon Development antes de escribir y admite un
único DELETE ordinario de la adquisición de esa corrida (UUID, PUT create-only,
nonce/ETag/tamaño/hash comprobados); respuesta perdida se recupera por ausencia,
sin reenviar DELETE. Admin/Web sólo en loopback. No acredita exclusividad productiva
ni modifica el contrato productivo `deleteExact`. Ensayo PASS: operación
`cmvg7eba50005hsusug9ixtt4` COMPLETED; evidencia en roadmap E4.

Estados existentes: PREPARED → DB_DELETED → STORAGE_PENDING → COMPLETED.
WEB_PENDING se representa como STORAGE_PENDING + storageState SUCCEEDED y webState
pendiente; no se agrega un segundo enum equivalente. FAILED antes del commit usa
retry E2; después conserva dbDeletedAt y recupera exclusivamente tareas técnicas.
Revocación posterior no cancela compromisos; revocación anterior bloquea commit.

## Lease y recursos

Migración aditiva 009: lease/token de recuperación y error sanitizado en Operation;
cleanupEvidence en Resource; eventos CLEANUP_PROGRESS/COMPLETED. Se reutilizan
attemptCount/nextAttemptAt, cleanupState y webState. No hay backfill de evidencias.
010 añade el guard de INSERT: el conjunto de recursos no puede crecer post-commit,
incluido después de COMPLETED, y se serializa con el lock de Operation.
Claim tenant/operation con SKIP LOCKED, vencimiento y CAS. Reinicio recupera lease
expirada; actor/capacidad no intervienen post-commit. Recursos terminados no se
vuelven a ejecutar. Release del lease y transición/evento son transaccionales.

Manifiesto V2 se valida reconstruyendo el orden de serialización E2 (JSONB cambia
el orden de keys); sin modificar hashes ya persistidos. Debe coincidir exactamente
con Resources, ledger/provenance y tombstones. Se comprueba raíz ausente, ID retirado,
fuentes retiradas, cobertura, ausencia de uploads pendientes y referencias vivas.
Identidad/manifiesto post-commit y recibos terminados quedan inmutables en DB.

## Puertos y resultados ambiguos

Objeto: backendId + namespace + key exacta + generación + tenant/property + digest
de evidencia; nunca URL. Sólo OWNED_EXCLUSIVE/DELETE_AFTER_DB_COMMIT. Retained,
external y demo registran RETAIN sin llamada de borrado; desconocido bloquea.
El puerto debe garantizar delete condicional de esa generación y key no reutilizable.
Antes de borrar se inspecciona esa identidad. Ausencia acreditada permite recuperar
un timeout/crash anterior sin reenviar DELETE; presencia de otra generación o
resultado incierto bloquean. Después del ACK se exige ausencia acreditada; sólo ACK
no es evidencia. Timeouts quedan FAILED recuperable con backoff acotado a una hora.
Lease perdida nunca permite publicar resultado tardío; duplicados físicos sólo
pueden dirigirse a la misma identidad/generación con idempotencyKey estable.

Por cada objeto propio también se exige recibo de retirada de cachés de imágenes
para todos los origins/deployments congelados en E3B.4. El puerto de caché sólo
acredita scope OBJECT_AND_IMAGE_CACHES, identidad y digest de destinos completos.
No se implementa ni se presume soporte real R2/CDN/optimizer. Los recibos de tests
se marcan SIMULATED. El guard 008 se extiende aditivamente: ningún recurso físico
puede completar sin cleanupEvidence de objeto ausente y cachés verificadas.

## Web y finalización

Tras storage se procesa únicamente el outbox de esa operación. Cada destino debe
estar VERIFIED conforme a E3B.4 (410/aliases, ausencia inventario, revisión/no-store).
Web caída conserva trabajo durable y backoff. COMPLETED exige todos los recursos
SUCCEEDED con evidencia, todos los destinos VERIFIED, raíz ausente, reservas
retiradas y manifiesto consistente. Revalidación final bajo lock y CAS; evento de
COMPLETED una sola vez. Las auditorías conservan IDs técnicos, sin URLs/secretos de
proveedores ni mensajes arbitrarios. La evidencia simulada no habilita producción.

## Pendientes operativos

### Gate R2 Development — 2026-10-19

**Extensión local R2 — adquisición verificable (sin habilitación):** el upload
controlado nuevo escribe metadata técnica de tenant, raíz, UUID de adquisición y
SHA-256 del contenido en el mismo PUT create-only. El recibo sin VersionId se
identifica como `acquisition-v1:<uuid>` (no es versión inmutable del proveedor).
El puerto R2 `inspect` compara ledger, Operation/Resource tenant-scoped y HEAD;
metadata contradictoria y 404/timeout no se transforman en ausencia acreditada.
La ruta `deleteExact` ahora permite DELETE ordinario únicamente con una frontera
de escritor único acreditada **fuera** de S3; el binding Nest sigue con esa
frontera desactivada. Valida lease, identidad y HEAD antes de guardar un marcador
durable `DELETE_ISSUED` en Resource bajo lock/CAS. Después envía una sola petición
por intento y exige HEAD 404 posterior; sólo acepta ausencia si existe marcador
previo válido, writer único y raíz ya retirada. Un timeout conserva marcador y
reintento; presencia distinta bloquea. HEAD→DELETE no sería seguro con otro
writer, porque R2 no acredita `If-Match` para DeleteObject. No se reclasifican
adquisiciones anteriores. El coordinador Nest usa este puerto y el adaptador de
caché de imágenes cerrado por defecto hasta acreditar la cadena de entrega;
no se programa recovery. `E3_NOT_READY` permanece antes del commit. Además,
se requiere acreditar/restringir tokens S3, Workers, consola y restauraciones
con escritura sobre `owned-v1/` (o aislar bucket), fuera de esta implementación.

**E4 Web/cachés (integración local):** el coordinador usa el outbox Web existente
por tenant/operación y el puerto de caché de imágenes conectado. Next invalida
tag/rutas con `expire:0`, y el worker verifica cada origen, alias, listing e
inventario después del ACK, con revisión, deployment, headers `no-store` de
Next/Vercel/CDN y ausencia de respuestas stale. Las imágenes de propiedad usan
`next/image` con `unoptimized`: el puerto comprueba la URL pública canónica de
`STORAGE_PUBLIC_URL/owned-v1/...` mediante GET ordinario, sin cache-buster ni
redirect, y sólo emite recibo ligado a identidad y destinos tras 404 con
`no-store` y sin HIT/STALE. El binding productivo de este puerto permanece
cerrado: un probe en un POP no acredita la política de toda la cadena de
distribución. Se requiere confirmar que esa URL y todo CDN/proxy intermedio
no conservan imágenes borradas (y que no se usó `/_next/image` para estos
objetos); si alguna capa almacena la imagen, se necesita invalidación efectiva
en esa capa y verificación de su alcance antes de habilitar el recibo. Web
desplegada también requiere onboarding de todos los `PropertyWebSite`, origins,
aliases, deployment y secretos pareados API/Web, y pruebas con destinos
descartables. `E3_NOT_READY` sigue fijo.

La prueba puntual autorizada en `valorar-development` acreditó PUT create-only,
HEAD con ETag/tamaño/nonce coincidentes, un DELETE ordinario y HEAD posterior 404
sobre un único objeto nuevo. No acreditó generación inmutable ni exclusividad
durante los reintentos del motor. El usuario confirmó que no existe evidencia
verificable del conjunto de writers externos; se detiene la integración destructiva.
No se incorpora adaptador de purga ni binding en E3B.5, y se conserva el requisito
actual de `deleteExact`. No hay flag de aceptación ni recertificación de legacy.

Controles mínimos pendientes para evaluar DELETE ordinario:

1. Inventariar y restringir todos los accesos con escritura al namespace, incluidos
   tokens S3, Workers/bindings, consola, herramientas y restauraciones. Un token
   limitado al bucket no acredita ser el único writer. Todo acceso autorizado debe
   pasar por el canal controlado y el ledger; si no puede imponerse, separar el
   bucket y sus permisos antes de intentar esta alternativa.
2. Conservar permanentemente la reserva del ledger, también ante restores. El
   uploader ya usa UUID, CAS y PUT create-only; `If-None-Match: *` por sí solo no
   impide recrear una key después de DELETE. Ningún escritor debe poder eludir la
   reserva o repetir PUT sobre una adquisición finalizada/retirada.
3. Acreditar evidencia de adquisición durable y comparable por HEAD (identificador
   de adquisición en metadata, tamaño y ETag como evidencia complementaria). Hoy
   el uploader no escribe ese nonce y almacena ETag dentro de un digest; `VersionId`
   o `immutable-key` no demuestran por sí solos identidad de la generación remota.
   Un HEAD correcto no elimina la carrera entre inspección y DELETE.
4. Una vez cerrado el acceso externo, probar con fixtures nuevos reemplazo/recreación,
   uploads en vuelo, crash, timeout, worker concurrente y retry tardío. Una identidad
   distinta o resultado ambiguo debe bloquear, y ausencia exige comprobación posterior.

Sólo después corresponde revisar explícitamente el contrato del puerto y preparar
el adaptador real; la conectividad básica no justifica sustituirlo por DELETE sin
condición. Cachés de imágenes y Web siguen requiriendo acreditación independiente.
Evidencia de preflight y gates en el roadmap E4 existente.

E4 operativa/purgas siguen NO-GO: faltan puertos reales acreditados, exclusividad del
namespace/provider y cobertura de todos los consumidores/cache layers, onboarding
de sitios, conciliación legacy/claims y política de habilitación separada. No existe
switch para levantar E3_NOT_READY ni se implementa UI.
