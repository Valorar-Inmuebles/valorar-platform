# GEO-09 — propuesta de migración pendiente (no aplicada)

Estado: propuesta original conservada para futuras ampliaciones. El cierre
operativo simplificado se prepara en `prisma/schema.prisma` y la migración
`202612200001_geo_catalog_basic_admin`, **aún no aplicada**. Véase el informe
GEO-09 para el alcance reducido y el GO/NO-GO de aplicación.

## Brechas comprobadas

- `Country`, `Province`, `Locality` y `Neighborhood` carecen de `isActive`.
  `Department` y `SubNeighborhood` ya lo poseen. `catalogStatus` y
  `legacyVisible` no son sustitutos de estado de ciclo de vida.
- `GeoCorrespondence.reviewedById` identifica revisiones de correspondencias,
  no registra las operaciones de catálogo. No existe una tabla de auditoría
  geográfica append-only con FK al usuario global, antes/después, motivo y fecha.
- Las selecciones nuevas no filtran el estado de todos los ancestros; activar
  campos sin actualizar los read models V1/V2 permitiría seleccionar descendientes
  de padres desactivados. Contratos y fichas históricas deben seguir resolviendo
  sus IDs sin perder referencias.

## Migración aditiva a preparar

La siguiente lista corresponde al diseño original completo, no al cierre
simplificado. En éste solo se administran Locality V2, Neighborhood y
SubNeighborhood; Country y Province quedan de consulta. Se incorporan dos
booleanos y un registro mínimo de operación, no el subsistema detallado aquí
descrito.

1. Agregar `isActive Boolean @default(true)` a Country, Province, Locality y
   Neighborhood. Sin reescribir IDs, slugs, FKs o datos postales. Documentar
   índices únicamente para filtros reales de selección/paginación.
2. Crear `GeoCatalogChange` (append-only): `id`, `actorUserId` (FK restrictiva
   a User), `entityType`, `entityId`, `action`, `before`/`after` JSON opcionales,
   `reason` obligatorio para desactivar o cambiar padre, `createdAt` y un
   identificador idempotente de solicitud. Catálogo global, sin `tenantId`.
   Distinguir altas, ediciones y cambios de estado; no usar
   `GeoCorrespondence` como diario de cambios.
3. En la misma transacción de un alta, registrar el actor autenticado, la
   operación y la procedencia como `GeoExternalRecord(source=VALORAR_MANUAL)`
   vinculada mediante `GeoCorrespondence(PENDING)`. Usar identidad propia
   estable; no inventar un ID externo de UTA/Georef/GCBA ni marcar `VERIFIED`.
4. Añadir escrituras con validación de unicidad vigente, nombres equivalentes
   dentro del mismo padre, padres activos, V1 inmutable, jerarquía CABA y
   bloqueo de cambio de padre con hijos o referencias; excluir cascadas.
5. Actualizar juntos selectores de altas, búsquedas públicas y validaciones de
   escritura para no ofrecer nuevas selecciones inactivas; mantener endpoints
   de lectura histórica de IDs inactivos. Considerar cachés existentes y su
   invalidación tras altas/ediciones/desactivaciones.

Antes de aplicar: preflight Neon Development protegido, backup confirmado,
revisión de constraints/índices SQL manuales de GEO-07B, migración Prisma nueva
sin editar las ya aplicadas, tests de referencias históricas y postflight de
conteos/IDs. **No hay DDL ni escrituras ejecutadas en este gate.**
