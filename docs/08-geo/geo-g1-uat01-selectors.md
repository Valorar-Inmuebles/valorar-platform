# VAL-FUNC-G1-UAT-01 — Selectores operativos de ubicación

Estado: **ajuste local implementado; revisión visual pendiente** (2026-12-20). La UAT visual de G1 aprobó el formulario y solicitó deshabilitar temporalmente la selección de zonas comerciales y subbarrios/sectores en el alta y edición de Property y Development.

La configuración reversible `SHOW_OPTIONAL_MICROZONES` de `apps/admin/lib/geo/location-selector-config.ts` gobierna exclusivamente los selectores compartidos de Admin (`PropertyLocationFields`):

- CABA: País → Provincia → **Barrio oficial** (`Locality`, con su comuna derivada). No se muestra ni se consulta el selector de zonas comerciales (`Neighborhood`, antes «Subbarrio / zona») ni subbarrios/sectores (`SubNeighborhood`). El código postal aprovecha el espacio contiguo al barrio en la grilla.
- Resto del país: País → Provincia → Partido/Departamento → Localidad → Barrio / Zona (`Neighborhood`) cuando exista. No se muestra ni consulta el nivel `SubNeighborhood`. El código postal se acomoda en la grilla tras los selectores visibles.
- No hay spinners, mensajes de error ni validaciones de campos deshabilitados. La carga de barrios oficiales CABA y el nivel `Neighborhood` fuera de CABA conservan su comportamiento. El catálogo global y la administración SU de `Neighborhood` y `SubNeighborhood` siguen disponibles; no se cambian ni se borran datos.
- En edición se conserva el `neighborhoodId`/`subNeighborhoodId` histórico si la ubicación no cambia; volver a elegir el mismo barrio oficial tampoco limpia vínculos. Cambiar un nivel padre usa la cascada existente para limpiar los descendientes, según su jerarquía. Los formularios mantienen sus reglas de escritura: ocultar un control no envía automáticamente `null` en PATCH.

Pruebas: `apps/admin/lib/geo/location-fields.spec.ts` verifica ausencia de controles, solicitudes y errores, preservación histórica, cascada y barrios oficiales; `apps/admin/lib/property/form.spec.ts` y `apps/admin/lib/development/geo-form.spec.ts` verifican payloads de alta/edición. La habilitación futura requiere cambiar la configuración y revisar la UAT correspondiente, sin cambio de esquema.
