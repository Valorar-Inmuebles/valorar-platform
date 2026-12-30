# Valorar Inmobiliario V2 — contrato funcional aprobado (VAL-FUNC-01B)

> **Actualización de implementación (G2-PROPERTY-CLOSE, 2026-12-28):** este contrato describe el destino funcional histórico de DEF-01–12. El catálogo global y su API/Admin SU, y la integración de Propiedades, ya están implementados localmente para el alcance G2 documentado en [el informe API/SU](../09-roadmap/real-estate-v2-g2-api-su-report.md) y [el cierre de Propiedades](../09-roadmap/g2-property-close-report.md); las reglas globales siguen `LEGACY` salvo decisión futura explícita. Las afirmaciones de «sin API/Admin» y «sin migración» que siguen corresponden al gate de propuesta, no al estado del Development original.

Estado: **DEF-01 a DEF-12 aprobadas; estructura y metadatos G2 inicializados sólo en Neon Development original, aún sin habilitación funcional ni restricciones nuevas**. Fecha: 2026-12-21. HOTEL se difiere técnicamente del enum porque ampliarlo aceptaría nuevas escrituras API antes del gate correspondiente. El dominio comercial BusinessTransfer permanece pendiente. Matriz e informe de ejecución: [`../09-roadmap/real-estate-v2-g2-feature-matrix.md`](../09-roadmap/real-estate-v2-g2-feature-matrix.md) y [`../09-roadmap/real-estate-v2-g2-initialization-report.md`](../09-roadmap/real-estate-v2-g2-initialization-report.md).

Este documento complementa `properties.md`, `developments.md`, `property-domain.md` y `development-domain.md`. Describe el destino funcional, **no el esquema ni una funcionalidad ya disponible**. Las reglas implementadas de publicación, permisos, tenants, GEO e imágenes continúan vigentes hasta que un contrato posterior apruebe cambios concretos. Plan de alternativas, dependencias y gates: [`../09-roadmap/real-estate-v2-technical-plan.md`](../09-roadmap/real-estate-v2-technical-plan.md).

## Principios transversales

- La identidad y los datos de cada inmueble pertenecen a un tenant; los catálogos inmobiliarios propuestos son globales, administrados por Super Admin (SU). Personalización por organización: futura, no incluida ahora.
- Conservar identificadores, asignaciones, URLs, operaciones y registros históricos. Desactivar u ocultar no significa borrar; cambiar tipo, subtipo, grupo o aplicabilidad nunca limpia automáticamente información existente.
- Diferenciar inmueble, edificio, emprendimiento, tipología de unidad, unidad individual, listing y precio. Distinguir característica física de condición comercial y de estado de publicación.
- Un valor numérico **0** no es un dato ausente (`null`); identificar unidades, procedencia, precisión y significado antes de migrar o comparar medidas.
- Reutilizar `PropertyFeature`, sus asignaciones, controles GEO V2, infraestructura de imágenes, Design System Mira y los contratos de publicabilidad y autorización existentes. No trasladar en bloque campos ni opciones de la referencia Argenprop.
- Web pública fuera del alcance de las implementaciones iniciales de esta iniciativa; las decisiones sobre su futura exposición requerirán un gate propio. Mantener compatibilidad de sus lecturas y contratos actuales.

## Definiciones aprobadas

### DEF-01 — Tipos principales

Conservar sin renombrar los 12 tipos existentes (`HOUSE`, `APARTMENT`, `PH`, `OFFICE`, `COMMERCIAL`, `WAREHOUSE`, `INDUSTRIAL`, `LAND`, `FIELD`, `GARAGE`, `COUNTRY_HOUSE`, `OTHER`) e incorporar **Hotel** y **Fondo de comercio** para un total inicial de 14. `INDUSTRIAL` y `OTHER` permanecen distintos. No reclasificar automáticamente registros históricos ni cambiar sus slugs. Los identificadores técnicos y el mecanismo de incorporación quedan por aprobar.

**Pendiente:** definir si Fondo de comercio describe un negocio transferible independientemente del inmueble físico y qué relación opcional tendría con `Property`/`PropertyListing`. No usar `Property` como modelo de titularidad del negocio sin esta decisión.

**Decisión posterior G2 (2026-12-21, prevalece sobre el pendiente anterior):** códigos técnicos `HOTEL` y `BUSINESS_TRANSFER` contrastados con el enum vigente, sin renombrar los 12 existentes. Fondo de comercio representa transferencia de negocio **sin inmueble, con inmueble o en inmueble alquilado**; nunca implica por sí sola transferencia de propiedad inmobiliaria. El diseño propone identidad de negocio independiente, relación opcional con un Property físico cuando exista y contrato comercial propio por definir antes de implementarlo. HOTEL sí representa inmueble físico. No se autoriza escritura de esos valores en esta etapa.

### DEF-02 — Subtipos

Catálogo global configurable por SU; subtipo opcional, con identificador estable y relación aplicable a varios tipos. Mostrar selector solo cuando haya opciones aplicables. Configuración inicial:

| Tipo | Subtipos iniciales |
| --- | --- |
| Departamento | Estándar, Piso, Semipiso, Dúplex, Tríplex, Loft, Penthouse |
| Casa | Estándar, Chalet, Dúplex, Tríplex, Cabaña |
| Restantes | Ninguno obligatorio |

`PH` y `COUNTRY_HOUSE` siguen siendo tipos principales. «Estándar» es una opción de catálogo, **no un backfill obligatorio ni un valor implícito para inmuebles previos**. Pendientes: códigos estables, cardinalidad exacta de selección (propuesta: un subtipo opcional por propiedad), tratamiento de subtipos inactivos y validación de pertenencia al cambiar de tipo.

**Decisión posterior G2:** subtipo único opcional por inmueble, códigos/IDs estables y reutilizables en varios tipos; sin backfill. Códigos concretos del seed y tratamiento de inactivos referenciados se detallan como propuesta en el modelo G2; se mantienen históricamente seleccionados aunque dejen de ser elegibles para nuevas asignaciones.

### DEF-03 — Datos estructurados y configuración de campos

**G1-SUP-02 aprobado para implementación local:** [matriz definitiva, contrato y migración pendiente](../09-roadmap/g1-sup-02-implementation-report.md). Parte de [G1-SUP-01](../09-roadmap/g1-sup-01-superficies-distribucion.md), con la excepción aprobada de superficie cubierta opcional en FIELD. No modifica requisitos de publicación ni la Web.

Conservar los campos físicos actuales. Evaluar superficies semicubierta, terreno, construible y depósito; plantas, oficinas, naves, dimensiones/accesos, zonificación, FOT/FOS, distancia a pavimento, habitaciones, capacidad hotelera, estrellas y otros atributos especializados. **La lista definitiva, unidad, nivel de pertenencia, aplicabilidad y criterios de validación siguen pendientes**; no se aprueba crear columnas por esta enumeración.

Permitir hectáreas y conversión consistente a m² sin perder unidad de captura; no confundir superficie total construida con superficie del terreno. Configurar por tipología visibilidad, orden, sección y obligatoriedad **diferenciada entre guardado y publicación**. Inicialmente SU no puede crear arbitrariamente campos estructurados: los candidatos se definen y versionan técnicamente. El cambio de configuración no invalida silenciosamente fichas históricas.

### DEF-04 — Grupos de características

Evolucionar el catálogo existente sin perder compatibilidad con `GENERAL`, `SERVICE`, `ROOM`, `AMENITY`. Grupos iniciales aprobados, en orden: **Ambientes, Instalaciones, Servicios, Equipamiento, Amenities, Seguridad, Accesibilidad, Características constructivas, Características generales**. SU administra nombre/presentación, orden y ciclo activo/inactivo; identificador estable y un grupo principal por característica. Ocultar grupos vacíos o no aplicables en la UI, no borrar asignaciones. El mapeo de cada feature/categoría legacy a nuevos grupos requiere tabla de equivalencias y aprobación antes de migrar.

### DEF-05 — Características y aplicabilidad

**Decisión posterior G2:** correspondencia individual por característica (no por categoría completa) con preservación de IDs/categorías técnicas actuales; aplicabilidad para **nuevas** asignaciones, históricos incompatibles identificables y cambios de tipo sin limpieza. Separar grupos de presentación y conjuntos de selección individual/única/múltiple; sinónimos e impacto SU, sin importar indiscriminadamente Argenprop. Propuesta individual, pendiente de aprobación: [`../09-roadmap/real-estate-v2-g2-feature-matrix.md`](../09-roadmap/real-estate-v2-g2-feature-matrix.md).

Reutilizar/evolucionar `PropertyFeature` y `PropertyFeatureAssignment` (y sus asignaciones a `Development`/`DevelopmentTypology`); no abrir un sistema paralelo sin fundamento. Soportar selección individual, única o múltiple según el **grupo de opciones definido**; aplicabilidad a varios tipos y contextos **propiedad, edificio, emprendimiento, tipología de unidad**; sinónimos de búsqueda, IDs estables, orden, flag de filtro y activación/desactivación. Una asignación histórica puede dejar de ser seleccionable sin desaparecer del registro; distinguir visibilidad de edición y visualización histórica.

Pendientes: semántica y cardinalidad de los grupos mutuamente excluyentes (p. ej. cochera), si `value` textual alcanza para valores con unidad, versionado de aplicabilidad, vínculo de building y límites de indexación/filtros. Separar equipamiento físico y amenities de condiciones comerciales. Consolidación del relevamiento de referencia solo después de resolver equivalencias y duplicidades.

### DEF-06 — Catálogo inmobiliario SU

Módulo conceptual con **Tipos, Subtipos, Grupos, Características y Configuración por tipología**. Consulta de dependencias e impacto antes de cambios; auditoría de actor/cambio; protección de claves estables. Eliminar solo cuando las reglas lo permitan y no existan dependencias: desactivar es la opción conservadora para datos referenciados. Diferenciar ajustes de orden/nombre/visibilidad de cambios de identidad, reglas o esquema. Catálogo global; la configuración tenant-specific queda fuera de esta etapa.

**Límite vigente:** `PropertyType` es enum en PostgreSQL/Prisma y en contratos; administrar su presentación/activación desde SU no implica habilitar creación arbitraria de tipos principales. Se requiere aprobación arquitectónica explícita para definir qué puede editar SU.

### DEF-07 — Edificios

Contemplar `Building` tenant-scoped como entidad reusable, con relación **opcional** desde propiedades; un departamento no requiere emprendimiento ni edificio. Los atributos compartidos del edificio se gestionan una vez, sin sobrescribir los propios de cada unidad. Catálogo de características reutilizable con contexto edificio. Propiedades históricas permanecen sin vinculación. Campos, identificación/deduplicación, política de permisos y relación opcional con emprendimientos: pendientes.

### DEF-08 — Medidas de ambientes

Múltiples instancias opcionales por propiedad: tipo de ambiente, nombre, largo, ancho, superficie, medida descriptiva, observaciones y orden. Configurables por tipología. Superficie irregular puede ingresarse directamente sin largo/ancho; no derivar ni imponer equivalencia entre medidas parciales, `Property.rooms` y superficies generales. Pendiente: IDs/orden estables, unidad y precisión de cada magnitud y permisos para la edición.

### DEF-09 — Multimedia

Preservar Cloudflare R2 y el flujo existente de fotos/portada/orden, sin acoplar el dominio a R2 ni perder compatibilidad con S3 y Supabase Storage. Diferenciar fotos, planos, videos y tours; inicialmente videos/tours mediante **URLs validadas**. Evaluar carga múltiple, progreso, reintentos, clasificación y descripción opcional. Separar multimedia comercial de documentación privada con autorización propia antes de exponerla; límites por plan/organización son futuros. No modificar la Web pública en esta etapa ni asumir que toda imagen histórica es un plano.

### DEF-09A — Experiencia avanzada de fotografías (prioridad funcional)

En Property y Development: selección múltiple, arrastrar archivos, miniaturas inmediatas, cola con concurrencia acotada, progreso individual real y agregado de archivos mientras se suben otros. Estados pendiente/subiendo/procesando/completada/error/cancelada, reintentos seguros, cancelación de pendientes y transferencias, y aviso al abandonar cargas activas. Vistas galería/lista con un único orden y preferencia de vista; chevrons y drag & drop para ordenar, ampliación, selección y eliminación múltiple confirmada. La primera posición debe corresponder a portada, incluidas promoción al mover o eliminar y compatibilidad con datos históricos desalineados sin normalizar al abrir. La persistencia consistente de orden/portada y los reintentos tras registro incierto requieren un contrato de API autorizado: ver [`../09-roadmap/real-estate-v2-media-01-report.md`](../09-roadmap/real-estate-v2-media-01-report.md). No están autorizados planos, videos, tours ni documentos privados en MEDIA-01.

**Cierre DEF-09A (2026-12-21):** MEDIA-01, MEDIA-02 y MEDIA-02-UAT-02 aprobadas en UAT humana comunicada por el operador; contrato transaccional API y vistas Admin implementados localmente. La aprobación funcional de fotografías no autoriza los demás formatos de DEF-09 ni cambios de esquema, catálogo G2 o despliegues. Comportamiento y evidencia: [`../09-roadmap/real-estate-v2-media-02-report.md`](../09-roadmap/real-estate-v2-media-02-report.md).

### DEF-10 — Alta y edición

Alta guiada: **(1) datos del inmueble → (2) características → (3) multimedia → (4) comercialización**. Edición directa mediante secciones/pestañas. Guardado progresivo, borradores, navegación, detección de cambios sin guardar y vista previa **dentro de Admin**. Adaptación por tipología; advertir al cambiar de tipo qué datos dejan de ser aplicables, sin eliminarlos. Conservar Mira, GEO V2, guardado diferencial y optimizaciones de rendimiento. Pendiente: semántica de «borrador» de Property (hoy es estado derivado/comercial y `PropertyListing.DRAFT`, no `Property.status`), mínimos de guardado, recuperación y preview autorizada sin publicar.

### DEF-11 — Comercialización/publicación

Mantener `Property → PropertyListing → PropertyPrice`, operaciones `SALE`, `RENT`, `TEMPORARY_RENT` simultáneas, múltiples precios ARS/USD y principal. Evaluar condiciones comerciales específicas, **precio a consultar** y distinción precio interno/publicado; hoy un listing `ACTIVE` exige precio principal, mientras `RESERVED`/`CLOSED` pueden mostrarse sin precio. No reinterpretar silenciosamente esa regla ni convertir un precio interno en público. Preservar inicialmente estados y validar **por operación**, no solo por propiedad. Revisar semántica de `CLOSED` antes de cambiarla. Integraciones con portales: futuras, no incluidas.

### DEF-12 — Emprendimientos y unidades

`Development`, edificio, `DevelopmentTypology` y `Property` son conceptos diferentes. Relaciones opcionales: emprendimiento sin edificios; tipología sin unidades individualizadas; propiedad sin emprendimiento. Características compartidas del edificio, información de tipología como **valor inicial** y datos particulares de la unidad tienen procedencia distinta. Una edición de tipología no propaga ni sobrescribe unidades existentes automáticamente. Preservar módulo actual, sus asignaciones, catálogo GEO, multimedia y Mira. Pendientes: relaciones exactas, copiado explícito de defaults, procedencia y autonomía de una unidad vinculada.

## Brecha respecto del sistema actual

Actualmente hay 12 valores enum; ningún catálogo global de subtipos/grupos ni configuración sistemática por tipo; `PropertyFeature.category` usa cuatro enums y `value` es texto opcional; `Property` no tiene edificio ni medidas de ambientes individualizadas; `Development` no vincula unidades `Property`; `PropertyImage` no distingue planos; no se modelan URLs de video/tour. La ficha Admin expone campos generales para todos los tipos salvo el bloque de cochera. El flujo de comercialización y sus reglas **sí existen**. Ver `../03-database/property-domain.md`, `../03-database/development-domain.md`, `properties.md` y el plan técnico enlazado.

## Límites de esta aprobación

No hay autorización para cambios de Prisma/API/Admin, migraciones, importación de opciones de Argenprop, reclasificación histórica, publicación Web ni despliegue. Cada etapa necesitará contrato detallado, seguridad tenant/rol, reglas de compatibilidad, migración y UAT aprobados por separado.
