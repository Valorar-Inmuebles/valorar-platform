# Developments Module (Emprendimientos)

## VAL-REF-01 — guardado geográfico de Emprendimientos

Al editar, Admin inicializa país, provincia, localidad y niveles opcionales desde el detalle. El `departmentId` de una localidad V2 existente se resuelve por el catálogo compartido; esa carga no es una selección nueva. La ubicación legacy se conserva al modificar datos no territoriales o confirmar coordenadas en el mapa. La transición a V2 requiere selección explícita.

Alta y edición usan el mismo selector de Propiedades: CABA presenta barrio como `Locality` y resuelve su comuna real; fuera de CABA se seleccionan departamento/partido y localidad. En un cambio territorial, el PATCH diferencial incluye **juntos** `countryId`, `provinceId`, `departmentId`, `localityId` y los niveles opcionales (vacíos explícitos si corresponde). No se filtran otra vez los padres sin cambios. Confirmar el mapa sólo aplica latitud y longitud al borrador; no borra ni reenvía identificadores GEO. Los rechazos de integridad se mantienen en API y se traducen en Admin al español junto al campo correspondiente.

Cobertura técnica: alta V2, edición CABA, modificación de barrio con padres constantes, conservación V1/legacy, confirmación del mapa, rechazo de API con error local, 27 pruebas de Development y cuatro de traducción de errores; typecheck, lint focalizado y build Admin aprobados. No requiere cambio de esquema, catálogo ni migración. La prueba funcional humana del registro productivo corresponde al operador después de publicar, sin escrituras automáticas de prueba.

> **G2-DEV-03A (corrección de integración):** alta y edición comparten el mismo formulario Datos generales: Comercialización → Ubicación → Características, seguido por Estado (sólo edición) y botones generales. El selector G2 admite selección local antes de obtener ID; guardar, navegar o revisar publicación persisten las características pendientes mediante la solicitud de asignaciones después del alta/PATCH general. Fallos parciales conservan ID y datos para reintento sin duplicar; no hay botón de guardado independiente. No se afirma atomicidad entre solicitudes. UAT autenticada pendiente. [Informe de corrección](../09-roadmap/g2-dev-03a-report.md).

> **Actualización RELEASE-PRE:** el operador aprobó funcionalmente los flujos corregidos G2-DEV-03A; la UAT visual completa por rol y viewport no está acreditada en el expediente. Ver [dictamen](../09-roadmap/release-pre-production-readiness.md).

> **G2-DEV-03 (UX D1):** alta/edición usan tres pasos Datos generales → Unidades → Imágenes. Comercialización y características del proyecto se encuentran en Datos generales; rutas anteriores redirigen. Antes de navegar se guarda y obtiene ID; unidades no son obligatorias. Una tipología nueva presenta superficie total determinada opcional: se persiste `surfaceFrom=surfaceTo` sin nueva columna. Rangos históricos se muestran/editan como rangos sin cambiar por defecto; precio desde y conteos siguen D1. Publicar/retirar permanece una decisión explícita y separada de guardar. Códigos internos nuevos/editados usan A-Z/0-9/`-._` con conversión a mayúsculas; los históricos no se reescriben. [Informe de implementación](../09-roadmap/g2-dev-03-report.md).

> **G2-DEV-02 (2026-12-28, migración aplicada sólo en Neon Development original):** Admin reutiliza catálogo G2 con grupos, opciones, sinónimos y conservación histórica por nivel. Asignaciones bajo lock tenant-scoped (`LEGACY` conserva D1; `ENFORCED` valida contexto); galería con registro confirmado y avance de alta a Imágenes. Publicación web **explícita** mediante `PATCH /developments/:id/publication` (booleano `enabled`) con permiso `development.update`, validación de portada y datos, decisión reversible y evento auditado. El read model público exige `publicationEnabled=true` además de los requisitos anteriores; migración snapshot aplicada 48/48, sin proyectos históricos en el destino. Nuevos proyectos no se publican al cargar portada. Se mantiene D1 para tipologías; no hay vínculo con unidades, fotos tipológicas ni nuevas superficies. [Aplicación y UAT](../09-roadmap/g2-dev-02-application-report.md).

Versión: D1 Foundation

## Objetivo

Administrar emprendimientos inmobiliarios dentro de un tenant. Entidad hermana de Property con la misma UX admin pero modelo de dominio independiente.

La distinción futura entre emprendimiento, edificio, tipología y propiedad individual
se aprueba **funcionalmente** en
[`real-estate-v2-functional.md`](./real-estate-v2-functional.md) (DEF-07 y DEF-12),
con gates propuestos en
[`../09-roadmap/real-estate-v2-technical-plan.md`](../09-roadmap/real-estate-v2-technical-plan.md).
No altera el modelo ni las relaciones vigentes de este documento.

Documentación técnica: `docs/03-database/development-domain.md`

GEO-09 preparado: selectores opcionales Neighborhood/SubNeighborhood bajo
localidad V2, validación de padres activos en API y preservación de ubicación
histórica al editar otros datos. Código postal manual y opcional.

---

## API (NestJS)

### Development

Ruta base admin: `/developments`

| Método | Ruta | Descripción |
| ------ | ---- | ----------- |
| POST | `/developments` | Crear emprendimiento |
| GET | `/developments` | Listar por tenant |
| GET | `/developments/:id` | Detalle |
| PATCH | `/developments/:id` | Actualizar |
| DELETE | `/developments/:id` | Archivar (`isActive = false`) |

### DevelopmentImage

Ruta base: `/development-images` — mismo patrón que PropertyImage.

### Development Feature Assignments

Ruta base: `/developments/:developmentId/features` — reutiliza catálogo `PropertyFeature`.

### Development Feature Assignments

Ruta base: `/developments/:developmentId/features` — reutiliza catálogo `PropertyFeature`.

**Categorías permitidas:** `GENERAL`, `SERVICE`, `AMENITY` (excluye `ROOM`).

### DevelopmentTypology Feature Assignments

Ruta base: `/development-typologies/:typologyId/features`

**Categorías permitidas:** `ROOM` (Ambientes / configuración de unidad).

**Slugs permitidos:** `banos`, `bano-en-suite`, `toilette`, `cocina`, `living`, `comedor`, `escritorio`, `dependencia`, `lavadero`, `balcon`, `terraza`, `patio`, `baulera`.

**Excluido:** Cochera y cualquier slug fuera de la lista anterior.

### Cocheras (Development)

Campos en `Development`: `hasParkingSpaces` (boolean), `parkingSpacesCount` (int opcional). Configurables en Datos generales del admin.

### DevelopmentTypology

Ruta base: `/development-typologies` — CRUD por `developmentId`.

Campos obligatorios: `name`, `description`. Resto opcional.

### Public Development

Ruta base: `/public/developments` — solo lectura, sin JWT.

| Método | Ruta | Descripción |
| ------ | ---- | ----------- |
| GET | `/public/developments` | Listado paginado |
| GET | `/public/developments/:slug` | Detalle público |

Filtros del listado público:

* Ubicación (`provinceId`, `localityId`, `neighborhoodId`, `city`)
* Rango de precio (`priceMin`, `priceMax`, `currency`)
* Estado de la obra (`status`): Pozo, En construcción, Terminado

---

## Admin UI

Rutas:

| Ruta | Sección |
| ---- | ------- |
| `/emprendimientos` | Listado |
| `/emprendimientos/crear` | Alta |
| `/emprendimientos/[id]` | Datos generales |
| `/emprendimientos/[id]/comercializacion` | Precio desde + financiación |
| `/emprendimientos/[id]/caracteristicas` | Amenidades |
| `/emprendimientos/[id]/imagenes` | Galería |
| `/emprendimientos/[id]/tipologias` | Tipologías |

Tabs: Datos / Comercialización / Características / Imágenes / Tipologías.

---

## Web pública

* Listado: `/emprendimientos`
* Detalle: `/emprendimientos/[slug]`
* Filtro dinámico **Estado de la obra** por `Development.status`.

Secciones del detalle: Hero, Descripción, Amenidades, Ubicación, Tipologías.

---

## Orden de listados

Admin `GET /developments` y público `GET /public/developments` (incluye el bloque de recientes) ordenan por `sortOrder ASC`, `createdAt DESC`, `id ASC`. Ver `docs/03-database/development-domain.md`.

El ABM no muestra ni edita `sortOrder` en esta versión.

---

## Fuera de alcance D1

Videos, PDFs, brochure, masterplan, avance de obra, etapas, torres, planos, administración unidad por unidad, CRM, reservas.
