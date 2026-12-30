# GEO-07A — Fundación estructural V2 (aplicada solo en Neon Development)

Esta fase implementa D01–D05 aprobadas sobre el catálogo global descrito en `docs/08-geo/` y la propuesta GEO-06 del laboratorio independiente. **No incorpora datos ni cambia los contratos HTTP/UI.** No modifica las filas, IDs, slugs, FKs ni snapshots existentes.

## Estructura

```text
Country → Province → Department? → Locality → Neighborhood? → SubNeighborhood?
                 └──────────────→ Locality (si aún no hay departamento acreditado)
```

- `Department`: catálogo global con PK interna, `provinceId` requerido, nombre, tipo (`PARTIDO`, `DEPARTMENT`, `COMMUNE`, `OTHER`), slug, search y fechas. Un tipo genérico no autoriza inferir la clase por `admin_level`. Sin datos en este gate.
- `Locality.departmentId` es opcional, inicialmente nulo; `Locality.provinceId` se conserva. La FK compuesta hacia `Department(id,provinceId)` usa `ON DELETE RESTRICT`, evita asignar una localidad a un departamento de otra provincia y no infiere departamento para filas existentes.
- `SubNeighborhood`: PK interna, FK requerida a `Neighborhood`, nombre, slug, search y fechas. `Property.subNeighborhoodId` y `Development.subNeighborhoodId` son FKs opcionales `ON DELETE SET NULL`, inicialmente nulas. **RentalContract** no se modifica. El futuro servicio de escritura debe validar la cadena `SubNeighborhood → Neighborhood → Locality` antes de aceptar la FK; no hay ruta de escritura nueva en GEO-07A.
- `Locality` conserva su única identidad de mercado: entidades censales y comerciales solo serán filas distintas si se acredita que representan lugares distintos (D01). No se importa nada ni se crean equivalencias por nombre. **GEO-07A conserva ambas unicidades `(provinceId,name)` y `(provinceId,slug)`**, sin cambiar slugs existentes. D02 sigue aprobada, pero la habilitación de homónimos acreditados se difiere a **GEO-07B**, con restricciones y servicios que distingan identidades y protejan búsquedas, seed e importaciones. El backfill geo legacy ya evita elegir una localidad si hay varios candidatos con igual `provinceId/search`, registra el caso para revisión y preserva FKs geográficas existentes en casos ambiguos; no se ejecuta en esta fase.

## Evidencia externa (sin incorporación de fuentes)

`GeoExternalRecord` almacena la identidad del registro **en su fuente**, separada de su correspondencia Valorar: `source` extensible (p. ej. `GEOREF`, `OSM`, `ARGENPROP` autorizado, `LEGACY`, `MANUAL`), `objectType` (incluye OSM node/way/relation), `externalId` como texto (ceros iniciales), versión del dataset, nombre/clase originales opcionales, referencia textual al padre externo, fecha de captura, licencia y referencia de procedencia. La unicidad es por fuente/tipo/ID/versión; una fuente puede no tener correspondencia. `source` y `objectType` son texto para admitir nuevos proveedores sin migrar enums. No se redistribuyen datos de terceros en este gate.

`GeoCorrespondence` enlaza **un solo** destino tipado mediante seis FKs opcionales (`countryId`, `provinceId`, `departmentId`, `localityId`, `neighborhoodId`, `subNeighborhoodId`) y un `CHECK` SQL `num_nonnulls(...) = 1`. Permite múltiples candidatos para un mismo registro externo; `relation` separa identidad de correspondencias más amplias/estrechas, superposición o mera relación. Estados D03: `PENDING`, `VERIFIED`, `REJECTED`. `VERIFIED`/`REJECTED` requieren evidencia, método, responsable y fecha; el responsable apunta a User. Acreditar identidad requerirá rol global `SUPER_ADMIN` **en una futura API de administración**, no disponible en esta fase; el esquema no puede garantizar el rol del usuario con una simple FK. Un índice parcial en SQL impide dos identidades verificadas para el mismo registro externo, sin bloquear candidatos. Se conservan motivos de revisión y fechas; no se implementa aún edición o revocación de decisiones.

El `CHECK` de destino, el de revisión y el índice parcial son SQL revisado manualmente: Prisma no los representa en el schema. Al generar una nueva migración desde Prisma, verificar que no se pierdan estas restricciones. La aprobación exigirá comprobar permiso global y registrar como `reviewedById` al actor autenticado, no aceptar ese ID de una solicitud. `PENDING` no representa una equivalencia acreditada.

### Semántica y seguridad

El catálogo y las referencias son globales, **no llevan `tenantId`**, conforme a la excepción documentada en `docs/08-geo/README.md`; propiedades/emprendimientos permanecen tenant-scoped. Una referencia `ARGENPROP` no implica permiso para importar o redistribuir; OSM lleva ODbL y exige evaluación legal previa a consolidación/publicación. El alta manual no equivale a acreditación oficial. No hay conciliación automática ni lectura de servicios externos en runtime.

## Orden posterior (fuera de GEO-07A)

1. GEO-07A se aplicó exclusivamente en Neon Development tras autorización y backup confirmado por el operador; validar por separado cualquier despliegue posterior.
2. Implementar API con permisos `SUPER_ADMIN` para revisiones, validación de cadena y auditoría append-only; definir controles del alcance de evidencia y de revisiones revocadas. Hasta entonces no habilitar escrituras en las nuevas tablas.
3. Resolver generación de slugs diferenciados y aliases de URLs, búsqueda por departamento y límites de paginación en los consumidores; decidir cómo leer/escribir subbarrio sin cambiar contratos legacy antes de un gate específico.
4. Reemplazar el seed actual `apps/api/prisma/seed-localities.ts`: elimina Neighborhood y Locality con `deleteMany`, lo que podría anular FKs operativas `ON DELETE SET NULL`, cambiar CUID y perder localidades añadidas por migraciones puntuales. **No ejecutarlo** sobre el catálogo V2. El reemplazo debe ser incremental y preservar IDs y evidencia, en otra fase.

**Prerequisitos de uso:** ninguna ruta de escritura debe guardar `subNeighborhoodId` sin verificar su cadena `SubNeighborhood → Neighborhood → Locality` frente a la ubicación de la Property/Development; ninguna correspondencia debe pasar a `VERIFIED` sin autenticación y autorización global `SUPER_ADMIN` y evidencia suficiente; ninguna localidad ambigua debe crearse ni resolverse automáticamente. En GEO-07A no hay rutas nuevas que escriban estas relaciones ni Admin/Web V2. GEO-07B definirá el mecanismo de acreditación de homónimos antes de relajar la unicidad. Todas las nuevas tablas/columnas/FKs son aditivas, sin UPDATE/DELETE de filas y sin pérdida de restricciones existentes.

## GEO-07A-APPLY — preflight, aplicación detenida (2026-12-16)

El guard `npm run db:dev:check -w api` pasó con Neon proyecto `square-lab-71259415`, branch `br-hidden-mud-ach3itrr`, endpoint directo `ep-super-glade-ac3ywgv7`, base `neondb`; la consulta SQL de solo lectura confirmó esquema `public` y esos mismos identificadores. `npm run db:dev:migrate:status -w api` informó 42 migraciones locales, 41 aplicadas y **solo** `202612160001_geographic_catalog_v2_foundation` pendiente (salida 1 por pendiente). Sin fallidas ni fila GEO-07A aplicada.

Línea base de solo lectura: Country 1; Province 24; Locality 20376; Neighborhood 0; Property con localidad 9; Development con localidad 0; RentalContract con localidad 1. Índices únicos `Locality_provinceId_name_key` y `Locality_provinceId_slug_key` presentes; cero nombres/slugs duplicados por provincia y cero referencias huérfanas comprobadas.

Huellas MD5 deterministas por `id` ascendente, concatenando IDs/slugs y padres para catálogo, e IDs/FKs geográficas para entidades operativas (sirven únicamente para comparación postflight, no como respaldo): Country `544f3a9b9df5d120169b85171f5dda50`; Province `8846e7302c6270397d467d5174d392e7`; Locality `bc71bb90014591ea068ab1f176a374da`; Neighborhood `d41d8cd98f00b204e9800998ecf8427e`; Property `eee9ccd4de2a6bcb77e1e6f3008f63f2`; Development `d41d8cd98f00b204e9800998ecf8427e`; RentalContract `0f0c37293bac71ceb21ec9d0e29402e5`.

**STOP antes de deploy:** no se pudo confirmar mediante acceso autenticado de gestión Neon la ventana de recuperación/PITR o un punto restaurable de development. La documentación operativa ya señalaba esta acreditación como pendiente; el acceso SQL no la demuestra. No se ejecutó `db:dev:migrate:deploy`, no hay postflight de migración y la base no se modificó. Reanudar solamente tras acreditar la recuperación habitual y repetir identidad, conteos y estado pendiente.

## GEO-07A-APPLY — continuación y postflight (2026-12-17)

El operador confirmó backup de Neon Development verificado. Se repitió `db:dev:check`, se comprobó mediante SQL read-only proyecto `square-lab-71259415`, branch `br-hidden-mud-ach3itrr`, endpoint directo `ep-super-glade-ac3ywgv7`, base `neondb`, esquema `public`, y se contrastaron **todas** las huellas de la línea base anterior sin cambios. Prisma status mostró exclusivamente GEO-07A pendiente (41/42). Se ejecutó `npm run db:dev:migrate:deploy -w api` **una sola vez**: GEO-07A aplicada; `db:dev:migrate:status` posterior: esquema al día, 42/42. Checksum de `migration.sql` y `_prisma_migrations`: `980b321e4d52026ea1ad0bf12705438f31874d37ad009da733b3020d911700a9`; cero migraciones fallidas.

Postflight read-only: Country 1; Province 24; Locality 20376; Neighborhood 0; referencias a localidad Property 9, Development 0 y RentalContract 1. Las siete huellas documentadas en el preflight coinciden exactamente (IDs, slugs, padres y FKs operativas). Dos índices únicos de Locality por `(provinceId,name)` y `(provinceId,slug)` intactos; cero duplicados y cero referencias huérfanas en las relaciones auditadas. Cuatro tablas nuevas presentes y vacías (`Department`, `SubNeighborhood`, `GeoExternalRecord`, `GeoCorrespondence`); tres columnas nuevas nullable y sin valores no nulos (`Locality.departmentId`, `Property.subNeighborhoodId`, `Development.subNeighborhoodId`). Presentes los 18 índices, 13 FKs y 2 CHECKs del SQL; tres enums creados. `RentalContract` sin columnas GEO nuevas y con huella de referencias idéntica. Sin seeds, backfills, importación ni reconciliación. Prisma validate/generate, typecheck API, 11 tests focalizados y `git diff --check` pasaron. No hubo commit/push ni cambios en el checkout principal.
