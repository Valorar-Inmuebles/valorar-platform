# G2-COM-01 — implementación previa a la aplicación G2-COM-02

> Este informe registra la preparación anterior. La aplicación y el estado actual de Neon Development original están en [G2-COM-02](g2-com-02-application-report.md).

**Rama:** `feature/admin-v2-ux`. **Alcance:** Prisma, API, Admin y documentación. **Sin escrituras en Neon, sin migración aplicada, sin cambios en `apps/web`, sin commit/push/despliegue.** El nuevo binario API precisa la migración; mantener la API anterior mientras no esté aplicada.

## Resultado funcional

La matriz definitiva es [`property-commercial-publication.md`](../04-modules/property-commercial-publication.md). `Property.isActive` archiva sin cambiar los estados de las tres operaciones independientes. Los estados nuevos de alta no dependen de requisitos web. `PAUSED` conserva su significado histórico indeterminado; sólo el operador puede reclasificarlo como `SUSPENDED`. La decisión web vive en `PropertyListing.publicationEnabled`; los lectores públicos, el proxy de existencia de slug, el read-model SQL de Admin y Dashboard la respetan. Una degradación la retira sin cambiar `status`; restaurar portada, precio o propiedad no repone la decisión. `publishedAt` no se usa para inferir visibilidad.

El SidePanel de alta y edición conserva el mismo formulario, orden y controles. El wizard guarda `status` comercial directamente tras crear la operación DRAFT sin publicarla ni forzar paso por Imágenes. En edición la acción Publicar/Retirar es separada de Guardar situación comercial. Reservada/Cerrada pueden publicarse sin precio y Disponible precisa precio principal.

## Auditoría histórica de Development original

Lecturas únicamente con `BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY` tras comprobación de env, baseline, host directo, project, branch, endpoint, database y schema. `npm exec -w api -- tsx scripts/db-development.ts g2-com-01-audit`: 120 operaciones, 120 precios; 33 visibles (`SALE/ACTIVE=21`, `RENT/ACTIVE=12`) y 87 ocultas (`SALE/PAUSED=87`). Dos RENT/ACTIVE visibles carecen de `publishedAt`. Ninguna PAUSED se reclasifica. Checksums de fila y precio, junto con procedimiento, en el contrato funcional. La migración snapshot asigna true exactamente a esas filas visibles si no hay drift al aplicar; la comparación interna bloquea divergencias.

## Procedimiento preparado para aplicar en Development (ejecutado en G2-COM-02)

1. Congelar escrituras Admin/API/importaciones y verificar disponibilidad del respaldo anterior. Ejecutar `npm run db:dev:check -w api`, `npm run db:dev:migrate:status -w api` y `npm exec -w api -- tsx scripts/db-development.ts g2-com-01-audit`; verificar identidad, 120/120, 33/87 y hashes. Si hay diferencias, revisar inventario actual y preservar visibilidad efectiva actual por fila; no aplicar con expectativa obsoleta.
2. Crear **nuevo** respaldo verificado fuera del repositorio con `npm exec -w api -- tsx scripts/db-development.ts g2-backup`; conservar ruta, checksum y ensayo de lectura `pg_restore --list` según el procedimiento G1-SUP-03. No sobrescribir el respaldo previo.
3. Revisar el SQL `apps/api/prisma/migrations/202612270002_property_listing_independent_publication/migration.sql`, confirmar que G2 y G1-SUP-03 previas están aplicadas, volver a ejecutar la auditoría protegida, y sólo tras autorización ejecutar `npm run db:dev:migrate:deploy -w api`. El UPDATE y comprobación están dentro de una transacción; si falla, registrar motivo y no desplegar la API nueva.
4. Aún con escrituras congeladas, ejecutar la auditoría protegida (activa postflight al encontrar las dos columnas). Exigir `postflight.mismatch=0`, `postflight.enabled=33`, `postflight.visible=33`, `postflight.dated=0`, 120 operaciones y 120 precios, los mismos hashes y matriz 33 visibles/87 ocultos. Confirmar estados/IDs/fechas/precios y permisos antes de habilitar el binario API nuevo y levantar el freeze. No usar `db push` ni `migrate dev` en esta base.
5. Si hay error antes del commit de migración, no habilitar la API nueva; la transacción revierte. Si el postflight falla tras commit, bloquear escrituras y despliegue, conservar evidencia y restaurar el respaldo **a un destino Development aislado** con la herramienta de restauración verificada; contrastar hashes/visibilidad e identidad antes de cualquier recuperación en la rama original. Nunca aplicar una corrección ad hoc o restaurar sobre la base original sin una autorización específica.

## Verificaciones locales

- Prisma `validate` y `generate`: aprobados; sin `migrate deploy`.
- API/Administración: typechecks y builds aprobados.
- Pruebas focalizadas: transiciones, aislamiento tenant/autorización, requisitos de publicación, archivado/restauración, pérdida de portada, no-republicación, wizard, visibilidad de cards y gate público de slug aprobados. Suite `apps/admin/lib/property`: 206/206 aprobadas (se actualizaron expectativas obsoletas del layout G1 y del nombre «Estado comercial»).
- ESLint de archivos Admin afectados y API focalizados aprobado; el lint global de Admin aún encuentra warnings en otros archivos del worktree. `property-publishability.service.ts` y `db-development.ts` conservan formateo previo extenso, sin reformateo masivo para preservar los cambios locales.
- `git diff --check`: aprobado. `:3011/login` y `:3002/` devuelven HTTP 200; UAT visual autenticada pendiente porque el navegador de escritorio no está conectado. El servicio HTTP en `:3002` no debe sustituirse por el build nuevo mientras la migración siga pendiente.
