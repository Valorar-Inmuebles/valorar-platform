# G2-PROPERTY-CLOSE — cierre funcional y checkpoint local

**Fecha:** 2026-12-28. Rama `feature/admin-v2-ux`, worktree `F:/cursor/valorar-platform-admin-v2`, HEAD anterior `35b752b5666fad15bcccabf4a897d3cd25714950`.

## UAT funcional y alcance

El operador **confirma y aprueba funcionalmente** el flujo de Propiedades después de G2-COM-05. Esta es evidencia comunicada por el operador, no una UAT autenticada repetida por la IA. No consta matriz visual completa por SUPER_ADMIN con tenant, TENANT_ADMIN y AGENT ni por desktop/viewport angosto; no se atribuye a la batería automatizada cobertura visual, ni se afirma que esta sesión cargó archivos reales a R2.

El checkpoint consolida el Design System Admin V2 (listados, filtros, badges, checkboxes, tooltips), selector de impersonación SU, catálogo inmobiliario G2 con tipos/subtipos/grupos/conjuntos/características, historia y vista previa, integración de catálogo en Property; matriz de superficies/distribución, semicubierta/plantas/hectáreas y unicidad de precios por moneda; estados comerciales independientes de decisión web, publicación principal por inmueble, wizard Datos/Imágenes, SidePanels, búsqueda de ubicación, validación por campo, galería y portada; tests y documentación de los gates G1/G2/ADMIN-UX/MEDIA. Se incluyen las migraciones versionadas ya aplicadas únicamente en Neon Development original. Sin cambios en `apps/web` ni funcionalidad nueva en este cierre.

## Evidencia técnica y base de datos

- Rama y worktree revisados antes de staging; 241 rutas modificadas o nuevas al inicio, staging vacío. No se detectaron `.env`, secretos en rutas, logs, dumps o artefactos de build entre los archivos versionables. Los scripts de respaldo son código fuente; los dumps permanecen fuera de Git. No se descartó trabajo anterior.
- `prisma validate` pasó. Wrapper `db:dev:check` confirmó conexión Development protegida; `db:dev:inspect` corroboró project `square-lab-71259415`, branch `br-hidden-mud-ach3itrr`, endpoint `ep-super-glade-ac3ywgv7`, `neondb.public`, **47 filas de migraciones finalizadas/0 pendientes**. `db:dev:migrate:status`: 47 en el directorio, schema al día. Sólo lecturas; no se ejecutaron migraciones, seeds, backfills, escrituras Neon ni R2. Este resultado no implica el estado de otros entornos.
- API: Jest **143/143 suites**, **1145 aprobadas**, **1 omitida**; `check-types` y `build` aprobados. Admin: Vitest **67/67 archivos, 421/421 pruebas**; `check-types` y `build` aprobados. `@repo/ui`: **9/9 archivos, 51/51 pruebas**. Las pruebas Admin de contratos antiguos se alinearon a los controles compartidos y mensajes documentados, sin cambiar su comportamiento.
- ESLint focalizado API en 42 rutas afectadas y Admin en las rutas actualizadas durante el cierre: **0 errores/0 warnings**. Lint Admin completo: **0 errores, 4 warnings ya documentados** en Emprendimientos, avatar y configuración de entorno; su script estricto sale con código 1 por los warnings. Barrido API global sin `--fix`: **319 errores en 61 archivos** (formatos y deuda de tipado histórica, mayormente fuera del bloque); el script `npm run lint -w api` aplica `--fix`, por lo que se evitó para no reescribir trabajo ajeno. Se formatearon cuatro archivos API afectados por el bloque y se confirmó su lint focalizado sin desvíos. `git diff --check` aprobado.

## Entorno y siguiente bloque

API compilada en `:3002` reiniciada con wrapper `api-compiled` **sin** `--enable-g2-uat-writes`, el wrapper informa `G2 UAT HTTP writes: BLOCKED (read-only)`; Admin compilado en `:3011`. Verificación de disponibilidad HTTP al cierre. El bloqueo HTTP de escrituras no altera ni revoca credenciales de base; el wrapper protegió la identidad del destino. **Próximo bloque: Emprendimientos y Tipologías**, todavía sin implementación en este gate.
