# Current Schema

> **G2-DEV-02 (aplicado sólo en Neon Development original, 2026-12-28):** `202612280001_development_explicit_publication` aplicada, **48/48**. `Development.publicationEnabled=false` por default y `publicationDecidedAt?`; `DevelopmentPublicationEvent` registra futuras decisiones por actor/tenant. Snapshot exacto de visibilidad anterior; el destino tenía 0 emprendimientos, por lo que no creó decisiones históricas. `DevelopmentTypology`, edificios y vínculos con Property no cambian. Ver [aplicación y postflight](../09-roadmap/g2-dev-02-application-report.md); G2-DEV-01 documenta la preparación anterior, no el estado actual. No inferir aplicación en otros entornos.

> **G2-PROPERTY-CLOSE (2026-12-28):** en el Neon Development original se comprobó por wrapper protegido la identidad `square-lab-71259415` / `br-hidden-mud-ach3itrr` / `ep-super-glade-ac3ywgv7` / `neondb.public`, con **47/47** migraciones finalizadas y `prisma migrate status` al día. G2-COM-02 aplicó `202612270002_property_listing_independent_publication`; G1-SUP-03 aplicó `202612270001_property_surfaces_price_currency_unique`. Las menciones de «pendiente de aplicación» en párrafos de gates anteriores describen su momento histórico y no el estado actual. No se infiere nada de otros entornos.

> G2-COM-01: Prisma incluye `PropertyListing.publicationEnabled`, `publicationDecidedAt` y `SUSPENDED`; migración local `202612270002_property_listing_independent_publication` **preparada y no aplicada**. Contrato y transición: [property-commercial-publication.md](../04-modules/property-commercial-publication.md).

**G1-SUP-03 (aplicado exclusivamente en Neon Development original, 2026-12-27):** `202612270001_property_surfaces_price_currency_unique` amplía `Property.totalArea` de `Decimal(10,2)` a `Decimal(14,2)` sin convertir valores existentes; incorpora `semiCoveredArea Decimal(10,2)?`, `propertyPlantCount Int?` y `totalAreaUnit PropertyAreaUnit? (M2|HA)` sin default ni backfill. `PropertyPrice` incorpora `UNIQUE(listingId,currency)`; comprobación de duplicados e índice atómicos. Prisma **46/46**, columnas nuevas NULL en los 753 históricos, 120 precios intactos. Aplicación/verificación: [`../09-roadmap/g1-sup-03-application-report.md`](../09-roadmap/g1-sup-03-application-report.md); contrato y matriz: [`../09-roadmap/g1-sup-02-implementation-report.md`](../09-roadmap/g1-sup-02-implementation-report.md). No inferir aplicación en otros entornos.

**GEO-09 cierre simplificado (preparado, NO aplicado):** migración nueva
`202612200001_geo_catalog_basic_admin` agrega `Locality.isActive`,
`Neighborhood.isActive` (ambos default true) y `GeoCatalogOperation` mínimo
con FK al usuario SU. `Department` y `SubNeighborhood` ya tienen `isActive`.
El esquema Prisma y la migración están preparados juntos, pero Neon Development
sigue con 43 migraciones hasta autorización posterior. Informe y preflight:
`docs/08-geo/geo-09-catalog-administration-report.md`.

**GEO-08B-APPLY (2026-12-19, solo Neon Development):** 10 `Neighborhood`
de zonas comerciales CABA (6 Palermo, 4 Belgrano), vinculados a los barrios
oficiales `Locality` UTA V2; 10 referencias `MANUAL_GCBA` con correspondencia
`PENDING`. Los 48 barrios oficiales, sus IDs/slugs/padres, las 43 migraciones,
`SubNeighborhood` (0) y el esquema permanecen intactos. Fuente y evidencia:
`docs/08-geo/geo-08b-caba-apply-report.md`.

**GEO-07C.2:** sin migraciones ni datos aplicados. `Neighborhood` sigue vacío
en Development. Importador incremental reutilizable y dry-run nacional:
2.635 altas propuestas, 0 reutilizaciones, 0 conflictos. Fuentes, decisiones
de licencia y lote en `docs/03-database/geo-v2-neighborhoods-national.md` y
`docs/08-geo/geo-07c2-national-neighborhood-report.md`.

**GEO-07C.1 (2026-12-18):** sin cambio estructural ni aplicación de datos;
`Neighborhood` permanece vacío en Development. Importador piloto incremental
con dry-run 4 altas/0 conflictos; usa FK a `Locality` UTA V2 y tablas de
procedencia existentes. Contrato: `docs/03-database/geo-v2-neighborhoods-pilot.md`.

El alta ordinaria de Property registra `PropertyContractHistoryEvidence` para
identidad nueva observada desde INSERT y exige `PropertyStorageCoverage` creada
por trigger, atómicamente. No se backfillean raíces anteriores ni se modifica el
schema o las migraciones existentes.

## Estado

**E3B.5 — recuperación:** migraciones aditivas
`202610150009_property_deletion_recovery` y
`202610150010_property_recovery_resource_insert_guard`, sólo en Development
(41/41). Operation agrega recoveryLeaseToken/recoveryLeaseUntil/recoveryError;
Resource agrega cleanupEvidence; eventos CLEANUP_PROGRESS/COMPLETED.
Se reutilizan estados, intentos y próximo retry. WEB_PENDING se representa por
STORAGE_PENDING + storageState SUCCEEDED + Web pendiente, sin duplicar enum.
Guards congelan identidad/manifiesto post-commit, conjunto de recursos y recibos
terminados. COMPLETED exige todos los recursos resueltos, Web verificada y, para
objetos físicos, evidencia de ausencia más retirada de cachés. Sin backfill.
Contrato: `docs/04-modules/property-deletion-recovery.md`. Los COMPLETED actuales
pertenecen exclusivamente a fixtures nuevos autorizados. El ensayo local del
2026-10-20 agregó `cmvg7eba50005hsusug9ixtt4` con R2 real y Web loopback verificados;
los recibos anteriores son SIMULATED. Sin adaptador productivo conectado ni cambios
de schema/migraciones; E3_NOT_READY sigue fija.

**E3B.4 — retirada pública:** `202610150008_property_web_retirement` agrega
`PropertyPublication` (revisión monotónica tenant), `PropertyWebSite` (registro
inmutable de destinos/origins/deployment/credentialRef) y `PropertyDeletionWebTask`
(outbox por Operation/site, aliases, digest, lease, retry, ACK y evidencia).
FKs compuestas tenant/Operation y tenant/site RESTRICT; propertyId técnico sin FK
a la raíz. Operation conserva `webPublicationRevision` y `webSiteIds` congelados.
Unique operation/site, checks de estado y guards inmutables; DELETE raíz exige
outbox al commit y Web SUCCEEDED/COMPLETED exige tareas VERIFIED para cada sitio.
Recursos DELETE_AFTER_DB_COMMIT siguen bloqueando COMPLETED hasta el futuro
protocolo de retirada de caché de imágenes. Aplicada sólo en Development (39/39),
sin backfill ni sitios reales. Contrato: `docs/04-modules/property-web-retirement.md`.
Los tombstones DB_DELETED/RETIRED que persisten al cierre son fixtures sintéticos
identificados, de IDs que nunca tuvieron una Property; no son eliminaciones.
`E3_NOT_READY` intacta. Evidencia y datos afectados en el cierre E3B.4 del roadmap.

**E3B.3 — identidad:** `202610150007_property_identity_reservations` agrega
`PropertyIdentityReservation` (CLAIMED/ACTIVE/RETIRED), unique por tenant/tipo/
namespace/digest v1 y unique parcial global de Property ID. FK Tenant/Operation
RESTRICT; Property lógico sin FK a la raíz. Backfill exacto de IDs/slugs actuales
y refs raíz MSR; sin inferir identidad legacy ni certificar elegibilidad.
Operation E2 conserva `historicalInternalCode`; MSR raíz agrega vínculo nullable
`propertyDeletionOperationId`. Guards inmutables, adquisición atómica, claims de
importación y constraint diferida impiden retirar sin el futuro DELETE transaccional.
internalCode no tiene reserva permanente; sólo se bloquea entre DB_DELETED y
COMPLETED. Contrato: `docs/04-modules/property-identity-retirement.md`.
Aplicada sólo en Development (38/38); `E3_NOT_READY` sigue fijo.

**E3B.2 — ownership:** `202610150005_property_image_ownership` agrega
PropertyStorageCoverage (sin backfill), StorageUploadIntent (ledger de intención,
adquisición y asentamiento) y PropertyImageProvenance (fuentes externas/demo).
Todas tenant-scoped; IDs técnicos se conservan al desvincular metadata. Unique
global de key y backend/key impide doble adjudicación. Resources E2 se extienden
con resourceKey, action, evidence e imageIds; V1 existente queda sin recertificar.
Contrato y matriz de writers: `docs/04-modules/property-image-ownership.md`.
La migración 006 agrega un guard SQL de identidad exclusiva (image.id = intent.id),
sin nuevos campos: la PK de imagen garantiza unicidad también en REPEATABLE READ.

**Revisión E3B.1:** la migración aditiva
`202610150004_property_contract_history_evidence` agrega
`PropertyContractHistoryEvidence` y `PropertyContractHistoryOrigin`. Unique
tenant/Property, FK Tenant RESTRICT, evidencia inmutable y validada contra raíz
tenant-scoped. Property ID técnico sin FK para preservar evidencia tras baja.
`contractHistoryTrackedSince` indica observación, NO certificación de origen.
Sin evidencia explícita VERIFIED_NEW_IDENTITY, la cobertura es desconocida y
el motor deniega. IMPORTED/HISTORICAL_RECREATION/UNKNOWN se deniegan; evidencia
verificada y refs raíz de importación son mutuamente excluyentes bajo lock común.
No hay emisor productivo ni backfill. La FK histórica existente se mapea con
`map: "PropertyRentalContractAssociation_property_fkey"` en Prisma; no se renombra.

**E3B.1 — historia contractual (2026-10-15):** migración
`202610150003_property_contract_history` aplicada sólo a Neon Development.
`Property.contractHistoryTrackedSince` se establece por trigger únicamente en
altas nuevas; registra inicio de observación, no acredita origen nuevo ni cobertura
completa. NULL en filas anteriores significa cobertura histórica desconocida.
`PropertyRentalContractAssociation` conserva cada vínculo observado por
`(tenantId, propertyId, contractId)` incluso después de desvincular o borrar el
contrato; FK compuesta al Property y trigger inmutable. Se incorporaron las
asociaciones actuales sin cambiar contratos, incluidas anomalías tenant legacy
identificadas mediante `contractTenantId`. Altas nuevas cross-tenant se rechazan.
El motor bloquea historia conocida y cobertura ausente. `E3_NOT_READY` sigue activo.

**E2 — motor durable (2026-10-15):** `PropertyDeletionOperation`,
`PropertyDeletionResource` y `PropertyDeletionEvent` tenant-scoped; marker
`Property.pendingDeletionOperationId` con FK compuesta. Operación/actor conservan
IDs técnicos sin FK a Property/User para sobrevivir a la baja. FK RentalContract
→ Property ahora RESTRICT, simple e indexada por propertyId, todos los estados.
Unique parcial de operación no terminal por tenant/Property, checks de fases y
cleanup, triggers de coordinación en Property y sus cinco tablas de hijos.
Sin cambios/backfill de contratos. Migración `202610150002_property_deletion_engine`.
Contrato: `docs/04-modules/property-deletion-engine.md`. Ejecución bloqueada hasta
E3; vínculos históricos diferidos por decisión explícita.

**E1 — autorización de eliminación definitiva (2026-10-15):** TenantSetting agrega
`propertyPermanentDeleteEnabled Boolean default false` y
`propertyPermanentDeleteVersion Int default 0` (CHECK no negativo).
`PropertyDeletionCapabilityEvent` conserva cambios SU: id, tenantId (FK RESTRICT),
actorUserId técnico sin FK para conservar historia, previousEnabled, enabled,
version positiva, createdAt; unique tenant/version y CHECK de cambio efectivo.
Sin borrado de Property ni cambio de FK Rental. Migración aditiva
`202610150001_property_permanent_deletion_authorization`; estado de aplicación y
gates en `docs/09-roadmap/property-permanent-deletion-e1.md`.
Contrato: `docs/04-modules/property-permanent-deletion.md`.

Versión: Foundation v1 + Auth Foundation Fase 1 + Property Domain v1 + Rental Management A+B+B.1+V1.1 Fases 1–3 + Communications C1/C2/C3A/C3B

Base de datos:

* PostgreSQL
* Prisma ORM

Auth Foundation Fase 1: migrado (`20260616125024_auth_foundation`).

Dominio Property: migrado (`202606150001_property_foundation`, `202606150002_property_location_v1_1`).

Rental Management: A, B, B.1, V1.1 Fases 1–3 y Communications C1–C3B implementadas en development. C4 continúa pendiente. C3B agregó la migración `202609210002_rental_communications_c3b`.

---

# Tenant

Representa una inmobiliaria dentro de la plataforma.

## Responsabilidades

* Aislamiento multi-tenant.
* Propietario de propiedades.
* Propietario de usuarios.
* Configuración de branding.

## Campos

| Campo     | Tipo         | Descripción              |
| --------- | ------------ | ------------------------ |
| id        | String       | Identificador (`cuid`)   |
| name      | String       | Nombre de la inmobiliaria|
| slug      | String       | Identificador URL único  |
| status    | TenantStatus | `ACTIVE` (default) \| `SUSPENDED` |
| createdAt | DateTime     |                          |
| updatedAt | DateTime     |                          |

## Restricciones

* `slug`: único (`@unique`)
* Sin borrado físico; suspensión vía `status = SUSPENDED`

## Relaciones

```txt
Tenant
├── Users
├── TenantSetting
├── Properties
├── PropertyListings
├── PropertyPrices
├── PropertyImages
├── PropertyFeatureAssignments
├── PropertyAgentAccess
├── Developments
├── DevelopmentImages
├── DevelopmentFeatureAssignments
├── DevelopmentTypologies
├── Contacts / ContactPoints
├── RentalConcepts
├── RentalContracts
├── RentalContractSequence
├── RentalContractParties
├── RentalContractNotificationRoutes
├── RentalObligations
├── RentalObligationOccurrences
├── RentalFulfillments
├── RentalReminderPolicy
├── RentalReminderPlanningIssues
├── RentalReminderDispatches / DispatchOccurrences
├── RentalReminderDeliveries / DeliveryAttempts
├── RentalReminderWebhookReceipts
└── Leads (planificado)
```

---

# User

Representa una persona que utiliza el sistema.

## Campos

| Campo        | Tipo      | Descripción                              |
| ------------ | --------- | ---------------------------------------- |
| id           | String    | Identificador (`cuid`)                   |
| tenantId     | String?   | Tenant al que pertenece (`null` en SUPER_ADMIN) |
| name         | String    | Nombre                                   |
| email        | String    | Email único                              |
| passwordHash | String    | Hash bcrypt de la contraseña             |
| isActive     | Boolean   | Usuario activo (default: `true`)         |
| lastLoginAt  | DateTime? | Último login exitoso                     |
| role         | UserRole  | Rol del usuario (default: `AGENT`)       |
| createdAt    | DateTime  |                                          |
| updatedAt    | DateTime  |                                          |

## Restricciones

* `email`: único (`@unique`)
* `tenantId`: opcional para permitir `SUPER_ADMIN` sin tenant
* `passwordHash`: obligatorio (`NOT NULL`)
* `isActive`: default `true`

## Índices

* `@@index([tenantId])` → `User_tenantId_idx`

## Relaciones

```txt
User
├── Tenant
├── Properties (createdBy)
├── PropertyAgentAccess (sharedWith)
├── PropertyAgentAccess (grantedBy)
├── RentalContracts (createdBy)
├── RentalObligationOccurrences (cancelledBy)
└── RentalFulfillments (recordedBy / reversedBy)
```

---

# PasswordChangeRateLimit — B2

Tabla técnica de seguridad por identidad, sin tenantId por excepción explícita:
incluye SUPER_ADMIN y el cupo no depende del tenant seleccionado.

- `userId`: TEXT PK/FK a User, ON DELETE CASCADE.
- `attemptedAt`: TIMESTAMPTZ(3)[] NOT NULL, default vacío; array unidimensional
  sin NULLs con máximo cinco elementos (constraint SQL).
- `expiresAt`: TIMESTAMPTZ(3) NOT NULL, índice para expiración.
- Una fila por usuario; sin contraseñas, hashes, JWT ni IP.
- Migración aditiva `202610130001_password_change_rate_limit`, sin backfill.
- Expiración lógica y poda bajo lock al acceder; sin TTL físico ni scheduler.
- Protocolo/semántica canónicos en `docs/04-modules/auth.md`, sección B2.

---

# TenantSetting

Configuración de branding de cada inmobiliaria.

Relación 1:1 con `Tenant`.

## Campos

| Campo          | Tipo     | Descripción |
| -------------- | -------- | ----------- |
| id             | String   |             |
| tenantId       | String   | Único       |
| companyName    | String?  |             |
| logoUrl        | String?  |             |
| primaryColor   | String?  |             |
| secondaryColor | String?  |             |
| whatsapp       | String?  |             |
| email          | String?  |             |
| domain         | String?  |             |
| propertyVisibilityPolicy | PropertyVisibilityPolicy | Default `AGENT_OWN_ONLY` |
| propertyEditPolicy | PropertyEditPolicy | Default `CREATOR_OR_ASSIGNEE` |
| timeZone       | String   | Default `America/Argentina/Buenos_Aires` |
| createdAt      | DateTime |             |
| updatedAt      | DateTime |             |

## Restricciones

* `tenantId`: único (`@unique`) — una configuración por tenant

---

# Rental Management — A+B+B.1+V1.1 Fases 1–3

Estado: fundación, motor de vencimientos, B.1, identidad/renovación, revisiones de alquiler y read models operativos con historial contractual implementados. Communications C1 agrega persistencia y lectura operativa; no ejecuta envíos.

Documentación canónica: `docs/03-database/rental-domain.md` y `docs/04-modules/rental-management-v1.md`.

## Entidades

```txt
Tenant
├── Contact
│   └── ContactPoint
├── RentalConcept
├── RentalContractSequence
└── RentalContract
    ├── Property? + dirección contractual estructurada
    ├── RentalContractParty[] ── Contact
    │   └── RentalContractNotificationRoute[] ── ContactPoint
    ├── User? (createdBy)
    ├── previousContract? / renewedContract?
    ├── RentalContractEvent[]
    └── RentalObligation
        ├── RentalConcept
        ├── RentalRentValueRevision
        └── RentalObligationOccurrence
            └── RentalFulfillment
```

- `Contact`: contraparte externa tenant-scoped, separada de `User`, con documento canónico opcional y conservación por `isActive`.
- `ContactPoint`: `EMAIL` o `PHONE`; guarda valor normalizado, capacidades SMS/WhatsApp y default por tipo garantizado transaccionalmente en Service.
- `RentalConcept`: catálogo tenant-scoped con `slug` único y `systemCode` nullable único por tenant. Los siete conceptos base se crean para tenants existentes por backfill idempotente y para tenants nuevos en su alta.
- `RentalContractSequence`: contador tenant-scoped para asignar atómicamente números `ALQ-000001` sin reutilización.
- `RentalContract`: comienza en `DRAFT`; posee `internalNumber` inmutable, relación opcional con contrato anterior, referencia opcional a `Property`, catálogos geográficos y creador. Conserva dirección contractual estructurada y fechas `@db.Date`.
- `RentalContractParty`: vincula múltiples contactos como `RENTER` o `LANDLORD`; `isPrimary` identifica al referente administrativo. Un contrato activo requiere exactamente un renter primary.
- `RentalContractNotificationRoute`: selecciona un `ContactPoint` activo y compatible por canal y parte; B.1 sólo persiste esta configuración y no envía mensajes.
- `RentalObligation`: regla monetaria recurrente o única con recurrencia 1–12, política `FIXED_DAY` o `MANUAL_PER_PERIOD`, flags previos a avisos e intervalo nullable de actualización para `RENT`.
- `RentalRentValueRevision`: historial append-only tenant-scoped del valor de `RENT`, único por obligación y fecha efectiva.
- `RentalObligationOccurrence`: vencimiento persistido e idempotente por `[obligationId, periodKey]`; admite `dueDate = null`, conserva snapshots y deriva `OVERDUE` sólo cuando existe fecha.
- `RentalFulfillment`: cumplimiento total auditable, reversible y con un único registro vigente garantizado transaccionalmente.
- `RentalContractEvent`: evento contractual append-only con actor opcional y metadata mínima. No duplica fulfillment/reversal; la API los unifica sólo al leer el historial.

## Enums

```txt
ContactPointType: EMAIL | PHONE
ContactDocumentType: DNI | CUIT | CUIL | PASSPORT
RentalConceptSystemCode: RENT | EXPENSES | ELECTRICITY | GAS | ABL | AYSA | INSURANCE
RentalContractStatus: DRAFT | ACTIVE | ENDED | CANCELLED
RentalContractEventType: ACTIVATED | ENDED | CANCELLED | PARTIES_CHANGED | RENT_VALUE_REVISED | RENEWED
RentalContractPartyRole: RENTER | LANDLORD
NotificationChannel: EMAIL | WHATSAPP | SMS
RentalObligationKind: RECURRING | ONE_TIME
RentalAmountMode: FIXED | VARIABLE
RentalDueMode: FIXED_DAY | MANUAL_PER_PERIOD
RentalOccurrenceStatus: PENDING | FULFILLED | CANCELLED
RentalFulfillmentStatus: RECORDED | REVERSED
RentalFulfillmentOrigin: ADMIN
```

## Integridad y borrado

- Todas las consultas y escrituras funcionales están acotadas por `tenantId`.
- `Tenant` usa `Cascade`; `Property` usa `Restrict` desde E2 de eliminación definitiva (todos los estados contractuales); referencias geográficas y `User` usan `SetNull`. Las partes se eliminan con el contrato, sus contactos usan `Restrict` y los puntos propios de un contacto usan `Cascade`.
- No hay hard delete público: contactos y conceptos se conservan mediante `isActive`, y contratos mediante estados.
- Un contrato sólo puede activarse con una obligación `RENT` activa y válida.
- La activación exige fecha final, al menos un mes calendario de vigencia y exactamente un renter primary activo.
- Número interno, sucesor directo y primary único están protegidos por constraints/trigger de base además del Service.
- Finalizar o cancelar desactiva sus obligaciones y cancela sólo vencimientos futuros pendientes; no borra historia ni altera cumplimientos.
- El horizonte operativo de materialización es el mes local actual y los dos meses siguientes; puede reejecutarse sin duplicar.
- Nuevas activaciones exigen RENT mensual, día fijo, importe/revisión inicial válidos y `adjustmentIntervalMonths` entre 1 y 12; ACTIVE legacy puede conservar ese intervalo en `null` hasta configurarlo.
- Las revisiones sólo recalculan occurrences `PENDING` del rango aplicable; cumplidas, canceladas y períodos anteriores permanecen intactos.
- Los eventos contractuales no tienen endpoints funcionales de edición o eliminación y se escriben dentro de la transacción del cambio auditado.
- El próximo vencimiento prioriza occurrences `PENDING` de obligaciones activas con fecha conocida; las fechas pendientes ordenan detrás y nunca derivan `OVERDUE`.

Migraciones: `202609090001_rental_foundation_a`, `202609090002_rental_obligation_engine_b`, `202609100001_rental_uat_refinement_b1`, `202609190001_rental_contract_identity_renewal_v1_1`, `202609190002_rental_rent_revision_obligation_rules_v1_1`, `202609190003_rental_history_operational_read_models_v1_1`, `202609210001_rental_communications_c1`, `202609210002_rental_communications_c3b`.

## Rental Communications C1

Persistencia foundation tenant-scoped, sin planner, workers, providers, webhooks HTTP ni capacidad de enviar mensajes:

- `RentalReminderPolicy`: una policy por tenant, defaults `ON / 3 días / día de vencimiento ON / ON / 3 días / 10:00`; rangos protegidos por DTO y checks SQL.
- `RentalReminderPlanningIssue`: bloqueo normalizado y deduplicado previo a cualquier provider.
- `RentalReminderDispatch`: recordatorio lógico con `groupKey`, `occurrenceSetHash`, snapshots funcionales y ciclo de estado.
- `RentalReminderDispatchOccurrence`: N:M auditable; las exclusiones previas al envío se conservan.
- `RentalReminderDelivery`: ejecución independiente por `EMAIL` o `WHATSAPP`, snapshot de destino/render y campos de lease. `SMS` permanece no operativo.
- `RentalReminderDeliveryAttempt`: ordinal `1..4`, idempotencia y error sanitizado, sin request/response crudos.
- `RentalReminderWebhookReceipt`: deduplicación futura por evento y digest del payload; el payload no se persiste.

Las relaciones principales usan claves compuestas `(tenantId, id)`. Los uniques protegen grupo, conjunto dispatch/occurrence, delivery por canal, delivery/attempt keys, ordinal de attempt, mensaje externo y evento webhook. Las referencias operativas opcionales a Contact, ContactPoint y ruta conservan IDs y snapshots sin impedir la preservación histórica; los futuros writers deben revalidarlas tenant-scoped.

El backfill creó una policy default determinística para cada tenant existente y no creó historia de comunicaciones. Credenciales de MailerSend/Meta son platform-wide y sólo podrán existir en environment/secret store; no hay columnas de secretos. Retención avanzada, purga automática y cifrado application-level de snapshots permanecen diferidos.

## Rental Communications C2

C2 utiliza sin cambios las tablas, constraints e índices de C1. Implementa el
planner determinístico, elegibilidad, agrupación, upsert idempotente, resolución
de planning issues, revalidación pre-attempt y claim/release por lease. Los
deliveries quedan `PENDING` con contenido lógico todavía no renderizado y
`nextAttemptAt` inicial; el schedule técnico de retries es +5 minutos,
+30 minutos y +2 horas hasta un máximo de cuatro attempts.

No hay adapter, provider call, template final, attempt real, webhook HTTP,
scheduler productivo ni capacidad de marcar mensajes como `SENT`.

## Rental Communications C3A

C3A utiliza sin cambios el schema y la migración C1. Email se procesa mediante
un adapter MailerSend sobre el puerto provider-agnostic: el primer attempt
congela subject, body, template/version y contenido funcional; cada resultado
actualiza attempt/delivery en una transacción y los retries reutilizan el
snapshot congelado. Los leases vencidos cierran el attempt `PROCESSING` con un
error técnico sanitizado antes de habilitar otro.

Una aceptación HTTP de MailerSend persiste `providerMessageId` y avanza a
`SENT`; `DELIVERED`/`READ` sólo avanzan mediante webhook verificado. Los
receipts se deduplican por la constraint C1, derivan tenant/delivery desde el
mensaje externo y sólo guardan metadata normalizada más digest SHA-256, nunca
el payload crudo. Las credenciales y el secreto HMAC permanecen exclusivamente
en environment/secret store.

No se agregó scheduler productivo, procesamiento masivo, endpoint “enviar
ahora”, Meta/WhatsApp, SMS, Admin ni migración.

## Rental Communications C3B

C3B incorpora Meta WhatsApp Cloud API y persistencia inbound mínima:

- `CommunicationInboundMessage` pertenece obligatoriamente a un tenant y
  deduplica por `(providerKey, providerAccountKey, providerMessageId)`;
- conserva `channel = WHATSAPP`, remitente E.164, tipo, texto nullable, metadata
  mínima, `receivedAt` y `createdAt`;
- `contactPointId`, `contactId`, `contractId` y `deliveryId` son opcionales y sus
  FKs compuestas impiden asociaciones cross-tenant;
- Contact y ContactPoint agregan unique compuesto `(tenantId, id)` únicamente
  para respaldar esas relaciones;
- no existe backfill: la tabla se creó vacía y el historial comienza con eventos
  reales posteriores a C3B;
- no hay columnas para secretos, payload crudo, conversación, respuesta ni
  interpretación semántica.

El adapter outbound conserva template/configuración y render en el Delivery; los
webhooks de status continúan usando `RentalReminderWebhookReceipt`. Un mensaje
inbound nunca se almacena dentro de ese receipt.

## Rental Communications C4B

C4B incorpora el estado de atención de los mensajes inbound en Admin
(migración `202609220001_rental_communications_c4b_inbound_attention`):

- `readAt DateTime?` (UTC): primera lectura explícita en Admin, conservada por
  compare-and-set (`readAt IS NULL`) — leer no implica atender;
- `acknowledgedAt DateTime?` (UTC) y `acknowledgedById String?`: atención por
  un operador (actor `user.id`, `null` para `SUPER_ADMIN`); atender implica
  leer (`acknowledgedAt != null → readAt != null`);
- FK `acknowledgedById → User(id)` con `ON DELETE SET NULL` (relación
  `RentalInboundAcknowledger`); el actor/timestamp original nunca se
  sobrescribe (first-wins);
- índice `(tenantId, acknowledgedAt)` para la cola de pendientes
  (`unacknowledged`) y el contador `inboundUnacknowledged` del summary;
- sin backfill: la migración sólo agrega columnas nullable e índice; el inbound
  histórico queda `readAt = null, acknowledgedAt = null`.

Estos campos son estado de atención de la plataforma, no estados del provider:
no alteran `RentalReminderDelivery`/`RentalReminderDispatch`/Fulfillment ni
generan respuestas automáticas.

---

# UserRole

Enum de roles de usuario.

## Valores

```txt
SUPER_ADMIN
TENANT_ADMIN
AGENT
```

## Default

`AGENT` (en modelo `User`)

---

# Property Domain v1

> **G2 estructural e inicialización de metadatos aplicados exclusivamente en Neon Development original (2026-12-21):** `apps/api/prisma/schema.prisma` agrega las tablas globales `PropertyTypeCatalog`, `PropertySubtype`, `PropertySubtypeType`, `PropertyFeatureGroup`, `PropertyFeatureOptionSet`, `PropertyFeatureSynonym`, `PropertyFeatureApplicability`, `PropertyCatalogChange`; en `Property` agrega `subtypeId?` y en `PropertyFeature`, `groupId?`, `optionSetId?`, `isFilterable=false`, `ruleState=LEGACY`. Migración `202612210001_property_catalog_g2_structure` aplicada y catálogo inicializado con 12 tipos, nueve subtipos/12 vínculos, nueve grupos, tres sets, cuatro sinónimos y 274 metadatos de aplicabilidad; **ninguna regla activada**, sin subtipos de Property históricos ni nuevas features. Los 12 valores de `PropertyType`, cuatro categorías y tres tablas de asignación se preservan. No inferir que otros ambientes están migrados/inicializados; detalle: `../09-roadmap/real-estate-v2-g2-initialization-report.md`.

Estado: migrado (`202606150001_property_foundation`).

Documentación detallada: `docs/03-database/property-domain.md`

## Entidades

```txt
Property
│
├── PropertyListing
│      │
│      └── PropertyPrice
│
├── PropertyImage
│
├── PropertyFeatureAssignment
│      │
│      └── PropertyFeature (catálogo global)
│
└── PropertyAgentAccess
```

## Catálogos globales del sistema

Sin `tenantId`. Compartidos por todos los tenants.

```txt
PropertyType            (enum)
PropertyCondition       (enum)
Currency                (enum)
PropertyListingType     (enum)
PropertyListingStatus   (enum)
PropertyFeatureCategory (enum)
Orientation             (enum)
PropertyLayout          (enum)
PropertyBrightness      (enum)
GeocodeSource           (enum)
GeocodeAccuracy         (enum)
PropertyFeature         (tabla)
Country                 (tabla)
Province                (tabla)
Locality                (tabla)
Neighborhood            (tabla)
```

Documentación geo: `docs/08-geo/database-design.md`. Migraciones: `202607010001_geo_catalog`, `202607010003_geo_catalog_simplify`.

---

## Enums

### PropertyType

```txt
HOUSE
APARTMENT
PH
OFFICE
COMMERCIAL
WAREHOUSE
INDUSTRIAL
LAND
FIELD
GARAGE
COUNTRY_HOUSE
OTHER
```

Fronteras entre tipos:

| Tipo            | Uso                                      |
| --------------- | ---------------------------------------- |
| LAND            | Lote o terreno para construcción         |
| FIELD           | Campo o rural                            |
| WAREHOUSE       | Galpón o depósito                        |
| INDUSTRIAL      | Nave o planta industrial                 |
| GARAGE          | Cochera o garage como unidad comercial   |
| COUNTRY_HOUSE   | Casa quinta o vivienda con terreno       |
| HOUSE           | Vivienda urbana                          |

### PropertyCondition

```txt
NEW
EXCELLENT
VERY_GOOD
GOOD
REGULAR
TO_RENOVATE
UNDER_CONSTRUCTION
```

Complementa `yearBuilt` (dato objetivo) con clasificación comercial (subjetiva).

### PropertyListingType

```txt
SALE            → Venta
RENT            → Alquiler
TEMPORARY_RENT  → Alquiler temporario
```

### PropertyListingStatus

```txt
DRAFT
ACTIVE
PAUSED
RESERVED
CLOSED
```

### Currency

```txt
ARS
USD
```

### PropertyFeatureCategory

```txt
GENERAL
SERVICE
ROOM
AMENITY
```

### Orientation

```txt
NORTH
SOUTH
EAST
WEST
NORTHEAST
NORTHWEST
SOUTHEAST
SOUTHWEST
```

### PropertyLayout

```txt
FRONT
BACK
SIDE
INTERNAL
CORNER
```

### PropertyBrightness

```txt
LOW
MEDIUM
HIGH
```

### GeocodeSource

```txt
MANUAL
GOOGLE_PLACES
IMPORT
```

### GeocodeAccuracy

```txt
EXACT
APPROXIMATE
NEIGHBORHOOD
CITY
```

---

# Property

Representa un inmueble físico.

## Responsabilidades

* Información física y de ubicación.
* Superficies y dimensiones del terreno.
* Distribución (ambientes, dormitorios, baños).
* Antigüedad, orientación, disposición y luminosidad.
* Condición del inmueble.
* Visibilidad (`isActive`).
* Slug público para URLs SEO.
* Ownership del agente creador.

No contiene publicaciones comerciales ni precios.

## Campos

| Campo          | Tipo                | Descripción                              |
| -------------- | ------------------- | ---------------------------------------- |
| id             | String              | Identificador                            |
| tenantId       | String              | Tenant propietario                       |
| createdById    | String              | Agente creador                           |
| slug           | String              | URL amigable, único por tenant           |
| internalCode   | String?             | Código interno CRM                       |
| title          | String              | Título                                   |
| description    | String?             | Descripción                              |
| propertyType   | PropertyType        | Tipo de inmueble                         |
| condition      | PropertyCondition?  | Estado / condición comercial             |
| isActive       | Boolean             | Activa / archivada (default: true)       |
| street         | String?             | Calle                                    |
| streetNumber   | String?             | Altura                                   |
| floor          | String?             | Piso                                     |
| apartment      | String?             | Departamento                             |
| neighborhood   | String?             | Barrio (legacy)                          |
| city           | String              | Localidad / ciudad (legacy)              |
| province       | String?             | Provincia (legacy)                       |
| country        | String              | País legacy (default: AR)                |
| countryId      | String?             | FK → Country (GEO-002)                   |
| provinceId     | String?             | FK → Province (GEO-002)                  |
| localityId     | String?             | FK → Locality (GEO-002)                  |
| neighborhoodId | String?             | FK → Neighborhood (GEO-002, opcional)    |
| postalCode     | String?             | Código postal                            |
| latitude       | Decimal?            | Latitud                                  |
| longitude      | Decimal?            | Longitud                                 |
| googlePlaceId  | String?             | Google Places ID (enriquecimiento)       |
| formattedAddress | String?           | Dirección formateada (enriquecimiento)   |
| geocodeSource  | GeocodeSource?      | Origen geocodificación                   |
| geocodeAccuracy | GeocodeAccuracy?   | Precisión de coordenadas                 |
| totalArea      | Decimal?            | Metros totales (m²)                      |
| totalAreaUnit  | PropertyAreaUnit?   | Unidad de captura explícita M2/HA; NULL histórico sin procedencia |
| coveredArea    | Decimal?            | Metros cubiertos (m²)                    |
| semiCoveredArea | Decimal?           | Superficie semicubierta propia (m²), opcional |
| uncoveredArea  | Decimal?            | Metros descubiertos (m²)                 |
| lotFront       | Decimal?            | Frente del terreno (m)                   |
| lotDepth       | Decimal?            | Fondo del terreno (m)                    |
| rooms          | Int?                | Ambientes                                |
| bedrooms       | Int?                | Dormitorios                              |
| bathrooms      | Int?                | Baños                                    |
| halfBathrooms  | Int?                | Toilettes                                |
| parkingSpaces  | Int?                | Cocheras                                 |
| propertyPlantCount | Int?            | Plantas de la unidad (1–999), no piso postal ni edificio |
| yearBuilt      | Int?                | Año de construcción                      |
| orientation    | Orientation?        | Orientación                              |
| layout         | PropertyLayout?     | Disposición                              |
| brightness     | PropertyBrightness? | Luminosidad                              |
| createdAt      | DateTime            |                                          |
| updatedAt      | DateTime            |                                          |

## Restricciones

* `@@unique([tenantId, slug])`
* `@@unique([tenantId, internalCode])` cuando `internalCode` está definido
* Índices: `tenantId`, `[tenantId, createdById]`, `[tenantId, city]`, `[tenantId, province]`, `[tenantId, provinceId]`, `[tenantId, localityId]`, `[tenantId, propertyType]`, `[tenantId, condition]`, `[tenantId, updatedAt]`

### GEO-002 — relaciones catálogo

```txt
Property
├── geoCountry      → Country (optional)
├── geoProvince     → Province (optional)
├── geoLocality     → Locality (optional)
└── geoNeighborhood → Neighborhood (optional)
```

Campos legacy (`city`, `province`, `neighborhood`, `country`) se mantienen durante la transición. Escrituras con IDs sincronizan textos legacy desde el catálogo.

## Slug

* Generado automáticamente al crear la propiedad.
* Formato: `^[a-z0-9]+(?:-[a-z0-9]+)*$`, longitud 3–120.
* Estable tras publicación; cambios requieren redirect 301.
* Diferente de `internalCode` (uso CRM interno).

## Relaciones

```txt
Property
├── Tenant
├── User (createdBy)
├── PropertyListing[]
├── PropertyImage[]
├── PropertyFeatureAssignment[]
└── PropertyAgentAccess[]
```

---

# PropertyListing

Representa una publicación comercial.

## Responsabilidades

* Tipo de operación (venta, alquiler, temporario).
* Estado de publicación.
* Expensas y destacado.
* Contenedor de precios.

## Campos

| Campo            | Tipo                  | Descripción                |
| ---------------- | --------------------- | -------------------------- |
| id               | String                |                            |
| tenantId         | String                |                            |
| propertyId       | String                | Propiedad asociada         |
| listingType      | PropertyListingType   | SALE, RENT, TEMPORARY_RENT |
| status           | PropertyListingStatus |                            |
| expensesAmount   | Decimal?              | Expensas                   |
| expensesCurrency | Currency?             | Moneda de expensas         |
| isFeatured       | Boolean               | Destacado                  |
| publishedAt      | DateTime?             | Primera activación (`→ ACTIVE`) |
| closedAt         | DateTime?             | Cierre (`→ CLOSED`); `null` al reactivar |
| createdAt        | DateTime              |                            |
| updatedAt        | DateTime              |                            |

## Ciclo de estados

```txt
DRAFT → ACTIVE → PAUSED / RESERVED → CLOSED → ACTIVE
```

| Transición | `publishedAt` | `closedAt` |
| ---------- | ------------- | ---------- |
| Primera `→ ACTIVE` | Se asigna si es `null` | Sin cambio |
| `→ CLOSED` | Sin cambio | Se asigna |
| `CLOSED → ACTIVE` | Se conserva si ya existía | `null` |

Soft delete: el cierre usa `status = CLOSED`, sin borrado físico.

## Reglas

* Una propiedad puede tener múltiples publicaciones simultáneas (una por `listingType`).
* Solo una por tipo: `@@unique([propertyId, listingType])` — incluye listings `CLOSED`.
* Listings `CLOSED` se **reactivan** (`PATCH` `status: ACTIVE`); no se crea un registro nuevo para el mismo `listingType`.
* No crear ni activar listings si `Property.isActive = false`.

## Relaciones

```txt
PropertyListing
├── Tenant
├── Property
└── PropertyPrice[]
```

---

# PropertyPrice

Permite múltiples precios por publicación.

## Campos

| Campo     | Tipo     | Descripción                              |
| --------- | -------- | ---------------------------------------- |
| id        | String   |                                          |
| tenantId  | String   |                                          |
| listingId | String   | Publicación asociada                     |
| amount    | Decimal  | Monto                                    |
| currency  | Currency | ARS o USD                                |
| isPrimary | Boolean  | Precio principal                         |
| label     | String?  | Etiqueta opcional (ej. "Precio contado") |
| createdAt | DateTime |                                          |
| updatedAt | DateTime |                                          |

## Ejemplo

```txt
Property "Casa Palermo"
├── SALE
│   └── USD 200.000 (isPrimary)
└── TEMPORARY_RENT
    ├── ARS 1.400.000 (isPrimary)
    └── USD 1.000
```

## Reglas

* Un precio por moneda y publicación (`UNIQUE(listingId,currency)` al aplicar G1-SUP-02); `label` histórico permanece sin convertirse en identidad.
* Exactamente un `isPrimary = true` por publicación cuando existen precios (validación en aplicación).
* Primer precio auto `isPrimary = true`.
* Promoción automática al eliminar o desmarcar el principal (si hay otros precios).
* No eliminar el único precio si el listing está `ACTIVE`, `PAUSED` o `RESERVED`.
* Borrado físico en Foundation; `amount > 0`.
* Activar listing (`→ ACTIVE`) requiere al menos un precio (validación en `PropertyListingService`).

---

# PropertyImage

Almacena imágenes de la propiedad. Storage agnóstico.

Compatible con Cloudflare R2, Supabase Storage y AWS S3.

## Campos

| Campo      | Tipo     | Descripción          |
| ---------- | -------- | -------------------- |
| id         | String   |                      |
| tenantId   | String   |                      |
| propertyId | String   |                      |
| storageKey | String   | Clave en storage     |
| url        | String?  | URL pública cacheada |
| altText    | String?  |                      |
| mimeType   | String?  |                      |
| fileSize   | Int?     | Bytes                |
| sortOrder  | Int      | Orden en galería     |
| isCover    | Boolean  | Portada              |
| createdAt  | DateTime |                      |
| updatedAt  | DateTime |                      |

## Reglas

* Solo una imagen `isCover = true` por propiedad (validación en aplicación).
* Primera imagen auto `isCover = true`.
* Promoción automática al eliminar la portada (si hay imágenes restantes).
* No crear imágenes si `Property.isActive = false`.
* Borrado físico en Foundation; `storageKey` obligatorio al crear.
* `sortOrder` persistido; reordenamiento UI pendiente.

---

# PropertyFeature

Catálogo global de características. Sin `tenantId`.

Gestionado a nivel plataforma (`SUPER_ADMIN`). Compartido por todos los tenants.

## Campos

| Campo     | Tipo                    | Descripción    |
| --------- | ----------------------- | -------------- |
| id        | String                  |                |
| name      | String                  | Nombre visible |
| slug      | String                  | Único global   |
| category  | PropertyFeatureCategory |                |
| isActive  | Boolean                 |                |
| sortOrder | Int                     |                |
| createdAt | DateTime                |                |
| updatedAt | DateTime                |                |

## Restricciones

* `@@unique([slug])`

## Categorías y ejemplos

GENERAL: Apto crédito, Apto profesional, Uso comercial

SERVICE: Agua corriente, Gas natural, Cloacas, Internet

ROOM: Living, Comedor, Jardín, Patio, Lavadero

AMENITY: Pileta, Parrilla, Quincho, Seguridad, Aire acondicionado

---

# PropertyFeatureAssignment

Asigna características globales a propiedades de un tenant.

## Campos

| Campo      | Tipo     | Descripción       |
| ---------- | -------- | ----------------- |
| id         | String   |                   |
| tenantId   | String   |                   |
| propertyId | String   |                   |
| featureId  | String   | → PropertyFeature |
| value      | String?  | Detalle opcional  |
| createdAt  | DateTime |                   |
| updatedAt  | DateTime |                   |

## Restricciones

* `@@unique([propertyId, featureId])`

---

# PropertyAgentAccess

Compartición de propiedades entre agentes del mismo tenant.

## Campos

| Campo       | Tipo     | Descripción              |
| ----------- | -------- | ------------------------ |
| id          | String   |                          |
| tenantId    | String   |                          |
| propertyId  | String   |                          |
| userId      | String   | Agente con acceso        |
| canView     | Boolean  | Permiso de visualización |
| canEdit     | Boolean  | Permiso de edición       |
| grantedById | String?  | Usuario que otorgó acceso|
| createdAt   | DateTime |                          |
| updatedAt   | DateTime |                          |

## Restricciones

* `@@unique([propertyId, userId])`

## Ejemplo

```txt
Casa Palermo
Creada por: Juan
Compartida con: María (canView, canEdit), Pedro (canView)
```

---

# Geo Catalog (GEO-001)

Estado: migrado (`202607010001_geo_catalog`).

Documentación: `docs/08-geo/`

Jerarquía:

```txt
Country
└── Province
    └── Locality
        └── Neighborhood
```

Catálogo global sin `tenantId`. Solo lectura vía API pública en GEO-001.

## Country

| Campo | Tipo | Descripción |
| ----- | ---- | ----------- |
| id | String | cuid |
| name | String | |
| iso2 | String | ISO 3166-1 alpha-2 (`AR`) |
| slug | String | URL-safe, único |
| search | String | Normalizado para búsqueda |
| createdAt | DateTime | |
| updatedAt | DateTime | |

## Province

| Campo | Tipo | Descripción |
| ----- | ---- | ----------- |
| id | String | cuid |
| countryId | String | FK → Country |
| name | String | |
| isoCode | String? | ISO 3166-2 (`AR-C`) |
| slug | String | URL-safe, único por country |
| search | String | Normalizado para búsqueda |
| createdAt | DateTime | |
| updatedAt | DateTime | |

## Locality

| Campo | Tipo | Descripción |
| ----- | ---- | ----------- |
| id | String | cuid |
| provinceId | String | FK → Province |
| name | String | |
| postalCode | String? | Código postal (no unique) |
| slug | String | URL-safe, único por province |
| search | String | Normalizado para búsqueda |
| createdAt | DateTime | |
| updatedAt | DateTime | |

En Capital Federal, cada barrio es una localidad (Palermo, Belgrano, etc.).

## Neighborhood

| Campo | Tipo | Descripción |
| ----- | ---- | ----------- |
| id | String | cuid |
| localityId | String | FK → Locality |
| name | String | |
| slug | String | URL-safe, único por locality |
| search | String | Normalizado para búsqueda |
| createdAt | DateTime | |
| updatedAt | DateTime | |

Subdivisión opcional. `slug` y `search` se generan automáticamente desde `name` — no editables.

## GEO-07A — estructura V2 aplicada solo en Neon Development

Migración `202612160001_geographic_catalog_v2_foundation` y contrato detallado en
[`geo-v2-foundation.md`](./geo-v2-foundation.md). `Department` cuelga de Province;
`Locality.departmentId` es opcional y respeta `provinceId` por FK compuesta.
`SubNeighborhood` cuelga de Neighborhood. `Property` y `Development` reciben
`subNeighborhoodId` nullable; RentalContract conserva el esquema anterior.
`GeoExternalRecord` y `GeoCorrespondence` registran referencias y decisiones
trazables sin importar registros. Ambas unicidades de Locality por provincia
(`name` y `slug`) se mantienen; D02 se habilitará en GEO-07B. **Aplicada únicamente
en Development, sin poblar**; el modelo y contratos operativos siguen en V1 hasta
un gate posterior.

GEO-07B.1 aplicado solo en Neon Development: 529 Department Georef (379 departamentos,
135 partidos, 15 comunas), 553 GeoExternalRecord y 553 GeoCorrespondence `PENDING`.
Provincias/Locality y sus FKs conservadas; ver `geo-v2-departments-import.md`.
GEO-07B.2 produjo únicamente un plan de solo lectura para las 20.376 Locality:
**cero asignaciones acreditables**, sin cambios de schema o datos. Informe en
`docs/08-geo/geo-07b2-report.md` y plan JSON en `apps/api/resultados/geo-07b2-plan.json`.
GEO-07B.2B añadió exclusivamente un delta offline de fuentes censales/asentamientos
sin nuevos registros ni asignaciones (`docs/08-geo/geo-07b2b-report.md`).
GEO-07B.3 preparó la migración `202612170001_geographic_catalog_v2_operational`
(elegibilidad V2 y homónimos); el plan Georef inicial de 570 altas se sustituyó
por la decisión UTA. GEO-07B.3-UTA-APPLY aplicó **solo en Neon Development** esa
migración con `Locality.legacyVisible=true` para V1 y 13.214 altas UTA con
`legacyVisible=false` y `V2_SELECTABLE`, bajo 517 departamentos acreditados.
Catálogo resultante: 33.590 Locality, 20.376 V1 preservadas, 307 UTA en
cuarentena sin incorporar; 43/43 migraciones aplicadas, ninguna fallida. Ver
`geo-v2-uta-import.md` y `docs/08-geo/geo-07b3-uta-apply-report.md`.

---

# Development

Entidad independiente de Property. Documentación: `docs/03-database/development-domain.md`.

## `sortOrder`

| Campo | Tipo | Default | Descripción |
| ----- | ---- | ------- | ----------- |
| sortOrder | Int | `0` | Orden editorial de listados. Menor = más arriba. |

Listados: `sortOrder ASC`, `createdAt DESC`, `id ASC`. No usar `updatedAt`.

Migración: `202608210001_development_sort_order`.

Alta ABM y filas preexistentes: `0` (quedan antes del lote importado `1..16`).

---

# Reglas Globales

## Multi Tenant

Entidades funcionales con `tenantId`:

```txt
Property
PropertyListing
PropertyPrice
PropertyImage
PropertyFeatureAssignment
PropertyAgentAccess
Contact
ContactPoint
RentalConcept
RentalContract
RentalContractParty
RentalContractNotificationRoute
RentalObligation
RentalObligationOccurrence
RentalFulfillment
```

Catálogos globales sin `tenantId`:

```txt
PropertyFeature
Country
Province
Locality
Neighborhood
```

Enums globales:

```txt
PropertyType
PropertyCondition
Currency
PropertyListingType
PropertyListingStatus
PropertyFeatureCategory
Orientation
PropertyLayout
PropertyBrightness
```

## Ownership

Toda propiedad tiene un creador (`createdById`). Acceso extendido vía `PropertyAgentAccess`.

## Web pública

Publica `Property` con `isActive = true` y `PropertyListing` con `status = ACTIVE` (con precio), `RESERVED` o `CLOSED` a nivel tenant. `CLOSED` conserva su valor canónico y se etiqueta por tipo de operación en UI.

URLs de detalle: `/propiedades/{slug}` (slug único por tenant).

Listados recientes, sitemap e ISR: `@@index([tenantId, updatedAt])`.

## Inglés

Base de datos y código en inglés. Interfaz en español.

## MigrationSourceRef

Migración original: `202608070001_migration_source_ref`. Verificada como aplicada
en Development al cierre E3B.3; esto no certifica el estado de otros ambientes.

Trazabilidad e idempotencia de imports externos (`sourceSystem` + `sourceId` + `entityType`).

* Unique: `(tenantId, sourceSystem, sourceId, entityType)`
* FK a `Tenant` (`onDelete: Cascade`) y, desde E3B.3, FK compuesta tenant/Operation
  de retiro (`onDelete: Restrict`) mediante `propertyDeletionOperationId` nullable
* `entityId` **no** es FK polimórfica (limitación PostgreSQL documentada)
* Campos adicionales ya en schema: `migrationBatchId`, `metadata` (JSON)
* Writer Houzez (local): inserta `entityType=property` en la misma transacción del árbol Property
* Identidad raíz tenant/sourceSystem/sourceId/entityType/entityId inmutable por
  guard SQL; refs retiradas se conservan junto a `PropertyIdentityReservation`

Documentación: `docs/04-modules/houzez-migration.md`.

## Documentación

Toda migración Prisma debe actualizar este documento.
