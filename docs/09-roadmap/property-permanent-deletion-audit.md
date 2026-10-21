# Auditoría de eliminación definitiva de propiedades

Fecha: **2026-10-14**. Estado: **auditoría y diseño; sin implementación**.

## 1. Dictamen ejecutivo

**NO-GO para habilitar o ejecutar eliminación definitiva con el baseline actual. GO técnico condicionado para una implementación por etapas del diseño de este informe.**

Es viable eliminar una Property archivada y sus dependencias exclusivamente inmobiliarias, conservar Rental y completar asincrónicamente la limpieza de objetos propios. No es seguro resolverlo con un `delete` Prisma ni reutilizar el DELETE de archivado.

Bloqueos de salida:

1. `RentalContract.propertyId` usa **SET NULL**, tanto en Prisma/SQL versionado como en PostgreSQL inspeccionado. Hoy no impide borrar Property con contratos.
2. `storageKey` es obligatorio pero lo puede proporcionar el cliente; no acredita propiedad, bucket, exclusividad ni existencia del objeto. No hay registro durable de uploads pendientes ni de limpieza.
3. `PropertyImageService.remove` borra metadata primero y silencia errores de R2. Ese patrón pierde la posibilidad de reintento durable.
4. Falta `property.permanent_delete`, habilitación tenant exclusiva SU, confirmación fuerte y auditoría persistente de purga.
5. Faltan exclusión de concurrencia con restauraciones/escrituras, idempotencia y procesamiento recuperable.
6. La invalidación Web es best-effort desde Admin: omite fallos HTTP, sitemap y otras páginas consumidoras; no garantiza retirada inmediata de caché.
7. Deben resolverse conservación de referencias de importación, no reutilización de slugs, retención y recuperación DB + storage.

**Regla recomendada V1:** cualquier contrato vinculado, en cualquier estado, bloquea. Nunca eliminar ni desvincular contratos automáticamente. Las decisiones propuestas aquí requieren aprobación antes de modificar los documentos canónicos de dominio.

### Alcance de la evidencia

- Código, documentación, schema y SQL de migraciones del HEAD confirmado.
- Catálogo y conteos reales de **RealData**, exclusivamente mediante SELECT dentro de transacciones `REPEATABLE READ READ ONLY`, cerradas con ROLLBACK.
- Configuración local de storage examinada sin publicar credenciales ni efectuar requests a R2.
- **No** se verificaron catálogo/datos de producción, configuración desplegada, objetos remotos, cachés desplegadas ni backups recuperables. Los conteos siguientes pertenecen sólo a la copia inspeccionada y no autorizan acciones sobre ella.

## 2. Preflight Git, Prisma y PostgreSQL

### 2.1 Git

| Control | Resultado |
| --- | --- |
| Branch | `main` |
| HEAD | `4a303472fb265276672cc4f9232f6658c53f270c` |
| `origin/main` local | Mismo SHA |
| `git ls-remote origin refs/heads/main` | Mismo SHA; verificación remota sin fetch |
| `git status --porcelain=v1` inicial | Vacío: sin staged, modificados ni untracked reportados |
| Schema | `apps/api/prisma/schema.prisma` |
| Configuración Prisma | `apps/api/prisma.config.ts`; migraciones en `apps/api/prisma/migrations` |
| Prisma declarado | `prisma`, `@prisma/client`, adapter PostgreSQL: `^7.8.0` |
| Rama feature / commits / push | No creados ni ejecutados |

Los siete worktrees listados se conservaron: principal; `valorar-platform-houzez-migration`; `p13-release`; `valorar-geoapify-hotfix-20261014`; `valorar-property-ux-20261014`; `valorar-release1-20261014`; `valorar-release2-password-profile-20261014`. No se alteraron backups, branches ni archivos de entorno. El único cambio previsto al cierre es este informe, sin stage ni commit.

### 2.2 Identidad y método read-only

El preflight existente `npm run db:realdata:check -w api` aprobó. Las consultas adicionales reutilizaron `validateRealdataFile` y `assertRealdataIdentity` de `apps/api/src/common/safety/realdata-safety.ts`, sin modificar el launcher ni sus protecciones. Se utilizó `pg` desde un proceso efímero, sin bootstrap Nest, Prisma runtime, seeds ni servicios externos.

| Identidad comprobada mediante `current_setting` | Valor |
| --- | --- |
| Proyecto | `square-lab-71259415` (`valorar-db` según documentación) |
| Branch | `br-dry-meadow-acyiv9dr` (perfil `dev-valorar-realdata`) |
| Endpoint | `ep-orange-resonance-acqkorp6` |
| Host permitido | `ep-orange-resonance-acqkorp6.sa-east-1.aws.neon.tech` |
| Base | `neondb` |
| `transaction_read_only` | `on` |

TLS `verify-full`, `default_transaction_read_only=on`, timeout de conexión 10 s y de consulta cliente 15 s. Tres sesiones breves de inspección, cada una con identidad validada antes de consultar datos y ROLLBACK final. Sin `FOR UPDATE`, DDL, DML, EXPLAIN de mutaciones ni comandos de migración.

Se inspeccionaron `pg_constraint`/`pg_get_constraintdef`, `pg_trigger`, tablas, columnas, índices, vistas, políticas y `_prisma_migrations`. Resultado:

- Cinco FKs entrantes a Property: Listing, Image, FeatureAssignment, AgentAccess y RentalContract. Price es indirecta por Listing.
- Las acciones de esas FKs coinciden con las migraciones versionadas; todas están validadas.
- No hay vistas/materialized views/foreign tables/tablas particionadas de aplicación encontradas en el catálogo consultado. No hay políticas RLS en `public`.
- Único trigger no interno encontrado en `public`: inmutabilidad de `RentalContract.internalNumber`; no es un trigger de purga ni auditoría Property.
- Existe **`PropertyGeoMigrationAudit`**, creada por SQL pero ausente del modelo Prisma. Contiene métricas agregadas, no IDs de propiedades.
- RealData registra **30 migraciones aplicadas de 31 locales**. Falta `202610130001_password_change_rate_limit`, ajena al árbol Property. No se aplicó.
- Tres intentos históricos de GEO-002 figuran revertidos y un intento posterior finalizado. No hay reparación realizada en esta auditoría.
- Trece hashes de archivos del worktree difieren por CRLF; al comparar bytes de `git show HEAD:...` y normalización LF, coinciden con los checksums almacenados. No se interpreta esa diferencia de checkout como una migración alterada.

Esto verifica relaciones relevantes en **esta branch**, no equivalencia completa de Prisma con todas las bases desplegadas. El baseline Git no cambió; la migración ausente en la copia se registra como diferencia de ambiente, no como cambio Git inesperado.

### 2.3 Documentación histórica y precedencia

Se siguió la lectura de `PROJECT_STATE.md`, visión, monorepo, `docs/03-database/*`, `docs/04-modules/*`, `AI_RULES.md` y fuentes específicas de Admin. Hay secciones históricas que quedaron atrás: auth v1 dice RBAC pendiente, Foundation dice storage pendiente, current-schema dice MigrationSourceRef no aplicada. Las secciones actuales de Fase 5/6, Property List, Houzez y Rental Communications, corroboradas con código/catalogo, describen el estado vigente. Este informe registra las diferencias sin reescribir documentación ajena al entregable.

## 3. Inventario y matriz de eliminación

### 3.1 Árbol directo y referencias lógicas

En esta matriz **C** = CASCADE, **SN** = SET NULL, **R** = RESTRICT. La acción se aplica cuando se borra el padre indicado, no a la inversa. Las entidades funcionales indicadas tienen `tenantId` obligatorio, salvo las excepciones explícitas. Las cantidades son totales de RealData; el desglose por Property está en §3.4.

| Tabla | Relación / ON DELETE comprobado | Tenant y cardinalidad | Impacto del borrado de Property | Recomendación |
| --- | --- | --- | --- | --- |
| `Property` | Raíz. Tenant→Property C; creador→Property R; asignado/geo→Property SN | Tenant propio; 27, de ellas 6 archivadas | Desaparece ficha física, ubicación, descripción, slug y código | DELETE explícito, condicionado a tenant, archivado, operación y cero bloqueos |
| `PropertyListing` | `propertyId→Property.id`, C | FK simple; tenant consistente por aplicación. 0..3 por Property por unique `(propertyId, listingType)`; 27 actuales | Se pierde estado comercial y fechas primera publicación/cierre | Mantener C para árbol exclusivo, tras decisión de conservación comercial |
| `PropertyPrice` | `listingId→PropertyListing.id`, C | FK simple; tenant propio. 0..N por listing; 26 | Se pierden precios actuales/labels; no es un ledger histórico | Mantener C; no llamar DELETE individual ni promover precio durante purga |
| `PropertyImage` | `propertyId→Property.id`, C | FK simple; tenant propio. 0..N; 411 | Desaparecen metadata y referencias, **no** objetos R2 | Capturar manifiesto durable antes del C; borrar sólo objetos clase A verificados |
| `PropertyFeatureAssignment` | `propertyId→Property.id`, C; `featureId→PropertyFeature.id`, R | Tenant propio; unique propiedad/feature; 127 | Se eliminan asociaciones y `value` | Mantener C; preservar catálogo |
| `PropertyAgentAccess` | `propertyId→Property.id`, C; usuario C; otorgante SN | Tenant propio; unique propiedad/usuario; 19 | Se retiran permisos compartidos de esa ficha | Mantener C; preservar usuarios |
| `MigrationSourceRef` | `entityType + entityId`, **sin FK** al recurso. Sólo FK Tenant C | Tenant propio. Unique origen/ID/tipo por tenant; 19 refs `wordpress-houzez/property` | DELETE de Property deja referencia lógica; borrarla permite reimportación | Conservación técnica mediante tombstone explícito; minimizar metadata; nunca borrado genérico por `entityId` |
| `PropertyGeoMigrationAudit` | Sin FK; no contiene `propertyId` | Sin tenant: auditoría técnica global agregada; 1 fila | Ninguno; los conteos reflejan el backfill histórico | Conservar sin recalcular ni decrementar |

**Frontera tenant:** las FKs simples de Property y de Price no comprueban que tenant de hijo y padre coincidan. Un CASCADE puede borrar un hijo con tenant incorrecto aunque el DELETE raíz esté correctamente scoped. La muestra presenta cero inconsistencias en listing, price, image, feature, access y contrato; no es garantía estructural. Antes de habilitar, incorporar claves compuestas/validación de integridad y abortar ante anomalías, sin exponer al tenant datos del registro ajeno.

### 3.2 Rental: dependencia indirecta que se conserva íntegra

Todos los siguientes registros son tenant-scoped. **Actualmente un DELETE de Property sólo pone `RentalContract.propertyId = null`; no dispara el borrado de contratos ni de sus hijos.** Las cascadas de esta tabla describen qué ocurriría al borrar un padre Rental, operación excluida de la purga.

| Tabla | Camino desde Property / acción FK | Cantidad total / vinculada a Property en muestra | Recomendación e impacto |
| --- | --- | --- | --- |
| `RentalContract` | `propertyId→Property`, SN; renovación `(tenantId, previousContractId)`→Contract R | 2 / 0 | **Bloquear** si hay referencia; conservar contrato y dirección independiente. Cambiar FK a R en gate futuro |
| `RentalContractParty` | Contract→Party C; Contact→Party R | 4 / 0 | Conservar partes, roles y referente; nunca seguir cascada desde purga |
| `RentalContractNotificationRoute` | Party→Route C; ContactPoint→Route R | 4 / 0 | Conservar preferencias/rutas de aviso |
| `RentalObligation` | Contract→Obligation C; Concept→Obligation R | 4 / 0 | Conservar reglas, importes, vigencia y flags |
| `RentalRentValueRevision` | `(tenantId, obligationId)`→Obligation C; actor SN | 3 / 0 | Conservar historial monetario append-only |
| `RentalObligationOccurrence` | Obligation→Occurrence C; cancelador SN | 12 / 0 | Conservar períodos, snapshots, estados y cancelaciones |
| `RentalFulfillment` | Occurrence→Fulfillment C; registrador/reversor SN | 0 / 0 | Conservar cumplimiento y reversión; estado cero en copia no elimina obligación de protegerlos |
| `RentalContractEvent` | `(tenantId, contractId)`→Contract C; actor SN | 5 / 0 | Conservar eventos; no eliminarlos ni anonimizar su metadata por purga de Property |
| `RentalReminderPlanningIssue` | IDs lógicos `contractId`, `occurrenceId`, `recipientContactId`, sin FK a esos recursos | 2 / 0 por vínculo contractual | Conservar issues, metadata mínima e historia operativa; no usar cascada supuesta |
| `RentalReminderDispatch` | `(tenantId, contractId)`→Contract C; destinatario es ID lógico | 1 / 0 | Conservar snapshots de política/destinatario/contenido y estado |
| `RentalReminderDispatchOccurrence` | Dispatch C; Occurrence R, ambas FKs compuestas tenant | 2 / 0 | Conservar asociación N:M, incluidas exclusiones previas al envío |
| `RentalReminderDelivery` | Dispatch C compuesto; `contactPointId` y `routeId` lógicos | 2 / 0 | Conservar destino, body/subject, template, estado y retries |
| `RentalReminderDeliveryAttempt` | Delivery C compuesto | 2 / 0 | Conservar intentos y errores sanitizados |
| `RentalReminderWebhookReceipt` | Delivery C; Attempt R, compuestos | 0 / 0 | Conservar deduplicación, digest y evidencia de proveedor |
| `CommunicationInboundMessage` | Contract/Delivery/Contact/ContactPoint R compuestos; actor de atención SN | 0 / 0 | Conservar texto, correlación y atención según política Rental; no es imagen Property |

La autorrelación de renovación también obliga a considerar antecesores/sucesores con referencias lógicas y snapshots. No inferir asociación por coincidencia de dirección. Las cifras indirectas cero se derivan de que ningún contrato referencia Property en esta copia; no significan tablas Rental vacías.

### 3.3 Entidades compartidas, historial y referencias no FK

| Recurso | Relación / tenant | Tratamiento |
| --- | --- | --- |
| `Tenant`, `TenantSetting`, `User` | Padres/configuración/actores; User puede ser global SU | Conservar. Borrar hijo no borra padre. Mantener logos/avatares incluso si coinciden con una URL de imagen |
| `PropertyFeature` | Catálogo global compartido con Development y tipologías | Conservar catálogo y todas las asociaciones ajenas |
| `Country`, `Province`, `Locality`, `Neighborhood` | Catálogos globales, referenciados desde Property y Rental | Conservar |
| `Development`, `DevelopmentImage`, `DevelopmentFeatureAssignment`, `DevelopmentTypology`, `DevelopmentTypologyFeatureAssignment` | Dominio hermano sin FK Property, tenant-scoped | Conservar; inspeccionar imágenes para detectar uso compartido del mismo objeto |
| `Contact`, `ContactPoint`, `RentalConcept` | Padres del árbol Rental; sin FK Property | Conservar, también si sólo participaron en un contrato asociado |
| `RentalContractSequence`, `RentalReminderPolicy` | Configuración tenant, no propiedad | Conservar; nunca reiniciar numeración ni avisos |
| `PasswordChangeRateLimit` | Seguridad por identidad, excepción sin tenant; FK User C | Sin relación Property; conservar. Tabla aún ausente en RealData |
| Actividad del Dashboard | Proyección calculada de Property/Listing/Image y timestamps | Desaparece al desaparecer las filas; **no** es un log histórico durable |
| `MigrationSourceRef.metadata.createdEntityIds` | JSON con IDs de Property/listing/price/images/features/access | Resolver explícitamente por tipo/tenant; puede contener IDs de imágenes ya retiradas. Minimizar al marcar purga |
| `MigrationSourceRef` de Development | `development` y `development_image`, metadata con storageKey | No tocar; no confundir mismo batch/prefijo con pertenencia a Property |
| Manifiestos/reportes Houzez, dumps y backups | Artefactos fuera del árbol relacional; pueden contener IDs, keys, URLs y datos históricos | Conservar esta etapa. Definir retención/acceso por separado; no purgar archivos por búsqueda textual |
| Logs API, autenticación, plataforma/proveedores | Sin tabla `AuditLog` o `PropertyEvent` encontrada; puede existir logging externo | No eliminar automáticamente. Retención y anonimización requieren decisión específica |
| Lead/LeadActivity/LeadAssignment, Notification, CRM/Deal/documentos | Diseñados o diferidos, sin tablas implementadas en schema/catalogo inspeccionado | No inventar dependencias actuales; cada futura relación debe declarar estrategia de conservación y bloquear por defecto si no está clasificada |

No existe historial completo de estados/precios comerciales: Listing guarda estado actual, `publishedAt`, `closedAt`, `createdAt`, `updatedAt`; Price guarda el valor actual. Perder esos datos altera conteos/actividad derivada. Si el negocio necesita evidencias de venta, reserva o comisión, debe definir conservación **antes** de autorizar cascadas. `CLOSED` no prueba ausencia de obligaciones legales.

Las columnas JSON/snapshots inspeccionadas se concentran en importación y Rental. El diseño no debe hacer borrado recursivo de JSON por texto coincidente. Referencias desconocidas deben entrar en revisión, no ser interpretadas como pertenencia.

### 3.4 Conteos por propiedad, sin datos personales

Tenant observado: `cmqgnlvda0000ywus410xbnce`. `Pnn` es sólo ordinal de auditoría ordenado por tenant e ID; no es identificador operativo ni puede usarse para ejecutar una purga. Se omiten título, dirección, slug, URLs y datos de personas.

| Fila | Archivada | Listings | Precios | Imágenes | Features | Accesos | Ref. Property | Contratos |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| P01 | No | 1 | 1 | 33 | 12 | 1 | 1 | 0 |
| P02 | Sí | 1 | 1 | 13 | 1 | 1 | 1 | 0 |
| P03 | No | 1 | 1 | 11 | 1 | 1 | 1 | 0 |
| P04 | No | 1 | 1 | 7 | 1 | 1 | 1 | 0 |
| P05 | No | 1 | 1 | 22 | 4 | 1 | 1 | 0 |
| P06 | Sí | 1 | 1 | 11 | 3 | 1 | 1 | 0 |
| P07 | No | 1 | 1 | 13 | 3 | 1 | 1 | 0 |
| P08 | Sí | 1 | 1 | 8 | 2 | 1 | 1 | 0 |
| P09 | No | 1 | 1 | 11 | 10 | 1 | 1 | 0 |
| P10 | No | 1 | 1 | 40 | 13 | 1 | 1 | 0 |
| P11 | No | 1 | 1 | 19 | 14 | 1 | 1 | 0 |
| P12 | No | 1 | 1 | 15 | 9 | 1 | 1 | 0 |
| P13 | No | 1 | 1 | 21 | 3 | 1 | 1 | 0 |
| P14 | Sí | 1 | 1 | 7 | 2 | 1 | 1 | 0 |
| P15 | No | 1 | 1 | 3 | 0 | 1 | 1 | 0 |
| P16 | No | 1 | 1 | 18 | 1 | 1 | 1 | 0 |
| P17 | Sí | 1 | 0 | 11 | 3 | 1 | 1 | 0 |
| P18 | Sí | 1 | 1 | 10 | 2 | 1 | 1 | 0 |
| P19 | No | 1 | 1 | 15 | 7 | 1 | 1 | 0 |
| P20 | No | 1 | 1 | 25 | 8 | 0 | 0 | 0 |
| P21 | No | 1 | 1 | 16 | 2 | 0 | 0 | 0 |
| P22 | No | 1 | 1 | 15 | 1 | 0 | 0 | 0 |
| P23 | No | 1 | 1 | 15 | 0 | 0 | 0 | 0 |
| P24 | No | 1 | 1 | 6 | 0 | 0 | 0 | 0 |
| P25 | No | 1 | 1 | 15 | 6 | 0 | 0 | 0 |
| P26 | No | 1 | 1 | 10 | 9 | 0 | 0 | 0 |
| P27 | No | 1 | 1 | 21 | 10 | 0 | 0 | 0 |
| **Total** | **6** | **27** | **26** | **411** | **127** | **19** | **19** | **0** |
| **Sólo archivadas** | **6** | **6** | **5** | **60** | **13** | **6** | **6** | **0** |

Listings observados: 21 ACTIVE en propiedades activas; 3 PAUSED y 3 RESERVED en archivadas. No se observaron DRAFT/CLOSED en esta copia. Referencias de importación adicionales: 16 Development y 87 DevelopmentImage; cero refs raíz Property huérfanas detectadas.

## 4. Contratos: reglas de bloqueo y conservación

### Hallazgos

- La referencia es directa y nullable. Crear/editar admite una Property activa **o archivada** del tenant.
- El contrato conserva `propertyAddressSnapshot` y snapshots estructurados de país/provincia/localidad/barrio/calle/número/piso/unidad/CP/notas, además de IDs geo opcionales. No resincroniza desde Property.
- En RealData hay **2 ACTIVE**, ambos con `propertyId = null`; no se observaron DRAFT, ENDED ni CANCELLED. Su existencia en otros ambientes no se infiere.
- Obligaciones, vencimientos, fulfillment/reversal, eventos, dispatches, attempts e inbound dependen de Contract, no de Property. SET NULL preservaría esos datos, pero destruiría el vínculo de trazabilidad.
- No hay tabla de archivo/comprobante de pago adjunto ni storage documental Rental implementado. `RentalFulfillment` es evidencia de cumplimiento, no una plataforma contable completa; no asumir inexistencia de comprobantes externos.

| Estado contractual vinculado | Política V1 propuesta | Motivo |
| --- | --- | --- |
| ACTIVE | Bloquear | Operación vigente, deuda/avisos posibles |
| ENDED | Bloquear | Historia, cumplimientos, renovaciones y conservación |
| CANCELLED | Bloquear | Cancelación no equivale a ausencia de historia |
| DRAFT | Bloquear por defecto | Puede tener partes, obligaciones o antecedente de renovación; no se presume descartable |
| Sin referencia actual | Evaluar demás bloqueos | No asociar contratos por dirección/nombre |

Cambiar en una migración nueva la FK a **RESTRICT**, preferentemente compuesta `(tenantId, propertyId)→Property(tenantId, id)`. El servicio consulta primero para ofrecer un error funcional; la FK protege la carrera entre insertar contrato y eliminar Property.

**Brecha histórica adicional:** el PATCH contractual actual admite modificar o limpiar `propertyId` en DRAFT/ACTIVE, y el historial no registra todos esos cambios de referencia. Un usuario podría desvincular y luego intentar purgar. RESTRICT sólo protege vínculos presentes. Antes de habilitar se debe aprobar una regla de desvinculación: recomendación, no permitir limpiar/reemplazar silenciosamente una asociación ACTIVE; registrar cambios de asociación con IDs técnicos y tratar vínculos históricos sujetos a conservación como bloqueantes. Para DRAFT, cualquier excepción debe ser una operación funcional separada, autorizada y auditada. No agregar un “desvincular y borrar” al modal.

No se puede reconstruir de forma fiable una asociación histórica perdida comparando direcciones. Cuando se requiera bloquear por “alguna vez vinculado”, incorporar una relación/historial de retención tenant-scoped desde la adopción del cambio; para legacy sin evidencia, revisión explícita. Esta decisión es un gate funcional, no un backfill inferido.

## 5. Comercialización, URLs y retirada pública

### 5.1 Estado actual

- `DELETE /properties/:id` llama `softArchive`: `isActive=false`, y luego sincroniza degradación de listings ACTIVE hacia PAUSED. No borra árbol ni imágenes.
- `DELETE /property-listings/:id` cierra comercialización (`CLOSED`); tampoco es purga.
- Public API exige Property activa, portada y listing publicable. **ACTIVE** requiere precio primario; **RESERVED/CLOSED** pueden publicar sin precio; **PAUSED/DRAFT** no publican.
- Por lo tanto, cerrar un listing no garantiza ocultarlo. Archivar Property sí la excluye de las consultas públicas nuevas, cualquiera sea el estado comercial.
- El detalle usa `/propiedades/{slug}` y variantes `?listingType=SALE|RENT|TEMPORARY_RENT`; sin tipo utiliza prioridad comercial existente.
- Después del DELETE físico, consulta nueva por slug no encuentra Property; Web debe responder 404 mediante el flujo de `notFound`. Un 410 requeriría un contrato adicional de tombstones, hoy inexistente.

### 5.2 Caché e invalidación

| Superficie | Estado observado |
| --- | --- |
| Fetch listado público | `revalidate: 60` |
| Fetch detalle y default API Web | `revalidate: 300` |
| Fetch slugs sitemap / sitemap | `revalidate: 3600` |
| Home, destacadas/recientes/relacionadas | Consumen lecturas cacheadas Property |
| `/api/revalidate` Web | Secreto en query; invalida `/`, `/propiedades` y detalle de slug opcional |
| Helper Admin | Retorna silenciosamente sin secret, ignora `response.ok`, captura error de red |

Los intervalos ISR **no son un SLA de retirada**: puede existir contenido stale mientras se regenera o ante fallos. No afirmar que el dato desaparece inmediatamente sólo porque la DB ya no lo devuelve.

Diseño requerido:

1. Encolar una tarea durable Web en la misma transacción que elimina DB; guardar temporalmente tenant, slug y destino de publicación autorizado.
2. Resolver el destino en servidor mediante configuración confiable. Hoy hay `PUBLIC_WEB_URL`/tenant Web por entorno; `TenantSetting.domain` no constituye un registry multi-site resuelto. Nunca aceptar una URL arbitraria del cliente.
3. Invalidar tanto datos como rutas: home, todos los filtros/páginas de propiedades, detalle y variantes, sitemap y landings `/explorar/...`; incluir otras fichas con bloques de relacionadas. Usar tags tenant-scoped y tags por propiedad/slug donde corresponda, con semántica de expiración adecuada a la versión de Next instalada.
4. Autenticar la operación servidor-servidor, validar respuesta HTTP y payload, usar timeout/retry; migrar el secreto fuera de query para no registrarlo en URLs. El receptor debe comprobar el tenant del sitio destino.
5. Verificar tras invalidación la ausencia en Public API, detalle, listados/relacionadas y sitemap. El ACK de `revalidatePath` marca invalidación, no prueba por sí solo la regeneración ni todas las capas CDN.
6. Registrar estado Web independiente de R2. Una caída de R2 no debe demorar la retirada pública.

**Garantía de retirada:** no marcar la operación completa hasta obtener invalidación y comprobación del origen web controlado. Si el negocio exige no servir HTML antiguo desde el instante de aceptación, incorporar una comprobación no cacheada de disponibilidad/tombstone antes de servir detalle y revisar caché de listados/CDN; ISR actual no satisface ese requisito. Contenido ya descargado, buscadores y previews de terceros no se puede revocar desde esta API.

**Slugs:** el unique actual sólo vive en Property; DELETE lo libera y la generación automática podría reutilizarlo. Recomendación: reservar slugs retirados por tenant mediante registro durable de identificadores, preferentemente digest normalizado para minimizar texto histórico, consultado por create/update/import y Public API. Una simple búsqueda entre dos tablas no protege concurrencia: usar reserva única común a slugs activos/retirados o lock común con todos los writers. Decidir por separado reutilización de `internalCode`. No introducir redirects a una propiedad distinta automáticamente.

## 6. Cloudflare R2 y clasificación de imágenes

### 6.1 Qué existe

`StorageService` define `getSignedUploadUrl`, `getPublicUrl`, `deleteObject`. `S3CompatibleStorageService` utiliza AWS SDK S3, endpoint configurable, `forcePathStyle`, bucket único del runtime y `DeleteObjectCommand`. No comprueba ownership ni referencias compartidas, no ofrece inventario/listado/HEAD/batch en el puerto actual ni guarda resultados de limpieza.

`StorageModule` inyecta actualmente el adapter concreto, aunque existe interfaz. Mantener dominio desacoplado al extenderlo: adapter R2/S3 y futura implementación Supabase; no convertir R2 en atributo obligatorio del negocio.

Configuración local comprobada: `STORAGE_BUCKET=valorarinmuebles-images-prod`, variables requeridas presentes y endpoint con host R2. **No se contactó ese bucket**, no se verificó que exista ni que corresponda a los objetos de la copia. RealData no lleva credenciales de storage; una copia Neon no copia ni aísla R2.

| Origen de key | Convención observada |
| --- | --- |
| Upload Property | `{tenantId}/properties/{propertyId}/{uuid}.{ext}` |
| Upload Development | `{tenantId}/developments/{developmentId}/{uuid}.{ext}` |
| Upload genérico | `{tenantId}/uploads/{uuid}.{ext}` |
| Houzez | `{tenantId}/migrations/wordpress-houzez/{sourceId}/{orden}-wp{attachmentId}.webp`, con variantes versionadas |
| Demo seed | `tenants/demo/properties/{slug}/{archivo}` y URL `/seed/properties/{slug}/{archivo}` |
| Import Development | `{tenantId}/migrations/local-developments-v1/{sourceId}/{filename}` |

`url` es sólo una referencia de presentación, mutable; no identifica credencial, bucket ni propietario. La key tampoco es prueba por sí sola: el POST metadata acepta cualquier string no vacío, sin vincularlo a un upload emitido por servidor.

### 6.2 Clasificación normativa propuesta

| Clase | Evidencia necesaria | Acción de purga |
| --- | --- | --- |
| **A. Objeto propio eliminable** | Identidad backend/bucket/key verificada; tenant/propiedad propietarios; procedencia upload/import confiable; exclusividad y ausencia de retención; uploads asentados | Capturar tarea y eliminar idempotentemente sólo la key exacta |
| **B. Compartido** | Referencia de otro recurso/tenant, logo/avatar, asset común o uso externo conocido | Borrar asociación Property, conservar objeto; no borrar automáticamente aunque URL/key parezca propia |
| **C. Estático demo** | Registro identificado con manifiesto de seed y asset estático versionado | Borrar asociación, conservar archivo del despliegue; no ejecutar DeleteObject por una key sintética |
| **D. Externo** | Procedencia externa explícita sin objeto administrado atribuible | Borrar asociación; no hacer DELETE HTTP ni derivar key de URL |
| **E. Desconocido** | Falta bucket/procedencia, evidencia contradictoria, key manual o relación ambigua | Bloquear preparación para revisión. No borrar objeto ni perder metadata antes de resolver |

Una URL externa con una key interna contradictoria es **E**, no prueba suficiente para D. Igual URL entre recursos es indicio de compartición, no única forma de detectarla; URLs distintas pueden representar la misma key/CDN. Una key demo podría tener además una copia real R2 histórica: el seed no acredita su propiedad ni autoriza borrar esa copia.

### 6.3 Clasificación de la muestra, límites explícitos

- 257 imágenes con prefijo Houzez: todas enlazan la Property al `MigrationSourceRef` correcto, coinciden con su `sourceId` y su ID de imagen consta en `metadata.createdEntityIds.imageIds`.
- 154 con prefijo upload exacto de su tenant/Property. No existe ledger de upload con el cual acreditar propiedad/exclusividad de forma persistida.
- Las **60 imágenes de las seis archivadas** están dentro de las 257 trazadas a Houzez.
- Cero keys duplicadas detectadas entre PropertyImage y DevelopmentImage; cero URLs idénticas compartidas al incluir también User.avatarUrl y TenantSetting.logoUrl. Las comprobaciones globales sólo devolvieron conteos, no datos de otros recursos.
- Cero patrones demo/otros en las 411 filas y cero URLs nulas. No se inspeccionó contenido de imágenes ni se descargaron URLs.

**Clasificación final segura de esta pasada:** 257 candidatas A con trazabilidad DB y 154 pendientes de procedencia; ninguna se certifica A eliminable sin comprobar identidad/propiedad del objeto y uso compartido completo. A efectos de ejecutar, permanecen E hasta completar esa verificación. No se detectaron B/C/D positivamente; eso no prueba que no existan objetos compartidos, externos o huérfanos en R2. No hay un manifiesto autorizado para borrar 60 objetos.

### 6.4 Registro de ownership y limpieza durable

Recomendación mínima robusta: un registro `StorageObject` provider-agnostic, tenant-scoped, con identificador de backend/bucket no secreto, key exacta, propietario, origen, evidencia de import/upload, estado y timestamps. Unique físico `(backendId, storageKey)`; `backendId` identifica inequívocamente cuenta/bucket/ambiente y no cambia silenciosamente al rotar configuración. Las credenciales continúan fuera de DB.

- Registrar intención/key **antes** de emitir signed URL; guardar vencimiento y confirmación del upload. Asociar PropertyImage al registro verificado. Legacy externo/demo mantiene clasificación explícita y relación nullable.
- No backfillear ownership desde URL/prefijo. Para Houzez usar referencias + manifiesto/hash + inspección remota de sólo lectura en el gate autorizado. Preservar diferencias y casos ambiguos.
- Coordinar todos los writers de referencias: PropertyImage, DevelopmentImage, avatares/logos e importadores. Para referencias administradas, impedir adopción o reutilización de un objeto reservado para borrado. Si un consumidor aún acepta URLs libres, debe detectar referencias a objetos administrados o impedir apropiación sin registro.
- Verificar referencias fuera de la Property mediante una consulta interna privilegiada acotada a keys candidatas. No revelar usuarios/tenants referenciantes; ante conflicto conservar o bloquear.
- Persistir un ítem de limpieza por objeto deduplicado; snapshot inmutable de backend/key y evidencia de clasificación. No depender de la fila PropertyImage, que será eliminada.
- No borrar por prefijo completo ni recorrer todo el bucket dentro de la transacción. Un prefijo sólo delimita una futura reconciliación; no autoriza objetos no inventariados.

**Uploads tardíos:** las signed URLs duran **900 segundos**. Se puede subir después de archivar o después de borrar metadata; un PUT previo al vencimiento puede seguir en vuelo. Esperar sólo 15 minutos y ejecutar DELETE una vez no resuelve toda carrera. El gate de storage debe registrar intents, impedir nuevos uploads/referencias durante purga, esperar vencimiento más margen y resolver uploads en vuelo; verificar/reconciliar después. Para garantizar cierre, definir límite de duración/confirmación del upload y evidencia de asentamiento. Si no puede probarse, dejar limpieza pendiente/revisión, no éxito ficticio.

**Huérfanos posibles:** uploads sin POST metadata, fallos ignorados de DELETE, keys antiguas preservadas por upgrade del piloto, compensaciones incompletas e imports que reutilizan objetos preexistentes. La diferencia entre las 284 imágenes del cierre histórico Houzez y las 257 actuales con ese prefijo no demuestra 27 objetos huérfanos. La reconciliación futura debe contrastar manifests, intents y referencias antes de clasificar; nunca ejecutar `list-prefix → delete-all`.

**Cachés de imágenes:** DeleteObject no invalida necesariamente Cloudflare CDN, Next Image optimizer ni copias del navegador. Completar retirada de imágenes servidas requiere inventariar capas, expiración/purga soportada y política de cache; no se verificaron sus configuraciones remotas en esta auditoría.

## 7. Auditoría, historial y minimización

### Política por categoría

- **Eliminar con Property:** ficha, relaciones comerciales operativas, precios, metadata de imágenes, asignaciones de features y accesos exclusivos, una vez aprobadas reglas de retención.
- **Conservar:** todo Rental; catálogos; referencias técnicas necesarias para impedir reimportación; auditoría agregada GEO; logs de seguridad; registros sujetos a retención o legal hold.
- **Minimizar/anonimizar tras cumplir su finalidad:** metadata de importación (`oldUrl`, slugs/datos de texto y listas históricas de hijos), manifests operativos y errores. Conservar sólo IDs técnicos/evidencia necesaria; no aplicar una transformación automática a snapshots Rental.
- **Decisión negocio/normativa:** plazos de evidencia comercial, reservas/cierres, historial de asociación contractual, backups, manifests originales y auditoría de actores. No se fijan plazos legales por inferencia técnica.

### Registro mínimo de eliminación

Persistir `operationId`, `tenantId`, `actorUserId`/identidad técnica, fecha de solicitud y transiciones, resultado por fase, razón normalizada de bloqueo/fallo y versión de política. `targetPropertyId` técnico es necesario para idempotencia y correlación; sin FK que desaparezca en cascada con Property.

- **SU debe quedar identificado por su User.id real** aunque su tenant sea null. No copiar la convención de algunos eventos Rental que registra actor SU null: sería insuficiente para esta operación.
- Evitar nombre, email, teléfono, dirección, descripción, importes, body de request, JWT y URLs firmadas. El texto ingresado para confirmar no se conserva en logs.
- Separar auditoría mínima duradera del manifiesto técnico temporal (keys/slug/destinos), con acceso y retención específicos.
- Registrar resultado DB dentro de su transacción; append-only de transiciones/attempts y resultados posteriores. Una tabla mutable de estado por sí sola no prueba quién cambió el resultado.
- Configuración SU ON/OFF también debe auditar actor, tenant, instante y cambio, sin copiar branding/contacto.
- Denegaciones de seguridad deben emitirse como eventos técnicos sanitizados según política de logs, sin fabricar operaciones para un recurso ajeno. Una falla de DB no permite garantizar auditoría DB del rechazo: registrar fallo operacional externo sin declarar éxito.

### `MigrationSourceRef` después de purgar

Recomendación: agregar estado explícito de destino purgado (`purgedAt`, `purgeOperationId` o equivalente), conservar la unique de origen y `entityId` técnico, y reemplazar metadata por una proyección mínima aprobada. Ese ID pasa a ser una referencia histórica intencional, no una FK viva.

Actualizar idempotencia y preflight Houzez para reconocer tombstone y rechazar reimportación como `SOURCE_PREVIOUSLY_PURGED`. Hoy conservar una ref sin Property se considera baseline inconsistente; borrar la ref elimina la barrera. Deben cambiar ambas reglas en conjunto. No eliminar refs por batch ni tocar `development`/`development_image`. Tipos desconocidos/JSON no clasificable bloquean revisión.

## 8. RBAC y configuración Superusuario

### Estado actual

- `property.delete` pertenece a **SUPER_ADMIN, TENANT_ADMIN y MANAGER**; AGENT/COLLABORATOR no lo tienen.
- DELETE requiere además `PropertyAccessService.assertCanEditProperty`. Creador/asignado/shared/política determinan edición de agentes; administradores/managers tienen `property.update.any`.
- `PermissionsGuard` usa la matriz explícita de `@repo/rbac`; **no** hay wildcard automático de SU.
- `TenantGuard` exige tenant efectivo en rutas `@RequireTenant`, resuelve `X-Tenant-Id` para SU y bloquea tenant suspendido también a SU.
- `TenantSetting` tiene políticas de visibilidad/edición, no entitlements. Plataforma administra Tenant con `@Roles(SUPER_ADMIN)`; organización tenant tiene su PATCH separado.
- No se encontraron feature flags/entitlements persistentes ni roles/permisos personalizables en DB. `UserRole` es enum fijo.
- PATCH Property admite `isActive=false` bajo permiso de edición, asimetría documentada respecto de Archivar. No debe convertirse en un camino alternativo a purga.

### Diseño recomendado

1. Nuevo permiso **`property.permanent_delete`**, independiente de `property.delete`, `listing.manage` o `property.update.any`.
2. Capacidad `TenantSetting.propertyPermanentDeleteEnabled Boolean @default(false)`. Fila ausente equivale a false. Sólo un endpoint de Plataforma SU puede cambiarla; no incluirla en `UpdateOrganizationDto` ni permitir asignación masiva de campos.
3. Asignación inicial recomendada, pendiente de aprobación: permiso explícito para **SU y TENANT_ADMIN**; MANAGER/AGENT/COLLABORATOR sin permiso. No heredar el mapa de Archivar. Si se necesita grant por usuario, requiere diseño adicional, no inferirlo de roles actuales.
4. SU debe seleccionar tenant para preparar/ejecutar/consultar purga; tener permiso no evade capability OFF, estado activo/archivado, contratos, ownership de storage ni confirmación.
5. Habilitar capability no ejecuta purgas. Deshabilitar impide nuevas operaciones y aborta preparadas antes del DELETE; trabajos post-commit siguen completando limpieza de lo ya eliminado bajo identidad de servicio.
6. Revalidar usuario activo/rol actual, tenant activo, feature y acceso dentro del protocolo de commit; no confiar en capacidades de una pantalla abierta.

Predicado conceptual de ejecución:

```text
tenant efectivo válido y ACTIVE
AND permiso explícito property.permanent_delete
AND acceso de lectura/edición a la propiedad en ese tenant
AND capability tenant habilitada
AND Property.isActive = false
AND confirmación vigente y vinculada al actor/tenant/propiedad
AND ausencia de contratos/retenciones/dependencias desconocidas
AND manifiesto de storage clasificado y sin carreras pendientes
```

Agregar un método dedicado de autorización de purga; no hacer que `canEditProperty` conceda el nuevo permiso. Para Admin, devolver autorización explícita y elegibilidad/motivos por separado, calculadas en lote. Ante ausencia del campo, denegar: no copiar el fallback `capabilities?.canArchive ?? true` de consumidores legacy.

La consulta de operaciones/manifiestos y retry también requiere tenant efectivo y autorización. El permiso no implica acceso al contenido personal de contratos: mostrar conteo/estado bloqueante; enlazar detalle sólo si posee `rental.read`.

## 9. Arquitectura de eliminación recomendada

### 9.1 Contrato HTTP aditivo

Nombres propuestos, no endpoints existentes:

- `GET /properties/:id/permanent-deletion-preview`: consecuencias, conteos, clases de assets y bloqueos, con transporte privado/no-store. Lectura sin crear una operación.
- `POST /properties/:id/permanent-deletion`: confirmación e idempotency key; crea/resuelve una operación durable; `202 Accepted` con ID y estado. No recibe keys, bucket, tenant ni actor elegidos por el cliente.
- `GET /property-deletion-operations/:operationId`: estado resumido tenant-scoped aunque Property ya no exista.
- Retry controlado sobre la misma operación para fallos recuperables; no un segundo DELETE ni una ruta sin RBAC.

401 sin sesión, 403 permiso/capacidad/tenant suspendido, 404 recurso inexistente o ajeno, 409 propiedad activa/contrato/cambio concurrente/idempotencia incompatible, 400 confirmación inválida. Definir códigos estables y copy español; no retornar errores SQL/provider crudos.

### 9.2 Persistencia propuesta

| Componente | Función y restricciones |
| --- | --- |
| `PropertyDeletionOperation` | Tenant obligatorio; actor técnico; target ID sin FK a Property; idempotency key + request digest; estado, tiempos, política, contadores, errores normalizados y subestado Web |
| `PropertyDeletionObject` | Manifiesto y tarea por backend/key; clasificación/evidencia, estado, attempt count, nextAttemptAt, lease/token; unique por operación/objeto; FK compuesta al tenant/operación |
| Eventos/attempts de operación | Append-only, actor/servicio, fase, fecha y resultado; auditan retries/configuración sin PII |
| Marca de Property | `pendingDeletionOperationId` o estado equivalente; enlaza operación del mismo tenant y excluye edición/restauración durante preparación |
| `StorageObject`/intención de upload | Ownership y coordinación con otros consumidores; sobrevive lo necesario para completar limpieza |
| Tombstone de import/slug | Evita reimportación y reutilización de identidad pública; no contiene una copia completa de Property |

Constraint única `(tenantId, idempotencyKey)` y una operación no terminal por `(tenantId, targetPropertyId)` mediante índice parcial SQL. Mismo key con payload distinto: 409. Repetición exacta devuelve operación existente incluso después de borrar Property, pero sólo tras autorizar tenant/actor/lectura. Borrar Property no borra operación, tasks ni auditoría.

### 9.3 Secuencia y límites transaccionales

1. **Autorizar y previsualizar.** Resolver tenant y permiso, capability y objeto; comprobar archivado y dependencias. La preview es informativa, no autorización durable.
2. **Preparar — transacción A corta.** Tomar locks en orden documentado; releer Property, validar estado/referencias, crear operación idempotente y marcarla pendiente. Capturar IDs/conteos/manifiesto preliminar. Commit sin llamadas HTTP/R2.
3. **Clasificar fuera de transacción.** Usar ledger, fuentes confiables y, en implementación futura, inspección de storage. Resolver compartición, intents y uploads tardíos. E o legal hold bloquean. Renovar lease si hay procesamiento; no mantener locks SQL durante red.
4. **Eliminar DB — transacción B corta.** Bloquear configuración/actor según protocolo, Property y operación; revalidar permisos, capability, archivado, contratos, versión de confirmación, hijos e integridad tenant. Congelar manifiesto definitivo; crear tareas R2/Web y tombstones; DELETE raíz condicionado; dejar `dbDeletedAt`/estado y auditoría atómicamente. Ante error: rollback completo, ningún DELETE R2.
5. **Procesar R2 después del commit.** Claim por CAS/lease, borrar sólo clase A de backend validado, registrar por key. Objeto ya ausente en backend correcto equivale a éxito. Nunca borrar antes de confirmar DB.
6. **Retirar Web después del commit.** Ejecutar tarea independiente inmediatamente, sin esperar que R2 termine. Invalidación idempotente y verificación.
7. **Completar.** Marcar éxito sólo cuando DB, R2 elegible y Web estén resueltos; B/C/D se conservan con motivo, no cuentan como eliminación física fallida. E no debe llegar al DELETE automático. Reducir manifests técnicos al vencer su retención aprobada.

Controller → Service/orquestador → Repository → Prisma; puertos de storage/invalidation fuera de Repository. **PostgreSQL y R2 no comparten transacción**. No intentar compensar un DELETE DB reconstruyendo parcialmente la propiedad cuando falla R2.

### 9.4 Estados propuestos

```text
PREPARED -> DB_DELETED -> CLEANUP_PENDING -> COMPLETED
    |             |              |
    +-> BLOCKED   +--------------+-> NEEDS_ATTENTION
    +-> ABORTED
```

- `PREPARED`: Property todavía existe, archivada y bloqueada para mutaciones ordinarias.
- `BLOCKED`/`ABORTED`: no hubo eliminación DB; liberar marca bajo lock cuando sea seguro, conservar resultado mínimo. Una nueva confirmación crea nuevo intento autorizado.
- `DB_DELETED`: punto irreversible de negocio; tasks durablemente pendientes.
- `CLEANUP_PENDING`: R2 o Web pendiente/retry programado; no existe acción Restaurar.
- `NEEDS_ATTENTION`: error permanente, evidencia insuficiente sobrevenida o reintentos agotados. Conserva fase/`dbDeletedAt`: no confundir con rollback.
- `COMPLETED`: eliminación DB y tareas acordadas concluidas. No significa borrado de backups o de copias de terceros.

Subestados por objeto/Web (`PENDING`, `PROCESSING`, `SUCCEEDED`, `RETRY_WAIT`, `RETAINED`, `FAILED`) evitan una explosión de estados combinados. Las fases terminales DB no retroceden por un fallo de red.

### 9.5 Concurrencia y fallos

| Escenario | Resolución requerida |
| --- | --- |
| Restauración antes de preparación | Relectura bajo lock detecta activa y rechaza |
| Restauración después de PREPARED | PATCH bloqueado por marca; 409. No basta un check previo al update |
| Inserción de contrato concurrente | RESTRICT compuesto + lock de Property en flujo contractual; uno gana, el otro falla; jamás SET NULL silencioso |
| Cambios de imágenes/precios/listings/features/accesos | Todos los writers toman el mismo lock padre y verifican marca dentro de transacción; imports y bulk incluidos |
| Insert de hijo con FK simple durante purga | FK sola no implementa regla PREPARED; completar protocolo común/constraints antes de habilitar |
| Dos purgas o doble click | Unique + idempotency key + lock; una operación y un manifiesto |
| Cambia tenant activo del navegador | Requests y respuestas ligados al tenant original; cancelar UI local al cambiar contexto; no reutilizar operación en otro tenant |
| Revocación de permiso o capability OFF | Antes de commit DB, serializar/revalidar y abortar; después, completar sólo las tareas autorizadas ya congeladas |
| PostgreSQL falla antes de commit | Cero borrados físicos; estado anterior preservado; retry acotado de transacción segura |
| Resultado de commit desconocido | Consultar por operationId/idempotency key antes de reintentar; no inferir rollback de timeout HTTP |
| Caída tras commit, antes de respuesta | Operación/tasks recuperables; cliente consulta estado, no crea otro borrado |
| R2 no disponible o timeout tras DELETE | Reintentar misma key/backend; ausencia confirmada es éxito; no cambiar bucket ni tomar ausencia en otro bucket como éxito |
| Proceso cae luego de borrar objeto | Lease expira; siguiente attempt converge; ack/update protegido por token para impedir escrituras de worker viejo |
| Nueva referencia a key en limpieza | Estado de objeto impide nuevas asociaciones; comprobar/lockear registro común con todos los writers; conservar/revisión si hay conflicto |
| Web falla o destino mal configurado | Reintentar tarea Web, conservar evidencia de fallo y no marcar COMPLETED; no depender del navegador Admin |
| Operación PREPARED abandonada | Lease/reconciliador la retoma o aborta bajo lock; no dejar Property bloqueada indefinidamente |
| Deadlock/serialización | Orden de locks fijo y retry acotado con jitter; no reejecutar efectos de red dentro de transacciones |

Los locks de Property deben cubrir tanto creación como modificación de referencias. El recheck de counts/version aislado no evita una escritura posterior. `updatedAt` de Property tampoco cambia necesariamente al modificar hijos: no usarlo como único control de frescura del manifiesto.

## 10. UX Admin propuesta

Reutilizar `PropertyRowActions`/ficha, `DropdownMenu`, `ConfirmModal`, `Input`, `FormField`, `Badge`, `Toast`, `AdminTable` y `SidePanel` de `@repo/ui`.

- Mostrar **Eliminar definitivamente…** sólo para archivadas y con autorización explícita API + capability. Acción peligrosa separada de Restaurar y de Archivar, con label e icono; no depender sólo del color.
- Usuario autorizado con dependencias bloqueantes puede abrir explicación de elegibilidad; no ofrecer un botón ejecutable de eliminación. Sin autorización, la acción no se renderiza.
- Preview con conteos de publicaciones, precios, imágenes propias a borrar y assets que se conservan. Texto: “La propiedad y sus datos asociados se eliminarán. Esta acción no se puede deshacer desde el panel”. No afirmar que contratos serán borrados.
- Confirmar escribiendo `internalCode` si existe; de lo contrario título exacto, con token de preview ligado además al ID/tenant/actor. Nombres duplicados nunca identifican el recurso por sí solos. Validación también en API y caducidad de confirmación.
- Mensajes: “No se puede eliminar: tiene contratos asociados que deben conservarse”; si tiene `rental.read`, enlaces autorizados. Storage E: “No se pudo verificar el origen de algunas imágenes”.
- Estado PREPARED: “Eliminación en proceso”; deshabilitar Restaurar/Editar. Bloqueo/fallo antes de commit conserva fila y permite refrescar/reintentar según API.
- Después del commit retirar fila Property, actualizar total/contadores y clamp de página. Toast “Propiedad eliminada. Limpieza de archivos pendiente” si corresponde, con enlace a estado de operación persistente; no esconder ese estado sólo en un toast efímero.
- Si Web está pendiente, decir “Retirada web pendiente de verificación”, sin afirmar indisponibilidad pública ya confirmada.
- COMPLETED: toast de finalización al observar transición; no repetirlo en cada polling. Errores deben distinguir DB intacta de DB ya eliminada.
- Consulta acotada de estado con backoff mientras haya operación visible; detener al completar/cambiar tenant/desmontar. Evitar refrescar todo el inventario por imagen.
- Teclado, focus trap y retorno de foco; error asociado al input; `aria-live` para progreso; foco inicial seguro en Cancelar/input, no en confirmar. Enter no confirma sin validación explícita.
- Modal/panel con scroll y acciones accesibles en móvil (390 px), tablet (768 px) y desktop; botones táctiles, texto que puede envolver, estados loading/error y prevención de doble envío.

**Gap UI Kit concreto:** `ConfirmModal` sólo expone `loading`, no `confirmDisabled`, y actualmente pone autofocus en Confirmar. Evaluar extensión reutilizable para confirmación escrita/destructiva con validación y foco seguro antes de componer esta UX. No se implementó ni se hizo UAT visual en esta auditoría.

## 11. Rendimiento, workers y recuperación

### 11.1 SQL e índices

- Preview con consultas agregadas/batch y EXISTS para bloqueos. No traer todo Rental ni hacer una query por imagen/listing. Counts de hijos por separado evitan multiplicación por joins.
- Estimación de diseño, **no medición**: orden de 10–20 sentencias acotadas por preparación/commit (autorización/locks, bloqueos, manifiesto batch, operación/tasks/tombstones, DELETE raíz, eventos). La cifra real depende de estrategia Prisma y debe instrumentarse en development.
- Un DELETE raíz usa cascadas indexadas: Listing unique `(propertyId, listingType)`, Price `(listingId)`, Image `(propertyId, sortOrder)`, FeatureAssignment `(propertyId)`/unique y Access unique `(propertyId, userId)`.
- Rental tiene `(tenantId, propertyId)` y unique tenant/id; convertir FK compuesta aprovecha ese índice. Una comprobación FK simple por `propertyId` solo no dispone del mismo prefijo eficiente.
- MigrationSourceRef tiene `(tenantId, entityType, entityId)`, útil para las referencias tipadas; no hay índice JSON específico para búsquedas arbitrarias en metadata.
- No hay índices `storageKey` en PropertyImage/DevelopmentImage ni unicidad física de objeto. Ownership registry e índices por backend/key justifican evitar scans globales en cada purga.
- Agregar índices de cola por estado/`nextAttemptAt`, tenant/operación y lease, unique de idempotencia y operación activa. Justificar cada índice por consulta concreta.
- El límite producto 30 imágenes es de aplicación y migración Houzez permite 60. La muestra incluye 33 y 40; no asumir un CHECK DB de 30 ni truncar manifests.
- Para volumen excepcional, preparación/lectura de manifests paginada con cursor y límite por operación; una Property por transacción, nunca un tenant completo. No fragmentar cascadas físicas en commits que dejen una ficha parcialmente borrada.
- Timeouts de statement/lock/transacción, límites de trabajo por ciclo y concurrencia por tenant. Medir locks, WAL, latencia y autovacuum en pruebas representativas; sin prometer tiempos a partir de esta muestra pequeña.

### 11.2 Ejecución y retries

Existen core/runner Rental con estados, CAS, leases y `nextAttemptAt`, además de runner operacional tenant-scoped. **No hay scheduler/worker de limpieza Property desplegado ni cola genérica versionada.** No se encontraron Bull/ScheduleModule/@Cron/Worker en API.

Reutilizar el patrón, no las tablas Rental: un command Nest de purga/limpieza acotado, con cola durable PostgreSQL y leases. Para el primer gate development basta invocación explícita protegida; habilitación productiva exige un mecanismo real que retome pendientes. No usar promesas fire-and-forget de un request ni cron iniciado en cada réplica sin claim DB.

No se justifica Redis/BullMQ por 30–60 imágenes por propiedad. Evaluar un proceso/ejecutor autenticado en infraestructura existente cuando se apruebe operación, con capacidad acotada, backoff exponencial+jitter, timeout y máximo de intentos. Error de autorización/configuración se eleva a atención, no retry infinito; un 429/5xx/red sí puede reintentarse. Batch deletion opcional por adapter debe contabilizar errores **por key** aunque el HTTP global sea exitoso.

Métricas mínimas: pendientes por fase/antigüedad, fallos permanentes, leases vencidos, reintentos por backend, tiempo DB y tiempo a retirada Web. Logs sólo IDs técnicos/códigos. Alertar operaciones estancadas; no reportar éxito de borrado por haber encolado trabajo.

### 11.3 Backups y recuperación

- Conservar backups y worktrees existentes; no certifican recuperación por su sola existencia.
- Neon restore/backup DB no restaura objetos R2 borrados. No asumir versionado, papelera ni copia de seguridad de R2 sin evidencia.
- Antes de rollout, aprobar RPO/RTO, plazo de conservación y probar recuperación coordinada en ambiente aislado: schema/datos coherentes, objetos respaldados, referencias y auditoría.
- Una recuperación desde backup anterior puede resucitar Property y tareas. Congelar procesadores durante recuperación y reconciliar ledger/tombstones con storage antes de reabrir servicio; nunca reejecutar automáticamente DELETE de una operación obsoleta sobre archivos recuperados.
- No reutilizar keys borradas. Restauraciones autorizadas deben usar procedimiento explícito/versiones nuevas y revalidar propiedad; no habilitar “Deshacer” de una purga en Admin.
- La documentación Houzez deja pendiente confirmar backup post-ola publish. No se verificó ni creó aquí; exige evidencia actual antes de una futura operación real.
- Retención de backups y eliminación definitiva de datos son objetivos diferentes: documentar cuándo expiran copias y cómo respetar solicitudes de borrado al restaurar. No borrar backups automáticamente desde la función Property.

## 12. Migraciones necesarias, riesgos y decisiones

### 12.1 Cambios estructurales propuestos, ninguno creado

| Cambio | Necesidad / precaución |
| --- | --- |
| Capability en TenantSetting, default false | Habilitación exclusivamente SU; backfill conservador false para existentes |
| Operación, objetos/tareas y eventos de purga | Durable outbox, idempotencia, auditoría, leases/reintentos; sin FK cascade desde Property |
| Marca de purga en Property | Exclusión con restore/edit y protección de writers; relación tenant-consistente |
| Rental FK SN→R compuesta | Bloqueo DB de contratos de todo estado; preflight tenant-negative previo |
| Unique `Property(tenantId,id)` y `PropertyListing(tenantId,id)`; FKs compuestas en hijos | Evitar cascadas cross-tenant. Validar datos antes; no reparar discrepancias inventando ownership |
| StorageObject/intents y asociaciones administradas | Identidad de backend/key, ownership/exclusividad, uploads tardíos y coordinación de referencias |
| Tombstones MigrationSourceRef | Preservar idempotencia con destino purgado explícito; minimizar JSON según política |
| Reserva de slug | Evitar reutilizar URL purgada de forma concurrente; decidir digest/retención y adaptación de todos los writers |
| Historial de asociación/retención contractual | Necesario si negocio exige bloquear vínculos históricos y no sólo actuales; no inferir asociaciones legacy |
| Índices/uniques/checks SQL | Operación activa, estados/timestamps coherentes, claims, refs por key y constraints que Prisma no representa |

El permiso fijo se agrega en código/shared-types/RBAC, no requiere tablas Role/Permission. Las migraciones deben ser aditivas salvo reemplazos explícitos de FK; nunca editar SQL ya aplicado. Cada cambio requiere schema + migración nueva + actualización de `current-schema.md` y documentos del dominio. Planificar rollout API-first con capacidad OFF hasta completar writers/worker/Web/Admin.

### 12.2 Decisiones pendientes y severidad

| Prioridad | Decisión/riesgo | Condición de cierre |
| --- | --- | --- |
| Bloqueante | Estados contractuales y desvinculación histórica | Aprobar bloqueo de todo estado y política de cambios de vínculo; no bypass mediante PATCH |
| Bloqueante | Ownership R2 y referencias compartidas | Ledger + evidencia legacy y protocolo de todos los writers; E se bloquea |
| Bloqueante | Uploads tardíos/reutilización de keys | Intents y asentamiento verificable; no dejar una URL PUT recrear un objeto después de COMPLETED |
| Bloqueante | Matriz del nuevo permiso y feature SU | Aprobar roles iniciales y auditar configuración; SU sin bypass |
| Bloqueante | Retención de comercialización/imports | Aprobar qué puede borrarse, tombstones, legal holds y plazos; reservas/cierres no se descartan por estado |
| Bloqueante | Retirada pública y caches de imágenes | Definir SLA y capas bajo control; invalidación durable comprobada, no sólo TTL |
| Bloqueante | Ejecutor recuperable y errores parciales | Tener runner/worker operativo y monitoreo antes de habilitar |
| Bloqueante | Recuperación coherente DB + R2 | Evidencia de backups actuales y ensayo aislado aprobado |
| Alta | Reutilización de slug/código | Aprobar reserva por tenant y proteger concurrencia |
| Alta | Drift de ambientes | Repetir catálogo live en destino autorizado; RealData no certifica producción |
| Alta | Endpoints de imagen legacy | Hoy sólo JWT+TenantGuard y key arbitraria; incorporar permiso/acceso/ownership/marca para no eludir seguridad de purga |
| Alta | Retención de actor y manifests | Definir mínimos/plazos y protección contra eliminación incidental de auditoría |

Este informe no habilita ninguna excepción a las prohibiciones operativas Houzez ni autoriza borrar keys piloto. Toda actuación futura sobre datos reales requiere su gate y alcance explícito.

## 13. Plan de implementación por etapas

1. **Gate de decisiones:** aprobar matriz de conservación, contratos/historia, roles, feature SU, slug/código, SLA Web, backups y clases A–E. Actualizar contratos canónicos antes de schema.
2. **Preflight de destino y diseño de datos:** catálogo/FKs/referencias lógicas, tenant anomalies, inventario de ownership y migraciones pendientes. Preparar pruebas sintéticas y guard de identidad DB+bucket; ningún import/reconciliación masiva implícita.
3. **Foundation de seguridad/persistencia:** capability OFF, permiso, FK RESTRICT/compuestas, operación/tasks/eventos, marca y tombstones. Migraciones únicamente en Development aislada autorizada.
4. **Storage y coordinación de writers:** ledger/intents, adopción legacy verificada, permisos de imágenes, exclusión de restore/updates/imports y referencias compartidas. Gate de carreras antes de habilitar purga DB.
5. **API preview + comando de purga:** contratos aditivos, confirmación, idempotencia y transacción DB; tests con adapters simulados y failure injection.
6. **Limpieza y Web:** command recuperable PostgreSQL, adapter idempotente, retries/leases, invalidación durable y verificación; ensayos reales sólo con bucket de pruebas y Web de pruebas.
7. **Admin + Plataforma SU:** capacidades fail-closed, configuración auditada, modal, bloqueos y estado operativo persistente; UAT funcional/responsive/accesible.
8. **Ensayo de recuperación y aceptación:** probar caídas en cada frontera, backups/restauración aislada, cargas representativas, drift y rollback de despliegue sin revertir datos purgados.
9. **Rollout futuro separado:** despliegue con capability OFF, observabilidad, evidencia de recovery y activación SU tenant por tenant sólo bajo aprobación. No se inicia en esta auditoría.

## 14. Tests y criterios de aceptación

**Ambiente obligatorio:** toda prueba mutante/destructiva futura exclusivamente en una **branch Neon Development aislada** y **bucket R2 de pruebas independiente**, con identidad allowlisted de project/branch/endpoint/base y cuenta/bucket. Prohibidas producción y RealData. No basta cambiar `NODE_ENV` ni copiar DB: deben aislarse storage, Web/revalidation y credenciales. Fallar antes de escribir si falta cualquier identidad; no heredar `.env` productivo. No se crearon estos recursos en esta etapa.

| Prueba | Resultado exigido |
| --- | --- |
| Property activa | 409, cero writes de árbol/objetos; requiere archivado previo |
| Archivada sin bloqueos | Una operación, árbol exclusivo eliminado y tareas durables; conservación de catálogos/usuarios/configuración |
| Tenant ajeno / header falsificado | 404/403 según frontera, cero fuga de preview, conteos, estado o keys |
| Sin sesión / sin permiso | 401/403; UI no muestra acción; API directa igualmente rechaza |
| `property.delete` sin permiso nuevo | No permite purga, aunque pueda archivar |
| SUPER_ADMIN | Sin tenant: rechazo; OFF: rechazo; ACTIVE/contratos: bloqueo; autorizado: actor SU identificado |
| Feature OFF / fila settings ausente / tenant suspendido | Fail-closed también para SU |
| TENANT_ADMIN intenta habilitar feature | 403; PATCH organización no acepta campo; configuración ON/OFF auditada |
| Contratos ACTIVE/ENDED/CANCELLED/DRAFT | Todos bloquean; snapshots/partes/obligaciones/eventos/cumplimientos/comunicaciones idénticos antes/después |
| Contrato sin Property | No se enlaza por coincidencia de dirección; datos Rental no mutan |
| Desvinculación contractual | No permite eludir conservación; historia de asociación y reglas aprobadas verificadas |
| Listings en cinco estados, precios múltiples/cero | Sólo se borran con raíz elegible; CLOSED/RESERVED no se confunden con archivado; sin promociones ni cierres extra |
| FK tenant inconsistente | Constraint/preflight rechaza; no borra datos del otro tenant por cascade |
| Imágenes A/B/C/D/E | A verificada se borra; B/C/D se conservan físicamente; E bloquea; nunca derivar ownership por URL |
| Key arbitraria, otro bucket/tenant, mismo objeto con URL distinta | Rechazo/conservación; no borrado de objetos ajenos ni fallback a bucket actual |
| Metadata borrada + R2 falla | Manifiesto sobrevive; estado pendiente, retry converge sin recrear Property |
| DELETE R2 exitoso pero ACK perdido / objeto ya ausente | Retry idempotente contra backend correcto; una conclusión por key |
| Upload firmado antes de archivar/purgar | No recrea objeto tras cierre; intents/tareas/reconciliación cubren subida tardía y en vuelo |
| Dos requests, misma/diferente idempotency key | Una operación activa; misma key/payload retorna existente; payload distinto 409 |
| Restauración vs purga / actualización de hijo | Un resultado serializado; no se borra una restaurada ni se omiten objetos agregados |
| Nuevo contrato vs DELETE | RESTRICT efectivo con PostgreSQL real; jamás contrato desvinculado por SN |
| Cambio de permisos/capability durante preparación | Abort antes de DB o ejecución serializada anterior al cambio; tareas post-commit se completan |
| Rollback PostgreSQL y commit ambiguo | Sin R2 antes de commit; recuperar resultado por ID, sin doble purga |
| Crash en cada frontera y lease vencido | Reinicio retoma desde DB; token viejo no sobreescribe resultado nuevo |
| R2 429/5xx/auth/config y fallo parcial de batch | Backoff o atención según categoría; resultado por objeto, sin éxito global ficticio |
| Web offline, secret ausente, 401/500 | Estado Web pendiente/fallido verificable; retry durable, sin filtrar secret |
| Web cache caliente, filtros, relacionada, sitemap y tres operaciones | Detalle retirado, listados/SEO limpios y sin contaminación entre tenants; no aceptar sólo respuesta API nueva |
| CDN/Next Image | Verificar retirada o plazo aprobado de copias bajo control; no asumir DeleteObject suficiente |
| MigrationSourceRef/tombstone | No reimporta fuente purgada; no toca Development; JSON mínimo; refs desconocidas bloquean |
| Slug purgado y create/import concurrente | URL no se reutiliza; unique/reserva común efectiva |
| Auditoría | Tenant/actor/fecha/operationId/resultado presentes, SU identificable; sin PII innecesaria ni secrets; eventos conservados |
| UX | Sólo autorizados, confirmación escrita, loading/error/bloqueos, cierre pendiente visible, toast, paginación y foco correctos a 390/768/desktop |
| Recuperación | Restore sólo aislado; DB+objetos coherentes; cola congelada/reconciliada; no resurrección pública ni borrado accidental por tasks antiguas |
| Rendimiento | Sentencias sin N+1, límites de memoria/concurrencia, sin red en transacción, locks/latencias medidos con tenant grande sintético |

Aceptación global: tests unitarios de reglas, integración PostgreSQL real para FKs/transacciones/carreras, adapter R2 en bucket independiente, integración Web con caché caliente y UAT Admin. La implementación deberá pasar tests focalizados y regresiones Property/Rental/Auth, typecheck/lint/build de apps/paquetes afectados y `git diff --check`. No ejecutar suites que escriben DB en RealData.

## 15. Evidencia reproducible y cierre

### Fuentes de código principales

- `apps/api/prisma/schema.prisma`: Property 261–495; MigrationSourceRef 755–786; Rental 1011–1544.
- Migraciones `202606150001_property_foundation`, `202607010006_property_geo_fks`, `202608070001_migration_source_ref`, Rental A/B/B.1/Fases 1–3/C1/C3B/C4B.
- `apps/api/src/modules/property/{controllers/property.controller.ts,services/property.service.ts,services/property-access.service.ts,repositories/property.repository.ts}`.
- `apps/api/src/modules/property-image/{services/property-image.service.ts,controllers/property-image.controller.ts,dto/create-property-image.dto.ts}`.
- `apps/api/src/modules/storage/{storage.interface.ts,storage.module.ts,storage.config.ts,storage.constants.ts,services/s3-compatible-storage.service.ts,utils/storage-key.util.ts}`.
- `apps/api/src/modules/rental-contract/{services/rental-contract.service.ts,repositories/rental-contract.repository.ts}`.
- `apps/api/src/modules/migration-houzez/{writer/houzez-property-writer.ts,traceability/idempotency.ts,preflight/property-tree-baseline.ts}` y módulo `migration-developments`.
- `packages/rbac/src/{roles.ts,property-access.ts}`, `apps/api/src/common/guards/permissions.guard.ts`, `apps/api/src/modules/auth/guards/tenant.guard.ts`, módulos `platform-tenant` y `organization`.
- `apps/api/src/modules/public-property/repositories/public-property.repository.ts`, `apps/api/src/modules/admin-dashboard/operational-dashboard.builder.ts`.
- `apps/web/lib/api/{client.ts,public-property.ts}`, `apps/web/app/{api/revalidate/route.ts,sitemap.ts}`, `apps/admin/lib/web/revalidate-public.ts`.
- `apps/admin/components/property/{property-row-actions.tsx,property-list-view.tsx}`, `packages/ui/src/modal.tsx`.
- `apps/api/prisma/seed-demo-properties-data.ts`, `docs/02-architecture/local-realdata.md`, `docs/07-admin/fase5-admin-base.md`, `docs/07-admin/fase6-plataforma-super-admin.md`.

### Consultas de referencia para repetir en destino autorizado

Son ejemplos **de lectura**, posteriores a validar identidad con el guard; no un script de ejecución/destrucción. Usar parámetros, timeouts y cerrar la transacción con ROLLBACK. No imprimir datos personales ni credenciales.

```sql
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;

SELECT current_setting('neon.project_id', true),
       current_setting('neon.branch_id', true),
       current_setting('neon.endpoint_id', true),
       current_database(), current_setting('transaction_read_only');

SELECT conrelid::regclass AS child, confrelid::regclass AS parent,
       conname, pg_get_constraintdef(oid), convalidated
FROM pg_constraint
WHERE contype = 'f' AND connamespace = 'public'::regnamespace;

SELECT c.relname, t.tgname, pg_get_triggerdef(t.oid)
FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
WHERE NOT t.tgisinternal AND c.relnamespace = 'public'::regnamespace;

-- Agregados por propiedad; ejecutar con $1 = tenantId y $2 = propertyId.
SELECT
  (SELECT count(*) FROM "PropertyListing"
   WHERE "tenantId" = $1 AND "propertyId" = $2) AS listings,
  (SELECT count(*) FROM "PropertyImage"
   WHERE "tenantId" = $1 AND "propertyId" = $2) AS images,
  (SELECT count(*) FROM "RentalContract"
   WHERE "tenantId" = $1 AND "propertyId" = $2) AS contracts;

ROLLBACK;
```

Para integridad no limitar la comprobación al filtro tenant del hijo: contrastar también que todos los hijos del ID raíz tengan el mismo tenant. Para referencias polimórficas inspeccionar tipo/ID/metadata explícitamente; una FK traversal no las descubre. No interpretar este ejemplo compacto como el inventario completo.

### Cierre de esta etapa

- Informe documental como único archivo nuevo; sin código funcional, schema ni migraciones modificados.
- Preflight Git y consultas read-only completados; catálogo y conteos de RealData diferenciados de producción.
- Sin DB writes, borrados de registros/imágenes, requests a R2, cambios Railway/Vercel/Neon, branch nueva, commit, push ni deployment.
- No se ejecutaron pruebas destructivas, tests de integración mutantes, build ni UAT: no existe implementación que validar. La comprobación aplicable al entregable es documental y de diff.
- **STOP. El siguiente gate no está iniciado.**
