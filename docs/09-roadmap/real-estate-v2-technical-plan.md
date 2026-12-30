# VAL-FUNC-01B — Plan técnico propuesto para Valorar Inmobiliario V2

**Continuidad (2026-12-21):** G1 y DEF-09A tienen UAT humana aprobada según comunicación del operador; las menciones de UAT pendiente más abajo describen el estado en la fecha original del plan. La propuesta coordinada para DEF-01/02/04/05/06 y sus gates específicos está en [`real-estate-v2-g2-pre-report.md`](real-estate-v2-g2-pre-report.md), con modelo propuesto en [`../03-database/real-estate-v2-g2-catalog-proposal.md`](../03-database/real-estate-v2-g2-catalog-proposal.md). No modifica las autorizaciones de migración de este plan.

**Checkpoint G2 posterior:** `HOTEL`/`BUSINESS_TRANSFER` y los tres escenarios de transferencia de negocio están aprobados funcionalmente; la matriz individual de 44 features, inventario Development y autorizaciones aún pendientes se consignan en [`real-estate-v2-g2-feature-matrix.md`](real-estate-v2-g2-feature-matrix.md) y el informe G2-PRE. Las alternativas/decisiones abiertas de §5 son antecedentes donde estos documentos las resuelven; los gates de migración y de contrato comercial siguen independientes.

Estado: **plan para revisión, no autorización de implementación ni de migración**. Fecha: 2026-12-20. Fuente funcional: [`../04-modules/real-estate-v2-functional.md`](../04-modules/real-estate-v2-functional.md) (DEF-01 a DEF-12). Baseline técnico: VAL-FUNC-01A, `../03-database/property-domain.md`, `../03-database/development-domain.md`, `../04-modules/property-list-contract.md` y código existente de Property/Development. No se incorporan archivos de referencia externos.

## 1. Capacidad aditiva y límites actuales

| Pieza existente | Qué se puede aprovechar | Límite para V2 |
| --- | --- | --- |
| `Property` / `PropertyType` enum | 12 identidades estables, campos físicos y relaciones tenant-scoped; PATCH diferencial | Agregar HOTEL/Fondo requiere modificar enum, clientes y filtros; catálogo editable de tipos **no equivale** al enum. No hay subtipo/edificio/medidas ni status propio de borrador. |
| `PropertyListing` / `PropertyPrice` | Varias operaciones, precios múltiples, estados/checklist por listing | `ACTIVE` requiere precio principal; `RESERVED`/`CLOSED` aceptan consultar precio. «Interno vs publicado», nuevas condiciones y cierre requieren contrato propio. |
| `PropertyFeature` / tres tipos de asignación | IDs y slug global, `isActive`, orden, valor opcional; relación con Property, Development y DevelopmentTypology | `category` es enum de cuatro grupos; no hay reglas generales de aplicabilidad, sinónimos, filtro ni exclusión mutua. Tipología de Development admite únicamente ROOM y whitelist de slugs. |
| `Development`, `DevelopmentTypology`, imágenes | Separación proyecto/tipología, atributos de edificio implícitos, galería | No existe entidad Building ni vínculo con unidades `Property`. Typology representa rangos/cantidad, no unidades individuales. |
| Admin | Ficha, features, imágenes, comercialización, GEO V2, Mira y listado paginado | Alta de Property en una etapa; solo cochera tiene bloque específico; `PropertyFeatureManager` no captura `value` y el bulk replace puede reemplazarlo. |

El modelo permite **migraciones aditivas** y relaciones opcionales con backfill no destructivo, pero cada cambio estructural exigirá, en el mismo gate, Prisma + migración + documentación (`../03-database/current-schema.md` y dominio). En esta etapa no se diseña SQL ni se ejecuta ninguna migración.

## 2. Alternativas de catálogo y recomendación

**Recomendación para evaluar:** mantener `PropertyType` como discriminador estable de los 14 tipos iniciales; agregar catálogos globales de **subtipos, grupos y metadatos de `PropertyFeature`**, con tablas explícitas de aplicabilidad por tipo/contexto y configuración versionada de campos estructurados *predefinidos*. Permitir que SU gestione opciones y presentación dentro de límites definidos, no que cree columnas o valores del enum. Resolver tipos principales desde una lista controlada por release; SU puede ordenar, etiquetar o gestionar disponibilidad solo bajo reglas de impacto por aprobar.

**Alternativas relevantes:**

1. **Solo configuración en código** para tipos y campos, con subtipos/grupos en DB: menor superficie de migración y pruebas iniciales; SU no podría administrar plenamente presentación/aplicabilidad sin despliegue. Útil como primer corte UX, no cumple por sí sola DEF-06.
2. **Catálogo totalmente dinámico de tipos** en lugar del enum: mayor flexibilidad, pero obliga a revisar FK, filtros SQL, DTO, imports, consumidores y protección de identificadores; no es necesario para los 14 iniciales. No se recomienda como primer cambio.
3. **Atributos libres/JSON o EAV para todos los datos:** simplificaría altas de nuevos campos, pero debilita unidades, validación, índices y distinción entre 0/ausencia; contradice la decisión de no permitir campos estructurados arbitrarios. Reservar solo para detalles verdaderamente opcionales no consultables si se justifica caso a caso.

**Dependencias comprobables del enum:** `apps/api/prisma/schema.prisma` (`Property.propertyType`), DTOs Nest, cast `::"PropertyType"` en `apps/api/src/modules/property/repositories/property-list.sql.ts`, mapeos de importación Houzez, `packages/shared-types/src/public-property.ts`, etiquetas/opciones de Admin y reglas específicas de cochera. Identificar también todos los consumidores/serializaciones antes de aprobar un nuevo valor. Eliminar/renombrar un valor o convertirlo en tabla no es un cambio meramente de presentación. Extender valores enum en PostgreSQL requiere migración compatible con los binarios previos; planificar despliegue expand → código → habilitación, con prueba de rolling/rollback. No convertir filas `OTHER` automáticamente.

**Campos vs catálogo:** mantener estructurados identidad, ubicación, cantidades, superficies/dimensiones con unidad, estado físico, relaciones, precios y campos usados para filtros/cálculos/validación. Características seleccionables sin magnitud propia pueden seguir en `PropertyFeature`. Un `value String?` puede conservar notas legacy pero **no** sustituye columnas tipadas de FOT/FOS, hectáreas, estrellas o longitudes. Decidir para cada nuevo dato nivel (unidad/edificio/proyecto/negocio), 0/null, unidad, precisión, filtros, cardinalidad, obligatoriedad para guardar/publicar e historia; solo entonces elegir esquema o catálogo.

## 3. Impactos por capa y compatibilidad

| Iniciativa | Prisma potencial | API/contratos potenciales | Admin potencial | Preservación |
| --- | --- | --- | --- | --- |
| Tipos + subtipos | Enum aditivo; catálogo global y FK nullable o relación definida | Validación de tipo/subtipo; respuestas aditivas; filtros opt-in | Selector condicionado; advertencia al cambiar tipo | Subtipo null en históricos; tipo original intacto; opción inactiva legible. |
| Grupos + features + campos por tipo | Grupo global y asociación de features; aplicabilidad y metadatos; mapeo legacy | Lecturas/versiones de catálogo; validación en escrituras y en publicación por listing; permisos SU | Catálogo SU, selector por contexto y formularios configurados | No borrar/desasignar features por nuevas reglas; mantener `category` mientras existan consumidores legacy, con puente de lectura. |
| Edificio + ambientes medidos + relaciones | Building tenant-scoped, FKs opcionales; instancias ordenadas y nullable | Endpoints tenant-scoped, autorización del inmueble vinculado; defaults explícitos | Edición de edificio y ambientes, indicación de origen | Sin backfill ficticio, no propagar cambios a unidades; validar FKs compuestas tenant. |
| Multimedia | Tipo/clase o recurso nuevo; URLs con metadatos, sin mezclar documentación privada | Validación URL/archivo, acceso, almacenamiento y límites sin acoplar el dominio a R2 | Clasificación, carga y preview Admin | Fotos y portada existentes siguen siendo fotos; storage keys y ownership no se reescriben; compatibilidad R2/S3/Supabase. |
| Comercio + alta guiada | Solo después de decidir negocio/precio y borrador | Reglas por listing; DTO aditivos, manejo de parcialidad | Wizard y secciones; guardado progresivo | No cambiar ACTIVE/CLOSED ni exposición actual; slug/autoría/tenant conservados. |

Todo endpoint de negocio mantiene tenant efectivo, guards y permisos existentes: `property.read`, `property.create`, `property.update.own/any`, políticas del tenant y accesos compartidos; no otorgar facultades de edición de cualquier unidad por administrar un edificio. SU global debe tener autorización separada para catálogos, análisis de dependencias y auditoría. Relaciones entre dos entidades tenant-scoped exigen comprobar tenant coincidente y, cuando proceda, FK/constraint compuesta. Catálogo global sin `tenantId` es excepción documentada; asignaciones y auditoría de operaciones de tenant sí lo llevan.

Compatibilidad de datos: ID/slug estables; nullable inicialmente para nuevas FKs y campos; migrar grupos mediante correspondencia explícita preservando categoría legacy hasta que sus consumidores sean adaptados; inactivos conservan lecturas históricas; resolver valores de unidad sin redondeo ni tratar null como 0; no reinterpretar imágenes, operaciones cerradas o precios preexistentes. Cambios de aplicabilidad afectan **nuevas selecciones**, no eliminan asignaciones anteriores. Probar lectura, edición no relacionada y filtros de legacy antes de activar nuevas restricciones. No programar backfills sin definición de procedencia.

## 4. Roadmap propuesto: gates y entregas pequeñas

| Gate | Entrega / dependencias | Migración potencial | Validación local y salida |
| --- | --- | --- | --- |
| **G0 — baselines** | Cerrar UAT y consolidación Git de Admin V2 + GEO V2 ya integrados; inventario de tipos, features activas y consumidores **sin cambiar datos**; aprobar decisiones de §5 | Ninguna | Comparar estado Git y entorno Development, pruebas Admin/API/GEO existentes; preservar cambios locales antes de cualquier nueva implementación. |
| **G1 — UI por tipología** | Agrupar/mostrar condicionalmente campos ya existentes en alta/edición; avisos al cambiar tipo sin pérdida; conservar editing legacy y checkout actual | Ninguna | UAT Casa/Departamento/PH/Cochera + tipo menos común, guardado diferencial, permisos, responsive, Mira, GEO y `prefetch={false}` donde aplique. Primera entrega recomendada. |

| **G2 — catálogo inicial** | Tras aprobar identificadores/cardinalidad y SU: subtipos opcionales + grupos/applicabilidad; Admin SU de consulta/edición de presentación; sin ampliar aún campos | Sí, aditiva si se persiste | Migración probada en branch de pruebas, compatibilidad de DTO y clientes, relectura de features legacy, matriz rol/tenant y dependencias SU. UAT independiente. |
| **G3 — tipos 13/14 y campos acordados** | Solo tras decisión Fondo de comercio y matriz definitiva de campos/unidades; enum aditivo + despliegue compatible, formularios por tipo | Sí, aditiva; no backfill automático | Datos `OTHER` intactos; filtros y read model SQL, importadores, contratos, límites numéricos y publicación de registros anteriores. UAT acotada por tipo. |
| **G4 — edificio/ambientes/relaciones** | Tras definir Building, vinculación a Development/Property, defaults y ownership | Sí, opcional/tenant-scoped | Pruebas de aislamiento, unidades sin edificio, proyecto sin edificio/unidades, edición tipología sin propagación y medidas irregulares. |
| **G5 — multimedia y comercialización extendida** | Clasificación/URLs primero; precio interno/público y «consultar» solo con contrato de publicación por operación aprobado | Probablemente sí, en subgates separados | Fotos/portada legacy, URLs seguras, permisos de documentación privada, checklists por listing y consultas sin precio. |
| **G6 — alta guiada completa** | Encadenar datos, features, multimedia y listing sobre contratos estabilizados; preview interna, navegación y draft | Evaluar solo si el borrador requiere estado nuevo | Retomar paso interrumpido, cambios sin guardar, escritura parcial autorizada, UAT responsive y por rol. No activar listing por avanzar de paso. |

**Actualización G1 (2026-12-20):** matrices y protección histórica aprobadas para implementación exclusiva en Admin. Entrega local y reglas implementadas: [`../04-modules/real-estate-v2-g1.md`](../04-modules/real-estate-v2-g1.md). Pendiente de UAT y aprobación humana; los gates posteriores conservan sus decisiones y autorizaciones independientes.

G2–G6 son **familias de propuestas**, no una única migración ni un compromiso de implementar todo. Separar dentro de cada una schema/API/consumidores y estados expand/enable/retire; ningún cambio de esquema se ejecuta sin Prisma, migración y documentación conjuntamente. Las pruebas con datos reales deben ser de solo lectura salvo autorización de un ambiente/fixtures aislados; UAT nunca justifica reclasificar históricos.

## 5. Decisiones que requieren aprobación previa

1. **Fondo de comercio:** entidad negocio independiente, Property con metadatos comerciales o relación opcional; qué se comercializa y quién es titular. Bloquea su implementación como tipo funcional completo.
2. **Tipos principales:** códigos técnicos de HOTEL/Fondo, contrato de SU (solo presentación vs disponibilidad), política enum/tabla y despliegue compatible. Bloquea G3; no bloquea G1.
3. **Subtipos y grupos:** códigos inmutables, subtipo opcional único, asociaciones muchos-a-muchos, versiones/inactivación, mapeo de cuatro categorías actuales a nueve grupos y tratamiento de asignaciones inactivas. Bloquea G2.
4. **Aplicabilidad y selección:** contexto y grupos de radio vs checkbox, validación API al cambiar tipo, acceso a valores legacy, `value`/unidades y disponibilidad como filtro. Bloquea reglas de G2.
5. **Campos estructurados:** listado definitivo por tipología/contexto, unidades y decimales, representación de hectáreas, reglas para 0/null, exigibilidad al guardar vs activar, rendimientos de consulta. Bloquea G3/G4.
6. **Edificio/unidad:** identidad, relación opcional con Development/Typology, seguridad de roles y herencia/copia sin propagación. Bloquea G4.
7. **Multimedia y comercio:** clasificación de planos/documentos privados, dominios/validación URL, precio a consultar con ACTIVE, precio interno y criterio de cierre. Bloquea G5.
8. **Borrador y preview:** significado de guardado parcial de Property, requisitos mínimos de identidad/geo, preview Admin sin publicación y continuidad de wizard. Bloquea G6.

## 6. Consolidación de trabajo local y gate de implementación

La rama `feature/admin-v2-ux` integra previamente GEO V2; el checkout original, cambios locales existentes y el catálogo GEO no se alteran con este documento. Cerrar primero UAT de integración y estabilizar su baseline por el procedimiento humano ya acordado; después plantear cambios V2 inmobiliarios como **gates revisables separados** por contrato, prueba y UAT, evitando mezclar fixes pendientes de GEO/Admin con migraciones inmobiliarias. No crear rama/worktree ni hacer commit/merge en VAL-FUNC-01B.

**Gate de inicio recomendado:** autorizar expresamente **G1, solo `apps/admin`**, tras aprobar la matriz concreta de campos actualmente existentes por tipo y el comportamiento con datos que dejan de mostrarse al cambiar de tipo. No necesita migración ni nuevas dependencias. Para cualquier gate con persistencia: aprobar primero documento de dominio y contrato API/permiso, plan de migración expand/rollback, pruebas de compatibilidad histórica y ambiente de UAT; luego autorizar código y aplicación de migraciones **por separado**. La aprobación funcional DEF-01–12 no satisface ese gate.
