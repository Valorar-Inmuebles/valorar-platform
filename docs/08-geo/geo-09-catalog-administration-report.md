# GEO-09 — Administración del catálogo geográfico

## VAL-INTEGRATION-UAT-02 — Presentación de comunas CABA (2026-12-20)

El listado SU de departamentos de Capital Federal presenta cada comuna con
los nombres de todas sus `Locality` V2 oficiales vinculadas, obtenidos de la
relación existente. La búsqueda admite nombre o número de comuna y nombre de
barrio; el orden por nombre y las opciones del filtro dependiente siguen el
orden numérico de comunas antes de paginar. El filtro también muestra los
barrios asociados y permite encontrarlos por nombre; su `EditableCombobox`
respeta el orden numérico recibido sin cambiar la ordenación por defecto de
otros selectores. El catálogo reutiliza
`formatGeoLabel` de Property/Development para mostrar localidades y barrios
con capitalización normal, sin alterar nombres almacenados ni valores de edición.
Fuera de CABA se conservan consultas y opciones previas. No hay cambios de
datos, esquema, migraciones ni formularios inmobiliarios.

## UAT-FIX-01 — Filtros dependientes (2026-12-20)

La página transmite `level` al estado de navegación: seleccionar un país en
Localidades ya no vuelve a Países. La URL conserva pestaña, búsqueda, orden y
filtros; al cambiar un padre se limpian únicamente sus descendientes y la
página vuelve a 1. El `parentId` se recalcula según el nivel activo (CABA usa
Comuna → Barrio oficial → Zona; V1 usa Provincia). La API permite acotar las
cinco pestañas dependientes por país antes de seleccionar provincia. Con país único, el
`EditableCombobox` se autoselecciona en las pestañas dependientes; Buscar,
Limpiar filtros, orden y paginación conservan la pestaña activa. No se cambiaron
datos, esquema, migraciones ni permisos.

Se corrigieron los fixtures de dos pruebas Property de la suite anterior:
«B-geo» ahora simula la jerarquía completa al cambiar ubicación y conserva el
código postal manual; «Datos» incluye los permisos del usuario autenticado.
Suite Admin **292/292**, API GEO focalizada **27/27**, typecheck API/Admin,
ESLint focalizado y build Admin aprobados. Pruebas de navegación montada cubren
seis pestañas, autoselección, jerarquía CABA/V1, búsqueda, limpieza, orden y
paginación. Sin escrituras de catálogo ni commit/push.

## GEO-09-APPLY — Development original (2026-12-20)

Con autorización expresa del operador, respaldo `geo-09-pre-apply-20261220`
(`br-dawn-voice-ac9yz5w8`, READY, padre correcto y contenido verificado
directamente en Neon por el operador), se repitió el preflight protegido de
solo lectura. Confirmó proyecto `square-lab-71259415`, branch
`br-hidden-mud-ach3itrr`, endpoint `ep-super-glade-ac3ywgv7`, `neondb.public`,
43 migraciones aplicadas, 33.590 `Locality` (13.214 V2 y 20.376 V1),
10 `Neighborhood` y 0 `SubNeighborhood`. Prisma detectó 44 migraciones
locales y **sólo** `202612200001_geo_catalog_basic_admin` pendiente.

Se ejecutó una sola vez `npm run db:dev:migrate:deploy -w api` con el wrapper
protegido hacia el endpoint Development directo. Prisma aplicó únicamente esa
migración; `npm run db:dev:migrate:status -w api` confirmó **44/44**, esquema
actualizado y ninguna pendiente. El postflight de solo lectura
`npm run db:dev:geo-catalog-postflight -w api` verificó identidad y checksum
del SQL aplicado (`fa9cdccc3fa1a6e120cee7570a1c55542b277abc66bfb3d5a53463a84e946e43`),
dos columnas `isActive NOT NULL DEFAULT true`, 44 migraciones exitosas y
`GeoCatalogOperation` vacía. Persisten 33.590 localidades (13.214 V2,
20.376 V1 visibles), 10 barrios/zonas, 0 subbarrios y 0 registros inactivos;
las 48 localidades oficiales CABA y sus 6 zonas Palermo / 4 Belgrano
mantienen la huella preexistente por ID/slug/departamento
`c931ba2770b25d08e6d11a4736022c49`. Las 9 referencias `Property`,
0 `Development` y 1 `RentalContract` a localidad permanecen válidas; cero
padres de localidad o barrio inválidos y cero referencias huérfanas en esos
vínculos. No se crearon registros de prueba ni se ejecutaron seeds/importaciones.

Con el esquema disponible, las rutas y acciones de escritura preparadas quedan
habilitadas para el SU global; JWT, rol `SUPER_ADMIN` y `tenantId=null` siguen
exigidos por la API y Admin, con pruebas focalizadas de guard para otros roles.
La UAT autenticada de altas, edición, estados y selectores Property/Development
queda pendiente de ejecución por un SU con sesión, sin datos de prueba persistentes.
Builds API/Admin, typecheck API/Admin, ESLint del nuevo postflight, 26 pruebas
API focalizadas, 14 pruebas Admin focalizadas GEO/selectores y `git diff --check`
aprobaron. API reconstruida e iniciada con el wrapper Development protegido
en `http://localhost:3002` (raíz 200, catálogo sin sesión 401); Admin
reconstruido e iniciado en `http://127.0.0.1:3014` (login 200, catálogo sin
sesión redirige 307). La suite completa Admin pasó
287/289 pruebas: fallaron dos expectativas de Property (`write-path.spec.ts`
«B-geo» y `detail-loaders.spec.ts` «Datos») que esperan flujos antiguos de
escritura/carga; los tests GEO/selectores Admin sí pasaron. No hubo commit,
push ni intervención en producción.

## Cierre operativo simplificado — antecedente anterior a la aplicación

Se prepararon rutas SU global protegidas de alta/edición/activación/desactivación
para Locality V2, Neighborhood y SubNeighborhood. La pantalla reutiliza las seis
pestañas existentes; «Nueva entidad» se habilita al elegir un padre acreditado,
el menú ofrece edición y cambio de estado con confirmación e impacto antes de
desactivar. En CABA «Barrio» escribe Locality y «Subbarrio / zona» escribe
Neighborhood bajo el barrio oficial, sin padre ficticio. V1 permanece de
consulta. Países, provincias y departamentos permanecen de consulta.

Las altas generan `slug`/`search` con `@repo/geo-text`; las ediciones mantienen
ID, slug y padre y rechazan parentescos enviados por el DTO. Se verifica
duplicado normalizado en el mismo padre y slug en el ámbito único vigente;
errores de unicidad/concurrencia devuelven conflicto. La creación registra en
una transacción serializable un `GeoExternalRecord` propio (`VALORAR_MANUAL`,
`externalId` igual al ID interno, sin inventar equivalencia de UTA/Georef), una
`GeoCorrespondence` pendiente y una `GeoCatalogOperation` con actor SU. Edición
y cambio de estado registran una operación mínima con actor. No hay DELETE ni
cascadas; desactivar conserva FKs e historial. Los selectores V1/V2 excluyen
inactivos y descendientes de padres inactivos; lecturas por ID para fichas
históricas conservan acceso. Los códigos postales de inmuebles permanecen
manuales y opcionales.

Migración aditiva **preparada, no ejecutada**:
`apps/api/prisma/migrations/202612200001_geo_catalog_basic_admin/migration.sql`.
Agrega `Locality.isActive`, `Neighborhood.isActive` (NOT NULL DEFAULT true)
y `GeoCatalogOperation` (ID, FK actor User RESTRICT, tipo/ID de entidad, acción,
fecha e índice). Sin backfill ni cambios de IDs, slugs o FKs existentes. El
backend detecta el esquema anterior y devuelve 503 solo en escrituras; los
listados/selectores siguen consultables. Admin oculta acciones hasta que el
esquema esté listo. La propuesta mayor original sigue documentada en
`docs/03-database/geo-09-lifecycle-proposal.md` sin eliminarse.

El selector compartido de Property/Development muestra barrios/zonas opcionales
fuera de CABA cuando existan y subbarrios/sectores opcionales bajo una zona
activa; ambos IDs se validan en API y se guardan en las FKs existentes.
La lectura por ID de un subbarrio histórico sigue disponible aunque esté
inactivo. No se transfiere código postal del catálogo al inmueble.

Preflight protegido de solo lectura: `npm run db:dev:geo-catalog-preflight -w api`.
Identidad confirmada: project `square-lab-71259415`, branch
`br-hidden-mud-ach3itrr`, endpoint `ep-super-glade-ac3ywgv7`, `neondb.public`;
43 migraciones aplicadas, 33.590 localidades (13.214 V2 y 20.376 V1),
10 Neighborhood y 0 SubNeighborhood. No existen aún los dos flags nuevos
ni `GeoCatalogOperation`; Department/SubNeighborhood sí tienen `isActive`.
La migración solo agrega dos columnas con default true (sin reescribir
identidades) y tabla/índice/FK de actor; no contiene INSERT, UPDATE, DELETE,
backfill ni nuevos cambios a los índices parciales GEO-07B.

**GO técnico para aplicar en Neon Development original**, sujeto a autorización
expresa posterior y a repetir el preflight inmediatamente antes del deploy.
**NO-GO operativo hasta aplicarla:** las escrituras responden 503 y Admin
permanece en consulta. No aplicar la migración en este gate.

Validación cierre: `prisma validate`, `prisma generate`, typecheck API/Admin,
ESLint focalizado, builds API/Admin, pruebas de API del catálogo/jerarquía/
regresiones Property y pruebas Admin de selectores/formularios, además de
`git diff --check`. Resultado: 66 pruebas focalizadas API pasaron (1 skip
preexistente), 52 pruebas Admin pasaron; Prisma, typecheck, lint y builds
aprobaron. Admin `/login` y API `/` HTTP 200; catálogo sin credenciales
HTTP 401. Preflight anterior sin escrituras. La UAT autenticada y las
verificaciones post-migración requieren autorización y aplicación posterior.

Archivos del cierre: `apps/api/prisma/schema.prisma`, migración
`202612200001_geo_catalog_basic_admin`, `apps/api/src/modules/geo/services/geo-catalog-write.service.ts`,
`dto/geo-catalog-write.dto.ts`, controlador y repositorios geo,
`apps/api/scripts/geo-catalog-preflight.ts`, services/DTOs geo de Property y
Development; Admin `components/platform/geo-catalog-manager.tsx`,
`components/property/property-location-fields.tsx`, forms Property/Development,
sus tipos/API actions y pruebas focalizadas. No se tocaron Web pública ni
producción; sin commit ni push.

## Gate previo de solo consulta (conservado)

- Navegación «Catálogo geográfico» dentro de Plataforma y ruta Admin exclusiva
  de SU global. El backend también exige JWT, `SUPER_ADMIN` y `tenantId=null`;
  las server actions repiten la comprobación. El tenant activo del switcher no
  delimita el catálogo global.
- Seis pestañas de consulta: países, provincias, partidos/departamentos/comunas,
  localidades, barrios y subbarrios/zonas. Búsqueda normalizada por nombre,
  filtros dependientes con `EditableCombobox`, conteo, orden por nombre/fecha,
  20 registros por página (máximo 50 en API), paginación en servidor y acciones
  contextuales de detalle. V1 se consulta mediante filtro separado, sin
  promoción; V2 queda predeterminado. No se cargan 33.590 localidades al cliente.
- Procedencia visible por registro, incluyendo estado de correspondencia
  pendiente/verificada/rechazada. Ausencia de referencia se distingue de
  «Catálogo histórico». Para CABA, «Barrios» muestra Locality V2 oficial y
  «Subbarrios / Zonas» muestra sus Neighborhood comerciales; la comuna sigue
  siendo el padre interno y filtro administrativo, sin padres ficticios.
- Panel de detalle con conteo de dependientes directos, propiedades,
  emprendimientos y contratos vinculados mediante FKs (SubNeighborhood no
  tiene FK directa desde RentalContract). Son indicadores de consulta, no
  autorizaciones de desactivación. Los vínculos históricos y datos existentes
  permanecen intactos.

## Límite estructural del gate previo de consulta

En ese gate no se habilitaron altas, ediciones ni desactivaciones: el esquema no podía
persistir estado activo en cuatro de los seis niveles, y no ofrece auditoría
general con responsable de operaciones geográficas. Usar `catalogStatus`,
`legacyVisible` o `GeoCorrespondence.reviewedById` como sustitutos sería
incorrecto. La propuesta de migración y las condiciones de seguridad están
en [`geo-09-lifecycle-proposal.md`](../03-database/geo-09-lifecycle-proposal.md).
El cierre simplificado arriba prepara esas rutas, con guard de disponibilidad
hasta aplicar su migración aditiva. No se promovieron V1, no se resolvieron
cuarentenas y no se aplicaron importaciones.

## Archivos principales

- API: `apps/api/src/modules/geo/{controllers/geo-catalog.controller.ts,
  services/geo-catalog.service.ts,repositories/geo-catalog.repository.ts,
  dto/geo-catalog-query.dto.ts,guards/global-geo-admin.guard.ts}`.
- Admin: `apps/admin/app/(dashboard)/plataforma/catalogo-geografico/page.tsx`,
  `apps/admin/components/platform/geo-catalog-manager.tsx`,
  `apps/admin/lib/api/geo-catalog*.ts`, `apps/admin/lib/api/types/geo-catalog.ts`
  y navegación de Plataforma.
- Tests: `apps/api/src/modules/geo/geo-catalog.spec.ts`.

## Verificación

8 pruebas focalizadas de catálogo (guard global, rechazo de rol/tenant, límites,
V1/V2, CABA, paginación/procedencia e impacto), 49 pruebas de regresión Admin
de Property/Development/geo, typecheck de API y Admin, ESLint focalizado,
builds API/Admin y `git diff --check` pasaron. Sin navegador autenticado
conectado para UAT visual; el Admin respondió HTTP 200 en `/login`, la API
HTTP 200 en `/` y la ruta protegida del catálogo respondió HTTP 401 sin sesión.

No se ejecutaron migraciones, seeds, escrituras persistentes ni operaciones en
producción; sin commit ni push.
