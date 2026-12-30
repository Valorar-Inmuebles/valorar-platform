# GEO-07B.1 — Importador Georef de departamentos (aplicado solo en Neon Development)

Fuente: capturas locales `provincias.json` (24) y `departamentos.json` (529) de `C:\cursor\valorar-geo-lab\fuentes\georef\`. GEO-04 (`C:\cursor\valorar-geo-lab\docs\GEO-04-AUDITORIA-COMPARATIVA.md`) acreditó la relación ID departamento→ID provincia y 379 `Departamento`, 135 `Partido`, 15 `Comuna`; no se extrapolan equivalencias de localidades/municipios/barrios. Los nombres, IDs internos y slugs provinciales existentes no cambian. `02/AR-C` corresponde a la jurisdicción Valorar «Capital Federal» aunque Georef la nombra «Ciudad Autónoma de Buenos Aires».

## Contrato de identidad y escritura

- La tabla explícita de 24 pares `Georef province ID → ISO 3166-2` está en `apps/api/src/modules/geo/import-departments.plan.ts`. Cada par debe concordar con `provincias.json` y con **exactamente una** `Province.isoCode` del país `AR`; nunca se resuelve solo por nombre. Para departamentos se exige ID Georef único, `provincia.id` conocido, nombre de provincia idéntico al declarado en el snapshot y prefijo provincial del ID.
- Categoría oficial → `Department.kind`: `Departamento → DEPARTMENT`, `Partido → PARTIDO`, `Comuna → COMMUNE` (comunas solo en CABA). `Department.name` conserva `nombre`; `slug`/`search` usan `@repo/geo-text`. Las colisiones `(provinceId,slug)`, IDs duplicados, padres incompatibles, registros existentes sin vínculo externo o vínculos conflictivos abortan **toda** la transacción. No se adopta una fila solo por igualdad de nombre/slug.
- Por cada jurisdicción/departamento se almacena un `GeoExternalRecord` con `source=GEOREF`, `objectType=PROVINCE/DEPARTMENT`, ID oficial como texto, versión SHA-256 de **ambos archivos juntos**, nombre/categoría originales, `externalParentId` de departamento, referencia a la URL oficial y `capturedAt` del archivo local. `license` se deja sin suponer. `GeoCorrespondence` conecta el registro al ID Valorar con `relation=IDENTITY`, estado **PENDING**, evidencia de IDs oficiales y método de cotejo; no se fabrica actor ni fecha de verificación. La aprobación `VERIFIED` queda exclusivamente para un futuro flujo de administrador global autorizado.
- El importador no depende de `seed-localities.ts` ni toca `Locality`, `Neighborhood`, `Property`, `Development` o `RentalContract`. Inserta solo las filas Georef faltantes. Al repetir el mismo snapshot, omite correspondencias y departamentos ya vinculados; puede actualizar `name/kind/search` de un Department **solo** si ya existe vínculo externo inequívoco de esa misma versión, conservando ID y slug. Una versión diferente de la misma fuente exige revisión antes de importar.
- Dry-run: lecturas en conexión PostgreSQL `default_transaction_read_only=on`; el modo de aplicación revalida plan dentro de una transacción `SERIALIZABLE` con rollback ante conflicto. La identidad project/branch/endpoint/base/schema se valida desde la propia conexión. No se usan conexiones de producción.

## Ejecución

En el worktree aislado, con los archivos `.env` y `.env.development.local` del destino development protegido (sin exponerlos):

```bash
npm run db:dev:check -w api
npm run db:dev:geo-departments -w api -- --source=C:/cursor/valorar-geo-lab/fuentes/georef
```

El segundo comando es **solo dry-run**. Ejecutar importación real únicamente tras GO explícito posterior y nueva verificación de backup/identidad:

```bash
npm run db:dev:geo-departments -w api -- --source=C:/cursor/valorar-geo-lab/fuentes/georef --apply
```

Para una primera aplicación sobre catálogo vacío, revisar el informe del dry-run: 24 provincias conciliadas, suma 529, 529 inserts, 0 updates, 0 omitidos, 0 conflictos; repetir dry-run y verificar migraciones al día antes de aplicar. Después verificar 529 departamentos, 24 provincias cubiertas, 553 registros externos y 553 correspondencias PENDING con destino único, ninguna VERIFIED, cero cambios en entidades existentes, y volver a correr dry-run (0 inserts/updates). No ejecutar seed ni backfill. **La primera importación en Neon Development se realizó y verificó el 2026-12-17; no volver a ejecutar `--apply` sin un nuevo gate.**

## Informe del dry-run — Neon Development (2026-12-17)

Identidad verificada de la conexión: proyecto `square-lab-71259415`, branch `br-hidden-mud-ach3itrr`, endpoint directo `ep-super-glade-ac3ywgv7`, base `neondb`, esquema `public`. Snapshot de ambos archivos: `sha256:48d60607036eb42468e3d681937c82b90d86a130254c2e3b035ccfa4de916020`.

| Georef ID | ISO | Jurisdicción Georef | Divisiones |
| --- | --- | --- | ---: |
| 02 | AR-C | Ciudad Autónoma de Buenos Aires | 15 |
| 06 | AR-B | Buenos Aires | 135 |
| 10 | AR-K | Catamarca | 16 |
| 14 | AR-X | Córdoba | 26 |
| 18 | AR-W | Corrientes | 25 |
| 22 | AR-H | Chaco | 25 |
| 26 | AR-U | Chubut | 15 |
| 30 | AR-E | Entre Ríos | 17 |
| 34 | AR-P | Formosa | 9 |
| 38 | AR-Y | Jujuy | 16 |
| 42 | AR-L | La Pampa | 22 |
| 46 | AR-F | La Rioja | 18 |
| 50 | AR-M | Mendoza | 18 |
| 54 | AR-N | Misiones | 17 |
| 58 | AR-Q | Neuquén | 16 |
| 62 | AR-R | Río Negro | 13 |
| 66 | AR-A | Salta | 23 |
| 70 | AR-J | San Juan | 19 |
| 74 | AR-D | San Luis | 9 |
| 78 | AR-Z | Santa Cruz | 7 |
| 82 | AR-S | Santa Fe | 19 |
| 86 | AR-G | Santiago del Estero | 27 |
| 90 | AR-T | Tucumán | 17 |
| 94 | AR-V | Tierra del Fuego, Antártida e Islas del Atlántico Sur | 5 |
| **Total** | | **24 provincias conciliadas** | **529** |

El informe del comando incluye además `valorarId` y `valorarName` en cada una de las 24 filas; los vínculos se fijan exclusivamente por los pares oficiales Georef ID/ISO y `Province.isoCode`. Diferencias de presentación conservadas: `02/AR-C` Georef «Ciudad Autónoma de Buenos Aires» ↔ Valorar «Capital Federal»; `86/AR-G` «Santiago del Estero» ↔ «Santiago Del Estero»; `94/AR-V` «Tierra del Fuego, Antártida e Islas del Atlántico Sur» ↔ «Tierra Del Fuego». No se editan los registros Valorar.

Catálogo existente: 24 provincias, 0 departamentos. Plan: **529 Department a insertar, 0 a actualizar, 0 omitidos y 0 conflictos**; 24 referencias provinciales + 529 departamentales nuevas y 553 correspondencias `PENDING` previstas. 379 `DEPARTMENT`, 135 `PARTIDO`, 15 `COMMUNE` según fuente; ninguna localidad/barrio/subbarrio propuesta. La simulación de segunda corrida en prueba focalizada (mismos IDs fuente, links y slugs) da 0 inserts/updates y 529 omitidos; constraints `source/objectType/externalId/datasetVersion` y `provinceId/slug` protegen contra duplicados concurrentes. La verificación read-only posterior mantuvo Department/GeoExternalRecord/GeoCorrespondence en 0, Province en 24, Locality en 20376 y huella de identidades de Locality idéntica al postflight GEO-07A.

**GO técnico para solicitar autorización de importación real en Neon Development** con este mismo snapshot y tras repetir identidad, backup y dry-run; no se ejecutó `--apply`. El resultado no equivale a verificaciones administrativas `VERIFIED` ni habilita localidades homónimas.

## GEO-07B.1-APPLY — resultado en Neon Development (2026-12-17)

Autorización específica de la primera importación. Preflight repetido: guard `db:dev:check` OK, proyecto `square-lab-71259415`, branch `br-hidden-mud-ach3itrr`, endpoint directo `ep-super-glade-ac3ywgv7`, base `neondb`, esquema `public`; huellas del catálogo y de las FKs operativas iguales a la línea base GEO-07A. Dry-run previo sin cambios: 24 provincias, 529 inserts, 0 updates, 0 omitidos y 0 conflictos; 553 registros externos y 553 links `PENDING` previstos. Se ejecutó **una sola vez** `npm run db:dev:geo-departments -w api -- --source=C:/cursor/valorar-geo-lab/fuentes/georef --apply` en transacción.

Postflight read-only: **529 Department** (379 `DEPARTMENT`, 135 `PARTIDO`, 15 `COMMUNE`), **553 GeoExternalRecord** (`PROVINCE` 24, `DEPARTMENT` 529), **553 GeoCorrespondence PENDING**, cero VERIFIED/REJECTED, revisores o fechas de verificación; cada referencia tiene exactamente un vínculo. Las 24 provincias están representadas; sus conteos individuales coinciden con el JSON fuente y las 529 relaciones departamento → provincia concuerdan con `externalParentId` Georef, el enlace provincial y el prefijo oficial del ID. Cero referencias huérfanas en las relaciones auditadas.

Country 1, Province 24, Locality 20376, Neighborhood 0; `Locality.departmentId`, `Property.subNeighborhoodId` y `Development.subNeighborhoodId` siguen sin asignaciones. Huellas de IDs/slugs/padres Country, Province, Locality y de FKs geográficas Property, Development, RentalContract **idénticas** al preflight; el importador solo escribió Department/GeoExternalRecord/GeoCorrespondence. Prisma status: 42/42 migraciones aplicadas, ninguna pendiente. Segundo dry-run real: 24 provincias, **0 inserts, 0 updates, 529 omitidos, 0 conflictos**, cero referencias/links adicionales. No se ejecutó una segunda aplicación, seed ni backfill. **Postflight aprobado exclusivamente para Neon Development**; las correspondencias PENDING no constituyen verificaciones administrativas ni autorizan importación de localidades.
