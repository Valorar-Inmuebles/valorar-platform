# Eliminación definitiva de propiedades — E1

**Extensión E2:** contrato durable en `property-deletion-engine.md`. E1 conserva
sus endpoints y `executionAvailable: false`. Política histórica diferida por
decisión explícita; ninguna respuesta E1/E2 autoriza ejecución antes de E3.

Fecha: 2026-10-15. Alcance: configuración y autorización; ejecución no disponible.

## Decisión funcional aprobada

- SU (`SUPER_ADMIN`) habilita/deshabilita por tenant, pero no puede ejecutar.
- Propietario y Administrador se representan **para E1** mediante `TENANT_ADMIN`,
  mapeo aprobado explícitamente. No existe un titular diferenciado en Tenant/User.
  No se infiere titularidad ni se reasignan roles. Todos los demás roles se deniegan.
- Permiso fijo independiente `property.permanent_delete`, sólo `TENANT_ADMIN`.
  La comprobación de rol canónico es obligatoria además del permiso; ningún grant
  personalizado podrá sustituirla. `property.delete` sigue siendo archivado.
- `TenantSetting.propertyPermanentDeleteEnabled` es booleano NOT NULL, default
  false; settings ausentes equivalen a false. Sólo Plataforma SU puede escribirlo.
  `propertyPermanentDeleteVersion` es entero no negativo, default 0, para CAS.
- Cada cambio efectivo genera `PropertyDeletionCapabilityEvent`: tenant, actor
  técnico, estado anterior/nuevo, versión y fecha. Unique `(tenantId, version)`.
  Actor sin FK deliberadamente: preservar identidad histórica ante baja de User;
  no almacenar PII. Tenant con FK RESTRICT. No hay auditoría de purgas en E1.

## Contratos HTTP

Todos requieren sesión; respuestas privadas `Cache-Control: private, no-store`.

| Método / ruta                                             | Autorización / resultado                                                                            |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| GET `/properties/permanent-deletion-capability`           | Tenant efectivo ACTIVE; capacidad persistida, versión, rol permitido y capacidad efectiva del actor |
| GET `/properties/:id/permanent-deletion-eligibility`      | TENANT_ADMIN + permiso nuevo; 404 si propiedad no pertenece al tenant; evaluación E1                |
| GET `/platform/tenants/:id/property-permanent-deletion`   | Sólo SU; configuración del tenant indicado en path                                                  |
| PATCH `/platform/tenants/:id/property-permanent-deletion` | Sólo SU; `{ enabled: boolean, expectedVersion: integer >= 0 }`; 409 si versión cambió               |

Plataforma no requiere tenant seleccionado: el path identifica el destinatario.
SU sin tenant seleccionado no puede consultar capacidad operativa (400), y SU
con tenant tampoco obtiene autorización de ejecución. Tenant suspendido no tiene
capacidad efectiva; SU puede revocar/configurar su flag desde Plataforma.
Auth existente rechaza con 401 al usuario de tenant suspendido; TenantGuard
rechaza con 403 a SU que intenta operar en ese tenant.

La elegibilidad devuelve `eligible` para las reglas **E1**, `reasons`, versión de
capacidad y `executionAvailable: false` constante. Bloquean flag OFF, propiedad
activa y cualquier contrato actualmente vinculado, sin filtrar estado. Referencias
contractuales inconsistentes cross-tenant bloquean sin exponer datos ajenos.
Storage, retención histórica, tombstones, confirmación y coordinación de writers
son verificaciones pendientes explícitas; `eligible` nunca es un token de ejecución.

## Seguridad y concurrencia

La API relee actor activo/rol/membresía y tenant en PostgreSQL. Falta de identidad,
tenant, settings o datos requeridos nunca habilita. Las lecturas usan un snapshot
REPEATABLE READ por request; no cache ni flags/permisos enviados por cliente.
La revocación es visible en la siguiente consulta; una lectura concurrente puede
ver el snapshot previo. Una futura ejecución deberá revalidar dentro de su commit.

Cambios SU: lock Tenant → lock compartido User → settings; CAS por versión,
actualización y evento en la misma transacción. Dos cambios con igual versión no
pueden sobrescribirse. Repetir el estado actual con versión vigente es no-op.
La configuración de organización usa allowlist explícita y DTO sin estos campos.

## Límite del gate

Sin DELETE definitivo, marca de purga, operación durable, worker, R2, invalidación
Web ni cambios Rental/Houzez. Sin UI de ejecución. La auditoría histórica permanece
intacta; su propuesta de SU ejecutor queda reemplazada por esta decisión E1.
Migración nueva `202610150001_property_permanent_deletion_authorization`, sólo
aplicable en Development aislado validado; no habilita tenants existentes.
El pase a E2 requiere gates técnicos E1 y resolver los bloqueos de la auditoría
que correspondan a su alcance. E2 no está iniciado.
