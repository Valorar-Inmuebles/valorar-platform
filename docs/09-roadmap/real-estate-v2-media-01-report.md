# VAL-FUNC-MEDIA-01 — Fotografías: avance Admin y bloqueo de contrato

Fecha: 2026-12-20. Estado: **implementación parcial en Admin; NO-GO para aprobar DEF-09A completo**. Baseline: `feature/admin-v2-ux`, HEAD `056a6d0`, cambios G1/GEO/documentales anteriores preservados. Sin escrituras sobre registros reales, migraciones ni despliegue.

**Continuidad:** MEDIA-02 autorizó el alcance API y documenta la implementación local posterior en [`real-estate-v2-media-02-report.md`](real-estate-v2-media-02-report.md). El bloqueo de este informe describe el estado anterior, no el contrato nuevo.

## Implementado

- Property y Development comparten `PhotoUploadQueue` y transferencia `XMLHttpRequest` a la URL firmada del proveedor configurado; continúan usando acciones existentes para obtener URL y registrar metadata. Tres transferencias simultáneas, registro secuencial en orden de selección, agregado de archivos durante cargas activas, miniatura local, porcentaje individual únicamente con bytes medidos, resumen de bytes transferidos y contador de registros confirmados. No se informa completada antes del registro.
- Validación de MIME/tamaño (JPG/PNG/WebP/GIF, 10 MB) y límite de 30 por entidad; cola con estados, cancelación de pendientes o transferencias activas, reintento de errores previos al intento de registro, advertencia de navegación y liberación de vistas previas. Ante un error tras intentar registrar metadata, se evita reintentar automáticamente por posible duplicación: actualizar la galería y verificar primero. Esto preserva el contrato existente sin simular idempotencia.
- Los permisos, pertenencia tenant y validación definitiva de límites permanecen en la API. Las galerías actuales mantienen el flujo de edición, portada y eliminación individual sin normalizar históricos al abrir.

## Bloqueo para etapas 4–6 (orden, portada y gestión completa)

El contrato `/property-images/reorder` y `/development-images/reorder` solo persiste `sortOrder`; `PATCH /:id` modifica `isCover` por separado; DELETE de la portada promueve el siguiente por `createdAt`, no por `sortOrder`. En listados la API ordena primero por `isCover` y después por `sortOrder`. Por tanto, una secuencia de dos llamadas desde Admin (reordenar + marcar portada) admite estados intermedios y fallos parciales. Una vista nueva que anuncie siempre la primera imagen como portada o una eliminación múltiple que prometa promoción por orden sería engañosa; no se ha incorporado. Registros históricos con portada fuera de primera posición permanecen intactos.

**Autorización requerida:** contrato atómico tenant-scoped para reordenar y designar portada (o imponer portada = menor `sortOrder` en el servidor), promover por orden efectivo al borrar, y política explícita para datos históricos sin normalizarlos al abrir; para reintentos de registro incierto, operación idempotente con identificador estable. Evaluar concurrencia de creaciones y límite de 30 en el servidor. Una vez acordado, completar vistas galería/lista compartidas, chevrons, drag & drop, ampliación, selección y borrado múltiple con pruebas de consistencia y recuperación. Cualquier cambio API/Prisma/infra requiere autorización aparte.

## UAT y límites

Las pruebas del nuevo flujo simulan la transferencia y no modifican datos reales. La visualización del progreso requiere que el proveedor de storage permita el PUT desde el navegador con CORS apropiado para XHR; verificar en UAT autenticada antes de afirmar compatibilidad operativa con R2/S3/Supabase. El máximo y los tipos se mantienen iguales a los de la API, sin incremento. La primera foto seleccionada conserva el menor `sortOrder`, pero si falla mientras otras se registran primero, la portada asignada por la API puede diferir: esto forma parte del bloqueo descrito.
