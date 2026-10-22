# PROJECT_STATE

## Proyecto

Valorar Platform

Plataforma SaaS inmobiliaria multi-tenant orientada a:

* Sitios web inmobiliarios.
* Gestión de propiedades.
* Gestión de emprendimientos.
* Gestión de agentes.
* Gestión de leads.
* CRM inmobiliario.

---

## Foco actual del producto

**Rental Management V1 — Migraciones A+B + refinamiento B.1** ✅ (baseline consolidado y versionado)

**Rental Management V1.1 — Fases 1–3 + UI Foundation Fase 4 + Fases 5A–5E** ✅ (wizard completo hasta configuración previa de avisos)

**Rental Communications V1 — C1–C4 CLOSED en development** ✅ Persistence Foundation, planner/orquestación, Email/MailerSend y Meta WhatsApp con inbound mínimo implementados; **C1–C4 aprobados en UAT integral sobre `rental-management-dev`**. C4 incluye read models/API, estado de atención inbound, Centro de Comunicaciones Admin, comunicaciones dentro del contrato y configuración tenant-wide de avisos. Métricas/alertas y señales `Notification` permanecen pendientes.

**Siguiente foco:** **C5 — Operación productiva**. C5 no se inicia ni se diseña en este cierre.

Documentación: `docs/04-modules/rental-management-v1.md`, `docs/04-modules/rental-communications-v1.md`, `docs/03-database/rental-domain.md`

**Fase 6 — Plataforma (Super Admin)** ✅

Documentación: `docs/07-admin/fase6-plataforma-super-admin.md`

**Fase 5 — Administración Base** ✅ + QA refinamiento (roles UX, permisos legibles, políticas de propiedad configurables, responsable comercial)

Documentación: `docs/07-admin/fase5-admin-base.md`

---

## Geo Catalog (GEO-001 + GEO-002) ✅

Catálogo geográfico global de Argentina alineado al mercado inmobiliario. Documentación: `docs/08-geo/`.

Migraciones: `202607010001_geo_catalog` … `202607010006_property_geo_fks`

Modelo: Country → Province → Locality → Neighborhood (opcional). Barrios CABA = Localities. Campos `slug` + `search` auto-generados vía `@repo/geo-text`.

API pública: `GET /geo/provinces`, `GET /geo/localities/search`, `GET /geo/provinces/:id/localities`, `GET /geo/localities/:id/neighborhoods`

Integración Property (GEO-002): FKs en Property + Admin select/autocomplete + Web hero/filtros. Compatibilidad legacy durante transición.

---

## Estado Actual

**Eliminación Property — alta ordinaria local:** POST Property registra evidencia
`VERIFIED_NEW_IDENTITY` en la misma transacción que el INSERT y exige cobertura
storage creada por trigger. No acredita raíces legacy/import/seed ni levanta
`E3_NOT_READY`; adaptadores reales, destinos y operación productiva siguen NO-GO.

**E4 R2 local:** PUT controlado nuevo guarda metadata de adquisición y scope;
adaptador R2 verifica ledger y HEAD. La ruta DELETE ordinaria exige exclusividad
acreditada, lease y marcador durable con observación previa; su binding Nest
sigue OFF hasta verificar credenciales/otros accesos R2. Coordinador enlazado
con verificación de URL pública de imágenes fail-closed hasta acreditar la
política no-store de toda la cadena de entrega. Web usa outbox Next/Vercel y
probes por destino con headers CDN revisados; destinos productivos aún requieren
onboarding y verificación. Sin scheduler ni
liberación de `E3_NOT_READY`. No se realizaron DELETE remotos.

**Preparación de publicación E1–E4 (2026-10-21):** serie de commits locales,
sin push ni aplicación productiva. Producción verificada sólo en lectura: 31
migraciones aplicadas, 001–010 pendientes. La 007 no admite convivencia transparente
con el generador de slugs de main; se propone ventana de escrituras detenidas,
migración manual → API → Admin/Web. Railway tiene triggers main sin predeploy de
migraciones; backup/PITR Neon y coordinación Vercel pendientes de acreditar.
Detalle acotado y secuencia en `docs/09-roadmap/property-permanent-deletion-e4.md`.

**Extensión local posterior a E4 — solicitud reversible:** HTTP POST tenant-scoped
para preparar una eliminación con confirmación ELIMINAR e idempotencia E2; POST
para abortar antes del commit aun tras revocación. Admin enlaza confirmación a
PREPARED y al seguimiento, sin declarar eliminación. La confirmación ahora envía
también execute HTTP sobre el ID durable; revalida el actor original y registra
E3_NOT_READY sin borrar. El rechazo/timeout conserva seguimiento, nunca éxito
ficticio. E3_NOT_READY permanece fijo, sin worker ni adaptador de purga real.
**Ensayo aislado 2026-10-20: PASS Admin → API → PostgreSQL → R2 → Web → COMPLETED**
(`cmvg7eba50005hsusug9ixtt4`). Harness Jest no desplegable, sólo fixture nuevo y
objeto adquirido en la corrida en `valorar-development`; un DELETE ordinario,
recuperación de respuesta perdida sin repetir DELETE, retirada Web local verificada.
56 tablas preexistentes preservadas; capacidad OFF y usuarios/tenant de ensayo
deshabilitados. No acredita exclusividad de writers productivos ni UAT visual
responsive/teclado completa. Contrato E3B.5 y barrera productiva intactos;
NO-GO para ejecución productiva/publicación en main; sin migraciones nuevas.
Contrato: `docs/04-modules/property-deletion-admin.md`.

**Property Permanent Deletion E4 — Admin/local:** configuración SU con confirmación
y CAS, revisión informativa E2/E3B en ficha TENANT_ADMIN, ConfirmModal con texto
ELIMINAR y ejecución deshabilitada, seguimiento durable mediante GET tenant-scoped.
Harness no desplegable para UAT Development con fixtures nuevos; smoke HTTP/SSR
de cinco roles aprobado. Browser desconectado: UAT visual pendiente. Sin migraciones
E4 (41/41), purgas, cambios Auth ni storage real. GO para UAT local; NO-GO para
publicación inmediata/habilitación productiva. `E3_NOT_READY` incondicional.
Contrato: `docs/04-modules/property-deletion-admin.md`; recorrido, evidencia y gate
R2/Web separado: `docs/09-roadmap/property-permanent-deletion-e4.md`. STOP.

**Property Permanent Deletion E1 — autorización (local, 2026-10-15):** capacidad
tenant OFF por defecto, configuración exclusiva SU con versión/CAS y auditoría,
permiso independiente `property.permanent_delete` sólo para `TENANT_ADMIN`.
Propietario/Administrador se mapean a ese rol por aprobación explícita; SU no es
ejecutor. API de capacidad efectiva y elegibilidad informativa, sin purga ni
DELETE nuevo; archivado/restauración conservan sus reglas. Migración
`202610150001_property_permanent_deletion_authorization` aplicada sólo a
Development `br-hidden-mud-ach3itrr` / `ep-super-glade-ac3ywgv7`.
Contrato: `docs/04-modules/property-permanent-deletion.md`; evidencia y pendientes:
`docs/09-roadmap/property-permanent-deletion-e1.md`.

**Property Permanent Deletion E2 — motor durable (local, 2026-10-15):** operaciones,
manifiesto y eventos persistidos; idempotencia, locks, expiración/aborto y retry
internos. FK RentalContract→Property RESTRICT y coordinación PostgreSQL sobre
Property/listings/precios/imágenes/features/accesos. Migración
`202610150002_property_deletion_engine` aplicada exclusivamente en el mismo
Development. Política histórica diferida por aprobación explícita. Barrera fija
`E3_NOT_READY`: ejecución física no disponible, sin endpoint destructivo.
Contrato: `docs/04-modules/property-deletion-engine.md`; cierre:
`docs/09-roadmap/property-permanent-deletion-e2.md`. E3A definió D1–D7.

**Property Permanent Deletion E3B.1 — historia contractual (local, 2026-10-15):**
registro inmutable de vínculos actuales/futuros, observación desde INSERT y bloqueo
conservador de legacy. La revisión separa observación de cobertura acreditada:
sin evidencia explícita de identidad realmente nueva, toda alta/import/recreación
permanece bloqueada. Sin emisor productivo de certificaciones. Migración aditiva
`202610150004_property_contract_history_evidence`; 003 preservada. Migración original
`202610150003_property_contract_history` aplicada exclusivamente al mismo
Development (35/35 al cierre E3B.1). Revisión: 32 tests PostgreSQL E2/E3B.1,
22 HTTP/PostgreSQL E1 y 37 API focalizados aprobados. `E3_NOT_READY` sigue fijo;
E3B.3–E3B.5 pendientes.
Evidencia: `docs/09-roadmap/property-permanent-deletion-e3b.md`.

**E3B.2 — ownership de imágenes (local):** canal backend controlado, ledger de
intenciones/adquisición, fuentes demo explícitas, guards de identidad/exclusividad
y manifiesto de recursos V2 deduplicado. Migraciones aditivas 005/006 sólo en
Development (37/37); sin backfill ni certificación legacy. PUT firmado no acredita
asentamiento; remove individual sólo desvincula metadata. E3_NOT_READY intacta.
Contrato: `docs/04-modules/property-image-ownership.md`. Cierre y pruebas en E3B.
Gates de ese cierre: 978 tests API aprobados/1 skip, 23 HTTP/PostgreSQL,
42 PostgreSQL motor; Prisma, typecheck/build y lint OK.

**E3B.3 — identidad (local):** reservas durables de ID global, slug/aliases por
tenant y tupla opaca de origen aprobada; claims de importación antes de PUT,
protecciones DB para API/seed/batch y retiro transaccional preparado en E2.
Migración 007 sólo en Development (38/38), sin retiro real ni DELETE. internalCode
se conserva en auditoría y se libera sólo tras COMPLETED; E3_NOT_READY intacta.
Contrato: `docs/04-modules/property-identity-retirement.md`; evidencia y límites en
`docs/09-roadmap/property-permanent-deletion-e3b.md`. E3B.5 pendiente.

**E3B.4 — retirada pública durable (local):** outbox por destino, revisión tenant,
leases/reintentos y verificación posterior al ACK. Next 16.2 devuelve 410 real antes
del streaming; inventario dinámico/no-store, invalidación tenant-scoped y 404 sin
divulgar identidades ajenas. Migración 008 sólo en Development (39/39). Prueba HTTP
con Next en build de producción local y API simulada; cero destinos reales/R2.
Los fixtures post-commit usan IDs que nunca tuvieron Property, sin DELETE.
Contrato: `docs/04-modules/property-web-retirement.md`; cierre E3B.4 en roadmap.
E3B.5 fue autorizado posteriormente; `E3_NOT_READY` permanece fija.

**E3B.5 — integración recuperable (local):** coordinador post-commit con leases/CAS,
validación durable V2, retiro exact-object/cachés simulado, outbox tenant/operación
y COMPLETED sólo con evidencia de todos los recursos/destinos. Migraciones 009/010
sólo en Development (41/41). Harness Jest excluido del build, autorizado expresamente
para DELETE/cascadas de fixtures nuevos; 17 Properties sintéticas retiradas, ningún
dato preexistente modificado en las 25 tablas auditadas, cero llamadas R2 reales.
Suite API: 120 suites, 1008 aprobados/1 skip; integración 9/9, motor 42/42,
identidad 21/21, Web 8/8 y E1 23/23. Contrato: `property-deletion-recovery.md`;
evidencia en roadmap E3B. No hay binding/scheduler/endpoint de purga productiva.
NO-GO para E4 operativa hasta acreditar adapters, cachés y condiciones de rollout.
E3_NOT_READY incondicional; E4 no iniciado. STOP.

**Configuración UX B2 — seguridad backend de contraseña (local):** endpoint
`PATCH /users/me/password`, reautenticación bcrypt, política 12 caracteres/
72 bytes UTF-8, CAS y ventana móvil PostgreSQL de cinco admisiones/15 minutos.
Migración aditiva `202610130001_password_change_rate_limit` aplicada sólo al
destino development validado `br-hidden-mud-ach3itrr` / `ep-super-glade-ac3ywgv7`.
JWT existentes conservados; revocación diferida. Cierre de vías propias legacy;
UI de Perfil implementada posteriormente en B3. Contrato en `docs/04-modules/auth.md`.
Evidencia: `docs/09-roadmap/config-password-b2.md` (26 tests PostgreSQL,
typecheck/build API y lint B2 limpio; deuda de lint global preexistente).
Preparado en `release/release2-password-profile-20261014`; sin push ni
deployment. P1.3, Rental, RealData y overlays preservados.

**Configuración UX B3 — Perfil (local):** información personal y seguridad en
cards/formularios independientes, dos columnas desktop y una mobile. Cliente y
Server Action para B2, validación Unicode/UTF-8 sin transformar contraseñas,
medidor local orientativo, errores por código, espera 429 y limpieza tras éxito.
Seguridad disponible para Super Admin sin tenant. Sin cambios backend/schema,
DB writes ni modificaciones de RealData/Rental/P1.3/overlays. UAT visual real
pendiente por navegador desconectado. Preparado junto con B2 en la rama Release
2, sin push ni deployment. Evidencia: `docs/09-roadmap/config-profile-b3.md`.

**Property List P1.3A — reglas y contrato:** publicabilidad compartida alineada con
la Web para CLOSED (precio opcional), activación hacia ACTIVE con precio siempre
obligatorio, predicados de atención reutilizables y adaptación explícita de claves
Dashboard → Admin. Contrato y capacidades del futuro `GET /properties/list` en
`docs/04-modules/property-list-contract.md`. Sin cambios de schema ni datos en P1.3A.

**Property List P1.3B — read model API:** `GET /properties/list` implementado,
aditivo y tenant/visibility-scoped; filtros/sorting/paginación 20/50/100 en PostgreSQL,
contadores autorizados y capacidades por fila en snapshot REPEATABLE READ.
Integración SQL real y medición reproducible en DB aislada; evidencia en
`docs/09-roadmap/property-list-read-model-p1-3b.md`. Sin cambios de schema/migraciones.
La integración del listado Admin se implementó posteriormente en P1.3C.

**Property List P1.3C — Admin local:** el listado de `apps/admin` consume exclusivamente
`GET /properties/list` con búsqueda/filtros/sorting/paginación URL y acciones según
capacidades. Evidencia y alcance en `docs/09-roadmap/property-list-admin-p1-3c.md`.
Funcionalidades principales aprobadas manualmente: listado, filtros/búsqueda,
sorting, paginación y responsive 390/768. UAT complementario (roles, teclado,
navegación histórica/red lenta e imágenes autenticadas) pendiente.
Versionado local; sin push/deployment. P1.3D no iniciado.

**Publicación por operación — fix local de UAT:** mutaciones PropertyListing
autorizadas sobre Property padre con RBAC/políticas existentes; acciones Publicar,
Reactivar y Pausar en Comercialización, checklist destino ACTIVE y refresh único
de ficha. Gates técnicos y acciones principales aprobados; comprobaciones
complementarias por rol, checklist/enlaces y efecto visual Web/ISR pendientes.
Evidencia: `docs/09-roadmap/property-listing-publication-fix.md`.

**RealData local — tooling de sólo lectura:** launcher independiente con endpoint
allowlisted, guard de identidad Neon, conexiones read-only, bloqueo de mutaciones
HTTP y aislamiento de credenciales de storage/mensajería. Versionado local;
la preparación y el cierre Git sólo verificaron código/tests offline, sin conectar
a la branch. Procedimiento: `docs/02-architecture/local-realdata.md`.

Fase: Foundation + **Auth Foundation v1** ✅ + Property API + Admin UI + Web Premium ✅ + **Fase 5 Administración Base** ✅ + **Fase 6 Plataforma (Super Admin)** ✅ + **Rental Management A+B** ✅

Infraestructura inicial:

* GitHub
* Vercel
* Railway
* Neon PostgreSQL

Dominio Property v1: migrado (`202606150001_property_foundation`, `202606150002_property_location_v1_1`).

Auth Foundation v1: ✅ implementado (migración `20260616125024_auth_foundation`, AuthModule, JWT cookie, TenantGuard, admin login/middleware, seeds). Documentación: `docs/04-modules/auth.md`. RBAC API (`@Roles`) diferido v1.1.

Roadmap Property API: `docs/09-roadmap/property-api-roadmap.md`

Property Complete MVP: `docs/04-modules/property-complete-mvp.md`

Lead Domain v1: documentado y congelado (inquiry-centric). `docs/03-database/lead-domain.md`

Public Web: documentación en `docs/06-web/*`. Fases 1–6 ✅. **Web Premium (Fase 4)** ✅ — hero search-first, GEO completo, cards/filtros premium, share, landing SEO `/explorar/`.

Admin UI: documentación en `docs/07-admin/*`. Property Domain v1 ✅. **Comercialización UX unificada** ✅. **Ficha ejecutiva de propiedad (Fase 2)** ✅. **Dashboard operativo (Fase 3)** ✅. **Administración Base (Fase 5)** ✅ — Organización, Usuarios, Roles/permisos, Perfil, `@repo/rbac`, scoping Property por rol. **Plataforma Super Admin (Fase 6)** ✅ — CRUD tenants, suspender/reactivar, área `/plataforma`, KPIs, SidePanels, seguridad API/UI.

Desarrollo local: convención de puertos web **3000** / admin **3001** / api **3002**; `npm run dev` levanta las tres apps con guard `verify:workspace` (`predev`). Ver `docs/02-architecture/monorepo.md`.

---

## Arquitectura

Monorepo Turborepo.

```txt
apps/
├── web
├── admin
└── api

packages/
├── icons
├── ui
├── shared-types
├── eslint-config
└── typescript-config
```

---

## Stack Tecnológico

Frontend:

* Next.js
* TypeScript
* TailwindCSS

Backend:

* NestJS
* Prisma ORM

Base de datos:

* PostgreSQL

Infraestructura:

* Vercel
* Railway
* Neon

---

## Módulos Implementados

### Foundation (schema + migración)

* Tenant (`status`: ACTIVE | SUSPENDED)
* User (`passwordHash`, `isActive`, `lastLoginAt`, índice `User_tenantId_idx`)
* UserRole
* TenantSetting

Migración auth: `20260616125024_auth_foundation`.

Documentación: `docs/03-database/current-schema.md`, `docs/04-modules/auth.md`

### Auth Foundation v1 (API + Admin) ✅

* `AuthModule` — `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`
* JWT stateless en cookie httpOnly `access_token` (bcrypt, Passport JWT)
* `JwtAuthGuard`, `TenantGuard` en Property admin API (4 módulos)
* `RolesGuard` + `@Roles()` implementados en código — **no aplicados** (v1.1)
* Admin: login UI, middleware, BFF cookie cross-port, `TenantSwitcher` (SUPER_ADMIN — select de tenants activos)
* Nav admin filtra por rol (UI); sesión vía `GET /auth/me`
* Seed dev: tenant `demo` + 3 usuarios (`super@valorar.dev`, `admin@demo.valorar.dev`, `agent@demo.valorar.dev`)

Documentación: `docs/04-modules/auth.md`, `docs/09-roadmap/auth-implementation-plan.md`

### Geo Catalog (GEO-001 + GEO-002) ✅

* Catálogo global: `Country`, `Province`, `Locality`, `Neighborhood`
* `GeoModule` — endpoints públicos, cache, autocomplete localidades
* Property: FKs geo + compatibilidad legacy
* Admin + Web integrados con catálogo
* Seeds opt-in: `SEED_GEO_CATALOG=true`
* Migraciones: `202607010001_geo_catalog` … `202607010006_property_geo_fks`
* Documentación: `docs/08-geo/`

### Property Domain v1 (API — Property entity)

* `PropertyModule` en `apps/api/src/modules/property`
* CRUD admin protegido con `JwtAuthGuard` + `TenantGuard`; `tenantId` / `createdById` inferidos del JWT
* Arquitectura: Controller → Service → Repository → Prisma
* `PrismaService` global
* `PrismaExceptionFilter` global (P2002, P2003, P2025)
* Swagger en `/api/docs` con request/response DTOs
* Soft delete vía `isActive = false`
* Slug e `internalCode` únicos por tenant
* Validación de existencia de tenant al crear
* Escrituras multi-tenant safe (`updateMany` con `tenantId`)
* Query DTOs con `class-validator` (`ListPropertiesQueryDto`; `tenantId` removido — resuelto por TenantGuard)

### Property Domain v1 (API — PropertyListing entity)

* `PropertyListingModule` en `apps/api/src/modules/property-listing`
* CRUD admin: `POST/GET/PATCH/DELETE /property-listings`
* Arquitectura: Controller → Service → Repository → Prisma
* Soft delete vía `status = CLOSED` (no borrado físico); reactivación `CLOSED → ACTIVE`
* Un listing por `listingType` (SALE, RENT, TEMPORARY_RENT) por Property; listings cerrados se reactivan
* Validación: Property existe, pertenece al tenant y `isActive = true` al crear/activar
* `status` default: `DRAFT`
* Transiciones de estado validadas en Service (incluye `CLOSED → ACTIVE`)
* Activación (`→ ACTIVE`) requiere al menos un `PropertyPrice`
* `publishedAt` en primera activación; `closedAt` al cerrar, `null` al reactivar
* Escrituras multi-tenant safe (`updateMany` con `tenantId`)

### Property Domain v1 (API — PropertyPrice entity)

* `PropertyPriceModule` en `apps/api/src/modules/property-price`
* CRUD admin: `POST/GET/PATCH/DELETE /property-prices`
* Arquitectura: Controller → Service → Repository → Prisma
* Borrado físico en Foundation
* Validación: PropertyListing existe y pertenece al tenant
* Un solo `isPrimary = true` por listing; exactamente uno cuando hay precios; transacciones Prisma al crear/actualizar/eliminar principal
* Primer precio del listing auto `isPrimary = true`
* `amount > 0`; `currency` obligatorio (`ARS` | `USD`)
* Múltiples precios misma moneda permitidos con `label` distinto
* No eliminar único precio si listing `ACTIVE`, `PAUSED` o `RESERVED`; permitido en `DRAFT` / `CLOSED`
* Promoción automática al eliminar o desmarcar precio principal (si hay alternativas)
* DELETE devuelve snapshot pre-borrado; Swagger con `@ApiQuery`
* Escrituras multi-tenant safe (`updateMany` / `deleteMany` con `tenantId`)

### Property Domain v1 (API — PropertyImage entity)

* `PropertyImageModule` en `apps/api/src/modules/property-image`
* CRUD admin: `POST/GET/PATCH/DELETE /property-images`
* Arquitectura: Controller → Service → Repository → Prisma
* Metadata only en Foundation (sin upload físico ni storage providers)
* Validación: Property existe, pertenece al tenant y `isActive = true` al crear
* Una sola `isCover = true` por Property; transacciones Prisma al crear/actualizar/eliminar portada
* Primera imagen de la Property auto `isCover = true`
* Promoción automática al eliminar portada (imagen más antigua restante)
* `sortOrder` persistido; drag & drop pendiente
* Borrado físico en Foundation
* DELETE devuelve snapshot pre-borrado; Swagger con `@ApiQuery`
* Escrituras multi-tenant safe (`updateMany` / `deleteMany` con `tenantId`)

### Property Domain v1 (API — Public Property)

* `PublicPropertyModule` en `apps/api/src/modules/public-property`
* Solo lectura, sin JWT: `GET /public/properties`, `GET /public/properties/featured`, `GET /public/properties/:slug`
* Arquitectura: Controller → Service → Repository → Prisma
* Regla de publicación web: `Property.isActive = true` + listing `ACTIVE` (con precio `isPrimary`) **o** `RESERVED` (precio opcional → UI “Consultar precio”) + imagen `isCover`
* Listado paginado con filtros: `listingType`, `propertyType`, `city`, `neighborhood`, precio, `currency`, `bedrooms`, `bathrooms`
* Destacadas: `PropertyListing.isFeatured = true`, orden `publishedAt desc` (solo `ACTIVE` con precio)
* Detalle por `slug` con galería, listing visible, precio principal nullable, features activas y `availableListingTypes` (multi-operación)
* Filtro por rango/moneda de precio: excluye listings sin precio primario
* Orden público actual: `Property.updatedAt desc` (no hay sort por precio; si se agrega, nulls last)

Pendiente en Property API (Property Complete MVP): features admin, storage upload, resolución tenant por dominio. Ver `docs/04-modules/property-complete-mvp.md`.

### Property Domain v1 (schema + migración)

* Property
* PropertyListing
* PropertyPrice
* PropertyImage
* PropertyFeature
* PropertyFeatureAssignment
* PropertyAgentAccess

Documentación: `docs/03-database/property-domain.md`

Migración: `202606150001_property_foundation`, `202606150002_property_location_v1_1`

### Rental Management V1 — Migración fundacional A ✅

* Schema y migración `202609090001_rental_foundation_a`: `Contact`, `ContactPoint`, `RentalConcept`, `RentalContract` y `TenantSetting.timeZone`.
* Conceptos base tenant-scoped con backfill idempotente para tenants existentes y alta automática para tenants nuevos.
* API NestJS con arquitectura Controller → Service → Repository, guards de autenticación/tenant/permisos y validación explícita de referencias cross-tenant.
* RBAC mínimo: lectura, creación/edición/finalización de contratos y gestión contextual de contactos.
* Admin: `/alquileres`, alta/detalle/edición de contratos, contactos dentro del flujo y `/configuracion/conceptos-alquiler`.
* La Migración C (avisos/comunicaciones) permanece pendiente.
* A dejó la activación sin `RENT` hasta B; B ya incorporó esa invariante sin duplicar importe en `RentalContract`.

### Rental Management V1 — Migración B ✅

* Schema y migración `202609090002_rental_obligation_engine_b`: `RentalObligation`, `RentalObligationOccurrence` y `RentalFulfillment`.
* Motor monetario recurrente/único con fechas `@db.Date`, regla 29/30/31, snapshots e idempotencia por `periodKey`.
* Horizonte operativo: mes local actual y dos siguientes; ejecución al crear/editar y endpoint manual, sin scheduler.
* API tenant-scoped para obligaciones, agenda, importes variables, cumplimiento total y reversión auditable/transaccional.
* Activación contractual exige `RENT`; cierre desactiva obligaciones y cancela sólo vencimientos futuros pendientes, preservando historia.
* Admin: obligaciones y agenda en ficha contractual, más vista global `/alquileres/vencimientos`.
* RBAC: `rental.obligation.manage` y `rental.fulfillment.manage`; reversión limitada a manager/admin.
* Migración C (avisos/comunicaciones, planner/dispatcher y canales) permanece pendiente.

Documentación: `docs/04-modules/rental-management-v1.md`, `docs/03-database/rental-domain.md`.

### Rental Management V1 — Refinamiento correctivo B.1 ✅

* Schema y migración `202609100001_rental_uat_refinement_b1`: dirección contractual estructurada, `RentalContractParty`, `RentalContractNotificationRoute` y documento opcional de contacto.
* Contratos con múltiples inquilinos y propietarios; activación exige al menos un inquilino con contacto activo.
* Selección persistente de un punto activo y compatible por canal y persona, sin implementar envíos ni automatizaciones.
* Precarga editable desde propiedades activas o archivadas del tenant, sin modificar la propiedad ni resincronizar el snapshot contractual.
* API, aislamiento tenant y formularios admin actualizados. Migración C permanece pendiente.

Documentación: `docs/04-modules/rental-management-v1.md`, `docs/03-database/rental-domain.md`.

### Rental Management V1.1 — Fase 1 ✅

* Migración `202609190001_rental_contract_identity_renewal_v1_1`: número interno tenant-scoped, secuencia atómica, documento canónico, renter primary y autorrelación de renovación.
* Backfills determinísticos de `ALQ-000001` y primary por `createdAt ASC, id ASC`, preservando IDs contractuales.
* Edición transaccional diff/upsert que preserva IDs de partes y rutas compatibles.
* Activación con fecha final, duración mínima de un mes calendario, exactamente un renter primary y obligación `RENT` activa.
* Endpoint `POST /rental-contracts/:id/renew`, sucesor único concurrent-safe y copia selectiva sin occurrences, fulfillments ni obligaciones puntuales.
* RBAC `rental.contract.renew` para super admin, tenant admin y manager.
* Migración C permanece pendiente.

Documentación: `docs/04-modules/rental-management-v1.md`, `docs/03-database/rental-domain.md`, `docs/03-database/current-schema.md`.

### Rental Management V1.1 — Fase 2 ✅

* Migración `202609190002_rental_rent_revision_obligation_rules_v1_1`: historial append-only `RentalRentValueRevision`, política de vencimiento fija/manual, recurrencia 1–12 y flags previos a avisos.
* Backfill conservador: revisión inicial sólo para `RENT` con importe existente; los `DRAFT` sin importe permanecen incompletos sin inventar valores ni convertir su modalidad.
* `adjustmentIntervalMonths` nullable preserva contratos legacy; nuevas activaciones exigen valor 1–12, `RENT` mensual/fijo e importe con revisión inicial válida.
* Las revisiones recalculan únicamente occurrences futuras aplicables que continúan `PENDING`; preservan cumplidas, canceladas y períodos anteriores.
* Vencimientos manuales usan `dueDate = null` y se muestran como “Fecha pendiente”, sin fechas ficticias.
* API y Admin exponen configuración pendiente, próxima actualización, revisiones y edición manual de vencimiento dentro del flujo existente.
* Se reutiliza `rental.obligation.manage`; no se agregaron permisos ni se inició el refactor visual integral.
* Historial contractual, notificaciones globales y Migración C permanecen pendientes.

Documentación: `docs/04-modules/rental-management-v1.md`, `docs/03-database/rental-domain.md`, `docs/03-database/current-schema.md`.

### Rental Management V1.1 — Fase 3 ✅

* Migración `202609190003_rental_history_operational_read_models_v1_1`: `RentalContractEvent` append-only, tenant-scoped e indexado por contrato/fecha y tipo/fecha.
* Los cambios de partes, activación, finalización, cancelación, revisiones de alquiler y renovación registran eventos en la misma transacción; no se fabricó historia previa.
* `GET /rental-contracts/:id/history` unifica eventos contractuales con fulfillment/reversal existentes, con filtros y paginación descendente.
* Listados de contratos y vencimientos operan server-side con búsqueda, filtros, sorting allowlisted y paginación; `OVERDUE` sigue derivado y `dueDate = null` nunca vence.
* Property y Contact disponen de búsquedas Rental tenant-scoped, compactas y paginadas; Property incluye activos e inactivos.
* Read models de General y Dashboard priorizan estado operativo, atención y actividad disponible, sin inventar comunicaciones.
* Se reutiliza `rental.read`; no se agregaron permisos ni cambios visuales Admin.
* Notificaciones internas, refactor visual y Migración C permanecen pendientes.

Documentación: `docs/04-modules/rental-management-v1.md`, `docs/03-database/rental-domain.md`, `docs/03-database/current-schema.md`.

### Rental Management V1.1 — Fase 5A ✅

* `/alquileres` es el Resumen operacional: contratos activos, obligaciones pendientes del período, atención, próximos a vencer, cumplimiento acumulado y actividad contractual real.
* No se muestran avisos/comunicaciones ni gráficos históricos sin datos: Migración C continúa no iniciada y el read model actual no expone una serie mensual.
* `/alquileres/contratos` consume búsqueda, filtros GEO/estado/por vencer, sorting allowlisted y paginación server-side.
* El listado usa la proyección compacta de contratos y un próximo vencimiento resuelto en la misma consulta proyectada, sin requests por fila.
* Navegación Rental distingue Resumen, Contratos y Vencimientos; Fase 5B, detalle, historial visual y refactor de Vencimientos siguen pendientes.
* UI basada en primitives compartidas de Fase 4 (`AdminTable`, `FilterBar`, `Pagination`, `DropdownMenu`, `Tabs`, `Badge`) con estados loading/error/empty/sin resultados.

Documentación: `docs/04-modules/rental-management-v1.md`, `PROJECT_STATE.md`.

### Rental Management V1.1 — Fase 5B ✅

* Alta y edición reutilizan el mismo wizard en `/alquileres/crear` y `/alquileres/:id/editar`; el Stepper deja visibles los cinco pasos y sólo habilita Información básica y Partes.
* Información básica usa búsqueda Property server-side, incluye activas e inactivas, permite contrato sin Property y precarga una dirección contractual que permanece editable e independiente.
* La vigencia usa `DatePicker`, deshabilita la fecha final hasta definir inicio y valida un mínimo de un mes calendario al continuar; el borrador conserva las reglas incompletas admitidas por el dominio.
* Partes admite múltiples inquilinos y propietarios, garantiza una UX de referente principal y persiste mediante el diff/upsert existente sin borrar y recrear asociaciones.
* El `SidePanel` busca Contact server-side por nombre/documento/email/teléfono, permite alta y administración de ContactPoints, principales y capacidades WhatsApp/SMS, sin configurar rutas de aviso del contrato.
* El flujo protege cambios sin guardar, contempla estados de búsqueda/envío/error/empty/disabled y reutiliza primitives compartidas (`Stepper`, `SearchCombobox`, `DatePicker`, `SidePanel`, `Tabs`, `DropdownMenu`, `Toast`, `ConfirmModal`).
* Fase 5C completa Alquiler, Obligaciones y Avisos sin cambios de schema ni inicio de Migración C.

Documentación: `docs/04-modules/rental-management-v1.md`, `PROJECT_STATE.md`.

### Rental Management V1.1 — Fase 5C ✅

* El wizard compartido completa Alquiler, Obligaciones y Avisos para alta y edición, manteniendo IDs estables y guardado de borradores incompletos admitidos por el dominio.
* Alquiler utiliza una experiencia específica para `RENT`: importe localizado, moneda, día mensual, intervalo 1–12, estado legacy pendiente y próxima actualización; los cambios de valor con historial usan revisiones con fecha efectiva.
* Obligaciones adicionales se crean/editan en `SidePanel`, distinguen recurrentes/puntuales, importe fijo/variable, vigencia y vencimiento fijo/manual; `RENT` permanece como obligación principal no desactivable desde el wizard.
* Avisos persiste únicamente rutas por inquilino/canal/ContactPoint y flags `includeInNotice`/`showAmount`; la vista previa es derivada y no se guarda ni representa un envío.
* La activación reutiliza las invariantes backend existentes y orienta al paso asociado cuando la validación falla.
* No se implementaron proveedores, templates, scheduler, planner, dispatch, delivery ni reglas temporales; Migración C continúa no iniciada.
* No hubo cambios de schema ni migraciones.

Documentación: `docs/04-modules/rental-management-v1.md`, `PROJECT_STATE.md`.


### Rental Management V1.1 — Fase 5D ✅

* El detalle `/alquileres/:id` consume el read model General y presenta cabecera operativa, alquiler vigente, información contractual, partes, obligaciones, configuración previa de avisos, observaciones, renovaciones y próximos vencimientos reales.
* La pestaña Historial consume `GET /rental-contracts/:id/history` con tabla, filtros server-side por categoría/tipo/rango y paginación descendente; los eventos sin actor conservan “Sin actor registrado”.
* `/alquileres/vencimientos` usa período mensual, categorías con conteos reales, búsqueda/filtros/sorting/paginación server-side y representa explícitamente fecha o importe pendientes.
* El registro, edición de fecha/importe y consulta/reversión de cumplimiento se realizan en `SidePanel`; las acciones contractuales secundarias usan confirmación y RBAC existente.
* No se fabrican comunicaciones ni actividad, no hubo cambios de schema/API y Migración C continúa no iniciada.
* Renovación visual completa permanece para Fase 5E; Fase 5D únicamente enlaza el borrador generado al wizard existente.

Documentación: `docs/04-modules/rental-management-v1.md`, `PROJECT_STATE.md`.

### Rental Management V1.1 — Fase 5E ✅

* `/alquileres/:id/renovar` presenta la comparación Contrato actual → Nuevo contrato con datos reales del read model General y una composición responsive.
* `Más acciones` respeta `rental.contract.renew`, estados `ACTIVE`/`ENDED` y la existencia de un sucesor; un `DRAFT` existente se continúa sin crear otro.
* `Continuar con renovación` usa `POST /rental-contracts/:id/renew` y navega al wizard compartido sobre el nuevo contrato `DRAFT`; el frontend no replica reglas de copia ni modifica el contrato anterior.
* Los conflictos concurrentes se traducen, refrescan la relación real y ofrecen acceso al sucesor cuando queda disponible.
* Detalle General expone `Renovado como ALQ-xxxxxx` y `Renovación de ALQ-xxxxxx` como relaciones navegables.
* No hubo cambios de schema, migraciones ni dominio; Migración C continúa no iniciada.

Documentación: `docs/04-modules/rental-management-v1.md`, `PROJECT_STATE.md`.

### Rental Communications V1 — C0 ✅

* Arquitectura canónica provider-agnostic: policy tenant-wide → planner → dispatch agrupado → deliveries independientes por canal → attempts → adapters.
* Email/MailerSend y WhatsApp/Meta Cloud API son los canales/providers iniciales planificados; SMS y overrides por contrato quedan diferidos.
* Elegibilidad, bloqueos previos al provider, agrupación, idempotencia DB, leases, revalidación, snapshots y retries quedaron definidos.
* Planner y delivery processing permanecen separados; el repositorio no tiene scheduler/queue/worker versionado y el mecanismo de ejecución desplegado continúa abierto.
* Seguridad multi-tenant, RBAC, secretos, webhooks, observabilidad, Admin y fases C1–C4 quedaron especificados.
* C0 fue exclusivamente documental; su foundation se implementó posteriormente en C1.

Documentación: `docs/04-modules/rental-communications-v1.md`, `docs/04-modules/rental-management-v1.md`, `docs/03-database/rental-domain.md`.

### Rental Communications V1 — C1 ✅

* Migración `202609210001_rental_communications_c1`: policy tenant-wide, planning issues, dispatch N:M occurrences, deliveries, attempts y webhook receipts.
* Backfill determinístico de una policy por tenant con defaults ON/3/ON/ON/3/10:00; no se creó historia de comunicaciones ficticia.
* Idempotencia, rangos, canales operativos, ciclos de estado y relaciones tenant-scoped protegidos por constraints/índices de PostgreSQL además del dominio.
* `rental.reminder.manage` se asigna a Super Admin, Tenant Admin y Manager; API tenant-safe para GET/PUT policy y lectura paginada de issues/dispatches/deliveries/attempts.
* Credenciales MailerSend/Meta son platform-wide y quedan exclusivamente en runtime/secret store. No se persisten secretos ni payloads crudos.
* C1 no incorporó planner, scheduler, workers, providers, templates reales, webhooks HTTP, retry manual, Admin visual ni capacidad de envío; el planner/orquestación no enviable se agregó posteriormente en C2.

Documentación: `docs/04-modules/rental-communications-v1.md`, `docs/04-modules/rental-management-v1.md`, `docs/03-database/rental-domain.md`, `docs/03-database/current-schema.md`.

### Rental Communications V1 — C2 ✅

* `ReminderPlannerService.run(now, { dryRun })` implementa timezone, ventana
  solapada, PRE/DUE/POST, elegibilidad y agrupación determinística sin depender
  del reloj ni de infraestructura de scheduler.
* Dispatches y deliveries EMAIL/WhatsApp convergen mediante las constraints C1;
  SMS no opera. Los bloqueos de fecha, importe, ruta y ContactPoint generan
  planning issues deduplicadas/autorresolubles, no fallos de provider.
* Revalidación pre-attempt conserva exclusiones parciales e inmutabilidad
  posterior; claim/release usa leases compare-and-set y el schedule técnico
  queda preparado para C3.
* El runner development usa el guard de `rental-management-dev`, dry-run por
  defecto y `--apply` explícito. No existe scheduler productivo.
* Sin schema/migración nueva, providers, templates finales, attempts reales,
  webhooks HTTP, Admin, Notification ni capacidad de envío.

Documentación: `docs/04-modules/rental-communications-v1.md`, `docs/04-modules/rental-management-v1.md`, `docs/03-database/rental-domain.md`, `docs/03-database/current-schema.md`.

### Rental Communications V1 — C3A ✅

* Adapter Email/MailerSend concreto sobre el puerto provider-agnostic, mediante
  HTTP oficial y sin dependencia SDK adicional; Rental/Planner no importan al
  proveedor.
* Procesamiento `claim → revalidate → render → snapshot/attempt → provider`,
  snapshots inmutables desde el primer attempt, respuestas normalizadas y
  retries C2. La aceptación MailerSend deja el delivery `SENT`, nunca
  `DELIVERED`.
* Template transaccional versionado en código con HTML y text/plain,
  subject determinístico y montos condicionados por `showAmount`.
* Webhook MailerSend firmado sobre raw body, deduplicado y monotónico; persiste
  digest y evento normalizado, nunca payload crudo.
* Cierre operacional real en `rental-management-dev`: MailerSend aceptó el
  outbound con HTTP `202`, el email fue recibido y los eventos
  `activity.sent`/`activity.delivered` verificaron HMAC y quedaron `APPLIED`.
  El delivery finalizó `DELIVERED` con dos receipts, sin duplicados ni errores.
* En Email, `SENT` representa aceptación del provider y `DELIVERED` confirmación
  de entrega. `READ` deriva de tracking best-effort de apertura, no acredita de
  forma inequívoca lectura humana. Gmail no emitió eventos de apertura durante
  la prueba y esto no se considera un fallo de integración.
* Configuración platform-wide y fail-closed mediante
  `MAILERSEND_API_TOKEN`, `MAILERSEND_FROM_EMAIL`,
  `MAILERSEND_FROM_NAME` y `MAILERSEND_WEBHOOK_SIGNING_SECRET`.
* Runner development de un único delivery: preview enmascarada por defecto y
  envío sólo con `--apply --send` más
  `MAILERSEND_DEVELOPMENT_ALLOWED_RECIPIENT` exacto. No existe scheduler
  productivo ni procesamiento masivo automático.
* Sin cambios de schema/migración. C4 permanece pendiente.

Documentación: `docs/04-modules/rental-communications-v1.md`, `docs/03-database/rental-domain.md`, `docs/03-database/current-schema.md`.

### Rental Communications V1 — C3B ✅

* Adapter HTTP Meta WhatsApp Cloud API detrás del puerto provider-agnostic,
  template configurable por nombre/idioma/parámetros y aceptación normalizada a
  `SENT` con `providerMessageId`.
* Pipeline compartido `claim → revalidate → render → snapshot → Attempt → Meta`,
  retries C2, clasificación sanitizada y runner development con allowlist,
  dry-run por defecto y doble gate `--apply --send`.
* Webhook dedicado GET/POST: challenge con verify token, HMAC SHA-256 sobre raw
  body, scope WABA/Phone Number ID, deduplicación y estados monotónicos
  `SENT/DELIVERED/READ/FAILED`.
* Migración `202609210002_rental_communications_c3b` aplicada únicamente en
  `rental-management-dev`: `CommunicationInboundMessage` tenant-scoped,
  deduplicada y correlacionable opcionalmente con ContactPoint, Contact,
  RentalContract y Delivery.
* Inbound conserva texto y metadata mínima sin payload crudo ni descarga de
  media; no responde, no interpreta, no crea fulfillments ni modifica contratos.
* Post-cierre: operación de dominio `reset` (runner dev `db:dev:reminder-reset`,
  `--apply`) que reabre a `PENDING` un delivery en dead-end (`FAILED` o
  `PROCESSING` con lease vencido sin attempt activo) con CAS tenant-scoped,
  reabre el Dispatch terminal a `READY`, conserva Attempts/histórico y crea un
  attempt nuevo en el siguiente envío.
* UI/Admin y scheduler productivo quedan fuera de C3B (C4 no fue iniciado). La
  activación externa del webhook y la prueba real WhatsApp **sí se validaron en
  UAT** dentro del cierre de C3B (ver evidencia y requisito `subscribed_apps`
  en la documentación del módulo).
* Transform del destinatario en la frontera Meta/WhatsApp: E.164 sigue siendo
  la representación canónica del dominio (allowlist/snapshots intactos); el
  adapter deriva la forma Meta para AR vía `libphonenumber-js`
  (`+54 9 11 3171-6941` → `54111531716941`) con fail-closed para AR inválido y
  sin reglas nuevas para otros países; inbound normaliza `from`/`wa_id` a E.164
  canónico (la forma `54111531716941` correlaciona con `+5491131716941`).
  `META_131030` se mantiene como error genérico `VALIDATION`/`PROVIDER_UNAVAILABLE`
  sin semántica no confirmada.
* Evidencia UAT real del cierre (development): outbound AR validado en vivo
  (Attempt #3 `ACCEPTED` con wamid y recepción física del destinatario
  autorizado, token System User sin caducidad); webhook App configurado con
  `messages`; requisito operativo descubierto y cumplido: la App debe figurar en
  `/{WABA_ID}/subscribed_apps` para recibir eventos; inbound real validado
  end-to-end con HMAC real, transformación Meta → E.164 y correlación a
  ContactPoint/Contact/Contract (ALQ-000001); Delivery/Dispatch `null` ante
  ambigüedad (dos deliveries al mismo destino, por diseño); inbound no genera
  Fulfillment ni respuesta automática (0 nuevos). `DELIVERED`/`READ` reales del
  mensaje UAT no observados porque el outbound precedió a la corrección de
  `subscribed_apps` — no es fallo del sistema. `messages:v26.0` suscripto vs API
  outbound `v25.0` queda como observación técnica a alinear, no blocker.

Documentación: `docs/04-modules/rental-communications-v1.md`, `docs/03-database/rental-domain.md`, `docs/03-database/current-schema.md`.

### Rental Communications V1 — C4A.1 ✅

* Read models/API de comunicaciones (Admin) sobre el schema existente, **sin
  migraciones**: `GET /rental-reminder-communications/contracts/:contractId/history`,
  `GET /rental-reminder-communications/inbound` y
  `GET /rental-reminder-communications/summary` bajo `rental.read`;
  `POST /rental-reminder-communications/deliveries/:id/retry` bajo
  `rental.reminder.manage` (respuesta `200`; `404`/`409` con razón canónica).
* Historial por contrato: dispatches con occurrences (concepto/`dueDate`) y
  deliveries con attempts; filtros `eventType`/`dispatchStatus`/`channel`
  (el canal restringe tanto los dispatches como sus deliveries al canal);
  orden `scheduledFor desc, id desc` y attempts por `attemptNumber asc`.
* Inbound: filtros `contractId`/`contactId` y ventana `receivedAt [from, to)`;
  `sender.address` enmascarado, correlación de delivery y `externalReplyLink`
  como PII funcional (`https://wa.me/<dígitos>`, sin logs).
* Summary: conteos del día local del tenant (`TenantSetting.timeZone`, default
  `America/Argentina/Buenos_Aires`) con ventana `[inicio de día local, +24h)`.
* Enmascaramiento de teléfonos/emails (patrón del runner) y errores
  sanitizados; nunca payloads crudos, tokens, `providerMessageId`, metadata
  inbound ni snapshots internos.
* Retry reutiliza la operación de dominio `manualResetFailedDelivery`; sin
  envíos sincrónicos, sin scheduler y sin cambios de schema/índices/permisos.
* Gates verdes: tests focalizados (DTOs, repos, service, controller/RBAC,
  canal en history), typecheck API, lint/prettier y `git diff --check`.
* Sin UI Admin, sin C4B (implementado por separado), sin métricas/alertas ni
  señales `Notification`.

Documentación: `docs/04-modules/rental-communications-v1.md`.

### Rental Communications V1 — C4B ✅

* Estado de atención inbound (Admin) con migración
  `202609220001_rental_communications_c4b_inbound_attention` aplicada a
  `rental-management-dev`: `readAt`, `acknowledgedAt` y `acknowledgedById`
  (FK `User` `ON DELETE SET NULL`), índice `(tenantId, acknowledgedAt)` y sin
  backfill (el inbound histórico queda `readAt = null, acknowledgedAt = null`).
* Semántica `RECEIVED → READ → ACKNOWLEDGED` derivada de timestamps, no del
  provider ni del Delivery: leer es idempotente (primer `readAt` se conserva,
  compare-and-set `readAt IS NULL`), atender implica leer
  (`acknowledgedAt != null → readAt != null`) y no existe deshacer un
  acknowledge en V1.
* Acciones tenant-scoped bajo `rental.reminder.manage` sin permisos nuevos:
  `POST /rental-reminder-communications/inbound/:id/read` y
  `POST /rental-reminder-communications/inbound/:id/acknowledge` (`200 OK`;
  `404` tenant-negative con `{ok:false, reason:'NOT_FOUND'}`; acknowledge
  repetido devuelve el estado existente con `alreadyAcknowledged: true` y nunca
  sobrescribe el actor/timestamp original — actor `user.id`, `null` para
  `SUPER_ADMIN`).
* `GET /inbound` expone `readAt`/`acknowledgedAt`/`acknowledgedBy {id, name}` y
  filtros `unread`/`unacknowledged` (booleans lenient); summary agrega
  `inboundUnacknowledged` (`acknowledgedAt IS NULL`; sin `inboundUnread`).
* Sin UI, sin C4C, sin push/responder WhatsApp, sin Fulfillment, sin audit log
  paralelo ni metadata provider; no muta contract/delivery/dispatch/fulfillment.
* Nota dev: el historial `_prisma_migrations` de `rental-management-dev` fue
  reparado (re-registro con checksums reales sha256 de cada archivo) tras
  quedar inconsistente por un drift pre-existente de la herramienta; el schema
  de la base permaneció intacto y `migrate status` vuelve a reportar
  "up to date" (30/30).
* Gates verdes: preflight dev, migración aplicada + `migrate status`/checksums
  OK, tests C4B focalizados (192 en el módulo, incluida regresión C4A.1),
  typecheck API, lint/prettier y `git diff --check`.

Documentación: `docs/04-modules/rental-communications-v1.md`, `docs/03-database/rental-domain.md`, `docs/03-database/current-schema.md`.

### Rental Communications V1 — C4C (tooling UAT visual) ✅

* Fixture canónico, reproducible e idempotente de Rental Communications
  para UAT de `/alquileres/comunicaciones`, ejecutable con
  `npm run db:dev:rental-fixtures -w api` (dry-run por defecto; `--apply` para
  escribir; `--now <ISO>` opcional). Registrado en `db-development.ts`, **sin**
  integración con `db:dev:seed`.
* Reutiliza `validateDevelopmentDatabaseTarget` (runner + service): exige
  `VALORAR_DATABASE_ENV=development`, rechaza el endpoint protegido
  `ep-mute-sun-ac6nva0v` y baseline/production.
* Sólo tenant demo (`demo`, resuelto por `DEMO_TENANT_SLUG`) y admin demo
  (`admin@demo.valorar.dev`, TENANT_ADMIN): falla claro si falta el seed.
* Dataset: policy upsert 3/ON/ON/3 (sendTime 600), `TenantSetting.timeZone`
  = `America/Argentina/Buenos_Aires`, sequence `max(existente,1)`, contracto
  `ALQ-000001` ACTIVE, parties renter+co-renter, rutas EMAIL/WHATSAPP (sólo
  renter), obligaciones RENT (due hoy) + EXPENSES (due hoy+3,
  `showAmount true`); PRE_DUE → 2 DELIVERED (dispatch COMPLETED); DUE → EMAIL
  SENT + WHATSAPP FAILED (dispatch PARTIALLY_COMPLETED, retry-eligible);
  1 planning issue OPEN `NO_ENABLED_ROUTE` co-renter; 3 inbound WhatsApp
  sintéticos (msg1 sin ack, msg2 leído+ack por el admin demo, msg3 correlacionado
  por `deliveryId` con el delivery WHATSAPP PRE_DUE — valida que el historial
  global solo cuenta respuestas ligadas por deliveryId).
* Idempotente: ids `fx-c4c-*` determinísticos, cleanup scoped
  `tenantId` + ids fixture, timestamps relativos a la ejecución en tz tenant
  (summary real 2/3/2/1/1/2 verificado tras `--apply`).
* Cero evidencia provider: `statusSource INTERNAL`, `providerMessageId` null
  en deliveries/attempts, `fx-wamid-*` sintético en inbound, sin
  WebhookReceipt ni llamadas externas. Plan puro con snapshots
  `PENDING_C3` espejo del planner.
* Nota de fidelidad: 1 solo issue OPEN curado; un planner real detectaría 2
  `NO_ENABLED_ROUTE` (uno por occurrence) — diferencia documentada.
* Gates verdes: tests focalizados del plan+service (22), typecheck API,
  lint/prettier y `git diff --check`.

Documentación: `docs/04-modules/rental-communications-v1.md` (sección C4C).

### Rental Communications V1 — C4C.1 ✅ (Centro de comunicaciones Admin)

* `/alquileres/comunicaciones` convertido en centro operativo con 3 tabs:
  **Historial de avisos** (default), **Respuestas recibidas**, **Requieren atención**.
* **Historial global**: read-model puro `GET /rental-reminder-communications/history`
  bajo `rental.read`; per-contrato `contracts/:contractId/history` intacto.
  Fila = 1 `RentalReminderDispatch` con canales agrupados; sin payloads
  provider/metadata/secrets/enums crudos; destinos máx 2 líneas + "+N más"
  (completos en SidePanel); conceptos "Alquiler" / "Alquiler + varios";
  estados multicanal vía único mapper `buildDispatchStatusSummary`;
  respuestas (— o 💬 count, correlacionadas **sólo** por
  `CommunicationInboundMessage.deliveryId`); retry elegible (FAILED +
  attemptCount<4 + permiso `rental.reminder.manage`).
* **SidePanel**: snapshots congelados (contentSnapshot/policySnapshot/
  recipientSnapshot/template refs); read-only; nunca reconstruir desde datos
  actuales.
* **FilterBar**: búsqueda "Buscar por contrato o destinatario..." (internalNumber
  - nombre vía pre-query Contact); Desde/Hasta DatePicker (Hasta inclusivo→
    exclusivo); selects Estado/Canal/Evento; persistir en URL.
* **Columnas ▾**: localStorage namespaced
  `valar:rental-communications:history:columns`; Fecha/hora, Estado, Acciones
  obligatorias; post-mount para SSR-safe; responsive `hidden sm/md/lg:table-cell`.
* **Sorting** server-side default `scheduledFor desc` + tie-break `id desc`;
  allowlist `scheduledFor|internalNumber|status|eventType`.
* **Paginación** server-side default 20 (20/50/100); filtro/sort/pageSize nuevo
  → página 1.
* **Acciones "⋯"**: Ver detalle, Ver contrato, Reintentar si elegible; row-click
  abre SidePanel con `stopPropagation` en links/buttons.
* **Tabs** orden fijo + URL estable; KPI quick filters
  (`buildHistoryQuickFilter`); fixture C4C incluido como tooling development-only.
* **Respuestas recibidas**: lista inbound de C4B (mark read / acknowledge por
  mensaje); **Requieren atención**: cola manage-only (retry de deliveries
  fallidas + planning issues).
* Estado: C4C.1 CLOSED; UAT funcional y visual aprobado. Gates: tests
  focalizados, typecheck API/Admin/shared-types/ui/icons, lint, Prettier y
  `git diff --check`.

### Rental Management V1 — C1–C4 ✅ CLOSED en development

* **UAT integral aprobado:** `0 BLOCKERS` y `0 SHOULD FIX BEFORE C5`. El cierre
  valida como conjunto coherente Contrato → Partes → Obligaciones → Avisos →
  Policy → Planner → Dispatch/Delivery → Historial → Inbound → Atención/Retry.
* Contrato `ALQ-000001` `ACTIVE` y vigente, con Geo canónico Argentina →
  Capital Federal → Palermo; partes, ContactPoints y rutas EMAIL/WHATSAPP
  persistidos y coherentes con la vista General.
* Obligaciones activas de Alquiler y Expensas, occurrences con vencimiento,
  importe, moneda y estado coherentes con el contrato y con Vencimientos.
* Policy tenant-wide verificada: PRE_DUE `ON/3`, DUE `ON`, POST_DUE `ON/3`,
  horario `10:00` y timezone efectiva
  `America/Argentina/Buenos_Aires`.
* Planner real ejecutado mediante runner development protegido en `dryRun=true`:
  sin escrituras ni llamadas a providers; elegibilidad, ventana, timezone,
  offset PRE_DUE y issues de planificación observados de forma segura.
* Fixture materializado auditado: 2 dispatches, 4 deliveries, 4 attempts, 1
  planning issue, 3 inbound, 0 WebhookReceipts y 0 Fulfillments. El historial
  global y el historial contractual exponen los mismos dispatches e IDs.
* Inbound correlacionado con Contact, ContactPoint y Contract; `mark read` y
  `acknowledge` validados por estado/actor, y el contador de no atendidos deriva
  de `acknowledgedAt IS NULL`. La delivery FAILED conserva retry eligibility
  (`attemptCount=1`, máximo 4) sin ejecutar el retry durante esta pasada.
* RBAC confirmado: lecturas bajo `rental.read`; policy PUT, retry, mark read y
  acknowledge bajo `rental.reminder.manage`, sin permisos nuevos. Scoping por
  `tenantId` confirmado en contratos, occurrences, comunicaciones, inbound,
  policy y mutaciones mediante tests y repositorios existentes.
* **Evidencia provider real previa, separada del fixture C4C:** MailerSend
  outbound real validado; Meta WhatsApp outbound real para AR validado; Meta
  inbound webhook real validado; normalización E.164 ↔ representación Meta
  validada. Estas evidencias pertenecen a C3A/C3B y no al dataset sintético.
* **Fixture C4C:** development-only, determinístico e idempotente, utilizado
  para UAT Admin/integración; sin provider IDs reales, con
  `statusSource=INTERNAL`, sin WebhookReceipts y sin llamadas externas. No se
  presenta como evidencia de providers.
* Pendiente no bloqueante: agregar un script npm explícito
  `db:dev:reminder-planner` que delegue al runner protegido existente. Es una
  mejora de tooling/ergonomía de development y no bloquea C5.
* Los pendientes futuros ya documentados, incluido Stepper/completitud del
  wizard, permanecen fuera del cierre y no se elevan a blocker.

Documentación: `docs/04-modules/rental-communications-v1.md`.

### Lead Domain v1 (documentado)

* Lead (inquiry-centric — consulta capturada)
* LeadStatus
* LeadSource
* LeadAssignment
* LeadActivity
* LeadTag
* LeadTagAssignment

Documentación: `docs/03-database/lead-domain.md`

Modelo: cada lead es una consulta individual; no representa un contacto único.

### Admin UI (`apps/admin`) — Property Domain v1

Documentación: `docs/07-admin/admin-modules.md`, `docs/07-admin/admin-nav.md`

* Shell: `(auth)` / `(dashboard)`, `MainLayout`, sidebar colapsable, `nav-config.ts`, `PageShell`, `PropertyPageShell`, `PropertySubNav`, `ToastProvider`
* Auth v1: login `/login`, middleware, sesión JWT, logout, `TenantSwitcher`
* Toda operación vía NestJS API con cookie reenviada — sin acceso directo a Prisma

**Property CRUD** ✅

* Rutas: `/propiedades`, `/propiedades/crear`, `/propiedades/[id]`
* Server Actions + revalidación; archivar vía `isActive = false`

**PropertyListing CRUD** ✅

* Rutas: `/propiedades/[id]/publicaciones`, `/crear`, `/[listingId]`
* Transiciones de estado; cierre lógico (`CLOSED`)

**PropertyPrice CRUD** ✅

* Ruta: `/propiedades/[id]/publicaciones/[listingId]/precios`
* Tabla + SidePanel; badge «Principal» + acción «Marcar principal»

**PropertyImage CRUD** ✅

* Ruta: `/propiedades/[id]/imagenes`
* Grid + SidePanel; badge «Portada» + acción «Usar como portada»
* Metadata manual (`storageKey`, `url`, `altText`, `sortOrder`) — sin upload físico

**Publicabilidad web** ✅

* Panel checklist en `/propiedades/[id]` (regla espejo de Public API)
* Badges derivados: Publicada / Borrador comercial / Archivada
* Columna Web en publicaciones + enlaces «Ver en web» por operación

Pendiente admin: RBAC API (v1.1), configuración (usuarios/inmobiliaria/tenants), upload storage.

---

## Módulos Pendientes

### Migración Houzez → Valorar — **PUBLISH_MIGRATION_COMPLETED**

* Documentación: `docs/04-modules/houzez-migration.md`
* Rama: `feature/houzez-migration`
* Estado operativo: **`PUBLISH_MIGRATION_COMPLETED`** (ola `publish` del dump actual: **19/19** en production tenant `demo`)
* CLI: `npm run migration:houzez -- audit|dry-run|import` · prep local: `migration:houzez:prepare-images`
* **No ejecutar `import` sin pedido explícito nuevo.** El CLI advierte el cierre operativo; no hard-bloquea futuros borradores/pending.
* Piloto WP `5312` importado (idempotencia vía `MigrationSourceRef`)
* WP `10613` importada como `SALE`/`RESERVED` **sin** `PropertyPrice` → UI **“Consultar precio”**; filtros por precio la excluyen
* Pipeline imágenes: **`houzez-webp-v2`** — EXIF rotate → trim `edge-fill-v1` → fit 1600×1200 → WebP q82/e4
* Presentación: cards/covers/miniaturas 16:9 + `object-cover`; lightbox `object-contain` + fondo oscuro
* Gate localidad: Locality CABA resolved + allowlist (`Parque Avellaneda` CABA, `Ramos Mejía` Buenos Aires)
* `MIGRATION_MAX_PROPERTY_IMAGES=60` **solo** scope `migration-houzez`; producto/admin upload sigue en **30**
* Fuera de alcance ahora: `draft` / `pending` / `expired` del dump — **no** iniciar sin auditoría read-only nueva
* Checkpoint Neon documentado histórico: `checkpoint-pre-houzez-cleanup` (pre-cleanup). **Pendiente manual:** crear/confirmar snapshot Neon **posterior** a las 19 importadas
* Upgrade imágenes piloto: `migration:houzez:upgrade-pilot-images`

### Auth Foundation v1.1 (RBAC API)

* Aplicar `RolesGuard` + `@Roles()` en endpoints admin según matriz RBAC
* `PropertyAccessGuard` (dominio Property) — futuro

### Foundation (campos futuros)

* `TenantSetting.facebookUrl`, `TenantSetting.instagramUrl`, `TenantSetting.linkedinUrl` (redes ya en schema; UI parcial)

### Public Web (`apps/web`)

* Documentación: `docs/06-web/public-web-architecture.md`, `public-web-ui.md`, `component-inventory.md`, `frontend-roadmap.md`
* Fase 1 ✅: App Router `(site)`, Header (7 ítems + menú hamburguesa), Footer, TailwindCSS v4, Geist, metadata/OG/robots, branding vía env, placeholders de rutas
* Fase 2 ✅: Home (hero, buscador UI, destacadas/recientes vía Public Property API, categorías), `PublicPropertyCard`, branding real (`public/brand/`), `@repo/shared-types`
* Fase 3 ✅: Listado `/propiedades` (filtros sidebar/drawer, URL sync, paginación, empty/loading states, SEO dinámico)
* Fase 4 ✅: Detalle `/propiedades/[slug]` (galería, precio, features, descripción, mapa placeholder, relacionadas, `ListingTypeSwitcher`, metadata dinámica)
* Fase 6 ✅: SEO & production hardening (sitemap dinámico, robots, JSON-LD Organization/RealEstateListing/BreadcrumbList, metadata OG/canonical por página, manifest, security headers, error boundary global)
* Pendiente Fase 5+: Emprendimientos completos, performance (Fase 7)

Roadmap frontend: `docs/06-web/frontend-roadmap.md`

### Property Complete MVP (foco actual)

Documentación: `docs/04-modules/property-complete-mvp.md`

| Fase | Alcance | Prioridad | Estado |
| ---- | ------- | --------- | ------ |
| A | Features end-to-end (seed, CRUD, assignment, admin tab, web) | P0 | ⏳ |
| B | Ficha técnica completa (admin + public DTO + web) | P0 | ⏳ |
| C | Storage + galería (upload, portada, reorder, delete) | P0 | ⏳ |
| D | Publicación (checklist, validaciones soft, slug server-side) | P1 | ⏳ |
| E | Buscador avanzado (features, condition, más filtros) | P2 | ⏳ |

Foundation ya implementado: Property, PropertyListing, PropertyPrice, PropertyImage API; Public API; admin CRUD + publicabilidad; web Fases 1–6.

### Property Domain v1 (Foundation — completado)

* Property API Foundation — ✅
* PropertyListing API Foundation — ✅
* PropertyPrice API Foundation — ✅
* PropertyImage API Foundation (metadata) — ✅
* Public Property API — ✅
* UI admin Property Domain v1 — ✅ (shell + CRUD + publicabilidad + multi-operación + auth v1)

Pendiente post-MVP: RBAC API, configuración admin, dashboard, `PropertyAgentAccess`.

Roadmap técnico API: `docs/09-roadmap/property-api-roadmap.md`

### Development Domain D1 (Emprendimientos) ✅

* Entidad independiente de Property: `Development`, `DevelopmentImage`, `DevelopmentFeatureAssignment`, `DevelopmentTypology`
* API admin: `/developments`, `/development-images`, `/developments/:id/features`, `/development-typologies`
* API pública: `/public/developments`
* Admin UI: `/emprendimientos` (listado, ficha ejecutiva, tabs Datos/Comercialización/Características/Imágenes/Tipologías)
* Web: `/emprendimientos`, `/emprendimientos/[slug]`
* Orden editorial: `Development.sortOrder` (migración `202608210001_development_sort_order`)
* Migración de datos: `docs/04-modules/developments-data-migration.md` — lote `local-developments-v1` importado (16 emprendimientos / 87 imágenes) con `--target=production` explícito (tenant `demo`, bucket `valorarinmuebles-images-prod`, Neon auditado)
* Migración schema: `202607020004_development_foundation`
* Documentación: `docs/03-database/development-domain.md`, `docs/04-modules/developments.md`

### Lead Domain v1 (lógica de negocio)

* API / Services / Controllers
* UI admin y formularios web
* Consolidación de contactos (`Client`, `LeadInterest`) — futuro

### Infraestructura de desarrollo local ✅

* Puertos: web **3000**, admin **3001**, api **3002**
* `npm run dev` (Turbo) levanta web + admin + api
* Frontends: default `API_URL=http://localhost:3002`
* API: `DATABASE_URL` obligatorio; `import "dotenv/config"` en bootstrap; Swagger en `/api/docs`
* Plantillas: `apps/*/.env.example`

Documentación: `docs/02-architecture/monorepo.md`, READMEs de cada app.

---

## Convenciones

* Base de datos en inglés.
* Código en inglés.
* Interfaz de usuario en español.
* Arquitectura multi-tenant desde el inicio.
* Todo cambio estructural debe documentarse.
