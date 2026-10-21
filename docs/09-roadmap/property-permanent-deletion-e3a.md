# E3A — Cierre de reglas para eliminación definitiva

Fecha: 2026-10-15. **Auditoría focalizada y diseño; sin implementación.**

## 1. Dictamen técnico y preflight

**El diseño es viable sobre E2, pero hoy no existe una propiedad certificada por
este gate para purga. GO técnico condicionado para E3B; no iniciar su implementación
hasta aprobar las decisiones D1–D7 de la sección 8. NO-GO para ejecución.**

`E3_NOT_READY` continúa incondicional en
`apps/api/src/modules/property-permanent-deletion/engine/property-deletion-execution-gate.ts`.
No se cambia la autorización E1: sólo TENANT_ADMIN con permiso fijo
`property.permanent_delete`, tenant/usuario activos y capacidad ON. SU configura,
no ejecuta. La habilitación del tenant nunca sustituye evidencia de elegibilidad.

### Estado comprobado

- Rama: `feature/property-permanent-deletion`.
- HEAD: `4a303472fb265276672cc4f9232f6658c53f270c`.
- Worktree: `C:/Users/leomo/AppData/Local/Temp/opencode/valorar-property-deletion-e1`.
- E1/E2 sin commit; inventario de integridad previo de 2159 archivos tracked y
  untracked, con hashes, sin copiar secretos:
  `C:/Users/leomo/AppData/Local/Temp/opencode/valorar-e3a-preflight-1792096123372.json`.
- Development: proyecto `square-lab-71259415`, branch `br-hidden-mud-ach3itrr`,
  endpoint `ep-super-glade-ac3ywgv7`, host
  `ep-super-glade-ac3ywgv7.sa-east-1.aws.neon.tech`, base `neondb`.
- Wrapper seguro `db:dev:migrate:status`: **33/33 aplicadas**. Identidad Neon y
  checksums contrastados en una transacción **READ ONLY**, sin consultar otra rama.
- E1 `202610150001_property_permanent_deletion_authorization`:
  `29902284908645bd243a25217b879fb6c89583fac02343b8222fd31fe0686d40`.
- E2 `202610150002_property_deletion_engine`:
  `fd9e76b008fd68970c6d8328d0869f8296e4a130b51a001e4014e6f597e8faeb`.

Sin divergencias inesperadas. Se reutilizan la auditoría y cierres E1/E2; no se
repite inventario RealData, ni se consulta R2, ni se reejecutan fixtures. Las cifras
de imágenes de la auditoría son evidencia histórica, no certificación actual.

### Evidencia focalizada del código

Rutas relativas al repositorio; los nombres propuestos más adelante **no existen
todavía**. Este informe no declara aprobadas políticas funcionales nuevas.

| Superficie    | Evidencia revisada                                                                                                                                                                         | Hallazgo relevante                                                                                                                                 |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rental        | `apps/api/src/modules/rental-contract/services/rental-contract.service.ts`, `repositories/rental-contract.repository.ts`                                                                   | PATCH cambia/limpia propertyId en DRAFT/ACTIVE; update registra cambio de partes, no todas las asociaciones. Renew copia el propertyId actual.     |
| Imágenes      | `apps/api/src/modules/property-image/services/property-image.service.ts`                                                                                                                   | Emite URL de upload sin ledger; metadata acepta key; URL mutable. Remove borra fila y luego objeto; falla storage se ignora.                       |
| Storage       | `apps/api/src/modules/storage/storage.interface.ts`, `services/s3-compatible-storage.service.ts`, `controllers/storage.controller.ts`                                                      | Puerto sólo sign/publicUrl/delete; adapter elige bucket del runtime. Upload genérico no vincula Property. Signed PUT dura 900 s.                   |
| Houzez        | `apps/api/src/modules/migration-houzez/writer/houzez-property-writer.ts`, `traceability/idempotency.ts`, `preflight/property-tree-baseline.ts`                                             | Escribe objetos antes de transacción DB, puede reutilizarlos; ref raíz guarda IDs de hijos. Ref sin Property hoy es `ORPHAN_PROPERTY_SOURCE_REFS`. |
| Otros writers | `apps/api/src/modules/property/repositories/property.repository.ts`, `apps/api/prisma/seed-demo-properties.ts`, `apps/api/src/modules/migration-developments/writer/development-writer.ts` | Slug se reserva sólo en Property; seed hace upsert por tenant/slug y activa; import Development usa tipos de origen diferentes.                    |
| Demo          | `apps/api/prisma/seed-demo-properties-data.ts`                                                                                                                                             | URL `/seed/properties/...` y key sintética `tenants/demo/properties/...`.                                                                          |
| Web           | `apps/web/lib/api/client.ts`, `public-property.ts`, `app/(site)/propiedades/[slug]/page.tsx`, `app/sitemap.ts`                                                                             | ISR 60/300/3600 s; errores de detalle se convierten en null; no distinguen ausencia y caída API.                                                   |
| Revalidación  | `apps/web/app/api/revalidate/route.ts`, `apps/admin/lib/web/revalidate-public.ts`                                                                                                          | Secret en query; sólo rutas puntuales; helper ignora HTTP no OK y errores. Sin outbox/ACK de retirada.                                             |
| Motor         | `apps/api/src/modules/property-permanent-deletion/engine/`, `apps/api/prisma/schema.prisma`                                                                                                | Locks, CAS, manifiesto preliminar y persistencia disponibles; faltan ownership, tareas externas, tombstones e historia contractual.                |

## 2. Política contractual histórica

### 2.1 Reglas propuestas (D1 y D2)

1. Cualquier vínculo **actual o histórico conocido** bloquea, en todos los estados:
   DRAFT, ACTIVE, ENDED, CANCELLED. Terminar/cancelar/desvincular no libera retención.
2. Una referencia cross-tenant también bloquea; sólo se devuelve un motivo genérico.
   No se corrige ni se copia información contractual al tenant solicitante.
3. Ausencia de fila actual **no prueba ausencia histórica**. Estado de evidencia:
   `KNOWN_LINK`, `HISTORY_COVERED_NO_LINK`, `HISTORY_UNVERIFIABLE`.
4. Sólo `HISTORY_COVERED_NO_LINK`, sin retenciones ni referencias actuales, puede
   seguir al gate de storage. Indeterminación deniega por defecto.
5. No se usa dirección, snapshot, título, nombre, importe o similitud geográfica
   para enlazar ni para certificar ausencia. Tampoco basta `createdAt`.

### 2.2 Cómo identificar evidencia positiva y negativa

- Positiva directa: propertyId actual; registro histórico futuro de asociaciones;
  manifiestos/eventos/backups confiables que contengan **IDs exactos**, tenant y
  relación verificable. Una referencia importada sólo vale si su mapeo al ID
  local es inequívoco y su integridad está acreditada.
- Renovación: `previousContractId` permite investigar la cadena; no demuestra que
  el contrato original nunca haya apuntado a otra Property. Registrar el vínculo
  exacto de cada contrato, sin inventar propagación retroactiva.
- Negativa: requiere cobertura completa de todos los writers y de todo el período
  relevante. Un log parcial, un backup aislado o un certificado humano sin fuentes
  completas sólo acredita desconocimiento; no elimina `HISTORY_UNVERIFIABLE`.
- Property creada tras el corte de adopción puede ser certificable si su creación
  e identidad lógica están registradas, todos los writers están cubiertos desde
  entonces y no hay import/recreación de identidad legacy sin trazabilidad.
- Para legacy anterior al corte, mantener bloqueo individual. Si la evidencia
  incompleta no permite acotar qué propiedades podrían estar afectadas, bloquear
  todo ese universo legacy del tenant; no repartir arbitrariamente el riesgo.

### 2.3 Conservación futura sin impedir el PATCH actual

Recomendación: `RentalPropertyAssociation` append-only, tenant-scoped, con IDs
técnicos de contrato/propiedad, firstObservedAt, origen de evidencia y versión de
captura. Unique `(tenantId, contractId, propertyId)`. FK Property **RESTRICT** para
que un vínculo histórico conocido siga bloqueando físicamente aunque se limpie
`RentalContract.propertyId`; FK Contract RESTRICT para preservar la evidencia.
No es copia del contrato ni contiene dirección, partes, obligaciones o importes.

Captura transaccional estructural futura en INSERT y UPDATE de RentalContract:
registrar OLD y NEW no nulos; incluso cambio a null o reemplazo. Debe cubrir renew,
bulk y scripts autorizados, además del Service. La creación del vínculo y la
modificación contractual hacen commit juntas; FK/locks evitan carrera con purga.
Los conflictos de serialización se reintentan enteros, nunca fuera de esa garantía.

El corte de adopción necesita: preflight de anomalías, captura de asociaciones
actuales con IDs exactos, activación de todos los writers y sello de cobertura sin
ventana intermedia. Es un **backfill nuevo de evidencia**, no una edición de
contratos, y necesitará autorización en E3B. No backfillear vínculos perdidos.
Las anomalías cross-tenant se bloquean/ponen en revisión; una FK compuesta no puede
introducirse ignorándolas. Los fixtures E1 no autorizan reparar datos canónicos.

La cobertura/revisión se conserva en un registro mínimo por Property, por ejemplo
`PropertyDeletionEvidence`: estado UNKNOWN/COVERED, versión de política/corte,
referencias y digest de fuentes, revisor técnico y fecha. La ausencia equivale a
UNKNOWN; la captura de vínculos positivos siempre prevalece sobre un certificado.
Las discontinuidades de captura invalidan cobertura. No hay botón de override SU
ni grant que saltee esta regla.

### 2.4 Alternativas que requieren decisión

| Opción                                                                                | Consecuencia                                                                                       | Recomendación                                                            |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Registro inmutable + bloquear toda relación conocida + legacy indeterminado bloqueado | Conserva edición/desvinculación actual; el vínculo histórico permanece bloqueante                  | **Recomendada**; aprobar captura y efecto de retención                   |
| Prohibir limpiar/reemplazar asociaciones                                              | Cambia la operativa Rental, requiere reglas por estado y corrección de errores; no resuelve pasado | Sólo con aprobación funcional separada                                   |
| Revisión excepcional con dispensa de incertidumbre                                    | Acepta riesgo de falso negativo; no puede presentarse como prueba técnica de ausencia              | Fuera de V1 propuesta; requiere política/autoridad de negocio explícitas |

No se establece plazo legal de retención ni excepción DRAFT. Un error de asociación
conocida requerirá otro procedimiento aprobado; E3B no podrá borrar la evidencia
para hacer pasar una propiedad. No se modificó Rental en E3A.

## 3. Matriz de ownership de imágenes y R2

Se usa el orden solicitado: **C = externa, D = demo**. La auditoría anterior
usaba C/D invertidos; implementar nombres semánticos, nunca persistir sólo letras.

| Clase propuesta        | Eliminación física en purga                         | Evidencia mínima                                                                                                                                                        | Si falta evidencia                                                                                |
| ---------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| A `OWNED_EXCLUSIVE`    | Sí, sólo después de commit DB y sobre objeto exacto | backend/account/bucket/ambiente inequívoco; key/generación; ledger de adquisición confiable; tenant/propietario; referencias completas; no retención ni upload en vuelo | Reclasificar UNKNOWN y bloquear antes del DELETE DB                                               |
| B `SHARED_RETAINED`    | **No**; sólo desvincular metadata de esta Property  | Referencia compartida positiva o activo común acreditado, identidad física estable y motivo de conservación                                                             | Si identidad/origen son ambiguos: UNKNOWN. Nunca inferir exclusividad porque desapareció una fila |
| C `EXTERNAL_REFERENCE` | **No**; ninguna petición DELETE al origen           | Procedencia externa explícita y coherente, sin objeto administrado atribuible; registro de fuente confiable                                                             | Una URL con host distinto no basta. Key interna contradictoria: UNKNOWN                           |
| D `STATIC_DEMO`        | **No**; conservar archivo del despliegue            | Correspondencia con manifiesto/versión del seed y asset estático versionado                                                                                             | El prefijo demo solo no acredita nada; posible copia R2 independiente queda sin autorización      |
| E `UNKNOWN`            | **No**, y bloquea borrado de metadata/raíz          | Evidencia ausente, contradictoria, key manual, backend o uso incierto                                                                                                   | Conservar Property archivada e información; revisión documentada, sin borrado por prefijo         |

La conservación B/C/D cuenta como tarea resuelta **con motivo**, no como objeto
borrado. Aun si no hay imágenes actuales, se debe comprobar cobertura de uploads
pendientes/huérfanos atribuibles; `images.length = 0` no certifica storage vacío.

### 3.1 Identidad y evidencia, sin inferir ownership de URL

Propuesta provider-agnostic: `StorageObject`, con tenant propietario, backendId
inmutable, key exacta, generación/versionId cuando exista, estado, origen,
evidenceRef/digest y tiempos. Unique físico **(backendId, key)** a nivel global,
con historia de generaciones si el backend permite versiones. Backend identifica
cuenta/bucket/ambiente y capacidades; cambiar bucket significa otra identidad,
no rotación silenciosa. Credenciales en secret store, nunca en manifiesto/DB.

La unicidad física global es una excepción técnica justificada al índice por
tenant: impide adjudicar el mismo objeto dos veces. El registro sigue teniendo
tenant dueño; no concede lectura transversal. Inventario de recursos compartidos
se consulta por servicio interno limitado a candidatos, devolviendo sólo bloqueo
o clasificación, sin exponer propietarios ajenos.

- HEAD/metadata/ETag prueban existencia/atributos, **no propiedad**. ETag no debe
  suponerse SHA-256. Una ausencia sólo significa ausencia en el backend exacto.
- Upload nuevo: intención persistida **antes de firmar**, key nueva no reutilizable,
  emisor/tenant/target, vencimiento, confirmación verificada y generación registrada.
  POST de metadata acepta intent/object ID coherentes, no adopta keys arbitrarias.
- Houzez: MSR raíz, IDs de hijos, manifiesto del lote, fingerprint/hash y recibo
  de adquisición propios, más inspección remota read-only autorizada posteriormente.
  El writer actual puede reutilizar keys preexistentes: eso no es recibo de creación
  ni permiso para eliminarlas. Sin cadena de adquisición fiable siguen UNKNOWN.
- Legacy con prefijo upload: sintaxis válida no demuestra emisión ni exclusividad.
  No se rellena ownership por regex, hostname, URL, ausencia de duplicados o por
  pertenecer a una copia Neon. No se certifica ninguna clase A en E3A.

Extender el puerto de storage con inspección y eliminación de un descriptor
inmutable `(backendId, key, generation)` y resultados normalizados, sin acoplar
el dominio a comandos R2. Cada adapter R2/S3/Supabase debe declarar y probar sus
capacidades de generación, condición de borrado y verificación de ausencia. Si el
proveedor no soporta condición por generación, keys inmutables y cierre de todos
los writers son requisitos previos, no una garantía que aporte el DELETE.
En un backend versionado, un delete marker no acredita borrado físico de versiones;
se inventariarían sólo las versiones cuya adquisición/retención esté acreditada.
Capacidad no soportada o versiones desconocidas mantienen el recurso bloqueado.

### 3.2 Referencias compartidas y protección tenant

`StorageObjectReference` o relaciones equivalentes deben cubrir PropertyImage,
DevelopmentImage, avatar, logo, importadores, genéricos y otros consumidores
administrados. Cada referencia identifica tenant del consumidor y objectId real.
Las referencias externas/demo mantienen origen explícito sin inventar StorageObject.

Detectar compartición por **identidad física registrada**, incluyendo varias
imágenes de la misma propiedad, otras propiedades/tenants y clases de recurso.
Igualdad de URL sirve sólo como indicio para revisión; URLs distintas no descartan
el mismo objeto. Campos libres legacy que puedan apuntar a storage administrado
impiden certificar cobertura hasta clasificarlos. No descargar URLs arbitrarias
ni adoptar el bucket señalado por el usuario.

Todos los attach/detach y reemplazos toman lock del objeto y respetan su estado.
`DELETE_RESERVED` impide nuevas referencias y sobrescrituras. Revalidar exclusividad
al congelar el manifiesto, no sólo al preparar. Si hay referencia compartida ajena,
conservar el objeto. Nuevas asociaciones cross-tenant administradas se proponen
denegadas; las legacy se retienen y revisan sin revelar información. Una auditoría
de uso externo desconocido no puede convertirse en certeza mediante una consulta SQL.

El remove individual actual borra metadata y luego llama DeleteObject sin ledger;
no debe reutilizarse para purga. E3B deberá coordinar también ese writer y sus
compensaciones. Los triggers E2 no detienen un PUT externo ni reservan una key.

### 3.3 Uploads concurrentes (D3)

1. Registrar `StorageUploadIntent` para upload Property, Development, genérico e
   importación, antes de emitir credenciales firmadas/PUT. Congelar nuevos intents
   de la Property marcada; asociar genéricos sólo bajo protocolo de referencias.
2. Estados propuestos ISSUED/UPLOADING/SETTLED/EXPIRED_UNSETTLED/CANCELLED. Expirar la
   URL no equivale a SETTLED. Upload confirm debe verificar intent, tenant, objeto,
   generación y ausencia de marca; no crear metadata tardía sobre Property retirada.
3. Las URLs actuales duran 900 s. Un PUT puede empezar antes del vencimiento y
   terminar después. **TTL + margen o un único HEAD/DELETE no prueban asentamiento.**
4. Aprobar un canal de upload con duración máxima verificable, tracking de sesiones
   y finalización/cancelación acreditada, o mantener la operación bloqueada mientras
   no se pruebe asentamiento. Las garantías concretas del proveedor deberán probarse
   en bucket independiente. Multipart, si se incorpora, requiere cerrar sus sesiones.
5. Tras cierre de productores, conciliar objetos exactos/intents y comprobar ausencia
   después del DELETE. Late PUT detectado mantiene tarea pendiente/revisión; no
   declarar éxito ni borrar una generación distinta. No reutilizar keys eliminadas.

Intents históricos ausentes, uploads sin metadata, compensaciones fallidas y keys
antiguas de upgrades son candidatos a conciliación separada. Nunca autorizar
`list(prefix) → delete(all)` ni añadir objetos nuevos al manifiesto congelado sin
una nueva evaluación autorizada.

## 4. Tombstones, identidad y reimportación

### 4.1 Reutilización de E2

**No hace falta una segunda tabla con copia de Property.** La operación E2 con
`dbDeletedAt != null` es el tombstone raíz: tenant, propertyId técnico, operationId,
actor técnico, versión de política y fecha. Es efectivo desde commit DB, aunque
storage/Web sigan pendientes o FAILED; no depende de llegar a COMPLETED.

Añadir un registro común propuesto `PropertyIdentityReservation` para identidades
activas/retiradas: tenantId, kind (`PROPERTY_ID`, `SLUG`, `SOURCE`), namespace,
valor canónico o digest versionado, logicalPropertyId, estado ACTIVE/RETIRED,
operationId nullable y tiempos. Unique `(tenantId, kind, namespace, identityDigest)`.
FK compuesta tenant/operación RESTRICT; logicalPropertyId sin FK que desaparezca
en cascada. La reserva y el tombstone se conservan tras minimizar el manifiesto.

- Slug: misma canonicalización versionada que creación/routing; reservar exacto
  slug vigente y aliases/antiguos conocidos, sin reconstruir aliases inexistentes.
  No equivaler slugs sólo por similitud de títulos. Digest incluye dominio de tipo
  y versión; una colisión/normalización ambigua bloquea, nunca libera una reserva.
- IDs de Property: retirados para impedir recreación con el mismo ID.
- Origen: instancia de fuente confiable + sourceSystem + sourceId + entityType.
  `migrationBatchId` no es identidad lógica: reimportar en otro batch sigue bloqueado.
  La instancia evita colisiones entre dos WordPress del mismo tenant con IDs iguales;
  no aceptar un namespace nuevo arbitrario para eludir una retirada conocida.
- Mismo origen/slug en **otro tenant** no colisiona ni revela existencia ajena.
- Propuesta D4: reservas retiradas sin vencimiento automático ni redirect a otra
  propiedad. No se decide reutilización de `internalCode` implícitamente: D5.

La prevención es sobre identidades técnicas conocidas, no sobre el inmueble físico
por dirección. Crear manualmente otro ID/slug sin declarar origen no permite probar
que es el mismo inmueble: no prometer deduplicación semántica. Importadores deben
declarar origen estable; identidades ambiguas bloquean su escritura para revisión.

### 4.2 MigrationSourceRef

Hoy su unique es `(tenantId, sourceSystem, sourceId, entityType)` y `entityId` no
tiene FK. Conservar esa barrera y agregar vínculo nullable a la operación tombstone;
el estado retirado se deriva de ese vínculo/`dbDeletedAt`, no de un booleano suelto.
No borrar la ref raíz para “limpiar huérfanos”. El MSR acredita procedencia; la
reserva común es autoridad para disponibilidad de identidad, ambas se actualizan
en la misma transacción. Inconsistencia entre ellas falla cerrado.

Retener tenant, tipo, sourceSystem/sourceId, instancia acreditada, entityId técnico,
batch técnico si se necesita para evidencia, operationId y digest/versión de
evidencia. Minimizar oldUrl, texto y listas de hijos al cumplirse la retención D7,
sin destruir evidencia de ownership aún necesaria. Revisar refs de hijos por sus
IDs exactos, además de ref raíz. No tocar `development`/`development_image` ni batch
manifests compartidos; tipos desconocidos o metadata no clasificable bloquean.

Los refs actuales no tienen instancia de origen: migración futura sólo con mapping
confiable y determinístico; no inferirla de una URL mutable ni reiniciar namespace.
Si no puede resolverse, conservar la unique actual y denegar reimportación ambigua.
Los importadores de otros dominios conservan su namespace/tipo propio.

### 4.3 Puntos de control y concurrencia

| Writer/lector futuro                          | Momento y efecto obligatorio                                                                                                                                                                         |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Create API, slug automático y cambios de slug | Reclamar reserva común antes de crear/actualizar; candidato retirado no disponible. Slug explícito retirado: conflicto; automático puede buscar otro candidato, pero nunca eludir un SOURCE retirado |
| Houzez planning/dry-run/preflight             | Consultar tombstone antes de descargar/procesar/subir; devolver `SOURCE_PREVIOUSLY_PURGED`, no `ALREADY_IMPORTED` actualizable ni error de huérfano reparable                                        |
| Houzez writer y otros creadores Property      | Revalidar bajo lock y reclamar origen/slug **antes del primer PUT**; lease de import corta, sin transacción SQL abierta durante red; revalidar claim en transacción final                            |
| Seed demo / upsert / bulk / scripts           | Mismo protocolo; upsert no reactiva ni recrea identidades retiradas. Ningún bypass por modo demo o nuevo batch                                                                                       |
| Public API/Web                                | Consulta tenant-scoped de slug retirado; jamás redirect automático a otra Property                                                                                                                   |
| Conciliadores/cleanup/import upgrade          | Reconocer tombstone y preservar reserva/MSR; no tratar la falta de raíz como autorización para borrar control y reimportar                                                                           |

Una consulta previa a dos tablas no protege la carrera. Reserva única común para
activos/retirados + enforceable DB guard en creación/cambio de identidad: ningún
writer puede insertar una Property que contradiga reserva retirada. Guard también
protege INSERT/UPDATE MSR contra origen retirado. Implementación futura requiere
backfill de activos con preflight de colisiones y orden de locks común; no hay
despliegue parcial de protección que habilite purgas mientras quede un writer libre.

Al commit de purga: convertir reservas ACTIVE→RETIRED, vincular MSR exactos a la
operación y crear tareas externas junto con DELETE. Reintento usa la misma
operación/key, no consume nuevas identidades. Ante commit ambiguo, consultar
operación/reservas antes de repetir. Reserva retirada nunca expira por vencer lease.

## 5. Contrato de invalidación Web (D6)

### 5.1 Garantía y límites

PostgreSQL es autoridad de disponibilidad; caché no lo es. Borrado DB implica
ausencia en lecturas nuevas, no invalida HTML/JSON/Next Image/CDN. ISR actual no
ofrece plazo de retirada estricto. El éxito de `revalidatePath` sólo solicita
invalidación; un 404 causado por caída API tampoco prueba eliminación.

Propuesta: `COMPLETED` exige retirada verificada en **todos los sitios y capas
controlados** para el tenant. Una ficha accesible, card/link/JSON-LD/sitemap aún
publicado o capa obligatoria no verificable impide finalizar. Contenido descargado,
tabs ya abiertos, navegadores offline, buscadores y copias de terceros quedan fuera
del control técnico; declarar este límite, no prometer borrado universal.

D6 distingue garantía tras verificación de garantía desde aceptación. Recomendación
V1: no prometer retirada instantánea al aceptar; mostrar operación pendiente hasta
verificación. Si se exige instante de aceptación, requiere retirar primero mediante
barrera pública request-time antes de aceptar, y otro protocolo/aprobación.

### 5.2 Outbox y destinos confiables

Proponer `PropertyDeletionWebTask` por `(tenantId, operationId, siteId)` con payload
versionado/digest, publicationRevision monotónica, estado, attempts, nextAttemptAt,
lease/token, ACK y verificación (fecha, revisión, digest de resultado), error enum.
Se crea en **la transacción DELETE**, independiente de storage. No depender del
navegador Admin ni de memoria del proceso.

Registry de sitios por tenant: siteId, origen/hosts autorizados, ambiente y versión
de protocolo/capacidades. Configuración inicial puede ser confiable fuera de DB;
el snapshot guarda IDs/versiones no secretos. `TenantSetting.domain` o una URL de
request no autorizan un destino. Incluir dominios/aliases y despliegues que sirven
inventario; cambio de sitio obliga a revisar tareas y barrera de publicación. Un
sitio nuevo debe cargar tombstones/revisión antes de servir. Cero destinos no es
éxito automático: exigir declaración verificada de tenant sin publicación.

Contrato interno futuro, nombre ilustrativo `POST /api/internal/property-retirement`:

```text
Request: protocolVersion, taskId, operationId, tenantId, siteId,
         propertyId, retiredSlugs, publicationRevision, manifestDigest
Auth: firma/credencial servidor-servidor en headers, timestamp/nonce acotados
ACK: taskId, siteId, tenantId, acceptedRevision, payloadDigest,
     outcome=INVALIDATED | ALREADY_INVALIDATED
```

El receptor valida sitio/tenant, firma, replay y payload acotado; deriva rutas/tags
permitidos, no ejecuta paths/URLs arbitrarios. Misma task/digest devuelve ACK
idempotente; misma task con digest distinto: conflicto. Revisiones sólo avanzan;
eventos fuera de orden no reabren publicación. Se puede reemitir invalidación tras
crash aunque se pierda ACK. Invalidación debe ocurrir antes de registrar ACK durable;
un ACK cacheado debe estar ligado a revisión y versión del despliegue.

Timeout, HTTP no 2xx, JSON inválido, tenant/digest/revisión incorrectos y redirects
no autorizados son fallo. Config inválida/auth denegada: atención, no SUCCESS. Retry
exponencial con jitter y Retry-After validado; presupuesto propuesto 10 intentos o
24 h, luego FAILED y alerta, reanudable con auditoría. No publicar secretos en query,
headers de logs ni mensajes de error. No seguir redirects a hosts ajenos.

### 5.3 Caché, rutas y verificación

- Tags tenant-scoped para todo inventario y para property/slug; incluir home,
  destacados, recientes, relacionados, filtros/paginación/búsquedas, `/explorar/...`,
  sitemap, metadata/OpenGraph/JSON-LD y páginas que reutilicen esas consultas.
- Next instalado: **16.2.0**. Proponer `revalidateTag(tag, { expire: 0 })` en Route
  Handler junto con `revalidatePath` de rutas/layouts afectados. No usar perfil
  `max` (stale-while-revalidate) para retirada, ni `updateTag` desde Route Handler.
  Tags deben existir en los fetch; hoy no están implementados. Referencia oficial:
  <https://nextjs.org/docs/app/api-reference/functions/revalidateTag>.
- Evitar refill stale por requests empezados antes de DELETE: revisión de publicación
  en la misma transacción, caches/ACK vinculados a esa revisión y barrera request-time
  en el origen para disponibilidad/tombstone. Una respuesta de revisión vieja no
  puede llenar la caché nueva; lectura de inventario debe garantizar coherencia de
  datos y revisión. No es suficiente añadir tags y ejecutar una vez revalidatePath.
- Diseño base verificable: retirar ISR/full-route caching de inventario donde pueda
  saltarse esa barrera y negar stale-on-error en HTML/JSON/CDN. Se puede conservar
  caché de datos por revisión tras probar el protocolo. Performance y cobertura de
  todas las rutas deben aprobarse en E3B; no asumir que un fetch no-store aislado
  invalida HTML ya servido desde CDN. Ante autoridad inaccesible, 503 sin ficha vieja.
- Verificador por sitio exige ACK válido, lectura autorizada no cacheada de tombstone
  y ausencia API, más requests **normales por URL canónica** a los hosts controlados
  (sin query aleatoria que sólo esquive caché). Cubrir detalle y listingType, rutas
  colectivas afectadas, sitemap y revisión. No enumerar infinitos filtros: garantía
  viene de cobertura de tags/revisión, respaldada por tests y pruebas representativas.
- No convertir errores de red/5xx en “ausencia verificada”. El helper actual de
  detalle captura todo como null; E3B debe separar NOT_FOUND, GONE y UNAVAILABLE.
  Nunca dar SUCCEEDED porque un servidor caído devuelve una página genérica.
- CDN de imágenes/Next optimizer: registrar capas y capacidades de purga/expiración
  verificables. DeleteObject solo no retira sus copias; clase A con derivadas todavía
  accesibles en capas controladas permanece pendiente. B/C/D conservan deliberadamente
  el asset compartido/externo/demo: se verifica retirada de la ficha y sus asociaciones,
  no desaparición del archivo conservado. Capa desconocida impide certificar A completa.

### 5.4 404 frente a 410

Recomendación D6: **404 público uniforme** para ausente/retirado, con motivo GONE
en contrato interno autenticado. Evita revelar que existió una propiedad del tenant;
reserva de slug mantiene la retirada aunque el código público sea 404. Alternativa:
410 público para tombstone confirmado con página genérica sin datos, si negocio
aprueba esa divulgación/SEO. Un tenant ajeno siempre recibe 404.

El status real debe emitirse antes de streaming y probarse a nivel HTTP. `notFound()`
por sí solo no certifica ese requisito en todos los modos de renderizado. No hacer
redirect a listado u otra propiedad para aparentar retirada. Ningún cambio Web se
realizó en E3A.

## 6. Integración propuesta con E2

### 6.1 Manifiesto definitivo V2

Reutilizar `PropertyDeletionOperation.manifest/manifestHash` con schemaVersion y
policyVersion explícitas; JSON validado y serialización canónica (orden estable,
tipos/normalización versionados). Snapshot preliminar E2 no es el definitivo.

Contenido mínimo:

- Tenant, propertyId, operationId, actor técnico, capabilityVersion y digest de la
  solicitud/confirmación vigente; nunca texto de confirmación ni PII de la ficha.
- IDs/conteos de árbol autorizado; todas las referencias de origen raíz/hijos,
  identidad completa de fuente y versiones, reservas de slug/origen/ID afectadas.
- Resultado/versiones de evidencia contractual/cobertura, sin copiar contratos.
- Por objeto físico único: objectId, backendId/generación/key exacta, clasificación
  semántica, acción DELETE/RETAIN, motivo y digest/versión de evidencia, imageIds
  asociados, estado de reservas/intents asentados. URLs externas/demo no se convierten
  en keys y no necesitan persistir la URL completa para una acción RETAIN.
- Sitios/versiones, slugs temporales, publicationRevision, alcance de rutas/tags y
  capas controladas. Slugs/keys pueden ser sensibles: acceso técnico y retención D7.

No confiar en hash del JSON solo: comparar versiones y bloquear writers de todas
las dependencias. E2 captura IDs de source refs raíz, no su identidad/metadata completa;
el hash actual no detecta toda mutación de origen ni incluye huérfanos/intents.
E2 exige key no vacía y sin `:?#`: adaptar por clase para C/D sólo con evidencia,
no relajar el filtro para tratar una URL como objeto administrado.

### 6.2 Estados y reutilización

| Fase E2 reutilizada         | Semántica futura                                                                                                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PREPARED                    | DB intacta y archivada; clasificación/cobertura aún pueden bloquear. Renovar lease acotada o abortar, nunca mantener locks SQL durante red                          |
| FAILED, dbDeletedAt null    | Fallo pre-DB; retry sólo si recuperable, revalidando todo. Evidencia desconocida necesita resolución, no retry ciego                                                |
| ABORTED                     | Sólo pre-DB; libera marca y reservas temporales de limpieza, no evidencia histórica ni reservas activas de identidad                                                |
| DB_DELETED                  | Tombstone, outboxes, reservas retiradas y DELETE atómicos; punto irreversible                                                                                       |
| STORAGE_PENDING             | Conservar nombre E2 por compatibilidad; significa fase de tareas externas, incluida Web aunque storage ya terminó. Mostrar subestados, no inferir que sólo falta R2 |
| FAILED, dbDeletedAt no null | Limpieza/retirada pendiente de atención; no restaurar Property ni volver a ejecutar DELETE                                                                          |
| COMPLETED                   | DB eliminada, todo objeto A resuelto, B/C/D retenidos con motivo, todas las tareas Web verificadas y ninguna dependencia indeterminada                              |

Extender cleanup para expresar RETAINED y fases de tarea PENDING/PROCESSING/
RETRY_WAIT/SUCCEEDED/FAILED, con lease/token y nextAttemptAt. Aggregate
`storageState=SUCCEEDED` significa resultado acordado de todos los recursos, no
que se borraron B/C/D. `webState=SUCCEEDED` sólo tras verificación, no sólo ACK.
Checks DB E2 de fases/cleanup/completedAt deben adaptarse juntos con Prisma y SQL
en migración futura; no marcar estados imposibles para sortear el check.

`PropertyDeletionResource` hoy es uno por imagen. Propuesta: reutilizar como tarea
por **objeto físico**, mantener vínculo a todas sus imageIds en manifiesto, añadir
unique de operación/backend/key/generación para A/B y nullable controlado para
C/D. Evitar DELETE duplicado por dos imágenes que comparten objeto. No crear otro
motor de operaciones paralelo; mantener eventos E2 y ampliar payload técnico tipado.

### 6.3 Secuencia transaccional futura

1. PREPARED: revalidar E1 y archivo/dependencias, lock padre, capturar preliminar.
2. Clasificar/conciliar fuera de transacción SQL bajo lease; no borrar objetos.
   La confirmación queda vinculada a digest/política y actor; cambios la invalidan.
3. Commit DB: revalidar historia, roles/capacidad y evidencias bajo locks; congelar
   V2; reservar objetos exactos; retirar identidades, vincular MSR, crear Web tasks
   y recursos de limpieza; DELETE raíz condicionado; registrar DB_DELETED/evento.
   Todo o nada. Nunca eliminar RentalContract/Obligation/Fulfillment/historial.
4. Workers post-commit: storage y Web independientes. Prioridad Web, sin esperar R2.
   Claim CAS/lease con fencing token; ack de worker viejo no puede modificar estado.
5. Finalizar por predicado de todas las tareas; no por “no hubo excepción”. No
   reconstruir Property para compensar una falla externa. Reinicio retoma misma tarea.

Lock base E2 Tenant → User → Property → Operation; extender con reservas de identidad
y objetos en orden determinístico compartido por todos los writers. Una transacción
no debe invertirlo al tocar contrato→propiedad o referencia→objeto. Documentar la
matriz de locks de writers y probar deadlocks/retry antes de habilitar; “usar FOR
UPDATE” en un único camino no cierra concurrencia. Objetos compartidos sólo requieren
su lock global, no bloquear tenants ajenos revelando sus datos.

### 6.4 Idempotencia, recuperación y revocación (D7)

- Conservar tenant/idempotency hash, request digest y una operación activa. V2 incluye
  política/confirmación; key igual con payload diferente = conflicto. Operación E2
  V1 no se promueve a ejecutable: abortar/repreparar con nueva evidencia autorizada.
- DB commit incierto: consultar operationId/key y tombstone en DB antes de cualquier
  retry. Si DB no está disponible, no asumir rollback ni emitir DeleteObject.
- Timeout R2 tras DELETE: reintentar exactamente backend/key/generación, comprobar
  ausencia correctamente autenticada; 403, backend cambiado o timeout no equivalen
  a “no existe”. Ausencia 404 verificada converge, sin borrar una nueva generación.
- Revocación OFF/rol/usuario/tenant **antes de commit**: denegar nuevo execute/retry;
  abortar preparación/liberar marca de forma recuperable. E2 hoy no aborta al cambiar
  flag: revalida en execute y dispone de expiración; E3B debe conectar reconciliador.
- Si revocación gana el lock antes del commit, no se borra. Si commit gana, la
  revocación no revierte una eliminación confirmada: tareas congeladas continúan
  con identidad técnica de servicio, nunca como SU ni con JWT del usuario revocado.
  No amplían alcance ni capturan nuevos objetos. Pérdida de seguridad/evidencia
  pausa tarea para revisión; tenant suspendido no autoriza perder su auditoría.
- Auditoría E2 ampliada: fase, policy/digest, task/resource ID, attempt, lease/fence,
  outcome normalizado, actor técnico, tiempo y correlación. Append-only en aplicación;
  decidir permisos DB para impedir cambios arbitrarios a evidencia. Sin SQL crudo,
  payloads provider, tokens, URLs firmadas ni datos contractuales/personales.
- Retención: reservas/tombstones y asociaciones bloqueantes no se vencen junto con
  manifests temporales. D7 debe aprobar plazos, acceso y minimización; no inventar
  obligaciones legales ni prometer borrado de backups en esta operación.

## 7. Migraciones propuestas — ninguna creada/aplicada

Nombres orientativos. Revisión schema + migración nueva + documentación será un
gate de E3B, nunca editar E1/E2 aplicadas ni ejecutar `db push` para eludirlo.

| Necesidad              | Reutilización / cambio mínimo propuesto                                                                      | Garantía y rollout                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| Historia contractual   | Nuevo `RentalPropertyAssociation` y cobertura/revisión mínima `PropertyDeletionEvidence`                     | FK RESTRICT y unique compuesto; captura OLD/NEW + backfill sólo vínculos actuales; cobertura UNKNOWN default                          |
| Ownership              | Nuevos `StorageObject`, referencias administradas e intents de upload; backend registry confiable            | Unicidad física global, tenant dueño, estados de reserva, trazabilidad; campos de origen/objectId en consumidores donde sea necesario |
| Tombstone raíz         | Reutilizar Operation con dbDeletedAt                                                                         | Identidad técnica durable sin FK a Property; no crear copia paralela                                                                  |
| Reserva de identidades | Nuevo `PropertyIdentityReservation` común a activos/retirados                                                | Unique tenant/tipo/namespace/digest y guards; backfill activos y aliases acreditados, colisiones bloquean                             |
| Importación            | Extender MSR con vínculo a operación/instancia de origen cuando acreditada                                   | Mantener unique existente, FK tenant/operación, conservación de control; sincronizar preflight/writers                                |
| Web                    | Nueva `PropertyDeletionWebTask`, registro de destinos; contador/revisión en configuración tenant reutilizada | Unique tenant/operación/sitio; outbox atómica; claims/ACK/verificación; no confiar en domain libre                                    |
| Recursos E2            | Extender Resource para objeto deduplicado, acción, evidencia, lease, retry y resultado                       | Campos nullable/check por clase; backfill conservador UNVERIFIED, jamás convertir fixtures/legacy a A automáticamente                 |
| Estado/auditoría E2    | policyVersion, manifest V2; ampliar enums y eventos con metadatos tipados mínimos                            | Checks de fase coherentes; versión/CAS conservados; distinguir pre/post-DB por dbDeletedAt                                            |

Rollout futuro: preflight read-only de anomalías → estructuras default fail-closed →
captura y protocolos de todos los writers → conciliación/backfills autorizados →
workers y receptor Web → tests aislados → evaluación separada de habilitación.
No habilitar a mitad del rollout; ninguna migración marca capacidades ON.

## 8. Riesgos y decisiones pendientes de aprobación

Estas recomendaciones **no constituyen aprobación del usuario**. El “diferir historia”
de E2 no autoriza una dispensa ni una modificación de Rental en E3B.

| ID  | Decisión requerida                                           | Propuesta recomendada / alternativa                                                                                                                                                                                           |
| --- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Retención de cualquier asociación y captura futura en Rental | Ledger append-only bloqueante en todos los estados, sin prohibir PATCH actual. Alternativa: restringir desvinculación mediante regla funcional independiente                                                                  |
| D2  | Legacy sin cobertura histórica completa                      | Bloqueo por defecto; revisión sólo con evidencia íntegra. Alternativa de dispensa de riesgo debe aprobarse fuera de V1, no simular certificado                                                                                |
| D3  | Política storage y alcance de cambios a writers              | A sólo con ownership/exclusividad/asentamiento probados; B/C/D conservar; E bloquear. Aprobar ledger/intents y coordinación de imágenes, genéricos, avatar/logo/imports y canal de upload verificable                         |
| D4  | Reserva de identidades y reimportación                       | Slugs/IDs/orígenes retirados sin reutilización automática, incluido seed/otro batch. Cualquier reapertura sería otro flujo aprobado, no retry de import                                                                       |
| D5  | Reutilización de internalCode                                | No reutilizar códigos retirados en V1 si representan identidad de negocio; confirmar semántica y agregarlos a reservas. Si sólo son etiqueta reusable, excluir explícitamente; no inferir asociación histórica por ese código |
| D6  | Semántica pública y garantía de retirada                     | 404 uniforme, GONE interno; COMPLETED sólo tras todas las capas controladas verificadas. Aprobar alcance/performance de barrera request-time. Alternativa 410 público y/o retirada desde aceptación exige contrato distinto   |
| D7  | Continuación post-commit, operación y retención              | Workers técnicos completan manifiesto congelado pese a revocación; leases/retry/alertas; aprobar límites operativos y plazos de retención/minimización sin borrar reservas bloqueantes                                        |

Riesgos no resueltos por diseño en papel: trazabilidad legacy irreconstruible,
uso de assets fuera del sistema, garantías reales de uploads ya firmados, cobertura
de todos los writers, namespaces de fuentes heredadas, inventario completo de sitios
y CDN, colisiones de identidad en rollout, deadlocks legacy y resultados ambiguos
de proveedores. Cada uno conserva estado bloqueante hasta contar con evidencia.

## 9. Plan E3B y pruebas futuras

### Secuencia propuesta, sujeta a autorización nueva

1. Aprobar D1–D7 y el alcance de cambios Rental/storage/importadores/Web. Establecer
   responsables de evidencia legacy y política de retención, sin backfills inferidos.
2. Preparar Development aislado validando project/branch/endpoint/base y **bucket
   de pruebas independiente** con backendId y credenciales separados. Una copia
   Neon no aísla R2. No usar RealData ni producción para pruebas mutantes.
3. Implementar estructuras y guards futuros; cubrir todos los writers antes de
   sellar cobertura. Aplicar sólo migraciones nuevas autorizadas, verificar checksums.
4. Implementar manifiesto V2, clasificación y reconciliación; tombstones/reservas;
   outbox Web y workers con leases/fencing. Mantener barrera hasta pruebas de cada
   subgate; no endpoint público destructivo ni Admin implícito.
5. Pruebas integradas con fixtures sintéticos. Una purga exitosa de fixtures requiere
   autorización explícita del gate futuro y bucket aislado, no se deduce de E3A.
6. Revisar aceptación, residuals y despliegue seguro; habilitación/retirada de
   `E3_NOT_READY` sólo por decisión de gate separada, con evidencia end-to-end.

### Matriz de pruebas y oráculos

| Área             | Casos obligatorios                                                                                           | Resultado exigido                                                                                      |
| ---------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Rental actual    | Todos los estados y vínculo cross-tenant; INSERT concurrente a DELETE                                        | FK y servicio bloquean; contrato/obligaciones/fulfillments/historia idénticos                          |
| Rental histórico | PATCH a null/otra Property, renew, bulk, rollback de captura, relación errónea conocida                      | OLD/NEW preservados; purga sigue bloqueada; captura atómica y sin ventana                              |
| Legacy           | Sin historial, logs parciales, misma dirección, born-after-cutoff sin cobertura, gap en captura              | UNKNOWN denegado, cero falsos “nunca vinculado”; evidencia positiva prevalece                          |
| Clase A          | Backend/key/generación confiables; objeto ausente; credenciales erróneas, backend cambiado                   | Sólo exacto A puede borrarse tras commit; ausencia auténtica converge; 403/timeout no simulan ausencia |
| Clase B          | Misma key distintas URLs; duplicados misma Property, Development, avatar/logo, otro tenant                   | Un objeto/deduplicación; conservar compartidos sin exponer datos ajenos                                |
| C/D/E            | Externa acreditada, demo con manifiesto, key inventada/URL contradictoria                                    | C/D RETAIN sin requests destructivos; E bloquea DB y conserva metadata                                 |
| Houzez           | Creación propia vs objeto preexistente, upgrade/compensación, batch diferente, namespace ambiguo             | Ownership no inferido; fuente retirada no reimporta ni sube objetos                                    |
| Upload           | Firma anterior a PREPARED, PUT tardío/in-flight, confirm tardío, genérico adjuntado, intent sin fila imagen  | Reserva y asentamiento efectivos; no metadata tardía, no COMPLETED prematuro                           |
| Identidades      | Create/update/import/seed contra slug retirado, alias, source/ID; colisión concurrente y otro tenant         | Una reserva común gana; retiro permanente; otro tenant aislado; no redirect                            |
| Atomicidad DB    | Fallo al crear MSR/reserva/task, FK final, timeout/commit desconocido                                        | Todo rollback o un único commit durable; nada R2 antes de confirmación                                 |
| R2/worker        | Caída antes/después de DELETE, timeout de ACK, lease vencido, worker viejo, generación reemplazada           | Misma tarea converge; fence rechaza stale worker; no otro objeto/generación borrado                    |
| Web              | Cachés calientes, SWR, refill concurrente, metadata/relacionadas/landings/sitemap, variantes listingType     | Barrera/revisión evita reaparición; HTTP 404/410 aprobado real; todo sitio/capa verificado             |
| Fallos Web       | 5xx convertido en null, ACK falso/mal tenant/digest, destino caído, deploy nuevo, replay/redirect host ajeno | No SUCCEEDED por caída/ACK solo; retry idempotente y sin SSRF; no COMPLETED                            |
| Revocación       | OFF/rol/user/tenant antes y después del commit; SU intenta ejecutar                                          | Pre-DB bloquea/aborta; post-DB sólo tareas técnicas congeladas; SU no purga                            |
| Retención        | Minimización de manifiesto, retry tardío, borrado accidental de control                                      | Tombstone/reservas/historia sobreviven; secretos/PII no entran a eventos                               |
| Recuperación     | Reinicio en cada frontera, duplicados de preparación/ejecución, expiración pre-DB                            | Idempotencia y estados válidos; jamás “restaurar” parcialmente tras DB_DELETED                         |

Pruebas de locks SQL y fallos de transacción en PostgreSQL real; workers con fallos
inyectados y luego bucket independiente; Web con Next 16.2 build de producción y
cachés calientes/capas equivalentes, no sólo mocks o dev mode. Verificar baseline
de contratos y objetos ajenos antes/después. E3A no ejecutó estas pruebas mutantes.

## 10. Cierre y GO/NO-GO

- **GO de diseño:** alternativas, contratos técnicos y pruebas definidos.
- **GO condicionado para E3B:** requiere aprobación explícita D1–D7 y autorización
  de sus cambios/ambientes. Hasta entonces, no iniciar implementación.
- **NO-GO operativo:** sin ownership/historia/cobertura Web probados, no retirar
  `E3_NOT_READY`, no endpoints destructivos y no purgas.

Único entregable modificado por E3A: este informe. E1/E2, auditoría original,
schema, migraciones y código funcional preservados. Verificación documental con
Prettier/whitespace y comparación de hashes del preflight; sin suites funcionales
innecesarias para este cambio documental. Sin escrituras DB, solicitudes R2,
commit, push ni deployment. **E3B no iniciado. STOP.**
