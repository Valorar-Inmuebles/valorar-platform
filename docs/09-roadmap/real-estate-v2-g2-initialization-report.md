# VAL-FUNC-G2 — inicialización de catálogo en Neon Development original

Estado: **catálogo inicializado exclusivamente en Development; API/SU y reglas nuevas sin activar** (2026-12-21). Schema G2 estructural ya aplicado anteriormente. Procedimiento ejecutado sólo a través de `apps/api/scripts/db-development.ts` hacia `square-lab-71259415` / `br-hidden-mud-ach3itrr` / `ep-super-glade-ac3ywgv7` / `neondb.public`.

## Preflight

- `npm run db:dev:check -w api` aprobó el destino protegido y `npm run db:dev:migrate:status -w api` confirmó **45/45**. El dump custom anterior `F:/cursor/valorar-platform-backups/g2-structural-pre-c2Mj6U/neondb.dump` conserva tamaño 3.117.662 bytes y SHA-256 `076a66f2aa7660aff7668f197d5174b77f33303ffb9ee3abb3fc1a039710f195`; origen, TOC y extracción completa verificados en G2-B-APPLY. Es un backup **previo a la migración estructural**, no un restore de prueba.
- El postflight estructural revalidó ocho tablas G2 vacías, 20 índices, ocho FKs, dos checks, columnas/defaults y checksum G2. Inventario actual idéntico al de G2-B: 753 propiedades, 0 Development, 0 DevelopmentTypology, 44 features originales sin drift de IDs/slugs/categorías/nombre/estado/orden, 181 asignaciones Property en 16 tenants, 0 D/U, ningún `value` no nulo, 0 duplicados o cruces de tenant, 0 subtipos de Property. No había estados parciales ni catálogos SU previos.
- La revisión estática confirmó una sola transacción con advisory lock, `createMany` idempotente, correspondencia completa de 44 slugs y preservación de `id`/`category`/`isActive`/asignaciones; la única actualización existente es `groupId`/`optionSetId` en PropertyFeature. Se extendió el timeout interactivo de esa transacción a 60 s sin tocar Prisma schema, migración ni API. Los tests focalizados, typecheck API y ESLint aprobaron.

## Ejecución e idempotencia

- Primera llamada controlada al wrapper: Prisma no pudo deserializar el retorno PostgreSQL `void` del advisory lock. **Falló antes de insertar**; el postflight estructural y el inventario repetido probaron rollback/ausencia de cambios. Se cambió solamente la proyección de esa consulta a booleano (`IS NULL`) para conservar la adquisición del lock sin retornar `void`; typecheck, ESLint y 5 pruebas focalizadas aprobaron. Inventario pre-reintento idéntico al original.
- Segunda llamada: `npm exec -w api -- tsx scripts/db-development.ts g2-catalog-initialize --confirm-g2-initialize` → `initialized`. Un primer postflight de solo lectura señaló un falso positivo de alias SQL en minúsculas: **los conteos leídos eran correctos**, se corrigieron las comillas del verificador y la nueva lectura pasó sin incidencias. Ninguna escritura adicional fue necesaria para esa corrección.
- Tras postflight íntegro, **tercera llamada (segunda ejecución efectiva)** al mismo inicializador → `already-initialized`. Comparación de huellas SHA-256 de las filas completas (incluye IDs, timestamps y contenido) en las ocho tablas G2, PropertyFeature y las tres tablas de asignación: **12/12 idénticas** entre antes y después. Conteos, contextos y referencias también idénticos. No hubo duplicación ni reactivación.

## Conteos y compatibilidad

| Entidad/metadata | Antes | Después | Segunda ejecución |
| --- | ---: | ---: | ---: |
| `PropertyTypeCatalog` | 0 | **12** (12 tipos vigentes) | 12 |
| `PropertySubtype` | 0 | **9** reutilizables | 9 |
| `PropertySubtypeType` | 0 | **12** vínculos | 12 |
| `PropertyFeatureGroup` | 0 | **9** | 9 |
| `PropertyFeatureOptionSet` | 0 | **3**, todos `MULTIPLE` (asignación/cobertura/ubicación de cochera) | 3 |
| `PropertyFeatureSynonym` | 0 | **4** inequívocos | 4 |
| `PropertyFeatureApplicability` | 0 | **274** metadatos (243 Property, 18 Development, 13 DevelopmentTypology) | 274 |
| `PropertyCatalogChange` | 0 | **0** (sin operación SU) | 0 |
| `PropertyFeature` | **44** | **44**, las 44 mapeadas, `ruleState=LEGACY`, sin nuevo `isFilterable` | 44 idénticas |
| `Property` con `subtypeId` | **0** | **0** | 0 |
| Asignaciones P / D / U | **181 / 0 / 0** | **181 / 0 / 0** | iguales |

Las listas reales de tipos, subtipos/vínculos, grupos, sets, cuatro sinónimos, mapeo de las 44 features y **cada regla de aplicabilidad** se compararon contra `g2-catalog-data.ts`/`buildG2Applicability` en `g2-initialization-postflight.ts`. 0 violaciones, 0 filas inesperadas, FKs vigentes; 44 slugs/IDs/categorías/estados y referencias por tenant coinciden con el snapshot previo. Los `updatedAt` de features pudieron cambiar en el mapeo inicial de metadata; no se tocaron sus valores administrados ni ninguna asignación. No se sembraron características nuevas, opciones de techo, HOTEL ni BUSINESS_TRANSFER; ausencia de `ENFORCED` y de subtipos históricos. Se conserva la semántica API/Admin vigente y el esquema completo de 45 migraciones.

**Dictamen siguiente gate:** **GO técnico para diseñar e implementar API de catálogo y administración SU bajo autorización separada**, con RBAC SU, aislamiento tenant, contrato opt-in y protección histórica; **NO-GO para habilitar reglas de aplicabilidad/cardinalidad o formularios nuevos a partir de esta inicialización**. No hubo commit, push, merge ni despliegue.
