# E2 — Motor durable de eliminación definitiva

Fecha: 2026-10-15. Implementación local, exclusivamente Development.

## Gate y preservación E1

- Rama `feature/property-permanent-deletion`, worktree
  `C:/Users/leomo/AppData/Local/Temp/opencode/valorar-property-deletion-e1`.
- HEAD inicial/final: `4a303472fb265276672cc4f9232f6658c53f270c`.
- Preflight: rama/HEAD/worktree esperados, 32 migraciones aplicadas, checksum E1
  verificado; sin divergencias inesperadas.
- Snapshot de los 28 archivos E1 con hashes, sin secretos:
  `C:/Users/leomo/AppData/Local/Temp/opencode/valorar-e1-before-e2-1792041144920`.
  Los archivos E1 extendidos son schema, package.json, documentación canónica y
  módulo/repositorio/servicio de autorización (transacción E1 reutilizable).
  Cambios E1 Admin, RBAC, Organización, contratos compartidos y tests preservados.
- Auditoría histórica intacta, SHA-256
  `3759251967dcdd9508f7b12994a3993680cd35b75ba5125fa00f059e510e5833`.
- Sin stage, commit, push ni deployment. E3 no iniciado.

## Arquitectura e implementación

Contrato canónico: `docs/04-modules/property-deletion-engine.md`.

Motor en `apps/api/src/modules/property-permanent-deletion/engine/`:

- Service interno para preparar, consultar, ejecutar con barrera fija, reintentar,
  abortar y recuperar preparaciones vencidas.
- Repository concentra Prisma/SQL, locks y captura del manifiesto técnico.
- Revalidación E1 dentro de la transacción: rol/permiso, usuario/tenant activos,
  capacidad ON, propiedad propia archivada y ausencia de contratos actuales.
- Tenant → User → Property → Operation; idempotencia por hash tenant/key y digest
  actor/target. Unique parcial de operación no terminal por propiedad.
- Operación, recursos y eventos durables; errores por enum, sin mensajes SQL o de
  proveedores, sin ficha/dirección/precio/credenciales. Manifest y keys no salen
  en el resumen interno de operación.
- Fencing por versión ante rollback/commit ambiguo; retry pre-DB limitado,
  expiración de 15 minutos y aborto que libera marca sin perder evidencia.
- Triggers PostgreSQL coordinan Property y sus hijos actuales. Restauraciones y
  cambios de listings/precios/imágenes/features/accesos quedan bloqueados mientras
  la preparación está marcada. Las reglas comerciales no cambian al preparar.
- `assertPropertyDeletionExecutionReleased()` siempre falla `E3_NOT_READY` antes
  del DELETE y del avance DB. No existe flag de entorno, endpoint, parámetro ni
  acción Admin para retirarlo. No hay worker de storage/Web.

## Protección contractual y decisión histórica

`RentalContract_propertyId_fkey` cambió atómicamente de SET NULL a **RESTRICT**,
con índice propertyId. Bloquea DRAFT, ACTIVE, ENDED y CANCELLED y referencias
cross-tenant, incluso en carreras con INSERT. No se modificó ningún contrato
preexistente, obligación, fulfillment, snapshot o evento contractual.

Se conserva FK simple: las dos anomalías tenant del preflight son fixtures E1
deliberados y documentados. Una FK compuesta exigiría corregir contratos existentes.

El usuario aprobó explícitamente **diferir la política histórica**. RESTRICT no
reconstruye vínculos eliminados ni impide el PATCH contractual de desvinculación.
La barrera fija impide purgar hasta cerrar esa política; no se infiere propiedad
por dirección ni se inventa asociación legacy.

## Base de datos

Destino validado mediante hostname/env y parámetros reales de sesión Neon:

| Campo    | Valor                                             |
| -------- | ------------------------------------------------- |
| Project  | `square-lab-71259415`                             |
| Branch   | `br-hidden-mud-ach3itrr`                          |
| Endpoint | `ep-super-glade-ac3ywgv7`                         |
| Host     | `ep-super-glade-ac3ywgv7.sa-east-1.aws.neon.tech` |
| Database | `neondb`                                          |

Migración nueva `202610150002_property_deletion_engine`, aplicada mediante
`npm run db:dev:migrate:deploy -w api`; ninguna migración aplicada fue editada.

- Prisma 7.8.0: schema, SQL y documentación sincronizados.
- Nuevas tablas: `PropertyDeletionOperation`, `PropertyDeletionResource`,
  `PropertyDeletionEvent`; enums de estado/cleanup/error/evento.
- Marca nullable en Property, FKs compuestas tenant/operación, checks de fases,
  contadores y cleanup; índice único parcial de operación activa.
- Seis triggers: raíz y Listing, Price, Image, FeatureAssignment, AgentAccess.
- Postflight: **33/33 migraciones aplicadas**.
- Checksum SQL E2 verificado contra `_prisma_migrations`:
  `fd9e76b008fd68970c6d8328d0869f8296e4a130b51a001e4014e6f597e8faeb`.
- Checksum E1 preservado:
  `29902284908645bd243a25217b879fb6c89583fac02343b8222fd31fe0686d40`.

### Datos sintéticos conservados

Se conservaron todos los fixtures; al finalizar se abortaron preparaciones, se
deshabilitó capacidad y se suspendieron tenants/desactivaron usuarios sintéticos.

| Prefijo E2                                | Propiedades | Contratos | Imágenes | Operaciones | Recursos | Eventos |
| ----------------------------------------- | ----------: | --------: | -------: | ----------: | -------: | ------: |
| `e2-dcbb4c11-3be7-4abd-8a03-876810b83c31` |          20 |         6 |        4 |           8 |        3 |      32 |
| `e2-79c3d428-8d06-431b-994c-012afd123e00` |          24 |         6 |        6 |          13 |        5 |      47 |
| `e2-84ff52d3-fd8d-46c6-a391-b0221aaedfef` |           1 |         0 |        1 |           1 |        1 |       2 |

Total E2: seis tenants suspendidos, 18 usuarios inactivos (incluye tres SU sin
tenant), 45 propiedades, 12 contratos, 11 imágenes, 22 operaciones ABORTED,
nueve recursos NOT_STARTED y 81 eventos. Cada suite compara digest de cada
contrato preexistente antes/después: idénticos. Sólo se crean contratos sintéticos.

La regresión E1 agregó el dataset
`e1-2e25cb25-004d-4e3d-ab13-20b08ca1061c`; conserva su anomalía cross-tenant
deliberada. Los datasets anteriores permanecen intactos.

Postflight global: **0 DB_DELETED, 0 marcas pendientes, 0 capacidades ON,
0 usuarios E2 activos y 0 recursos con cleanup iniciado**. No se borró ninguna
Property/imagen. Los DELETE de prueba de FK siempre fallaron; todas esas
transacciones terminaron en ROLLBACK. Cero llamadas R2/proveedores.

## Validación

| Gate                                            | Resultado                                                               |
| ----------------------------------------------- | ----------------------------------------------------------------------- |
| Prisma format / validate / generate             | OK                                                                      |
| Migration status y checksum real                | OK, 33/33                                                               |
| API focal E1/E2 + DTO Property                  | 31/31, cuatro suites                                                    |
| PostgreSQL E2                                   | 21/21; repetición focal posterior 1/1                                   |
| Regresión HTTP/PostgreSQL E1                    | 22/22                                                                   |
| Suite API ampliada                              | 958 aprobados, 1 skip, 1 timeout; repetición del archivo afectado 10/10 |
| Typecheck API                                   | OK                                                                      |
| Build API                                       | OK, incluye generate y build de paquetes dependientes                   |
| ESLint focal, cero warnings                     | OK                                                                      |
| Prettier código y documentos funcionales nuevos | OK                                                                      |
| git diff --check tracked/untracked              | OK, incluidos 26 archivos untracked                                     |

Cobertura real: cuatro estados contractuales + FK, carrera contrato/DELETE,
roles denegados, tenant ajeno, propiedad activa, revocación, datos de sesión
obsoletos, hijos bloqueados, restauración bloqueada, manifest mínimo, key inválida,
manifest cambiado, duplicados concurrentes de preparación/ejecución, rollback,
retry, servicio reiniciado, expiración/recuperación y ausencia de purga física.

Incidencias resueltas: fixture DTO adaptado al nuevo campo nullable; regex de keys
y spy de concurrencia ajustados para ESLint estricto. La suite API ampliada excedió
5 s en un test existente de compensación Houzez mientras corrían otros checks;
su archivo aislado aprobó 10/10 (caso afectado: 4.391 s). No se cambió Houzez ni se
aumentó el timeout. La suite ampliada no se presenta como pasada íntegramente en
una sola corrida. Admin conserva los gates E1, sin cambios E2 de interfaz.

## Riesgos residuales y decisión para E3

1. **Historia contractual:** decisión de retención/asociaciones pasadas y futuras
   pendiente; RESTRICT sólo protege referencias presentes.
2. **Storage:** ownership no acreditado, recursos UNVERIFIED, sin backend resuelto,
   lease ni worker de limpieza. E3 debe resolver referencias compartidas, uploads
   concurrentes, reintentos externos y política de retención. Un branch Neon no
   aísla R2; cualquier prueba storage requiere bucket independiente.
3. **Importación:** MigrationSourceRef es polimórfica, sin FK ni trigger E2; se
   captura/compara, pero falta coordinación con writers y tombstones que impidan
   reimportación. No retirar el gate apoyándose sólo en el hash del manifiesto.
4. **Web:** falta invalidación durable, con recuperación y reglas públicas cerradas.
   El subestado persistido no significa invalidación implementada.
5. **Operación:** falta conectar recuperación/limpieza a ejecutor interno durable,
   métricas y retención. E2 ofrece métodos internos, no scheduler ni rutas.
6. **Concurrencia legacy:** orden inverso de writers puede producir deadlocks;
   PostgreSQL revierte la transacción. Se requiere manejo operativo de retry al
   conectar E3. La serialización por tenant es deliberada y deberá medirse a escala.
7. **Prueba post-DELETE:** sólo persistencia simulada ejercita el tramo posterior
   a la barrera. E3 deberá probar el commit y cascadas en aislamiento cuando esté
   autorizado; este cierre no certifica una purga end-to-end.

**GO técnico para iniciar E3 como gate separado**, conservando estos bloqueos.
**NO-GO para habilitar o ejecutar eliminación definitiva.** E3 no iniciado. STOP.
