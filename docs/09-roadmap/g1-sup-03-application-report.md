# G1-SUP-03 — aplicación estructural controlada (2026-12-27)

> **Seguimiento 2026-12-28:** la UAT funcional del flujo de Propiedades fue aprobada por comunicación del operador en [G2-PROPERTY-CLOSE](g2-property-close-report.md). Las menciones a «UAT pendiente» siguientes describen la ventana de aplicación del 27 de diciembre; no acreditan cobertura visual por rol/viewport.

**Estado:** aplicada únicamente `202612270001_property_surfaces_price_currency_unique` en Neon Development original. UAT humana autenticada pendiente; API y Admin locales reconstruidos y disponibles para ella. Rama `feature/admin-v2-ux`, HEAD `35b752b`; sin commit, push, merge ni despliegue.

## Destino y preflight

- Wrapper `db-development.ts check` y conexión directa (sin `-pooler`): proyecto `square-lab-71259415`, branch `br-hidden-mud-ach3itrr`, endpoint `ep-super-glade-ac3ywgv7.sa-east-1.aws.neon.tech`, base `neondb`, esquema `public`. Identidad contrastada además en PostgreSQL por respaldo, auditorías e inventario. API/Admin locales detenidos durante la ventana de respaldo y migración.
- Respaldo custom **fuera de Git**: `F:/cursor/valorar-platform-backups/g2-structural-pre-o5YNGp/neondb.dump`, creado `2026-12-27T16:38:29.337Z`, 3.154.266 bytes, SHA-256 `acc060b017b37c3fe9605fe035700fcdd1a13d3821f8e9482ccdb7eb135b9dd8` verificado nuevamente con `Get-FileHash`. `pg_restore --list` y extracción completa de datos sin restaurar a otra base pasaron. Manifest adyacente. No se creó una rama ni se ejecutó restore de ensayo.
- `db:dev:migrate:status` registró 46 migraciones en archivos y únicamente la indicada pendiente (exit 1 esperado por Prisma). Auditoría read-only inmediatamente previa: 120 precios / 120 listings, **0** grupos repetidos `(listingId,currency)`.
- Inventario read-only en transacción `REPEATABLE READ`: 753 `Property` (SHA-256 `c325ca4783257493ef1796934617f4e7d76aab32041dd023741fb71c158fc5e8`), 120 `PropertyListing` (`aa0942eca1cff8602a1b8874d2ab99849ce05a89b9400885f5552da56ebca22e`), 120 `PropertyPrice` (`d15354c814d8de925e2ca7ceacf34a5e4a3afdfedc24f93ee9ed38c32eb8a076`). Manifest local: `F:/cursor/valorar-platform-backups/g2-structural-pre-o5YNGp/g1-sup-03-inventory.json`.
- Valores antes: 30 `totalArea` y 28 `coveredArea` no nulos; desglose por tipo, frentes/fondos y sumas/cantidad principal por moneda conservados en el manifest. Precios: ARS 10, suma `10500000.00`, 10 principales; USD 110, suma `3902381.00`, 23 principales. Cero duplicados.

## Aplicación y postflight

- `npm run db:dev:migrate:deploy -w api` por wrapper protegido aplicó **sólo** `202612270001_property_surfaces_price_currency_unique`. Transacción SQL bloqueó writers de precios, revalidó duplicados y ejecutó DDL aditivo atómicamente. Registro Prisma finalizado, checksum de SQL `76728e3cfd1c1dab75373d5999224600d833371bf694d2242edd85e7d1cc41aa`; `db:dev:migrate:status` posterior: **46/46**, esquema al día.
- `g1-sup-02-postflight.ts` read-only comprobó `totalArea NUMERIC(14,2)`, `semiCoveredArea NUMERIC(10,2)`, `propertyPlantCount INTEGER`, `totalAreaUnit` enum; nuevas columnas nullable sin defaults, checks validados e índice `PropertyPrice_listingId_currency_key` único y válido. 753 propiedades, 120 precios, cero duplicados y cero unidades sin superficie.
- `g1-sup-03-inventory.ts after` comparó identidad, conteos, **todas las columnas históricas por fila** de propiedades, listings y precios con las huellas previas (omitiendo sólo las tres columnas nuevas de la comparación de Property), además de resúmenes de superficie y precios. Coincidencia exacta; las tres columnas nuevas quedaron NULL en todos los 753 registros históricos. Sin backfill ni escrituras de prueba automáticas.

## Aplicaciones y UAT

- `npm run build -w api` regeneró Prisma Client y compiló Nest; `npm run build -w admin` compiló Next. API levantada por `npm exec -w api -- tsx scripts/db-development.ts api-compiled --enable-g2-uat-writes` en `http://localhost:3002` (autorización temporal de escrituras UAT conservada), Admin por `npm run start -w admin -- -p 3011` en `http://localhost:3011`. HTTP 200 en `/api/docs` y `/login`, respectivamente; no sustituyen la UAT autenticada de creación/edición y validaciones.
- Validación del inventario local: `eslint scripts/g1-sup-03-inventory.ts`, `npm run check-types -w api`; conservación de cambios locales preexistentes. No se tocó `apps/web`, producción ni otras ramas de Neon.

## Recuperación y siguiente gate

Si una UAT detecta una regresión que requiera revertir datos, detener escrituras y coordinar restore del dump/PITR con el operador. La migración aplicada no se edita ni se revierte con DDL manual; ante defecto de aplicación, volver a una versión compatible con las columnas aditivas mientras se decide el siguiente gate. La UAT humana autenticada y su resultado quedan pendientes.
