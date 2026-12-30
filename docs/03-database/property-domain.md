# Property Domain

> **Estado al cierre G2-PROPERTY-CLOSE (2026-12-28):** las tres migraciones de catálogo G2, superficies/precios y estados comerciales/publicación están aplicadas exclusivamente en Neon Development original (**47/47**). La UAT funcional de Propiedades fue aprobada por comunicación del operador. Los párrafos siguientes que dicen «preparada/pendiente» describen gates anteriores; la activación de reglas `ENFORCED` del catálogo y los tipos HOTEL/BusinessTransfer no están incluidos en este cierre.

> Evolución G2-COM-01 (migración preparada, pendiente de aplicación): ver [estados comerciales y publicación independiente](../04-modules/property-commercial-publication.md). `publicationEnabled Boolean @default(false)`, `publicationDecidedAt DateTime?` y `SUSPENDED` se incorporan a `PropertyListing` sin cambiar `Property.isActive` ni relaciones.

> Esta es la representación persistida vigente. La evolución funcional aprobada
> (schema y catálogo inicializados en Neon Development original, sin habilitación funcional) está en
> [`../04-modules/real-estate-v2-functional.md`](../04-modules/real-estate-v2-functional.md);
> alternativas y gates en
> [`../09-roadmap/real-estate-v2-technical-plan.md`](../09-roadmap/real-estate-v2-technical-plan.md).
>
> G2 (2026-12-21): schema y migración **aplicados sólo en Development**, con metadatos G2 inicializados y `ruleState=LEGACY`, sin cambio de contrato; la descripción v1 siguiente conserva la semántica funcional vigente y describe los demás ambientes no migrados. `Property.subtypeId?` y metadatos aditivos del catálogo están descritos en `real-estate-v2-g2-catalog-proposal.md`. No se incorporó HOTEL al enum por impacto en validación API.

Versión: v1 (migrada)

Estado: migrado (`202606150001_property_foundation`).

---

## Concepto

`Property` representa un inmueble físico.

La comercialización se modela mediante `PropertyListing`.

Los precios se modelan mediante `PropertyPrice`.

Las características usan un catálogo global `PropertyFeature` asignado vía `PropertyFeatureAssignment`.

La compartición entre agentes se modela mediante `PropertyAgentAccess`.

---

## Modelo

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
│      └── PropertyFeature (global)
│
└── PropertyAgentAccess
```

---

## Property

Inmueble físico. Sin precios ni tipo de operación comercial.

### Tipos (PropertyType)

```txt
HOUSE           → Casa urbana
APARTMENT       → Departamento
PH              → PH
OFFICE          → Oficina
COMMERCIAL      → Local comercial
WAREHOUSE       → Galpón / depósito
INDUSTRIAL      → Nave o planta industrial
LAND            → Lote o terreno para construcción
FIELD           → Campo / rural
GARAGE          → Cochera o garage
COUNTRY_HOUSE   → Casa quinta
OTHER           → Otro
```

### Condición (PropertyCondition)

```txt
NEW                 → A estrenar
UNDER_CONSTRUCTION  → En construcción
EXCELLENT           → Excelente estado
VERY_GOOD           → Muy bueno
GOOD                → Bueno
REGULAR             → Regular
TO_RENOVATE         → A refaccionar
```

`condition` complementa `yearBuilt`:

* `yearBuilt`: dato objetivo (año de construcción).
* `condition`: clasificación comercial subjetiva.

### Visibilidad

* `isActive`: controla si la propiedad está activa o archivada (default: `true`).
* Propiedades con `isActive = false` quedan ocultas de la web pública sin borrado físico.

### Identificación pública

* `slug`: URL amigable para SEO. Único por tenant (`@@unique([tenantId, slug])`).
* `internalCode`: código interno CRM. Opcional. Distinto del slug.

### Información física

**G1-SUP-03 (aplicado sólo en Neon Development original):** `totalArea Decimal(14,2)?` conserva m² y valores históricos, incluidos los de significado desconocido. LAND/FIELD lo capturan como «Superficie del terreno»; el resto como «Superficie total». FIELD admite entrada m² o ha (hasta seis decimales, conversión exacta 1 ha = 10.000 m²), con `totalAreaUnit?` M2/HA sólo para nuevas capturas explícitas; históricos NULL no se clasifican. Nuevos `semiCoveredArea Decimal(10,2)?` y `propertyPlantCount Int?` (1–999), sin backfill ni requisitos de publicación. Matriz: [`../09-roadmap/g1-sup-02-implementation-report.md`](../09-roadmap/g1-sup-02-implementation-report.md); aplicación: [`../09-roadmap/g1-sup-03-application-report.md`](../09-roadmap/g1-sup-03-application-report.md).

| Grupo        | Campos                                              |
| ------------ | --------------------------------------------------- |
| Superficies  | totalArea, totalAreaUnit, coveredArea, semiCoveredArea, uncoveredArea |
| Terreno      | lotFront, lotDepth                                  |
| Distribución | rooms, bedrooms, bathrooms, halfBathrooms, parkingSpaces, propertyPlantCount |
| Características | yearBuilt, orientation, layout, brightness       |
| Ubicación    | street, streetNumber, floor, apartment, neighborhood, city, province, country, postalCode, latitude, longitude |
| Geocoding (opcional) | googlePlaceId, formattedAddress, geocodeSource, geocodeAccuracy |

### Location v1.1

Campos de dominio inmobiliario (fuente de verdad): `country`, `province`, `city`, `neighborhood`, `street`, `streetNumber`, `postalCode`, `latitude`, `longitude`. Carga manual soportada en todos los casos.

Campos de enriquecimiento opcional (Google Places — sin integración activa): `googlePlaceId`, `formattedAddress`, `geocodeSource`, `geocodeAccuracy`.

Enums:

* `GeocodeSource`: `MANUAL`, `GOOGLE_PLACES`, `IMPORT`
* `GeocodeAccuracy`: `EXACT`, `APPROXIMATE`, `NEIGHBORHOOD`, `CITY`

Compatibilidad API admin: el campo deprecado `state` en request/response es alias de `province`.

Migración: `202606150002_property_location_v1_1` (renombra columna `state` → `province`).

### Ownership

`createdById` identifica al agente creador.

---

## PropertyListing

Publicación comercial de una propiedad.

| listingType    | Significado         |
| -------------- | ------------------- |
| SALE           | Venta               |
| RENT           | Alquiler            |
| TEMPORARY_RENT | Alquiler temporario |

Estados (`PropertyListingStatus`):

```txt
DRAFT → ACTIVE → PAUSED / RESERVED → CLOSED → ACTIVE
```

Información comercial por publicación:

* Expensas (`expensesAmount`, `expensesCurrency`)
* Destacado (`isFeatured`)
* Fechas de publicación y cierre

Una propiedad puede tener varias publicaciones, pero solo una por `listingType` (`@@unique([propertyId, listingType])`).

### Ciclo de vida y fechas

| Evento | Efecto |
| ------ | ------ |
| Primera activación (`→ ACTIVE`) | `publishedAt` se asigna si es `null`; si ya existe, se conserva |
| Cierre (`→ CLOSED`) | `closedAt` se asigna; no hay borrado físico |
| Reactivación (`CLOSED → ACTIVE`) | `closedAt` vuelve a `null`; `publishedAt` se conserva si ya existía |

### Reutilización de listings cerrados

No se crea un nuevo `PropertyListing` cuando ya existe uno `CLOSED` para el mismo `listingType`. La restricción única por propiedad obliga a **reactivar** el registro existente (`PATCH` con `status: ACTIVE`).

### Property archivada

No se puede crear ni activar un `PropertyListing` si la `Property` asociada tiene `isActive = false`. Restaurar la propiedad antes de crear o reactivar publicaciones.

No se puede activar un `PropertyListing` (`→ ACTIVE`) sin al menos un `PropertyPrice` asociado.

---

## PropertyPrice

Múltiples precios por publicación. Monedas: `ARS`, `USD`.

```txt
SALE
├── USD 200.000 (isPrimary)
└── ARS 260.000.000

TEMPORARY_RENT
├── ARS 1.400.000 (isPrimary)
└── USD 1.000
```

Un precio `isPrimary` por publicación para visualización en web. Cuando existen precios, debe haber **exactamente uno** con `isPrimary = true`.

Refinamiento G2: un precio por moneda y listing; `currency` permanece inmutable después del alta. El API serializa INSERT con advisory lock transaccional y responde 409 ante duplicados; `label` histórico se conserva. G1-SUP-03 aplicó `UNIQUE(listingId,currency)` en PostgreSQL/Prisma **sólo en Development original**. Auditoría de solo lectura inmediatamente anterior (2026-12-27): 120 precios, 120 listings, cero grupos duplicados; postflight idéntico. Otros entornos requieren aplicación controlada propia.

### Reglas operativas

* Primer precio del listing: `isPrimary = true` automáticamente.
* Al promover un precio (`isPrimary: true`), los demás pasan a `isPrimary = false` (transacción).
* Al desmarcar el principal (`isPrimary: false`): si hay otros precios, se promueve automáticamente el más antiguo; si es el único precio, se rechaza.
* Al eliminar el precio principal: se promueve automáticamente otro (transacción).
* No eliminar el único precio si el listing está `ACTIVE`, `PAUSED` o `RESERVED`.
* Permitido eliminar el único precio si el listing está `DRAFT` o `CLOSED`.
* Borrado físico en Foundation.
* `amount > 0`; `currency` obligatorio.

---

## PropertyImage

Imágenes de la propiedad (no de la publicación).

* Portada: `isCover`
* Galería: `sortOrder`
* Storage agnóstico: `storageKey`, `url` opcional

Compatible con Cloudflare R2, AWS S3 y Supabase Storage.

---

## PropertyFeature

Catálogo global sin `tenantId`.

* Compartido por todos los tenants.
* Gestionado por `SUPER_ADMIN`.
* Categorías: `GENERAL`, `SERVICE`, `ROOM`, `AMENITY`.
* `slug` único a nivel plataforma.

Los tenants no crean características propias; seleccionan del catálogo global al asignar.

---

## PropertyFeatureAssignment

Relación N:M entre `Property` (tenant) y `PropertyFeature` (global).

* Lleva `tenantId` para consultas directas por tenant.
* `value` opcional para detalles adicionales.
* `createdAt` y `updatedAt` para auditoría de asignaciones.

---

## PropertyAgentAccess

Compartición entre agentes del mismo tenant.

* `canView`, `canEdit`
* Otorgado por `TENANT_ADMIN`
* El creador (`createdById`) mantiene ownership implícito

---

## Reglas de negocio

| Regla | Responsable |
| ----- | ----------- |
| `tenantId` consistente Property → Listing → Price | Aplicación |
| Exactamente un `isPrimary` por publicación (si hay precios) | Aplicación |
| Listing `ACTIVE` requiere al menos un precio | Aplicación |
| Un precio por moneda y listing | API; DB tras aplicar G1-SUP-02 |
| Una sola `isCover` por propiedad | Aplicación |
| Solo features `isActive = true` asignables | Aplicación |
| Slug generado al crear; estable tras publicación | Aplicación |
| AGENT: propias + compartidas | Permisos |
| TENANT_ADMIN: todas del tenant | Permisos |
| Web: `isActive = true` | Query pública |
| Web: `status = ACTIVE` (con precio), `RESERVED` o `CLOSED` | Query pública |
| Web: detalle por `slug` | Query pública |
| Listados recientes / sitemap / ISR: `updatedAt` | Query pública |

---

## Filtros públicos previstos

* `isActive`
* `propertyType`
* `condition`
* `listingType`
* `status`
* `city`, `neighborhood`
* Rango de precio (`PropertyPrice`)
* Características (`PropertyFeatureAssignment`)

### Atributos específicos por tipo

Los atributos específicos de un tipo de inmueble deben reutilizar el catálogo global `PropertyFeature` y la asignación `PropertyFeatureAssignment` siempre que representen características seleccionables.

Para `PropertyType.GARAGE` (Cochera), el bloque **Tipo de cochera** se modela como features globales:

```txt
cochera-fija
cochera-movil
cochera-superior
cochera-cubierta
cochera-semicubierta
cochera-descubierta
cochera-planta-baja
cochera-subsuelo
```

El filtro público puede consultar estas asignaciones por slug sin agregar columnas específicas al modelo `Property`.
