# GEO-08B-APPLY — 10 zonas CABA en Neon Development (2026-12-19)

**Estado: aplicado exclusivamente en Development.** Worktree `feature/geographic-catalog-v2`, sin commit/push, migración, seed ni consulta de producción. El operador confirmó directamente en Neon un respaldo **READY** previo al apply: `geo-08b-caba-pre-apply`, branch `br-sweet-pine-acjje8bu`, parent `br-hidden-mud-ach3itrr` (`rental-management-dev`), proyecto `square-lab-71259415`. El operador verificó 43 migraciones e igualdad de conteos, IDs y slugs entre respaldo y Development; el agente no tuvo acceso de gestión a Neon para comprobar el respaldo por API. El respaldo no fue el destino de escritura.

## Preflight

- Wrapper Development validó host `ep-super-glade-ac3ywgv7.sa-east-1.aws.neon.tech`; SQL read-only confirmó proyecto `square-lab-71259415`, branch `br-hidden-mud-ach3itrr`, endpoint `ep-super-glade-ac3ywgv7`, base `neondb`, esquema `public`.
- Prisma status: **43/43** migraciones. Base antes del apply: 48 `Locality` CABA V2, 0 `Neighborhood`, 0 `SubNeighborhood`; huella MD5 por ID/slug/departamento de esos 48: `c931ba2770b25d08e6d11a4736022c49`.
- JSON `apps/api/resultados/geo-08b-caba-zones.json` SHA-256 `c3330a766f915cdffdb3d487cd2f0c41a1a9d14785e6e5877b841d93bd06bbe0` intacto. Dry-run repetido tras confirmación del respaldo: **10 INSERT, 0 SKIP, 0 QUARANTINE**.
- Las páginas GCBA y los [términos GCBA](https://buenosaires.gob.ar/inicio/terminos-y-condiciones) acreditan CC BY 2.5 Argentina para sitios del Gobierno y Turismo. Atribución y condiciones centralizadas en [`sources-and-licenses.md`](./sources-and-licenses.md). El lote no usa OSM ni Argenprop. La licencia del XLSX UTA sigue sin declaración explícita; este gate no redistribuye ese dump.

## Apply y postflight

Ejecutado una sola vez sobre Development original con transacción `SERIALIZABLE`, wrapper y digest aprobado:

```bash
npm run db:dev:geo-neighborhoods-pilot -w api -- --source=resultados/geo-08b-caba-zones.json --apply --approved-sha256=c3330a766f915cdffdb3d487cd2f0c41a1a9d14785e6e5877b841d93bd06bbe0
```

Resultado: **10 INSERT**, 6 zonas Palermo (`Locality.id=cmxsjapao09myk0us8q7euhwh`, Comuna 14) y 4 Belgrano (`Locality.id=cmxsjaryp0eq6k0us35bl476m`, Comuna 13); los 7 candidatos pendientes no figuran en el lote. Lectura SQL posterior: `Neighborhood=10`, `SubNeighborhood=0`, 10 `GeoExternalRecord` `MANUAL_GCBA` con 10 `GeoCorrespondence` `IDENTITY/PENDING`. No se acredita identidad oficial GCBA ni límites exclusivos. Los 48 barrios oficiales mantienen la huella preflight exacta `c931ba2770b25d08e6d11a4736022c49`; migraciones siguen **43/43**. Segundo dry-run del mismo archivo: **0 INSERT, 10 SKIP, 0 QUARANTINE**. HTTP V2: Palermo 6 zonas, Belgrano 4, Saavedra 0 (selector opcional oculto cuando no hay opciones).

API valida `neighborhoodId` bajo la `Locality` seleccionada en Property/Development; pruebas focalizadas cubren aceptación y rechazo de otro padre. Las pruebas de formularios Admin comprueban payloads de creación/edición y recuperación de ID/nombre para ambos recursos (38 tests focalizados); API geo focalizada (8 tests), typecheck API/Admin/Web, lint focalizado y builds Admin/Web pasaron. No se crearon registros de Property/Development durante este gate: el guardado HTTP real requiere UAT humana. Admin reconstruido en `http://127.0.0.1:3014/login` (HTTP 200) y API `http://localhost:3002` permanecen disponibles; el proxy geográfico del Admin redirige a login sin sesión (HTTP 307). No había navegador de escritorio conectado para inspección visual autenticada: revisar en UAT desktop/móvil selector condicional, selección, guardado y recuperación en ambas pantallas.
