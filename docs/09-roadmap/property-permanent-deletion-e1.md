# E1 — Autorización de eliminación definitiva de propiedades

Fecha: 2026-10-15. Implementación local; sin despliegue ni ejecución de purga.

## Gate y Git

- Branch: `feature/property-permanent-deletion`.
- HEAD inicial/final: `4a303472fb265276672cc4f9232f6658c53f270c` (sin commits).
- `main`, `origin/main` y `ls-remote origin refs/heads/main` coincidían al inicio.
- El worktree principal tenía únicamente la auditoría previa sin versionar. Se
  creó un worktree limpio desde main en
  `C:/Users/leomo/AppData/Local/Temp/opencode/valorar-property-deletion-e1` y se
  copió el informe sin modificarlo. Original y copia son byte a byte idénticos,
  SHA-256 `3759251967dcdd9508f7b12994a3993680cd35b75ba5125fa00f059e510e5833`.
- Worktrees/backups anteriores preservados. Sin stage, commit, push o deployment.

## Roles y decisión aprobada

Roles canónicos verificados en Prisma y `@repo/rbac`: `SUPER_ADMIN`,
`TENANT_ADMIN`, `MANAGER`, `AGENT`, `COLLABORATOR`. No existe rol Propietario,
`ownerUserId`, `isOwner` ni una designación de titular en el alta de Tenant.

Se pidió y obtuvo aprobación explícita para mapear Propietario/Administrador a
`TENANT_ADMIN` **a efectos de E1**. Todos los TENANT_ADMIN del tenant quedan
comprendidos; un propietario con otro rol permanece denegado. No se infiere
titularidad ni se modifica el rol de ningún usuario existente.

`property.permanent_delete` es independiente, fijo y exclusivo TENANT_ADMIN.
SU administra la habilitación, pero no recibe ese permiso ni puede obtener
elegibilidad de ejecución. La recomendación histórica de SU ejecutor de la
auditoría queda reemplazada por la decisión aprobada, sin editar el informe.

## Implementación

- `TenantSetting.propertyPermanentDeleteEnabled`: false por defecto; fila ausente
  también significa false. Versión entera para comparación y actualización (CAS).
- GET/PATCH de Plataforma exclusivos SU; actor activo/rol releídos de DB. Lock
  Tenant → User, revisión de versión, cambio y evento en la misma transacción.
- `PropertyDeletionCapabilityEvent`: auditoría de cambios efectivos, actor técnico
  SU, tenant, antes/después, versión/fecha. No almacena datos personales ni secretos.
- `PropertyPermanentDeletionService`, exportado por módulo propio, evalúa sesión,
  tenant efectivo/activo, actor activo, rol canónico + permiso, flag, pertenencia,
  archivado y existencia de contratos de cualquier estado. Fail-closed.
- Snapshot REPEATABLE READ, consultas acotadas para una propiedad y como máximo
  una referencia contractual. Referencias contractuales cross-tenant también
  bloquean, sin exponer identificación ni contenido al cliente.
- DTOs Swagger y contratos de `@repo/shared-types`. Respuestas no-store.
- Organización no acepta los campos y el repositorio tiene allowlist explícita
  contra asignación masiva incluso desde llamadas internas.
- Matriz informativa de permisos Admin incluye el nuevo permiso. Label del permiso
  anterior corregido a “Archivar propiedades”, conservando autorización y comportamiento.

### Contratos

| Método | Ruta                                                | Resultado                                                     |
| ------ | --------------------------------------------------- | ------------------------------------------------------------- |
| GET    | `/properties/permanent-deletion-capability`         | enabled, version, roleAllowed, effective                      |
| GET    | `/properties/:id/permanent-deletion-eligibility`    | eligible E1, reasons, capabilityVersion, pendingChecks        |
| GET    | `/platform/tenants/:id/property-permanent-deletion` | Configuración SU por tenant                                   |
| PATCH  | `/platform/tenants/:id/property-permanent-deletion` | `{ enabled, expectedVersion }`; 409 si versión desactualizada |

Capacidad y elegibilidad siempre incluyen `executionAvailable: false`. No existe
DELETE definitivo ni operación de purga. La elegibilidad no es un token para
ejecutar ni acredita ownership/retención de imágenes.

Contrato canónico: `docs/04-modules/property-permanent-deletion.md`.

## Base de datos

Destino Development existente, validado mediante identidad live antes de escribir:

| Dato         | Valor                                             |
| ------------ | ------------------------------------------------- |
| Proyecto     | `square-lab-71259415`                             |
| Branch       | `br-hidden-mud-ach3itrr`                          |
| Endpoint     | `ep-super-glade-ac3ywgv7`                         |
| Host directo | `ep-super-glade-ac3ywgv7.sa-east-1.aws.neon.tech` |
| Base         | `neondb`                                          |

Se creó sólo el archivo ignorado `.env.development.local` del worktree con la URL
de ese destino y marcadores development. Sin copiar credenciales R2/proveedores.

Migración aditiva: `202610150001_property_permanent_deletion_authorization`.
Schema, SQL nuevo y documentación sincronizados; ninguna migración anterior editada.
Aplicada mediante `npm run db:dev:migrate:deploy -w api`, después del guard y de
comprobar que era la única pendiente. Postflight: **32/32 al día**, checksum exacto
`29902284908645bd243a25217b879fb6c89583fac02343b8222fd31fe0686d40`.
La única fila settings preexistente quedó OFF/versión 0; no se habilitó negocio real.

Prisma CLI rechazó inicialmente `sslmode=verify-full` con P1001. Usando
`sslmode=require` compatible con el CLI, sobre el mismo endpoint, status/deploy
aprobaron mediante el wrapper original. El driver pg de pruebas usa explícitamente
verify-full. No hubo fallback de migración SQL manual ni elusión del guard.

### Fixtures y datos afectados

Primer intento de integración: fixture contractual no cumplía el CHECK del número
`ALQ-000000`; la transacción de preparación se revirtió íntegra. Se corrigió el
fixture, no las reglas Rental. Una pasada posterior detectó una expectativa HTTP
incorrecta (tenant suspendido: Auth devuelve 401 antes de TenantGuard); corregida.

Dos datasets sintéticos persistidos, identificados por:

- `e1-61378fd5-ea5a-484f-8dff-f46d643f58de`
- `e1-af6aec7e-af73-404e-b784-ed9b14826716`

Postflight de ambos: **4 tenants suspendidos, 12 usuarios inactivos, 14 propiedades,
10 contratos sintéticos y 60 eventos de configuración; 0 capacidades habilitadas**.
Cada dataset contiene un vínculo contractual cross-tenant deliberado para verificar
fail-closed; no confundirlo con datos reales ni con integridad del dataset canónico.
Fixtures conservados, sin DELETE de registros ni imágenes. No se modificaron
contratos preexistentes ni código/schema del dominio Rental; no se ejecutó Houzez.

## Validaciones

| Gate                                                            | Resultado                                           |
| --------------------------------------------------------------- | --------------------------------------------------- |
| Prisma format / validate / generate                             | OK, Prisma 7.8.0                                    |
| Migración/status/checksum Development                           | OK                                                  |
| Tests focales E1 + frontera Organización                        | 19 aprobados                                        |
| Regresión API Property/Listings/Auth/Plataforma/Organización/E1 | 223 aprobados, 1 skip preexistente, 21 suites       |
| HTTP real + PostgreSQL E1                                       | 22 aprobados                                        |
| Admin permisos/listado/publicación                              | 29 aprobados                                        |
| Suite Admin completa (`--no-file-parallelism`)                  | 247 aprobados, 32 suites, sin errores no capturados |
| Typecheck API/Admin/shared-types                                | OK                                                  |
| Build API/Admin                                                 | OK                                                  |
| ESLint archivos afectados                                       | OK, cero errores/warnings                           |
| Prettier código afectado y documento funcional nuevo            | OK                                                  |
| git diff --check                                                | OK                                                  |

Los tests reales cubren OFF por defecto, configuración SU, revocación, mapeo de
Propietario/Administrador, denegación otros roles/SU, spoofing tenant/permisos,
propiedad activa/archivada, contratos DRAFT/ACTIVE/ENDED/CANCELLED, anomalía tenant,
payloads inválidos, asignación masiva, cambio de rol/estado y concurrencia CAS con
un ganador/409 y un único evento. El archivado se conserva bajo `property.delete`
y las suites existentes de Property/Listings y matriz RBAC permanecen aprobadas.

Desviaciones de tooling:

- `npm run lint -w @repo/rbac` no tiene flat config en el baseline.
- El config de shared-types importa un subpath `@repo/eslint-config/base.js` no
  exportado. Se ejecutó ESLint programáticamente con la misma configuración base
  compartida sobre archivos afectados; no se cambiaron configs ajenas.
- Build Admin conserva aviso existente de Next sobre `middleware` → `proxy`.
- La primera suite completa Admin detectó el permiso faltante en su matriz; se
  incorporó y el test focal pasó. También observó un timer de Toast tras teardown
  de Perfil (`window is not defined`); Perfil aislado sobre main aprobó 15/15.
  Repetición integral secuencial: **247/247 aprobados**, sin errores no capturados.
  No se modificó Toast/Perfil; queda registrada la observación de teardown paralelo.

## Riesgos residuales y siguiente gate

1. Elegibilidad E1 es un snapshot; una futura ejecución debe revalidar dentro de
   su transacción. No autoriza una ejecución posterior con un resultado cacheado.
2. La FK Rental continúa SET NULL; siguen pendientes RESTRICT y conservación de
   vínculos históricos/desvinculación. No hay purga que pueda aprovechar esa brecha
   en E1. No se modificó Rental para resolverla en este gate.
3. Storage/retenciones/manifiestos, uploads pendientes, operación durable,
   coordinación de writers, tombstones e invalidación Web siguen pendientes.
4. No existe propietario diferenciado. Cambiar ese modelo requiere decisión nueva;
   un grant o rol personalizado no puede eludir el check canónico TENANT_ADMIN.
5. La consulta defensiva de contratos también detecta tenant inconsistente; con
   grandes volúmenes deberá medirse el acceso por propertyId al diseñar las FKs E2.
6. El rollout futuro necesita aplicar la migración antes del runtime que lee los
   campos nuevos. No se preparó ni ejecutó un rollout productivo en E1.

**GO técnico para iniciar E2 en un gate separado, conservando estos bloqueos y
las restricciones de ambiente. NO-GO para ejecutar eliminación definitiva.**
E2/E3/E4 no iniciados. Sin R2, borrados de propiedades/imágenes, push o deployment.
