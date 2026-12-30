# Properties Module

> **G2-PROPERTY-CLOSE (2026-12-28):** la UAT humana del flujo de Propiedades fue aprobada por el operador. El contrato comercial y web vigente es [property-commercial-publication.md](property-commercial-publication.md); las descripciones anteriores de pausa/activación acopladas son históricas. Las migraciones aprobadas están aplicadas sólo en Neon Development original (47/47). El alcance técnico y límites de cobertura se registran en [el informe de cierre](../09-roadmap/g2-property-close-report.md).

> G2-COM-01 (migración no aplicada): las reglas nuevas de estados comerciales y publicación web se especifican en [property-commercial-publication.md](property-commercial-publication.md). Las reglas anteriores de activación acoplada y pausa automática describen la versión previa.

Versión: v1 (migrada)

## Objetivo

Administrar inmuebles comercializables dentro de un tenant.

**Evolución funcional V2 (aprobada, no implementada):** las definiciones DEF-01–DEF-12,
incluidos tipos, subtipos, edificio, multimedia y alta guiada, están en
[`real-estate-v2-functional.md`](./real-estate-v2-functional.md); alternativas,
compatibilidad y gates en
[`../09-roadmap/real-estate-v2-technical-plan.md`](../09-roadmap/real-estate-v2-technical-plan.md).
Las reglas y campos descritos a continuación documentan el contrato vigente; la
aprobación funcional no autoriza modificaciones de esquema o API.

---

## Modelo de datos

GEO-08C: el código postal es manual y opcional en Property y Development.
Seleccionar una localidad, buscar una dirección o confirmar coordenadas no lo
completa. La API persiste únicamente el código enviado explícitamente; una edición
de ubicación sin código postal conserva el valor ya guardado. Los códigos del
catálogo y de los inmuebles existentes se preservan. Ver
[`geo-08c-postal-code.md`](../08-geo/geo-08c-postal-code.md).

GEO-09 preparado: barrio/zona `Neighborhood` y subbarrio/sector
`SubNeighborhood` son niveles opcionales V2 bajo una localidad activa;
las nuevas selecciones requieren ancestros activos y la API valida cada FK.
Las ubicaciones históricas conservan sus IDs y siguen consultables por ID.

```txt
Property
│
├── PropertyListing
│      └── PropertyPrice
├── PropertyImage
├── PropertyFeatureAssignment → PropertyFeature (global)
└── PropertyAgentAccess
```

Documentación técnica: `docs/03-database/property-domain.md`

---

## API (NestJS)

Estado: Foundation — entidades `Property`, `PropertyListing`, `PropertyPrice`, `PropertyImage` y Public API implementadas.

### Property

Ruta base admin: `/properties`

| Método | Ruta | Descripción |
| ------ | ---- | ----------- |
| POST | `/properties` | Crear propiedad |
| GET | `/properties?tenantId=` | Listar por tenant |
| GET | `/properties/list` | Read model compacto, paginado y acotado por tenant efectivo/visibilidad (P1.3B) |
| GET | `/properties/:id?tenantId=` | Detalle |
| GET | `/properties/:id/detail-context` | Contexto de lectura de ficha, con tenant efectivo y visibilidad del detalle |
| PATCH | `/properties/:id?tenantId=` | Actualizar |
| DELETE | `/properties/:id?tenantId=` | Archivar (`isActive = false`) |

Reglas implementadas:

* `tenantId` obligatorio en operaciones (query DTOs validados).
* `createdById` obligatorio al crear; debe pertenecer al tenant.
* Existencia de `tenantId` validada antes de crear.
* `slug` único por tenant.
* `internalCode` único por tenant (cuando está definido); `""` → `null`.
* Borrado lógico mediante `isActive = false`.
* Listados filtrados por `tenantId` (opcional `isActive`).
* Escrituras con defensa en profundidad (`id` + `tenantId` en update; archive conserva `updateMany` tenant-scoped).
* Errores Prisma traducidos: `P2002` → 409, `P2003` → 400, `P2025` → 404.
* Respuestas tipadas con `PropertyResponseDto`.
* El listado incluye `listingTypes: PropertyListingType[]` como proyección compacta de las operaciones configuradas por propiedad. No incluye precios ni estados de listing y evita consultas por fila.

### Contexto de lectura de ficha (P1.1)

`GET /properties/:id/detail-context` conserva `JwtAuthGuard`, `TenantGuard`,
`PermissionsGuard`, `property.read` y el filtro de `PropertyAccessService.buildListWhere`
del detalle existente (creador, asignado, acceso compartido, políticas y SUPER_ADMIN).
Devuelve Property con el DTO existente, operaciones con sus precios y checklist,
`imageCount`, `hasCoverImage` y `featureCount`. No devuelve galería ni asignaciones
completas. Cada relación de negocio se filtra por el tenant efectivo.

El repositorio carga las relaciones en lote; el servicio calcula cada checklist con
`evaluateListingPublishability`, sin nuevas consultas por listing. Una llamada Prisma
con relaciones **no equivale a una sola sentencia SQL**: la estrategia del cliente
puede ejecutar varias consultas agrupadas, sin crecimiento por listing.

Admin comparte explícitamente la promesa mediante `React.cache` en el render/request
servidor, con transporte `no-store`. No existe caché persistente entre usuarios o
tenants. Desde G1-SUP-04, Datos generales reúne usuarios, catálogo, asignaciones
y Comercialización desde el mismo contexto; Imágenes conserva la galería.
Las rutas índice históricas de Características y Comercialización redirigen a
sus secciones de Datos generales; las rutas específicas de operaciones/precios
continúan vigentes. Los builders de snapshot, publicabilidad, labels y URLs siguen
siendo los existentes. Cambios posteriores disparan las mismas revalidaciones que antes.

Medición reproducible y límites: [Performance P1.1](../09-roadmap/property-detail-performance-p1-1.md).

### Guardado diferencial de ficha (P1.2)

Edición Admin envía únicamente cambios normalizados respecto del snapshot del
formulario, sin `isActive`. Campos opcionales vaciados se expresan como `null`,
nunca como `undefined`; el API conserva strings vacíos donde el dominio los admite.
Create mantiene su contrato. Cuando cambia GEO, se envía su unidad jerárquica
(provincia/localidad/barrio y override postal) para conservar validaciones y defaults.

PATCH conserva autenticación, tenant y política de edición. Slug, código y
asignado sólo consultan validaciones dependientes cuando cambian; GEO se resuelve
cuando cambian IDs o hay textos legacy enviados que necesitan canonicalización.
Update devuelve el mismo `PropertyResponseDto` con relaciones desde la operación
tenant-scoped, sin segunda llamada explícita del repositorio a `findById`.

Atributos específicos sin cambios no disparan PUT. Con cambios se mantiene
PATCH → PUT replace transaccional y su validación existente. Las Server Actions
revalidan listado/detalle/características y devuelven el árbol RSC actualizado;
edición no agrega otro `router.refresh()`.

Medición, concurrencia y evidencia UI: [Performance P1.2](../09-roadmap/property-write-performance-p1-2.md).

### Contrato Property List (P1.3A)

Fuente canónica: [Property List](./property-list-contract.md). Define la matriz de
publicabilidad (incluido CLOSED con precio opcional), los siete filtros de atención,
capacidades por fila y el contrato de `GET /properties/list`.
P1.3A alinea la regla compartida y adapta las claves Dashboard → Admin;
P1.3B implementa el endpoint paginado. P1.3C integra el listado Admin con
filtrado y paginación server-side; ver [P1.3C](../09-roadmap/property-list-admin-p1-3c.md).

### Read model paginado (P1.3B)

`PropertyListController` se registra antes del controller con `:id` y conserva
los guards JWT/tenant/permisos, `property.read` y transporte `private, no-store`.
Service abre snapshot `REPEATABLE READ`; `PropertyAccessService` resuelve las
políticas y el predicado de visibilidad con `@repo/rbac`. Repository usa SQL
parametrizado: universo autorizado, contadores, filtros, orden estable, clamp de
página y proyección compacta. Comparte `PaginatedResponse<T>` con shared-types.
Sólo los hechos de la página llegan a Node para capacidades y URL pública.
El contrato array de `GET /properties` permanece vigente.

Integración, medidas reales y límites: [P1.3B](../09-roadmap/property-list-read-model-p1-3b.md).

### PropertyListing

Ruta base admin: `/property-listings`

| Método | Ruta | Descripción |
| ------ | ---- | ----------- |
| POST | `/property-listings` | Crear publicación |
| GET | `/property-listings?tenantId=` | Listar por tenant |
| GET | `/property-listings/:id?tenantId=` | Detalle |
| PATCH | `/property-listings/:id?tenantId=` | Actualizar |
| DELETE | `/property-listings/:id?tenantId=` | Cerrar (`status = CLOSED`) |

Reglas implementadas:

* `tenantId` y `propertyId` obligatorios al crear.
* La Property debe existir y pertenecer al mismo tenant.
* No se puede crear ni activar un listing si `Property.isActive = false` (propiedad archivada).
* Un solo listing por `listingType` (SALE, RENT, TEMPORARY_RENT) por Property (`@@unique([propertyId, listingType])`).
* Listings `CLOSED` no se reemplazan con un registro nuevo: se reactivan (`CLOSED → ACTIVE`).
* `status` default: `DRAFT`.
* Alta Admin: estado seleccionable en el sidepanel compartido. `CLOSED` se guarda desde `DRAFT` sin publicación previa; `ACTIVE` requiere primero precios y checklist de activación; `RESERVED` pasa por `ACTIVE` para respetar las transiciones existentes. En un alta de propiedad sin imágenes se ofrecen borrador y cierre, y la activación queda disponible tras completar la ficha.
* Borrado lógico: `DRAFT` / `ACTIVE` / `PAUSED` / `RESERVED` → `CLOSED` (no borrado físico).
* Transiciones de estado validadas en Service (`DRAFT → ACTIVE → PAUSED / RESERVED → CLOSED → ACTIVE`).
* `publishedAt` se asigna en la primera activación; se conserva en reactivaciones.
* `closedAt` se asigna al cerrar; vuelve a `null` al reactivar (`CLOSED → ACTIVE`).
* No se puede activar (`→ ACTIVE`) sin al menos un `PropertyPrice` asociado.
* Listados filtrados por `tenantId` (opcional `propertyId`, `listingType`, `status`).
* Escrituras multi-tenant safe (`updateMany` + `tenantId`).
* Respuestas tipadas con `PropertyListingResponseDto`.

### PropertyPrice

Ruta base admin: `/property-prices`

| Método | Ruta | Descripción |
| ------ | ---- | ----------- |
| POST | `/property-prices` | Crear precio |
| GET | `/property-prices?tenantId=&listingId=` | Listar por tenant y listing |
| GET | `/property-prices/:id?tenantId=` | Detalle |
| PATCH | `/property-prices/:id?tenantId=` | Actualizar |
| DELETE | `/property-prices/:id?tenantId=` | Eliminar (borrado físico) |

Reglas implementadas:

* `tenantId` y `listingId` obligatorios al crear.
* El `PropertyListing` debe existir y pertenecer al mismo tenant.
* Un precio por moneda y listing (ARS/USD), protegido por API y por índice único tras aplicar G1-SUP-02; `label` previo se conserva.
* Exactamente un `isPrimary = true` por listing cuando existen precios; al marcar uno como principal, los demás pasan a `isPrimary = false` (transacción Prisma).
* El primer precio del listing queda automáticamente como `isPrimary = true`.
* Al desmarcar el principal (`isPrimary: false`): promoción automática de otro precio si existen alternativas; rechazado si es el único precio.
* `amount` debe ser mayor que 0; `currency` obligatorio (`ARS` o `USD`).
* Borrado físico permitido en Foundation.
* No se puede eliminar el único precio si el listing está `ACTIVE`, `PAUSED` o `RESERVED`.
* Permitido eliminar el único precio si el listing está `DRAFT` o `CLOSED`.
* Al eliminar el precio principal, se promueve automáticamente otro del mismo listing (transacción Prisma).
* DELETE devuelve snapshot del precio eliminado (estado pre-borrado).
* Listados filtrados por `tenantId` y `listingId`.
* Escrituras multi-tenant safe (`updateMany` / `deleteMany` + `tenantId`).
* Respuestas tipadas con `PropertyPriceResponseDto`.

### PropertyImage

Ruta base admin: `/property-images`

| Método | Ruta | Descripción |
| ------ | ---- | ----------- |
| POST | `/property-images` | Crear imagen (solo metadata) |
| GET | `/property-images?tenantId=&propertyId=` | Listar por tenant y propiedad |
| GET | `/property-images/:id?tenantId=` | Detalle |
| PATCH | `/property-images/:id?tenantId=` | Actualizar metadata |
| DELETE | `/property-images/:id?tenantId=` | Eliminar (borrado físico) |

Reglas implementadas:

* `tenantId` y `propertyId` obligatorios al crear.
* La Property debe existir y pertenecer al mismo tenant.
* No se puede crear imagen si `Property.isActive = false` (propiedad archivada).
* `storageKey` obligatorio al crear (storage agnóstico; sin upload físico en Foundation).
* Una sola `isCover = true` por Property; al marcar una como portada, las demás pasan a `isCover = false` (transacción Prisma).
* La primera imagen de la Property queda automáticamente como `isCover = true`.
* Al eliminar la portada, se promueve automáticamente la imagen más antigua restante; si no quedan imágenes, ninguna portada.
* `sortOrder` persistido; reordenamiento drag & drop pendiente.
* Borrado físico permitido en Foundation.
* DELETE devuelve snapshot de la imagen eliminada (estado pre-borrado).
* Listados filtrados por `tenantId` y `propertyId`.
* Escrituras multi-tenant safe (`updateMany` / `deleteMany` + `tenantId`).
* Respuestas tipadas con `PropertyImageResponseDto`.

Pendiente: upload físico, storage providers (R2/S3/Supabase), signed URLs, compartición, guards JWT, slug autogenerado.

### Public API

Ruta base: `/public/properties`

| Método | Ruta | Descripción |
| ------ | ---- | ----------- |
| GET | `/public/properties?tenantId=` | Listado público paginado |
| GET | `/public/properties/featured?tenantId=` | Destacadas (`isFeatured = true`) |
| GET | `/public/properties/:slug?tenantId=` | Detalle por slug |

Sin JWT. Solo lectura.

Regla de publicación (todas las rutas):

* `Property.isActive = true`
* Al menos un `PropertyListing` web-visible: `ACTIVE` con precio principal, o `RESERVED` / `CLOSED` (precio opcional)
* Imagen portada (`PropertyImage.isCover = true`)

Filtros en listado:

* `tenantId`, `listingType`, `propertyType`, `city`, `neighborhood`
* `priceMin`, `priceMax`, `currency`
* `bedrooms`, `bathrooms` (mínimo)
* `page`, `limit`

Respuesta pública (`PublicPropertyCardDto` / `PublicPropertyDetailDto`):

* Expone: `id`, `slug`, `title`, `description`, `propertyType`, `city`, `neighborhood`, `coverImage`, `price`, `currency`, `bedrooms`, `bathrooms`, `totalArea`, `listingType`, `listingStatus`
* Detalle incluye además: `province`, `country`, `latitude`, `longitude`, listing activo, galería completa, features asignadas activas
* No expone: `tenantId`, `createdById`, `internalCode`, `street`, `streetNumber`, datos de agentes, campos de enriquecimiento Google

Pendiente: resolución de tenant por dominio/header, sitemap, SEO metadata, frontend Next.js.

Documentación técnica API: `docs/09-roadmap/property-api-roadmap.md`

---

## Publicaciones soportadas

| UI                  | listingType    |
| ------------------- | -------------- |
| Venta               | SALE           |
| Alquiler            | RENT           |
| Alquiler temporario | TEMPORARY_RENT |

Una propiedad puede tener varias publicaciones simultáneas (una por tipo).

### Publicación por operación — refinamiento local 2026-10-08

POST/PATCH/DELETE de PropertyListing requieren los permisos existentes de edición
`property.update.own/any` y autorización sobre la Property padre mediante
`PropertyAccessService` (tenant efectivo, creador, asignado, acceso compartido y
políticas). No se agregan roles ni permisos.

Comercialización ofrece Publicar para DRAFT, Reactivar publicación para PAUSED y
Pausar publicación para ACTIVE. Cada acción abre el SidePanel de esa operación;
Editar y Cerrar se conservan. Antes de guardar hacia ACTIVE se evalúan Property
activa, imagen, portada y precio principal de la operación, con errores/enlaces
para completar faltantes. La validación definitiva permanece en API. Restaurar
Property no reactiva listings automáticamente.

El contexto de detalle agrega `canEdit` calculado por API. Después de mutar un
listing se actualizan fila, encabezado e indicadores y se solicita invalidación
Web. Implementación, pruebas y límite del UAT en
`docs/09-roadmap/property-listing-publication-fix.md`.

---

## Información física (Property)

| Campo UI            | Campo DB        |
| ------------------- | --------------- |
| Tipo de inmueble    | propertyType    |
| Condición           | condition       |
| Activa              | isActive        |
| URL pública         | slug            |
| Código interno      | internalCode    |
| Dirección           | street, streetNumber, floor, apartment |
| Ubicación           | neighborhood, city, province, country, postalCode, latitude, longitude |
| Geocoding (admin)   | googlePlaceId, formattedAddress, geocodeSource, geocodeAccuracy |
| Metros totales      | totalArea       |
| Metros cubiertos    | coveredArea     |
| Metros descubiertos | uncoveredArea   |
| Frente del terreno  | lotFront        |
| Fondo del terreno   | lotDepth        |
| Ambientes           | rooms           |
| Dormitorios         | bedrooms        |
| Baños               | bathrooms       |
| Toilettes           | halfBathrooms   |
| Cocheras            | parkingSpaces   |
| Antigüedad          | yearBuilt       |
| Orientación         | orientation     |
| Disposición         | layout          |
| Luminosidad         | brightness      |

### Tipos de inmueble (UI → propertyType)

| UI              | propertyType  |
| --------------- | ------------- |
| Casa            | HOUSE         |
| Departamento    | APARTMENT     |
| PH              | PH            |
| Oficina         | OFFICE        |
| Local           | COMMERCIAL    |
| Galpón          | WAREHOUSE     |
| Industrial      | INDUSTRIAL    |
| Terreno         | LAND          |
| Campo           | FIELD         |
| Cochera         | GARAGE        |
| Casa quinta     | COUNTRY_HOUSE |
| Otro            | OTHER         |

### Condición (UI → condition)

| UI               | condition           |
| ---------------- | ------------------- |
| A estrenar       | NEW                 |
| En construcción  | UNDER_CONSTRUCTION  |
| Excelente estado | EXCELLENT           |
| Muy bueno        | VERY_GOOD           |
| Bueno            | GOOD                |
| Regular          | REGULAR             |
| A refaccionar    | TO_RENOVATE         |

---

## Información comercial (PropertyListing + PropertyPrice)

| Campo UI  | Campo DB                         |
| --------- | -------------------------------- |
| Operación | listingType                      |
| Estado    | status                           |
| Precio    | PropertyPrice.amount             |
| Moneda    | PropertyPrice.currency           |
| Expensas  | expensesAmount, expensesCurrency |
| Destacado | isFeatured                       |

Hasta dos precios por publicación (ARS/USD), uno por moneda; uno marcado como `isPrimary`. La etiqueta histórica sigue visible, sin permitir que distinga nuevas monedas repetidas.

---

## URLs públicas (SEO)

Patrón: `/propiedades/{slug}`

* `slug` único por tenant.
* Generado automáticamente al crear la propiedad.
* Estable tras publicación.

### Refinamiento Admin de Datos (octubre 2026)

Alta compatible: POST permite omitir `slug` para generarlo a partir del título;
los clientes que envían slug explícito conservan validación y conflicto existentes.
La API resuelve sufijos `-2`, `-3`, etc. dentro del tenant, protegida por el unique
existente y reintento sólo ante colisión de slug. Admin muestra una vista previa
readonly (el sufijo definitivo se resuelve al guardar). En edición conserva el
slug persistido incluso al cambiar título; no agrega regeneración ni redirects.

Identificación ordena título, slug/tipo, código interno y condición. Autoría y
asignación conservan sus reglas en un card Responsables independiente. Slug y
código incluyen copiar con feedback accesible.

Cantidades Admin existentes: enteros 0..2147483647; plantas nuevas 1..999; superficies excepto total/frente/fondo: 0..99999999,99; total ampliada en G1-SUP-02 a 0..999999999999,99 m²,
dos decimales (Decimal(10,2)), coma o punto sin separadores de miles. Año calendario:
cuatro dígitos, 1800..2100. Vacíos siguen representando ausencia/limpieza explícita.
Piso, calle/número, departamento y código postal siguen siendo texto. No se cambia
el contrato numérico API ni las columnas. P1.2 compara valores normalizados para
no enviar diferencias de formato ni modificar slug/GEO/coordenadas accidentalmente.

**D1 — mapa Admin:** Leaflet 1.9 / React-Leaflet 5 (mismas versiones que Web),
tiles y atribución OpenStreetMap compartidos. Editor específico con carga dinámica
sin SSR debajo de Ubicación: click, marcador arrastrable y entrada manual accesible.
Sin coordenadas, muestra Argentina de referencia sin asignar un punto por defecto.
Los ajustes son un borrador local; `Confirmar ubicación` aplica ambas coordenadas
al formulario, redondeadas explícitamente a siete decimales. `Cancelar ajuste`
restaura el último punto del formulario. Sólo guardar persiste el PATCH diferencial;
no se alteran dirección, GEO, origen geográfico ni slug. Errores de mapa permiten
seguir con entrada manual. D2 agrega búsqueda explícita sin alterar el contrato
de confirmación de D1.

**D2 — búsqueda manual Geoapify:** `POST /properties/location-search` en alta
(`property.create`) y `POST /properties/:id/location-search` en edición
(`property.update.own/any` y política de edición de la propiedad). JWT y tenant
efectivo obligatorios. Sólo calle, altura, localidad, provincia, barrio opcional
y CP se envían al adaptador servidor; país restringido a Argentina. En CABA el
barrio del catálogo es Locality y la ciudad para búsqueda es CABA. La respuesta
contiene hasta cinco puntos sugeridos con granularidad y advertencias; ni buscar
ni seleccionar actualizan la propiedad. El mapa muestra sugerencias como borrador
separado y exige Confirmar ubicación antes de Guardar. Sólo se persisten las
coordenadas diferenciales existentes, sin modificar campos postales ni enums
históricos de origen/precisión. Sin búsquedas por tecla.

El adaptador lee `GEOAPIFY_API_KEY` únicamente del entorno API, con timeout,
límite de tamaño y errores sanitizados. Límites de cortesía por proceso
(usuario/tenant/global) sin tablas ni Redis; no son una cuota global garantizada
entre réplicas o reinicios. La cuota efectiva del proveedor y la monitorización
operativa son necesarias antes de aumentar el volumen. RealData continúa
bloqueando todos los POST de búsqueda. No hay migración ni caché persistente.

---

## Imágenes (PropertyImage)

* Portada (`isCover`)
* Galería con orden manual (`sortOrder`)
* Storage agnóstico (R2, S3, Supabase)

---

## Características

Catálogo global (`PropertyFeature`). El tenant asigna vía `PropertyFeatureAssignment`.

### Generales (`GENERAL`)

Apto crédito, Apto profesional, Uso comercial

### Servicios (`SERVICE`)

Agua corriente, Gas natural, Cloacas, Internet

### Ambientes (`ROOM`)

Living, Comedor, Jardín, Patio, Lavadero

### Amenities (`AMENITY`)

Pileta, Parrilla, Quincho, Seguridad, Aire acondicionado

Solo `SUPER_ADMIN` gestiona el catálogo global.

### Atributos específicos por tipo

Los atributos específicos se agregan mediante configuración de UI + `PropertyFeatureAssignment`, evitando campos ad hoc por cada tipo.

Para `Cochera` (`GARAGE`) el admin muestra **Tipo de cochera** con selección múltiple:

* Fija
* Móvil
* Superior
* Cubierta
* Semicubierta
* Descubierta
* Planta Baja (PB)
* Subsuelo

Estas opciones se guardan como features globales (`cochera-*`) asignadas a la propiedad. La web pública expone el mismo grupo como filtro dinámico cuando `propertyType = GARAGE`.

---

## Ownership y compartición

**Creador:** `createdById` en cada propiedad.

**Compartición:** `PropertyAgentAccess` con `canView` / `canEdit`. Otorgado por `TENANT_ADMIN`.

---

## Permisos

### AGENT

* Crear propiedades.
* Ver y editar propias.
* Ver y editar compartidas según `PropertyAgentAccess`.

### TENANT_ADMIN

* Ver todas las propiedades del tenant.
* Administrar agentes.
* Compartir propiedades (`PropertyAgentAccess`).

### SUPER_ADMIN

* Acceso global.
* Gestionar catálogo `PropertyFeature`.

---

## Web pública

* Lista propiedades con `isActive = true` y `PropertyListing` con `status = ACTIVE` (con precio principal), `RESERVED` o `CLOSED` a nivel tenant. `CLOSED` conserva su valor canónico y la UI lo etiqueta por operación: Vendida (`SALE`) o Alquilada (`RENT` / `TEMPORARY_RENT`).
* Detalle por `slug` de la propiedad.
* Filtros por tipo, condición, operación, ubicación, precio y características.
* Si el tipo seleccionado es `Cochera`, muestra el filtro **Tipo de cochera** y filtra por slugs de `PropertyFeatureAssignment`.
* Listados recientes, sitemap e ISR ordenados por `updatedAt`.
* No depende del agente creador.
