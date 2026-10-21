# Reservas de identidad y tombstones — E3B.3

Extiende E2 y D4/D5. No habilita DELETE; E3_NOT_READY sigue incondicional.

## Identidades y persistencia

`PropertyIdentityReservation` conserva tenant, tipo PROPERTY_ID/SLUG/SOURCE,
namespace, valor técnico exacto, SHA-256 del valor (versión 1), Property lógico,
estado CLAIMED/ACTIVE/RETIRED y operación E2 de retiro. Sin direcciones, títulos,
contactos ni URLs. No tiene FK a la raíz que desaparezca con el futuro DELETE.

Unicidad de slug/origen por tenant; ID de Property global, como su PK. Slugs se
comparan con la misma semántica exacta que la unique actual y el routing; API ya
valida lowercase/números/guiones. Las identidades conocidas desde este corte no se
reasignan a otra raíz, incluidos aliases adquiridos por cambios de slug. No se
reconstruyen aliases anteriores desconocidos. La misma raíz puede volver a un alias
propio activo. Otro tenant puede usar el mismo slug/origen con otro Property ID.

**Decisión explícita de origen:** conservar la tupla opaca existente
`tenantId + sourceSystem + sourceId + entityType=property`, sin inferir instancias
desde URL/batch. Namespace SOURCE es sourceSystem, valor es sourceId. Se mantiene
la unique MSR original. No se crea un flujo para aliases/nuevas instancias; fuentes
ambiguas no se recertifican. Desarrollo/development_image no pertenecen a este gate.

Backfill determinístico de IDs/slugs actuales y refs raíz actuales, sin tocar las
filas de negocio. Una asociación de origen conocida queda inmutable; conservarla
impide que cambiar batch/internalCode/metadata libere la identidad. MSR raíz agrega
operationId nullable para el tombstone, actualizado en la misma transacción.

## Writers y concurrencia

Guards DB sobre Property INSERT/UPDATE y MSR raíz cubren API, seed, upsert, batch y
SQL autorizado. Unicidad e INSERT ON CONFLICT con locks resuelven carreras; ID y
tenant no se cambian. Slug automático consulta reservas y elige un sufijo libre;
slug explícito reservado devuelve conflicto. Archivado/restauración no retiran nada.
El seed consulta el ID existente y lo conserva en la rama create del upsert nativo
(PostgreSQL ejecuta BEFORE INSERT incluso al tomar ON CONFLICT UPDATE). No se ejecutó
el seed durante este gate. Un batch con una identidad reservada revierte completo.

| Writer | Protección |
| --- | --- |
| POST/PATCH Property | Guard DB + conflicto 409 sanitizado; generación automática omite reservas y reintenta sólo colisión de slug |
| Houzez | Idempotencia MSR exacta + claim durable previo a PUT; consume token en transacción final |
| Seed demo | Misma identidad en upsert, guards DB; slug retirado no recreable |
| Bulk/createMany/SQL | Mismos triggers/uniques, atomicidad del statement |
| Cleanup demo legacy | DELETE raíz sin retiro E2 rechazado; transacción DB revierte antes de fase R2 |
| Development importer | No crea Property; sus entityTypes no se reservan como raíces Property |

El preflight Houzez distingue refs retiradas de refs huérfanas corruptas: las
primeras se excluyen del árbol vivo, pero siguen presentes en la consulta de
idempotencia que deniega reimportar ese origen. Se mantiene el requisito histórico
del piloto para imports sobre árbol no vacío; si se retirara el piloto, ese
procedimiento necesitaría un nuevo baseline aprobado.

Houzez comprueba origen retirado antes de preparar imágenes. Antes de cualquier
PUT reclama ID/slug/origen en una transacción breve, con token técnico y lease de
15 minutos; la transacción final consume el claim bajo fencing. No mantiene SQL
abierto durante red. Un claim incompleto/expirado no se toma automáticamente: una
respuesta incierta puede ocultar un productor en vuelo; requiere conciliación
explícita futura. Retry no puede crear un segundo import ni un segundo PUT mientras
el claim esté pendiente. Fuentes distintas y tenants distintos siguen independientes.

Orden común de adquisición: PROPERTY_ID → SLUG → SOURCE. Claims de import sin
raíz no son tombstones. Sólo RETIRED representa identidad retirada definitivamente.

## Integración E2 e internalCode

La Operation E2 con dbDeletedAt es el tombstone raíz. Tras la barrera fija y dentro
de la futura transacción: guardar internalCode histórico en Operation, marcar
DB_DELETED, retirar reservas, vincular refs MSR exactas y DELETE. Un rollback revierte
todo. No hay API/worker/comando nuevo para retirar identidades.

internalCode NO aparece en PropertyIdentityReservation. La unique actual sigue
vigente mientras existe Property; un snapshot en la Operation sólo impide usarlo
durante una operación post-DB aún no COMPLETED. COMPLETED lo libera, conservando
el valor histórico técnico. Cambiarlo nunca cambia ID/slug/origen reservados.

Retiradas son inmutables y no vencen. Una purga futura debe revalidar snapshot de
reservas/refs. E2 mantiene la raíz congelada; MSR no puede adquirir ni cambiar
origen después del marker y las reservas activas no pueden reasignarse. El retiro
captura todas las identidades de esa raíz bajo lock. La protección DB del DELETE exige operación y reservas retiradas,
además de la barrera de aplicación. Las pruebas usan tombstones sintéticos de
IDs nuevos y ensayan el retiro de una raíz sintética dentro de una transacción
que se revierte; no confirman ningún retiro, no borran propiedades ni levantan
E3_NOT_READY.

La constraint de retiro es diferida al commit y exige ausencia de raíz; el guard
del DELETE se ejecuta después de los checks RI inmediatos para conservar los
rechazos contractuales RESTRICT originales. No se desactivan triggers en tests.
