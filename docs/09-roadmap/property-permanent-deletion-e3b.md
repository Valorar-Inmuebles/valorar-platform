# E3B — Protecciones y ejecución recuperable de Property

Fecha: 2026-10-15. Trabajo local sin commit, push ni despliegue.

Continuación autorizada E4 (UI y lectura, sin purgas):
`property-permanent-deletion-e4.md`. Conserva cierres históricos de este documento,
las 41 migraciones y la barrera E3_NOT_READY.

## Estado por subetapa

| Etapa                      | Estado                            | Evidencia                                                                     |
| -------------------------- | --------------------------------- | ----------------------------------------------------------------------------- |
| E3B.1 Historia contractual | Revisada en Development           | Migraciones 003/004, evidencia explícita, triggers y regresiones E1/E2        |
| E3B.2 Ownership R2         | Validada en Development           | Ledger, canal controlado, guards, V2; sin borrado físico                      |
| E3B.3 Tombstones           | Validada en Development           | Migración 007, reservas/claims y guards; retiro E2 aún detrás de barrera      |
| E3B.4 Web                  | Validada local/Development        | Migración 008, outbox, 410 real en Next 16 y verificación; destinos simulados |
| E3B.5 Integración          | Validada con fixtures autorizados | Recuperación y DELETE sintético; `E3_NOT_READY` fijo, R2/Web simulados        |

## E3B.1

**Revisión técnica posterior por OpenCode:** el usuario transfirió autorización
exclusiva a esta sesión y dejó Codex en pausa. Se preservó el estado recibido en
`C:/Users/leomo/AppData/Local/Temp/opencode/valorar-e3b1-review-1792102970077`
(43 archivos y manifest de hashes; sin credenciales). Los resultados de la primera
implementación se conservan a continuación como evidencia histórica; el cierre
vigente es la sección «Corrección de los tres hallazgos».

Destino verificado mediante host y parámetros reales Neon: proyecto
`square-lab-71259415`, branch `br-hidden-mud-ach3itrr`, endpoint
`ep-super-glade-ac3ywgv7`, base `neondb`. Las 33 migraciones anteriores estaban
aplicadas; Prisma aplicó exclusivamente
`202610150003_property_contract_history`. Postflight: 34 aplicadas.
Checksum SQL local y `_prisma_migrations` coinciden:
`1a26468c7132be2d035a01b9098d24a7b9d53896b26b1160d1b25d8a0f8fb6dd`.

La nueva tabla `PropertyRentalContractAssociation` registra el Property tenant,
ID Property, ID contrato y tenant del contrato. Su FK compuesta restringe borrar
el Property mientras haya historia. El trigger conserva asociaciones después de
desvincular un contrato; bloquea escrituras/cambios concurrentes sobre Property
marcada y rechaza nuevos vínculos cross-tenant. Las asociaciones actuales se
registraron sin modificar contratos, incluso las anomalías de fixtures anteriores.
La marca `contractHistoryTrackedSince` sólo se asigna a filas Property nuevas.
La revisión detectó que no prueba identidad realmente nueva: ahora se interpreta
como observación y no como certificado. NULL legacy significa historia no
verificable. E2 comprueba evidencia e historia en preparación y ejecución.

El código funcional E1/E2 y la barrera `E3_NOT_READY` se conservan. No hay
endpoint de eliminación, worker ni efectos sobre R2/Web.

## Validación y límites

- Prisma validate y generate: OK.
- Typecheck API: OK tras actualizar un fixture tipado por la columna nueva.
- Build API, ESLint focalizado y Prettier focalizado: OK.
- PostgreSQL Development: 23/23 pruebas del motor E2/E3B.1 pasaron, incluidos
  historial tras desvincular, inmutabilidad, tenant ajeno y carrera con preparación.
  Un caso adicional de legacy sin cobertura pasó focalizado (1/1).
- Consulta de lectura postflight: 34 migraciones; asociaciones históricas presentes,
  incluidas anomalías legacy; Properties antiguas sin cobertura siguen en NULL.
- `git diff --check`: sin errores de whitespace en archivos trackeados.
- R2 y Web no se probaron. No se borró ninguna Property ni objeto.

## Corrección de los tres hallazgos

### 1. Observación automática confundida con cobertura

Causa: la migración 003 estampaba todo INSERT, incluyendo imports/recreaciones,
y el motor aceptaba ese timestamp como evidencia suficiente.

Decisión adicional explícita del usuario: **bloqueo conservador**, sin emitir
certificaciones productivas todavía; casos positivos sólo con evidencia sintética
controlada. Se conserva el timestamp y los datos existentes; una fila recién
insertada, aunque no tenga contratos, ya no pasa el control histórico por sí sola.

La 004 agrega `PropertyContractHistoryEvidence` tenant-scoped e inmutable, con
origen VERIFIED_NEW_IDENTITY/IMPORTED/HISTORICAL_RECREATION/UNKNOWN, referencia,
digest y comienzo de cobertura. Fila ausente es UNKNOWN. Sólo origen verificado
con evidencia explícita desde el comienzo de observación puede avanzar; asociaciones
históricas conocidas siempre bloquean. Importada/recreada/desconocida se deniegan.

Triggers validan tenant/Property, coherencia de cobertura, inmutabilidad y conflictos
con referencias importadas. Emisión de evidencia y alta/reasignación de un ref raíz
MSR toman el mismo lock padre, evitando una carrera entre ambos. Ese control se
limita a consistencia del origen contractual; no implementa tombstones ni E3B.3.
No hay nuevo DTO, endpoint, setting, grant, flag ni emisor de certificados. Un futuro
emisor requiere definir fuentes verificables: el digest sólo valida integridad,
no convierte una declaración arbitraria en verdad. Las pruebas escriben evidencia
sólo para sus nuevas identidades sintéticas.

### 2. Fixture E1 incompatible con la integridad estructural

Causa: el setup insertaba intencionalmente un vínculo cross-tenant que 003 ya
prohíbe. Se eliminó esa inserción del setup, no el escenario de seguridad.
Ahora se prueba rechazo de INSERT cross-tenant y de reasignación del tenant de un
contrato propio; se verifica que el contrato conserva su tenant, no queda vínculo
ajeno y HTTP sigue ocultando la propiedad al actor del otro tenant. Los cuatro
estados contractuales vinculados siguen bloqueándose sin divulgar sus datos.
Los fixtures legacy anómalos preexistentes permanecen intactos.

### 3. Nombre de FK SQL/Prisma

La consulta real confirmó `PropertyRentalContractAssociation_property_fkey`, FK
`(tenantId, propertyId) → Property(tenantId, id)` con RESTRICT en UPDATE/DELETE.
Prisma no declaraba el nombre físico. Se agregó `map` en la relación: **sin cambio
de constraint en PostgreSQL ni edición de la 003**. La 004 responde únicamente
al nuevo modelo de evidencia, no al nombre de FK.

### Migración y preservación

- Preflight: 34/34 migraciones, identidad Development y checksum 003 verificados.
- Nueva `202610150004_property_contract_history_evidence`, aplicada sólo mediante
  wrapper Development. Sin backfill ni modificación de filas preexistentes.
- Proyecto `square-lab-71259415`, branch `br-hidden-mud-ach3itrr`, endpoint
  `ep-super-glade-ac3ywgv7`, base `neondb`.
- SHA-256 003 preservado:
  `1a26468c7132be2d035a01b9098d24a7b9d53896b26b1160d1b25d8a0f8fb6dd`.
- Postflight: **35/35 migraciones aplicadas**. Checksum 004 contrastado con DB:
  `52e497164688b97a59836f373bb8cbd3ea6b61203968b18dcf9e7dff32d802a1`.
- 001/002/003 conservan checksums originales. Comparación byte a byte de 003 y
  barrera con backup: idénticas.

### Gates de la revisión

| Gate                                             | Resultado           |
| ------------------------------------------------ | ------------------- |
| HTTP/PostgreSQL E1                               | 22/22               |
| PostgreSQL E2/E3B.1                              | 32/32               |
| API focal E1/E2/E3B.1 + DTO                      | 37/37, cinco suites |
| Prisma format / validate / generate              | OK, 7.8.0           |
| Typecheck API                                    | OK                  |
| Build API y paquetes dependientes                | OK                  |
| ESLint focal, cero warnings                      | OK                  |
| Prettier código/documentos funcionales afectados | OK                  |
| Whitespace tracked/untracked                     | OK                  |

Casos nuevos: INSERT ordinario no certifica; origen importado/recreado/desconocido
denegado; timestamp inmutable; evidencia incompleta/tenant ajeno/período incorrecto
rechazados; evidencia inmutable; importación y prueba de origen serializadas;
historia prevalece sobre falta de cobertura; FK bloquea raíz tras desvinculación.
Las suites también ejercitan el motor E2 con evidencia positiva sólo sintética,
sin omitir revalidación ni deshabilitar triggers/barrera para conseguir resultados.

### Postflight de datos

Comparación por ID y digest de filas completas antes/después: **171 Properties,
149 PropertyImages, 46 RentalContracts, dos RentalObligations, cero
RentalFulfillments y 45 asociaciones históricas preexistentes idénticos**.

Nuevos datasets conservados:

- `e1-a7b3d7b0-487a-4bb0-a99f-367a9d76c675`: siete propiedades y cuatro contratos;
  INSERT/reasignación cross-tenant fallan sin persistir anomalía.
- `e2-ba541d39-bb7a-40c9-b48d-515815edf565`: 35 propiedades, siete contratos,
  32 evidencias (29 de identidad sintética nueva y una por cada clase denegada),
  13 operaciones abortadas al cierre. Modificaciones de desvinculación sólo sobre
  contratos nuevos de este dataset. No se alteraron contratos preexistentes.

Cuatro tenants nuevos suspendidos, usuarios de ambos datasets inactivos. Postflight
global: cero capacidades ON, cero marcas pendientes, cero operaciones DB_DELETED
y cero cleanup iniciado. Los DELETE de prueba de FK fallaron y terminaron en
ROLLBACK; ninguna Property o imagen fue borrada. Cero requests R2.

### Límites y siguiente gate

No se habilitó certificación productiva: altas normales, seed e importación sin
evidencia permanecen bloqueadas. La integridad de la fuente probatoria será un
contrato posterior; ningún test sintético certifica propiedades reales. La barrera
`E3_NOT_READY` permanece idéntica al backup. No se borran propiedades/imágenes ni
se invocan providers. E3B.2 no iniciado; sin commit, push ni deployment.

**GO para aceptar E3B.1 con bloqueo conservador aprobado.** El emisor de evidencia
productiva requiere un contrato posterior; no se afirma elegibilidad de propiedades
reales. **NO-GO para purgas/E4.** E3B.2 no iniciado. STOP.

E3B.2 requiere inventario y evidencia de ownership por objeto, coordinación de
writers e intents, manifiesto V2 y pruebas con adaptadores simulados si no existe
bucket Development independiente. No habilitar borrado físico hasta completar
E3B.2–E3B.5 y verificar las capas públicas. Veredicto actual para E4: **NO-GO**.

## E3B.2 — ownership seguro y manifiesto de recursos V2

### Preflight y decisión de alcance

- OpenCode continúa como único escritor autorizado; Codex en pausa según la
  transferencia explícita del usuario. Se observaron procesos abiertos, sin
  atribuirles actividad escritora por su mera existencia. No se detuvo ningún proceso.
- Rama `feature/property-permanent-deletion`, HEAD inicial
  `4a303472fb265276672cc4f9232f6658c53f270c`, worktree `valorar-property-deletion-e1`.
- Backup anterior a esta implementación:
  `C:/Users/leomo/AppData/Local/Temp/opencode/valorar-before-e3b2-1792104376858`,
  45 archivos con hashes y snapshot por ID/digest de tablas afectadas, sin secretos.
- Development: mismo project/branch/endpoint/base de E3B.1, identidad live
  comprobada en READ ONLY. Inicio 35/35 migraciones.
- El usuario aprobó **canal backend controlado**: intención durable, key nueva,
  recibo de finalización; Admin se integra aparte. El canal firmado existente
  conserva funcionamiento pero no se considera asentado por metadata/HEAD/TTL.

### Arquitectura y evidencia

Contrato canónico: `docs/04-modules/property-image-ownership.md`.

`PropertyStorageCoverage` nace sólo en el INSERT de Property, sin backfill de
raíces previas. `StorageUploadIntent` conserva tenant/Property, UUID de operación,
key, backend fingerprint, namespace/bucket, origen, exclusividad, digest real de
bytes, recibo, generación y fechas. Identidad y recibo asentado inmutables.
La cobertura usa causalidad transaccional: no compara relojes de API y PostgreSQL.

`POST /property-images/upload-controlled/:propertyId` recibe multipart y header
`idempotency-key`. Tenant viene del contexto autenticado; el backend genera key,
operación, origen y evidencia. Límite 10 MiB, MIME allowlist y límite de galería.
El claim CAS impide repetir PUT concurrentemente; la red queda fuera de transacción.
S3-compatible emite un PUT `If-None-Match: *`, Content-MD5 y `maxAttempts: 1`.
Sólo un recibo coherente del adapter permite SETTLED + metadata en una transacción.
Timeout/crash/recibo incompleto deja bloqueo durable, sin compensación destructiva.
El digest del contenido no se deduce del ETag. No se contactó R2 para probarlo.

`PropertyImageProvenance` liga fuentes confiables externas/demo a fingerprint exacto
de metadata. El seed calcula digest de bytes del asset versionado antes de la
transacción y emite evidencia sólo al crear nuevas imágenes. No se ejecutó el seed.
La API de metadata no admite evidencia/clasificación/exclusividad desde el cliente.
No hay emisor productivo de revisión legacy ni endpoint de certificación B/C;
los positivos B/C se validaron con adquisiciones/fuentes sintéticas explícitas.

### Coordinación de writers

| Camino                                  | Protección                                                                                                           |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Upload controlado                       | Intención previa, root lock, claim único, PUT create-only, settlement atómico                                        |
| PUT firmado Property                    | Intención antes de firmar; nunca se certifica automáticamente                                                        |
| POST/PATCH/DELETE/reorder PropertyImage | Guards E2 + identidad/tenant/exclusividad; SQL cubre también bulk/admin                                              |
| Remove individual                       | Desvincula metadata; no llama DeleteObject. Ledger y huérfanos sobreviven                                            |
| Houzez/import/upgrade/cleanup           | Metadata bajo guards; adapter no puede escribir/borrar namespace controlado; importaciones sin recibo siguen UNKNOWN |
| Seed demo                               | Evidencia de assets versionados para filas nuevas y transacción completa bajo guards                                 |
| Development/genérico/avatar/logo        | No pueden adoptar/escribir keys controladas. Uploads no asociados confiablemente a Property no se convierten en A    |

Namespace `owned-v1/` reservado; keys nunca se firman para el navegador. Las
referencias a esos objetos desde otra raíz/tenant se rechazan; también aliases
percent-encoded en consumidores administrados. Los objetos exclusivos tienen
image.id = intent.id: la PK impide duplicados incluso con snapshot REPEATABLE READ.
Compartición explícita previa conserva el objeto; no hay degradación mutable
de exclusivo a compartido ni transferencia de propietario.

### Manifiesto V2

Reutiliza Operation/Resource E2: schemaVersion 2, policyVersion ownership-v1,
tenant/Property, árbol, recursos deduplicados, clasificación, acción, estado,
evidencia e identificador determinístico. Incluye objetos adquiridos huérfanos de
la raíz. Orden estable independiente del locale y hash reproducible. No almacena
URLs externas ni URLs firmadas en el manifiesto.

A → DELETE_AFTER_DB_COMMIT; B/C/D → RETAIN; E/falta de cobertura/upload pendiente →
OWNERSHIP_UNVERIFIED antes de persistir preparación. Revalidación en execute/retry.
Resources V1 existentes se preservan sin promoción. Recursos nuevos NOT_STARTED;
el permiso de acción describe un paso futuro, no habilita su ejecución.

### Migraciones y validaciones

- 005 `202610150005_property_image_ownership`: tablas/índices, extensión Resource
  y guards; sin backfill ni reescritura de imágenes/propiedades.
- 006 `202610150006_property_image_exclusive_identity`: guard adicional basado en
  PK para snapshots REPEATABLE READ. Creada tras revisión; 005 aplicada no se editó.
- Aplicadas sólo mediante wrapper Development. Estado final **37/37**.
- Checksum 005 local/DB exacto:
  `ea5cfc28d7777b7a160e4d03a5f1337b3b075d9e5a0145c25efed3821966e8ad`.
- Checksum 006 local/DB exacto:
  `fb0feb27e3b08cf08d9215f4a0ca53575315b4b8adece6c74bbc45d32e6e3c66`.
- Checksums 001–004, auditoría original, barrera E3_NOT_READY y Service E2 idénticos
  al backup. Las migraciones antiguas del baseline que usan CRLF en Windows
  coinciden con DB al normalizar sólo EOL; no se editaron.
- Primera corrida PostgreSQL: 32 regresiones E2/E3B.1 pasaron; tres nuevos positivos
  detectaron comparación incorrecta de relojes. Se corrigió usando el orden causal
  de triggers/transacciones, sin debilitar evidencia. Segunda corrida 41/41.
- El test nuevo de remove necesitó mock del cliente Prisma generado, como el patrón
  existente del repositorio; no cambia comportamiento productivo.
- Suite API ampliada detectó el timeout Houzez de 5 s ya observado en E2. La corrida
  final completa usó `--runInBand --testTimeout=15000` y pasó; no se cambió el test,
  lógica Houzez ni configuración persistente de Jest para resolver ese timeout.

### Gates finales

| Gate                                           | Resultado                                           |
| ---------------------------------------------- | --------------------------------------------------- |
| Suite API completa                             | 118 suites, **978 aprobados / 1 skip preexistente** |
| HTTP/PostgreSQL E1 + upload controlado         | **23/23**                                           |
| PostgreSQL E2/E3B.1/E3B.2                      | **42/42**                                           |
| Prisma format / validate / generate            | OK, 7.8.0                                           |
| Prisma Development status                      | **37/37**                                           |
| Typecheck/build API y paquetes dependientes    | OK                                                  |
| ESLint focal, incluido seed                    | OK, cero warnings                                   |
| Prettier código, contratos e informe afectados | OK                                                  |
| git diff --check + whitespace untracked        | OK                                                  |

Casos cubiertos: upload propio, recibos inconsistentes, sharing declarado,
externa/demo acreditadas, URL manual/legacy desconocidas, duplicados, objetos
adquiridos sin metadata, manifest determinístico, idempotencia, upload en vuelo,
timeout ambiguo, tenants ajenos, cambio de ownership, alias codificado, writers
legacy excluidos del namespace, REPEATABLE READ y ausencia de DeleteObject real.
HTTP verifica autenticación, aislamiento tenant y replay sin segundo PUT.

### Postflight y datos exactos

Comparación por ID/digest: **213 Properties, 155 PropertyImages, 57 RentalContracts,
dos RentalObligations, cero RentalFulfillments, 56 asociaciones históricas,
32 evidencias contractuales, 73 operaciones y 29 recursos E2 preexistentes
preservados**. En Resource se compararon todas las columnas originales; columnas
aditivas quedaron en sus defaults, sin reclasificación. DevelopmentImage sigue vacío.

Las tres corridas E1 y tres E2 conservaron sus datasets sintéticos:

| Tabla                                             | Filas nuevas |
| ------------------------------------------------- | -----------: |
| Property                                          |          166 |
| PropertyImage                                     |           60 |
| RentalContract / asociaciones históricas          |      33 / 33 |
| Evidencia contractual sintética                   |          136 |
| Operation / Resource                              |      54 / 27 |
| PropertyStorageCoverage / PropertyImageProvenance |     166 / 30 |
| StorageUploadIntent                               |           21 |

Intents: 12 CONTROLLED_UPLOAD exclusivos SETTLED, tres compartidos SETTLED,
tres UPLOADING ambiguos y tres SIGNED_PUT ISSUED. **Todos** usan namespace simulado;
cero evidencias nuevas sobre imágenes reales y cero raíces legacy recertificadas.
Doce tenants nuevos suspendidos y cero usuarios nuevos activos.

Postflight global: cero DB_DELETED, cero marcas pendientes, cero capacidades ON,
cero cleanup iniciado. No se borraron filas Property/PropertyImage ni objetos R2.
Sólo las desvinculaciones de contratos sintéticos exigidas por E3B.1 modificaron
datos de esos fixtures; contratos preexistentes intactos. Seed no ejecutado.

### Riesgos residuales y límites

No hay bucket independiente acreditado: todos los PUT/receipts fueron simulados.
Antes de una purga deben verificarse capacidades reales de cada provider, acceso
exclusivo al namespace (incluidas credenciales externas) y aliases/consumidores
fuera del repositorio. Un manifiesto no acredita por sí solo esos controles externos.
No se certificó ninguna imagen real ni legacy. PUT firmado/timeout/legacy desconocido
requieren conciliación explícita posterior y permanecen bloqueados; no hay override.
Admin aún usa el canal firmado. El remove retiene objetos y puede generar huérfanos
durables: no se introduce GC. La cobertura histórica contractual E3B.1 sigue siendo
un gate independiente. E3B.3/E3B.4/E3B.5 siguen pendientes.

**GO técnico para continuar con E3B.3, sujeto a autorización nueva.** E3B.2 cerrada
con los límites conservadores descritos; no acredita disponibilidad de purga
productiva. **NO-GO para borrados físicos/E4.** E3_NOT_READY activa e idéntica.
HEAD final igual al inicial. Sin commit, push ni deployment. E3B.3 no iniciado. STOP.

## E3B.3 — cierre vigente: tombstones y prevención de reimportaciones

### Preflight y preservación

Autorización explícita posterior para E3B.3; se mantuvo la transferencia de
escritura exclusiva a OpenCode y Codex en pausa. Worktree:
`C:/Users/leomo/AppData/Local/Temp/opencode/valorar-property-deletion-e1`.
Rama `feature/property-permanent-deletion`; HEAD inicial/final
`4a303472fb265276672cc4f9232f6658c53f270c`. Sin stage, commit, push ni deployment.

Se verificaron las **37 migraciones** iniciales y el destino Development por host
y parámetros reales: proyecto `square-lab-71259415`, branch
`br-hidden-mud-ach3itrr`, endpoint `ep-super-glade-ac3ywgv7`, base `neondb`.
Backup previo de 65 archivos modificados/untracked y baseline de hashes por fila:
`C:/Users/leomo/AppData/Local/Temp/opencode/valorar-before-e3b3-1792106662703`.
Los archivos preexistentes sólo se extendieron donde requería esta etapa;
migraciones 001–006, auditoría original, service E2 y código de ownership se
preservaron. SHA-256 de la barrera fija, idéntico al cierre anterior:
`b987c94f0605fb56e0e02bc0f0377d6bc9c013fe90e31ea89a7f0884f3abcbd3`.

### Decisión de origen y modelo

El usuario aprobó **conservar identidad opaca exacta**. La tupla vigente
tenant/sourceSystem/sourceId/entityType=property sigue siendo la identidad;
no se inventan instancias desde URLs, metadata ni migrationBatchId. Houzez mantiene
su sourceSystem fijo. Registro de instancias/aliases verificados queda pendiente.

Contrato canónico: `docs/04-modules/property-identity-retirement.md`.
`PropertyIdentityReservation` incorpora ID global, slug/aliases por tenant y
origen por tenant/namespace. Estados CLAIMED/ACTIVE/RETIRED, digest v1, vínculos
tenant/Operation RESTRICT, sin FK destructiva a Property. Reservas retiradas y
tombstone raíz E2 no se pueden borrar ni reasignar. No se almacenan fichas,
contactos, direcciones ni URLs en las reservas.

La migración hizo backfill exacto de **762 reservas ACTIVE**: 379 IDs, 379 slugs
y cuatro refs raíz MSR existentes. No emitió tombstones ni acreditó historia u
ownership de ninguna propiedad. `historicalInternalCode` se agrega a Operation;
no existe reserva permanente de internalCode. Su reutilización sólo se bloquea
entre DB_DELETED y COMPLETED, conservándose el valor histórico.

### Writers e integración E2

- Property POST/PATCH: guards DB y conflictos 409 sanitizados. Slug automático
  consulta reservas y resuelve colisiones concurrentes con sufijos.
- Seed demo: upsert conserva ID existente incluso en BEFORE INSERT; un slug
  retirado no se recrea. Seed no ejecutado.
- Bulk/createMany/SQL: mismos guards, uniques y rollback atómico del statement.
- Houzez: MSR e identidad exacta impiden reimportar bajo otro batch/internalCode.
  Claim durable de ID/slug/origen antes de PUT y token limitado a la transacción
  final. Un claim incierto/expirado no se reapropia automáticamente. El preflight
  no confunde una referencia retirada válida con un huérfano del árbol vivo.
- Archivado/restauración/preparación/aborto no generan RETIRED.
- `commitDeletion` prepara `property_identity_retire` **después** del gate fijo y
  **antes** del DELETE existente. Registra internalCode, retira las identidades
  y vincula MSR dentro de la misma transacción. Constraint diferida impide commit
  de retiro mientras siga existiendo la raíz. No se añadió ruta, worker ni CLI
  de ejecución.

### Migración y gates

Aplicada exclusivamente en Development:
`202610150007_property_identity_reservations`.
Estado final **38/38**, checksum local/DB exacto:
`7e7444eb74a7993e7c3d8496a5e8060e73d0f5e679d4422b0ba915306fda9483`.
Checksums 001–006 también coinciden byte a byte con DB y el backup.

| Gate                                 | Resultado                                           |
| ------------------------------------ | --------------------------------------------------- |
| Suite API completa                   | 118 suites, **980 aprobados**, un skip preexistente |
| HTTP/PostgreSQL E1 + upload simulado | **23/23**                                           |
| PostgreSQL motor E2/E3B.1/E3B.2      | **42/42**                                           |
| PostgreSQL identidad E3B.3           | **21/21**                                           |
| Prisma format/validate/generate      | OK                                                  |
| Typecheck y build API                | OK                                                  |
| ESLint y Prettier focalizados        | OK                                                  |
| `git diff --check`                   | OK                                                  |

Pruebas incluyen ID global, slug, Houzez, fuente externa, aislamiento, altas
legítimas, upsert seed, batch atómico, cambios de identidad, claims, idempotencia,
internalCode, concurrencia READ COMMITTED/REPEATABLE READ, generación concurrente
de slugs, rollback del retiro y gate real cerrado. Tombstones y transiciones
post-DB se ensayaron en transacciones revertidas; no se ejecutó un DELETE exitoso
de Property. Storage se simuló exclusivamente; el rechazo de claim no llama PUT
ni compensación. No se contactó R2 ni se modificó Web pública.

Desviaciones de validación: la primera ejecución completa del motor superó el
timeout externo de 120 s bajo gates paralelos. Se verificó ausencia de sesiones
SQL activas y capacidades ON; la repetición con 300 s terminó 42/42 en 113 s.
Los fixtures de ambas corridas se conservaron. Cinco avisos ESLint por resultados
pg sin tipo en el test nuevo se corrigieron; lint final limpio.

### Datos y postflight

`e3b3-postflight.json` en el backup contiene identidad, checksums, conteos y
comparación contra el baseline. **Todas las filas preexistentes de las 13 tablas
auditadas se preservaron sin cambios**, incluidos 379 Properties, 215 imágenes,
90 contratos, dos obligaciones, 89 asociaciones históricas, 168 evidencias,
127 operaciones, 56 recursos y cuatro MSR. Para Operation/MSR se compararon todas
las columnas anteriores y se verificaron las nuevas en NULL.

Una corrida E1, dos E2 y dos E3B.3 dejaron sólo fixtures nuevos:

| Tabla                                             | Filas nuevas |
| ------------------------------------------------- | -----------: |
| Property / PropertyImage                          |     112 / 41 |
| RentalContract / asociaciones históricas          |      18 / 18 |
| Evidencia contractual sintética                   |           92 |
| Operation / Resource                              |      38 / 20 |
| MigrationSourceRef                                |            2 |
| PropertyStorageCoverage / PropertyImageProvenance |     112 / 20 |
| StorageUploadIntent (simulados)                   |           15 |

Reservas finales: 491 PROPERTY_ID ACTIVE, 493 SLUG ACTIVE (dos aliases sintéticos),
seis SOURCE ACTIVE y cuatro SOURCE CLAIMED de carreras sintéticas sin objetos.
Diez tenants de estas corridas suspendidos; usuarios fixture inactivos. Postflight:
**cero RETIRED persistidos, DB_DELETED, marcas pendientes, capacidades ON y cleanup
iniciado**. Cero filas preexistentes eliminadas y cero objetos R2 afectados.

### Riesgos residuales y decisión

1. Identidad opaca no resuelve aliases/instancias externas no registradas. No se
   recertificó legacy ni se infirió identidad por internalCode, título o URL.
   No hay endpoint que permita cambiar el namespace para eludir una reserva.
2. Claims inciertos bloquean ese ID/slug/origen hasta conciliación futura;
   vencimiento no habilita takeover ni retry de PUT. El requisito histórico del
   piloto Houzez sigue vigente y necesitaría otro baseline si el piloto se retirara.
3. La retirada integrada real sigue sin ejercitarse: los tests de la rama posterior
   al gate usan persistencia simulada o transacciones revertidas sin DELETE.
4. Persisten los límites de E3B.1/E3B.2: falta emisor productivo de cobertura
   contractual, conciliación legacy, bucket aislado y validación real de provider.
5. Outbox/Web/410/verificación de retirada pública y ejecución recuperable física
   pertenecen a E3B.4/E3B.5 y continúan pendientes.

**GO técnico para E3B.4, sujeto a nueva autorización. NO-GO para purgas/E4.**
E3_NOT_READY incondicional y preservada. **E3B.4 no iniciado. STOP.**

## E3B.4 — cierre vigente: invalidación durable de Web pública

### Preflight y preservación

Autorización explícita posterior para E3B.4. Se conserva la transferencia exclusiva
de escritura a OpenCode; Codex permanece en pausa. Worktree
`C:/Users/leomo/AppData/Local/Temp/opencode/valorar-property-deletion-e1`, rama
`feature/property-permanent-deletion`, HEAD inicial/final
`4a303472fb265276672cc4f9232f6658c53f270c`. Sin stage, commit, push ni deployment.

Preflight: **38/38 migraciones**, host y parámetros reales Neon confirmados:
proyecto `square-lab-71259415`, branch `br-hidden-mud-ach3itrr`, endpoint
`ep-super-glade-ac3ywgv7`, base `neondb`. Backup previo de 77 archivos y baseline
por fila en 14 tablas:
`C:/Users/leomo/AppData/Local/Temp/opencode/valorar-before-e3b4-1792109569846`.

La auditoría original conserva SHA-256
`3759251967dcdd9508f7b12994a3993680cd35b75ba5125fa00f059e510e5833`;
la barrera fija conserva
`b987c94f0605fb56e0e02bc0f0377d6bc9c013fe90e31ea89a7f0884f3abcbd3`.
Migraciones aplicadas 001–007 intactas, sin editar ni sustituir etapas anteriores.

### Arquitectura y contrato entregados

Fuente canónica: `docs/04-modules/property-web-retirement.md`.

- Outbox `PropertyDeletionWebTask` por Operation/site, tenant-scoped, ID determinístico,
  aliases congelados, payload/digest, estados, intentos, próximo retry, lease/token,
  ACK y evidencia. Se reutiliza Operation E2 como tombstone y coordinador de fases.
- `PropertyWebSite` registra origins/deployment/credentialRef de confianza;
  `PropertyPublication` registra revisión monotónica tenant. No se infieren destinos
  desde branding. Ausencia de sitios acreditados bloquea el futuro commit.
- Encolado transaccional preparado después de retirar identidad y antes del DELETE,
  detrás de `E3_NOT_READY`. Constraint diferida exige outbox al commit. Archivar o
  restaurar no crea tareas.
- Worker opt-in, desactivado por defecto: SKIP LOCKED, lease, heartbeat, CAS,
  recuperación tras reinicio y backoff/jitter hasta una hora. Red fuera de la
  transacción; errores sanitizados. Post-commit técnico independiente del actor.
- API: 410 genérico sólo para slug/alias RETIRED del tenant activo; inexistente,
  ajeno o no publicable conserva 404. Web consulta autoridad por request: fallo
  devuelve 503. Next 16.2 emite 410 antes del streaming mediante `proxy.ts`.
- Inventario force-dynamic y fetch no-store; invalidación tag tenant con expire:0,
  home, listados/búsquedas/filtros, fichas/relacionados/metadata, explorar y sitemap.
  Sin invalidación global de layout ni dependencia nueva.
- ACK autenticado no basta: cada origen debe superar probes canónicos sin
  cache-buster, todos los aliases/listingTypes con 410, listados/filtros/home/sitemap
  sin identidad retirada, revisión/deployment correctos, no-store y marcadores de
  render. Se inspeccionan HTML y enlaces Flight/JSON embebidos, incluso dentro de
  respuestas 410. HIT/STALE, error, redirect o evidencia incompleta conservan RETRY.
- webState=SUCCEEDED exige todos los sitios VERIFIED. Worker nunca marca COMPLETED;
  DB exige evidencia Web y el gate anterior de storage. Recursos de borrado físico
  siguen bloqueando COMPLETED hasta el protocolo de caché de imágenes de E3B.5.

### Migración y gates

Aplicada exclusivamente en Development:
`202610150008_property_web_retirement`. Estado **39/39**, sin backfill ni destinos
reales. Checksum SQL local/DB exacto:
`4aaa59db816102cc60321781f204c9595563d6e94568e394db8c6a2f3de03d7e`.
001–008 coinciden byte a byte con DB. Diez migraciones históricas anteriores a E1
tienen checkout CRLF y checksum de su contenido LF; se verificó equivalencia sin
modificar sus archivos, checksums ni registros aplicados.

| Gate                                             | Resultado                                           |
| ------------------------------------------------ | --------------------------------------------------- |
| Suite API completa                               | **119 suites, 994 aprobados**, un skip preexistente |
| Suite Web completa                               | **4 suites, 18/18**                                 |
| Next 16.2 build production + HTTP loopback       | **OK**, API sintética, sin deployment               |
| HTTP/PostgreSQL E1                               | **23/23**                                           |
| PostgreSQL motor E2/E3B.1/E3B.2                  | **42/42**                                           |
| PostgreSQL identidad E3B.3                       | **21/21**                                           |
| PostgreSQL Web E3B.4                             | **8/8**                                             |
| Prisma validate/generate                         | OK                                                  |
| Typecheck/build API y Web                        | OK                                                  |
| ESLint/Prettier focalizados y `git diff --check` | OK                                                  |

Prueba Next real local: calentamiento de home/listado/ficha/sitemap antes del
retiro sintético, luego 410 de aliases y variantes, RSC/prefetch, 404, listados,
filtros, relacionados y sitemap sin la identidad retirada; auth/replay y caída
devuelven estados esperados. Es prueba HTTP, no UAT de navegación con clicks.
Pruebas API/PostgreSQL: aislamiento, idempotencia, lease concurrente, fencing del
worker anterior, recuperación, Web caída, rechazo de manifiesto alterado, múltiples
destinos, falta de sitios y barrera real intacta. Adaptadores de red simulados.

Desviación aprobada por el usuario: `price.test.ts` esperaba un precio sin decimales,
contrario al formatter intacto y contrato vigente. Se corrigió sólo la expectativa
a `USD 195.000,00` (más formato del test), sin cambio comercial. El primer test Web
reutilizaba un Response consumido; se corrigió el mock. Typecheck/lint detectaron
tipado de headers y envs Turbo, corregidos antes de los gates finales.

### Datos y postflight

`e3b4-postflight.json` y `api-tests.json` en el backup contienen evidencia sin
secretos. **Todas las filas preexistentes de las 14 tablas auditadas están
preservadas sin cambios**: 491 Properties, 256 imágenes, 108 contratos, dos
obligaciones, 107 asociaciones, 260 evidencias contractuales, 165 operaciones,
76 recursos, seis MSR, 36 intents, 50 provenances, 278 coberturas y 994 reservas.
Para Operation se comparan todas las columnas previas a 008.

Las regresiones y dos corridas E3B.4 conservaron estos fixtures nuevos:

| Tabla                                                           | Filas nuevas |
| --------------------------------------------------------------- | -----------: |
| Property / PropertyImage                                        |      61 / 21 |
| RentalContract / asociaciones históricas                        |      11 / 11 |
| Evidencia contractual sintética                                 |           46 |
| Operation / Resource                                            |      30 / 10 |
| MigrationSourceRef                                              |            1 |
| StorageUploadIntent (simulados)                                 |            8 |
| PropertyImageProvenance / PropertyStorageCoverage               |      10 / 61 |
| PropertyIdentityReservation                                     |          159 |
| PropertyPublication / PropertyWebSite / PropertyDeletionWebTask |   3 / 5 / 12 |

**Distinción respecto del cierre E3B.3:** ahora persisten **11 operaciones DB_DELETED
explícitamente sintéticas**, con `manifest.synthetic=true`, `neverHadRoot=true` y
actor `synthetic:e3b4-no-real-property`. Esos IDs **nunca tuvieron una Property**.
Sus 11 reservas ID y 22 aliases RETIRED prueban recuperación y 410; no resultan de
DELETE. Las 12 tareas están VERIFIED usando respuestas simuladas (una operación
tiene dos sitios); las 11 operaciones conservan storage NOT_STARTED y no están
COMPLETED. Cinco tenants E3B.4 quedan suspendidos. De los cinco sitios, cuatro son
fixtures E3B.4 y uno corresponde a E3B.3 para probar internalCode bajo el guard Web; su
transición a COMPLETED sigue dentro de una transacción revertida.

Postflight: **cero DB_DELETED no sintéticos, COMPLETED, capacidades ON, Properties
marcadas, cleanup iniciado y tareas Web pendientes**. No se eliminó ninguna
Property/imagen, no se contactó R2 ni se alteraron sitios desplegados.

### Riesgos residuales y decisión

1. No hay destinos reales acreditados ni onboarding/conciliación de cambios de
   deployment, nuevos dominios o sitios posteriores a un tombstone. El registro
   inmutable bloquea cambios silenciosos; requiere procedimiento futuro.
2. La prueba acredita Next local y destinos simulados, no CDN/Vercel desplegado,
   terceros ni optimizer de imágenes. E3B.5 debe cerrar cachés de imágenes antes
   de habilitar COMPLETED con recursos físicos.
3. Render dinámico/no-store aumenta consultas al origen. Fallo de autoridad bloquea
   inventario con 503; tabs abiertas, Router Cache ya entregada y copias offline
   no pueden revocarse desde esta cola. Filtros arbitrarios se cubren por la política
   uniforme, no por enumerar infinitas URLs.
4. Persisten las limitaciones E3B.1–E3B.3 de cobertura contractual, ownership legacy,
   namespace/provider externo, identidad opaca y claims inciertos. No se certificó
   elegibilidad de propiedades reales ni ejecución física integrada.

**GO técnico para E3B.5 sujeto a nueva autorización. NO-GO para purgas/E4.**
`E3_NOT_READY` incondicional. Sin commit, push ni deployment.
**E3B.5 no iniciado. STOP.**

## E3B.5 — cierre vigente: integración recuperable

### Preflight, autorización y alcance

Se confirmó el mismo worktree `valorar-property-deletion-e1`, rama
`feature/property-permanent-deletion` y HEAD inicial/final
`4a303472fb265276672cc4f9232f6658c53f270c`; se conserva la autorización exclusiva
de OpenCode y Codex en pausa. Preflight **39/39** migraciones en Development;
identidad real: proyecto `square-lab-71259415`, branch `br-hidden-mud-ach3itrr`,
endpoint `ep-super-glade-ac3ywgv7`, base `neondb`.

Backup previo de 113 archivos y baseline por fila de **25 tablas**:
`C:/Users/leomo/AppData/Local/Temp/opencode/valorar-before-e3b5-1792115811580`.
No stage, commit, push ni deployment. Migraciones 001–008 y auditoría preservadas.

Se pidió autorización específica antes de pruebas destructivas. El usuario eligió
**«Autorizar fixtures nuevos»**: DELETE de Property y cascadas exclusivamente sobre
fixtures recién creados/allowlisted por la suite, con Development verificado y
R2/Web simulados. No autoriza borrar ninguna fila preexistente ni objetos reales.
El harness vive en `apps/api/test/property-recovery.postgres-spec.ts`, excluido
de `tsconfig.build.json`; sustituye el gate sólo en memoria Jest, con contexto
asíncrono y validación tenant/Property por operación. Fuera de ese contexto, incluso
en esa suite, se ejecuta la barrera original. No existe flag de habilitación.

### Arquitectura integrada

Contrato canónico: `docs/04-modules/property-deletion-recovery.md`.
Código: `apps/api/src/modules/property-permanent-deletion/recovery/`.

1. **Transacción E2:** conserva locks Tenant/User/Property/Operation y revalidación
   E1, archivado, contratos/historia/cobertura, marca, manifiesto V2, uploads y
   ownership. Agrega comparación del conjunto persistido de Resources con el
   manifiesto recapturado. Retiro de identidad/MSR, revisión/outbox, DELETE y evento
   DB_DELETED siguen en una sola transacción. Ninguna llamada externa dentro de ella.
2. **Recuperación:** claim explícito tenant/operación, lease/token, SKIP LOCKED,
   heartbeat y CAS. Revalida raíz ausente, tombstones, cobertura, ledger/provenance,
   recursos exactos y destinos congelados. Reconstruye el orden de serialización
   V2 para verificar hashes persistidos en JSONB sin reescribirlos. Lecturas de
   evidencia/referencias agrupadas, sin una consulta por imagen.
3. **Storage:** puerto de identidad backend/namespace/key/generación; sólo
   OWNED_EXCLUSIVE puede llamar deleteExact con idempotencyKey estable. Shared,
   external y demo registran RETAIN. Inspección previa, DELETE condicional y
   ausencia acreditada posterior; ACK aislado, generación ajena o UNKNOWN bloquean.
   Timeout/crash tras DELETE se recupera por ausencia, sin reenviarlo si ya consta.
   Llamadas storage/cache acotadas a 10 s; lease perdida impide publicar resultados.
4. **Cachés/Web:** cada objeto propio exige recibo de retirada de cachés ligado al
   digest de todos los origins/deployments congelados. Luego se procesa únicamente
   el outbox de esa operación. La verificación E3B.4 mantiene 410/aliases, ausencia
   en inventarios, revisión/no-store y evidencia por destino.
5. **Finalización:** revalidación final bajo lock; todos los recursos y destinos
   resueltos, evento COMPLETED único y release del lease en la misma transacción.
   Revocación posterior al commit no cancela tareas técnicas; antes del commit sí
   bloquea. Reintentos no repiten recursos terminados y conservan backoff durable.

Estados existentes: PREPARED → DB_DELETED → STORAGE_PENDING → COMPLETED.
**WEB_PENDING** es STORAGE_PENDING + storageState SUCCEEDED + Web pendiente;
no se duplica el enum. FAILED con dbDeletedAt conserva el hecho irreversible y
reintenta tareas; FAILED pre-commit continúa usando retry E2. El coordinador no
tiene binding de proveedor, scheduler ni ruta productiva: sólo adapters de test.

### Migraciones

Aplicadas sólo en Development, **41/41**, sin backfill:

| Migración                                              | Cambio                                                                                                                       | SHA-256 local/DB                                                   |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `202610150009_property_deletion_recovery`              | Lease/error de recuperación, cleanupEvidence, eventos, guards de snapshot/recibos/COMPLETED; extensión aditiva del guard Web | `1d56dc7320239ad0f075517b5e123b1fcb0237964158218751d691cda2413338` |
| `202610150010_property_recovery_resource_insert_guard` | Congela también INSERT del conjunto de recursos después del commit, serializado con Operation                                | `eb342c17f1ebec8738286c63b364ea4d24ff5db4f22a0fbf047ff308689a1b5d` |

009 ya aplicada no se editó: el refuerzo de INSERT se agregó mediante 010.
El guard 008 conserva sus verificaciones de sitios; la prohibición absoluta de
recursos físicos se sustituye por evidencia de ausencia/cachés en 009. Eso sólo
permite los casos simulados controlados: no acredita provider ni habilita E3_NOT_READY.

### Pruebas y correcciones observadas

| Gate                                            | Resultado final                                      |
| ----------------------------------------------- | ---------------------------------------------------- |
| API completa                                    | **120 suites, 1008 aprobados**, un skip preexistente |
| E3B.5 PostgreSQL integrado                      | **9/9**                                              |
| Motor E2/E3B.1/E3B.2 PostgreSQL                 | **42/42**                                            |
| Identidad PostgreSQL                            | **21/21**                                            |
| Web PostgreSQL                                  | **8/8**                                              |
| E1 HTTP/PostgreSQL                              | **23/23**                                            |
| Prisma validate/generate, typecheck/build API   | OK                                                   |
| ESLint/Prettier focalizados, `git diff --check` | OK                                                   |

La suite integrada cubre commit/cascadas, rollback por fallo de auditoría al final
de la transacción, timeout después del borrado simulado, Web/caché caída, reinicio,
dos ejecuciones simultáneas, workers duplicados y fencing de lease vencida,
revocación antes/después, restore/contrato/upload concurrentes, snapshot/recibos
inmutables y rechazo de recreación de identidad. Los tests unitarios también cubren
adapter sin respuesta, generación ajena, evidencia desconocida y clases RETAIN.

La primera corrida alcanzó un fallo antes del DELETE: el adaptador Prisma no
deserializa el tipo PostgreSQL void retornado por `property_identity_retire`.
Se agregó `::text` a la llamada; función y migración 007 intactas. La transacción
revirtió, conservando todas esas raíces. Después pasó la prueba de commit completo.

La regresión Web expuso una carrera de reloj: nextAttemptAt del INSERT podía quedar
unos milisegundos por delante de now() DB y una ejecución inmediata no reclamaba
la tarea. Las tareas nuevas ahora son elegibles inmediatamente (epoch); los tests
de retry fuerzan vencimiento con epoch y las reclamaciones están acotadas a su
tenant/operación. El scheduler se desactiva explícitamente en setup de tests.
Las tareas de las corridas fallidas se conciliaron sólo con transporte simulado,
validando que sus tenants no estuvieran en el baseline y que nunca tuvieran raíz.
Al cierre no quedan tareas pendientes. No se invalidaron sitios reales.

### Datos afectados y conservación

`e3b5-postflight.json`, `e3b5-fixture-report.json` y `api-tests.json` en el backup
registran identidad, hashes, conteos y resultados. **Cero filas preexistentes
ausentes o cambiadas en las 25 tablas auditadas**, incluidos los 552 Properties,
277 imágenes, 119 contratos y 195 operaciones recibidos. Columnas nuevas de 009
se excluyen del digest previo; no se alteraron columnas anteriores.

Cinco ejecuciones del harness (incluidos diagnóstico y repeticiones) crearon
**27 Properties sintéticas autorizadas**: **17 se eliminaron con sus cascadas y
17 operaciones llegaron a COMPLETED**; diez raíces se conservaron con operaciones
abortadas. Se eliminaron **26 filas PropertyImage de esos fixtures**, no archivos:
17 recursos propios recibieron pruebas físicas **SIMULATED**; otros nueve recursos
(tres shared, tres external, tres demo) registraron RETAIN sin llamada de borrado.
Las pruebas también retiraron listings/precios de esos 17 árboles sintéticos.
Las 27 evidencias de origen y ledgers se conservan para auditoría; no se limpiaron.

Delta persistido total de E3B.5 y sus regresiones:

| Tabla                                                 | Filas adicionales al baseline |
| ----------------------------------------------------- | ----------------------------: |
| Tenant / User / TenantSetting                         |                   28 / 23 / 7 |
| Property / PropertyImage                              |                       71 / 37 |
| Listing / Price / FeatureAssignment / AgentAccess     |               16 / 16 / 6 / 6 |
| RentalContract / asociaciones / evidencia contractual |                  11 / 11 / 73 |
| Operation / Resource / Event                          |                 60 / 52 / 198 |
| MigrationSourceRef                                    |                             1 |
| UploadIntent / ImageProvenance / StorageCoverage      |                  40 / 20 / 88 |
| IdentityReservation                                   |                           249 |
| Publication / WebSite / WebTask                       |                   9 / 18 / 33 |

Los deltas de Property/imagen son netos: las únicas bajas son los fixtures nuevos
arriba identificados. Obligaciones y fulfillments no cambiaron. Se preservaron los
fixtures E3B.4 anteriores; los nuevos tombstones sin raíz de su regresión siguen
marcados synthetic/neverHadRoot y no se confunden con los DELETE E3B.5 autorizados.

Postflight: **cero capacidades ON, Properties marcadas, leases de recuperación,
tareas Web pendientes y usuarios/tenants E3B.5 activos**. Los 26 recursos con cleanup
SUCCEEDED pertenecen sólo a los 17 árboles sintéticos; ningún recurso previo cambió.
Cero objetos reales, R2, RealData, producción, Auth o Rental funcional modificados.
SHA de barrera y auditoría original idénticos a E3B.4.

### Riesgos residuales y GO/NO-GO

- Falta implementar/acreditar adaptadores reales: delete condicional por identidad,
  namespace sin reutilización, ausencia verificable y retirada de todas las capas
  CDN/optimizer. Los recibos SIMULATED nunca son acreditación productiva.
- El coordinador está integrado como componente interno probado, sin binding ni
  scheduler productivo. Incorporarlos requiere autorización y contrato operativo;
  no hay flag para activar purgas accidentalmente.
- Siguen pendientes onboarding/conciliación de destinos, cobertura legacy y emisor
  contractual, claims inciertos y consumidores/credenciales externos. Las garantías
  de lease no sustituyen idempotencia remota ni resuelven copias offline.
- El estado COMPLETED de los fixtures demuestra coordinación técnica, no elegibilidad
  de propiedades reales ni verificación de infraestructura desplegada.

**GO del gate técnico E3B.5 con simulaciones y fixtures autorizados. NO-GO para E4
operativa/habilitación de eliminación**, hasta cerrar acreditaciones y rollout
por autorización separada. `E3_NOT_READY` sigue incondicional en código productivo.
Sin UI, endpoint destructivo, commit, push ni deployment. **E4 no iniciado. STOP.**
