# GEO-07B.2 — conciliación de localidades (solo lectura)

El delta offline posterior GEO-07B.2B y sus fuentes adicionales se documentan en `docs/08-geo/geo-07b2b-report.md`; el plan base permanece inalterado.

## Fuentes y alcance

El script `apps/api/scripts/reconcile-georef-localities.ts` compara `Locality` existente de Neon Development (incluye uso por Property, Development, RentalContract), los 529 `Department` con vínculo Georef de GEO-07B.1, capturas locales Georef `provincias.json`, `departamentos.json`, `localidades.json`, y el SQL legado del seed (`apps/api/prisma/seed-data/{provincias,localidades}.sql`). No lee producción ni materializa correspondencias. Los hashes de fuente, catálogo y enlaces territoriales hacen el plan reproducible. Solo exporta IDs, nombres geográficos, CP y conteos agregados; no direcciones ni datos personales.

El legado contiene `sourceId`, `provincia_cod`, `nombre`, `cp`, `cod` alfanumérico propio (`SF-...`) y prefijo telefónico; **no contiene departamento, coordenadas o ID Georef**. El parser del seed descarta `cod` y `preftel` y el seed no persiste `sourceId`: deduplica por provincia+nombre normalizado (menor `sourceId`) y solo guarda nombre, CP y provincia. La coincidencia posterior entre una fila SQL y un CUID es una reconstrucción tentativa, no un nexo acreditado; `cp` no aparece en la captura Georef de localidades. `cod` no es un identificador oficial de Georef. GEO-04 confirma las jerarquías explícitas y advierte diferencias censales/comerciales (CABA, Lanús, Tigre); GEO-06 preserva Nordelta como localidad de mercado, sin asignarle automáticamente Tigre.

## Política de resolución

`ACCREDITABLE_EVIDENCE`: solo un vínculo Georef→Locality **ya verificado**, con actor global autorizado, fecha, método/evidencia y padre oficial compatible; nunca se crea en este gate. `CANDIDATE_UNIQUE`: nombre exacto o normalizado único en provincia con código ISO oficial y departamento Georef válido: **no es identidad acreditada**. `MULTIPLE_CANDIDATES`: más de un registro Georef por nombre normalizado en esa provincia. `NO_MATCH`: sin candidato, sin concluir inexistencia. `COMMERCIAL_OWN_POSSIBLE`: Nordelta (BA) documentado en GEO-06, ausente de localidades Georef; no se infiere departamento. `TERRITORIAL_CONFLICT`: provincia sin correspondencia, vínculos revisados incompatibles, o departamento ya asignado incompatible. CABA y categorías censales `Entidad`/`Componente de localidad compuesta` llevan señales de revisión semántica incluso con un solo candidato. Las siete colisiones de `Locality.search` se identifican por CUID: nunca se elige una fila por `search` ambiguo.

`proposedDepartmentId` y `proposedExternalId` describen **un candidato**, no una asignación ejecutable: solo las filas con `eligibleForAssignment=true` podrán integrar un futuro plan de aplicación, tras revisión humana y preflight independiente. No se escribe en `Locality.departmentId` ni en `GeoCorrespondence`. Los nombres, slugs, IDs y FKs quedan intactos.

## Reproducción

Desde el worktree, con `.env.development.local` y `.env` protegidos para el guard (sin mostrar credenciales):

```bash
npm run db:dev:check -w api
npm run db:dev:geo-localities-reconcile -w api -- --source=C:/cursor/valorar-geo-lab/fuentes/georef --output=resultados/geo-07b2-plan.json
```

El motor abre `default_transaction_read_only=on` y una transacción `REPEATABLE READ READ ONLY`, comprueba proyecto/branch/endpoint/base/esquema y exige los 529 enlaces territoriales y el snapshot de departamentos previamente importado. Si la salida ya existe, solo acepta contenido idéntico; no sobrescribe un plan distinto. No hay modo `--apply`.

## Plan de aplicación posterior

Revisar manualmente los casos prioritarios y sus fuentes; acreditar identidades o solo pertenencia territorial mediante evidencia adicional independiente (IDs cruzados oficiales, límites territoriales validados, o resolución administrativa explícita). Un nombre+provincia+CP legado sin CP en Georef **no** autoriza verificación. Registrar `VERIFIED` con un Super Admin autorizado, evidencia, fecha y método en un gate aparte; solo entonces construir un lote de `Locality.departmentId` por CUID, cotejar el padre compuesto provincia/departamento, ejecutar dry-run y aprobar escritura en Development. Mantener `CANDIDATE_UNIQUE`, múltiples, sin-match y comerciales sin asignación mientras falte evidencia. No modificar Locality ni contratos en GEO-07B.2.
