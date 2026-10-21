# E4 — Admin, UAT local y preparación de publicación

## Preparación de publicación — 2026-10-21

Revisión acotada de 001–010 frente a `origin/main` `4a303472`, sin aplicar SQL,
push ni deployment. Los commits de esta serie se publican juntos; no son releases
intermedios. `apps/web/lib/format/price.test.ts` queda excluido y preservado.

**NO-GO para aplicar las diez migraciones manteniendo escrituras del código viejo.**
La 007 reserva también aliases. El generador de `origin/main` sólo consulta
`Property.slug` y reintenta P2002: tras renombrar A de `casa` a `casa-nueva`, crear
otra `casa` falla con `PROPERTY_IDENTITY_RESERVED_SLUG`/P0001 en vez de elegir
`casa-2`. Una colisión concurrente puede producir el mismo fallo. El repositorio
nuevo ya consulta reservas y maneja ese conflicto. No editar la 007 aplicada.
Además, el backfill 007 lee Property antes de instalar su trigger: las escrituras
deben quedar drenadas durante esa migración para no omitir altas concurrentes.

Compatibilidad revisada (estática; no se escribieron fixtures productivos):
- 001–004: campos con default/nullable y tablas nuevas; creación/edición y contratos
  tenant-correctos conservan su flujo. 002/003 restringen borrado físico con contratos
  e historial, no el archivado ni la desvinculación del contrato.
- 005/006: uploads anteriores usan keys fuera de `owned-v1/`; no requieren ledger.
  Las nuevas restricciones se activan para ese namespace. Producción tiene cero
  imágenes en él. No mezclar instancias API viejas con el nuevo uploader.
- 007: incompatibilidad de generación/reutilización de slugs indicada arriba.
  Import Houzez nuevo, tenant-correcto y sin colisión puede insertar su fuente sin
  claim previo; el writer nuevo incorpora el claim antes de PUT. El cleanup físico
  legacy y borrar/reasignar fuentes quedan prohibidos por 007; 008 exige además
  outbox para DELETE. No ejecutar esos comandos durante/después del rollout.
- 008–010: outbox/recuperación nuevos; la Web anterior sigue leyendo el inventario.
  La Web nueva requiere la API nueva, incluso con purgas bloqueadas.

Lectura productiva con `default_transaction_read_only=on`: proyecto
`square-lab-71259415`, branch `br-rapid-bread-acsu0836`, endpoint
`ep-mute-sun-ac6nva0v`, host `ep-mute-sun-ac6nva0v.sa-east-1.aws.neon.tech`,
base `neondb`. 31 migraciones aplicadas, ninguna fallida sin rollback, exactamente
001–010 pendientes. Historial coincide con main considerando LF/CRLF (14/17).
33 propiedades; cero contratos huérfanos/cross-tenant, fuentes raíz huérfanas o
cross-tenant y namespaces de fuente vacíos: precondiciones revisadas de 002/003/007.
Backup/PITR y ventana de restauración **no acreditados**: hay acceso SQL pero no
sesión/API Neon disponible para consultar esa configuración; no se creó backup.

Railway consultado sin vincular/modificar el proyecto: `adaptable-endurance`,
producción. API/Admin activos en `4a303472`; servicio Web en `176c6d77`.
Los tres tienen trigger GitHub `main`, `checkSuites=false`; build/start por workspace,
`preDeployCommand=null`, sin migración automática en esos comandos. Vercel no
verificable con el acceso disponible; no asumir coordinación entre proveedores.

Secuencia mínima propuesta, pendiente de autorización operativa:
1. Confirmar punto recuperable Neon y SHA de rollback; pausar autodeploy de todos
   los destinos implicados (Railway y Vercel) antes del push.
2. Ventana de mantenimiento para escrituras API/Admin e importadores: drenar
   transacciones y uploads; mantener lecturas de la Web anterior.
3. Con identidad productiva revalidada, ejecutar manualmente desde el candidato
   completo `npx prisma migrate deploy` en `apps/api`, con DATABASE_URL productiva
   inyectada por el operador (no usar el wrapper Development). Comprobar 41 aplicadas,
   cero pendientes/fallidas y checksums. No ejecutar seeds/backfills adicionales.
4. Publicar la serie completa por fast-forward a main, sin force; desplegar primero
   API y retirar todas sus instancias viejas. Verificar salud y lecturas con E3_NOT_READY.
5. Desplegar Admin/Web del mismo SHA, verificar Railway/Vercel y smoke autorizado
   de creación/edición, upload, contratos y publicación; luego reabrir escrituras.
6. Conservar flags de capacidad OFF y workers deshabilitados. Ante fallo mantener
   mantenimiento; rollback de código coordinado, sin revertir migraciones ni abrir
   escrituras del código viejo sobre 007. No certificar cero downtime de escrituras.

## Ensayo integral aislado — 2026-10-20

**PASS** Admin real (Chrome local) → execute HTTP → PostgreSQL Development → R2
`valorar-development` → Web Next local → `COMPLETED`.
Operación `cmvg7eba50005hsusug9ixtt4`; fixture
`r2-uat-e0ae7515-3cf8-423e-a5dd-8d3c6aa9ddbf-property`; key nueva
`owned-v1/a207a2d9-76ef-480c-924b-9c0fee758648.png` ausente por HEAD y URL pública.
Un solo DELETE, respuesta perdida inyectada y recuperación durable sin repetirlo.
Raíz/hijos ausentes, tres reservas retiradas, evento COMPLETED único, ficha/alias
410 (incluidos RSC/prefetch), home/listados/búsqueda/sitemap sin fixture.
Comparación de hashes: las 56 tablas preexistentes intactas. Capacidad OFF,
usuarios inactivos y tenant suspendido al cerrar. Barrera productiva conserva SHA-256.
El primer intento se detuvo en build local: se conservan su fixture
`r2-uat-b8329c1f-b95e-4b94-bf8c-07671b635de9` y objeto
`owned-v1/0c616473-87d9-4c72-8993-baa57600f3ed.png`, sin DELETE ni operación.
Harness explícito en `apps/api/test/`, excluido del build y suites habituales;
no habilita purgas por variable. Exclusividad externa, adaptadores/cachés/destinos
productivos y aprobación UAT/publicación siguen pendientes. Sin commit/push/deploy.
Validaciones: ensayo integral 1/1, módulo API 55/55, typecheck/build API,
builds Admin/Web, ESLint/Prettier focalizados y `git diff --check` aprobados.

## Estado y alcance

**GO para UAT local; NO-GO para publicación inmediata y para purgas productivas.**
UI implementada, ejecución bloqueada por E3_NOT_READY. Falta aceptación visual
del usuario y acreditar infraestructura externa en otro gate.

Rama `feature/property-permanent-deletion`, HEAD
`4a303472fb265276672cc4f9232f6658c53f270c`, mismo worktree
`C:/Users/leomo/AppData/Local/Temp/opencode/valorar-property-deletion-e1`.
Se mantiene transferencia exclusiva a OpenCode y Codex en pausa; no se iniciaron
otros agentes escritores. Backup previo de 123 archivos:
`C:/Users/leomo/AppData/Local/Temp/opencode/valorar-before-e4-1792120584451`.
Development confirmado por identidad real `square-lab-71259415` /
`br-hidden-mud-ach3itrr` / `ep-super-glade-ac3ywgv7` / `neondb`: **41/41**.
E4 no agrega migraciones ni modifica schema o migraciones aplicadas.

Contrato: `docs/04-modules/property-deletion-admin.md`.

## UI y API

- Plataforma → detalle tenant: capacidad OFF por defecto, estado/versión,
  ConfirmModal, CAS, prevención de doble envío y Toast. Error ambiguo/conflicto
  invalida la copia local y exige actualizar antes de reintentar.
- Ficha → Datos: panel sólo TENANT_ADMIN. Activa no ofrece acción; archivada con
  capacidad habilitada permite abrir revisión «Eliminar definitivamente». Bloqueos
  en español, título, código, irreversibilidad, datos asociados y conteos verificables.
  Shared/external/demo se conservan. Archivar y Restaurar mantienen implementación.
- Extensión posterior: ELIMINAR exacto habilita sólo PREPARED si la revisión está
  aprobada. No sortea la barrera de ejecución. La solicitud se confirma en el
  servidor bajo locks y usa clave idempotente; abort libera la marca.
- Seguimiento `/propiedades/eliminacion/:operationId`: preparada, DB eliminada,
  storage, Web, error recuperable, cancelada y completada. Actualización manual;
  sólo COMPLETED comunica finalización. Consulta disponible tras revocar capacidad.
- Nuevos GET privados/no-store: revisión y resumen de operación. Tenant/rol/permiso
  en API; sin keys, URLs, recibos ni manifiestos. Reutiliza controles del motor bajo
  locks, sin preparar/marcar raíces ni llamadas externas.
- POST prepare/abort reversible incorporados después de E4. La extensión del
  2026-10-20 conecta confirmación a prepare + execute sobre el ID durable; execute
  sigue bloqueado por E3_NOT_READY y nunca borra la raíz en este estado. Retry HTTP
  y limpieza real pendientes de acreditación R2/Web.

## UAT local reproducible

Harness: `apps/api/test/property-deletion-admin.uat-spec.ts`, excluido del build.
Verifica identidad Neon antes de escribir y usa `.env.development.local`.
Crea un tenant nuevo, cinco usuarios sin credencial de login y cuatro propiedades
sintéticas: archivada verificable, activa, ownership desconocido y contrato histórico.
Incluye evidencias nuevas y destino `.invalid`. Scheduler Web OFF; no AppModule,
workers Rental ni storage real. Sólo permite GET y PATCH de capacidad de SU sobre
su tenant nuevo; las otras escrituras se rechazan.

### Arranque

Desde raíz, terminal API:

```sh
npm run uat:property-deletion:admin -w api
```

La duración predeterminada es **60 minutos**. Para una sesión local más corta,
`E4_UAT_MINUTES` admite únicamente enteros de 1 a 60 (por ejemplo, en PowerShell
`$env:E4_UAT_MINUTES="30"` antes del mismo comando; en Bash,
`E4_UAT_MINUTES=30 npm run uat:property-deletion:admin -w api`). El valor se
valida antes de abrir conexiones o crear fixtures. La API informa la duración
efectiva y la URL de cierre manual al arrancar. Jest permite 65 minutos para
incluir inicialización y conciliación al agotar los 60 de sesión.

Con build Admin vigente (`npm run build -w admin` si hace falta), otra terminal
PowerShell desde raíz:

```powershell
$env:API_URL="http://127.0.0.1:3102"
npm run start -w admin -- --hostname 127.0.0.1 --port 3101
```

Equivalente Bash:

```sh
API_URL=http://127.0.0.1:3102 npm run start -w admin -- --hostname 127.0.0.1 --port 3101
```

No usar RealData, seeds generales ni credenciales R2 para este recorrido.

### Recorrido de aceptación

1. Abrir `http://127.0.0.1:3102/__uat/session/SUPER_ADMIN`: ficha tenant nuevo.
   Ver OFF, cancelar confirmación, habilitar, verificar Toast y versión. Dos pestañas
   con versión vieja deben producir conflicto sin sobrescribir el cambio previo.
2. Abrir `http://127.0.0.1:3102/__uat/session/TENANT_ADMIN`: ficha archivada.
   Panel inferior «Eliminación definitiva». Revisar datos y ConfirmModal. Probar
    texto vacío, incorrecto y ELIMINAR. Este harness E4 de sólo lectura bloquea
    POST y no sirve para ensayar la preparación; usar pruebas HTTP/PostgreSQL
    aisladas para ese contrato. La navegación visual del nuevo flujo queda pendiente.
3. Repetir URL de sesión con `?kind=active`, `?kind=unknown`, `?kind=history`:
   sin acción activa, ownership sin acreditar y bloqueo contractual respectivamente.
4. Cambiar rol con `/__uat/session/MANAGER`, `/AGENT`, `/COLLABORATOR`: no panel
   ni acción; consulta API de revisión denegada. SU tampoco es ejecutor.
5. Volver a SU, deshabilitar y actualizar la ficha administrativa: desaparece acción.
   No se incluye este ajuste en Configuración del tenant.
6. Viewports 1440×900 y 390×844: jerarquía, textos largos, scroll modal, overflow,
   Tab/Shift+Tab, foco visible, Escape, devolución de foco, labels y errores.
   **Pendiente de aceptación visual y teclado en navegador.**
7. Estados durables se prueban con tests DOM y GET de estado. El harness visual
   no fabrica COMPLETED ni ejecuta transiciones destructivas.

Los enlaces `/__uat/*` sólo existen en test enlazado a loopback; reemplazan la cookie
por una sesión sintética y no requieren modificar contraseñas o Auth productivo.

### Cierre

Abrir `http://127.0.0.1:3102/__uat/stop`. Esperar confirmación de fixtures conservados
y deshabilitados: revoca capacidad, desactiva usuarios, suspende tenant y cierra API.
También cierra automáticamente a los 60 minutos por defecto (o al plazo local
menor configurado). Luego detener Admin. No matar
API a la fuerza: impediría su bloque finally de conciliación.

## Gates y evidencia

- API: **120 suites / 1008 aprobados**, un skip preexistente.
- Admin completa: **33 suites / 255 aprobados**; luego E4 se amplió de 8 a 16
  tests de estados/desconexión: **16/16**, más loader **10/10** en verificación final.
  UI Kit overlays: **21/21**, incluyendo foco, Escape y controles portaleados en DOM.
- HTTP/PostgreSQL E1+E4: **26/26**. Tenant-negative, RBAC, CAS, historial/ownership,
  aprobación informativa sin ejecución, GET sin preparar y lectura tras revocación.
- Harness UAT: **1/1**. Smoke HTTP con Next production local y Nest/Development:
  cinco roles, cuatro casos, SU ON/OFF, SSR y panel sólo para administrador: aprobado.
- Typecheck/build API/Admin, ESLint/Prettier focalizados y `git diff --check`: OK.
  Build API excedió una vez el timeout al correr junto a otros checks; `nest build`
  aislado terminó correctamente. Sin cambios para ocultar fallos.
- **Visual pendiente:** browser tool devolvió `browser.disconnected`. No se afirma
  revisión de pixels, responsive real o navegación de teclado real. DOM valida
  semántica y controles; HTTP/SSR no sustituye aceptación visual.

Primera corrida Admin paralela agotó 5 s en un test de perfil y encadenó fallos;
pasó completa con `--maxWorkers=2 --testTimeout=15000`, sin cambiar Auth.
El loader de Datos ahora consulta `/auth/me` para rol; test actualizado, conservando
una sola petición detail-context. La primera regresión HTTP contó una octava raíz
nueva E4; se mantuvo la comprobación de conservación sobre las siete originales.

## Conservación

Postflight por fila de 25 tablas: **cero filas preexistentes cambiadas o ausentes**.
Dos corridas HTTP y UAT agregaron 5 tenants, 17 usuarios, 20 propiedades, 5 imágenes
de metadata, 9 contratos/asociaciones sintéticas, 6 evidencias contractuales,
2 operaciones de lectura luego ABORTED, 2 eventos de rechazo, 2 intents simulados,
20 coberturas, 40 reservas y 3 destinos `.invalid`. Todas las raíces conservadas.
No aumentaron DB_DELETED/COMPLETED ni recursos limpiados: siguen los 17 COMPLETED
y 26 recursos sintéticos de E3B.5. Capacidad global ON=0 y marcas=0. Usuarios y
tenants nuevos deshabilitados/suspendidos. Baseline y postflight en el backup E4;
el verificador conservado de E3B.5 mantiene su nombre de reporte histórico.

## Gate separado de acreditación R2/Web real

Requiere autorización nueva y bucket de pruebas independiente: una rama Neon no
aísla storage. Registrar provider/bucket/namespace, credenciales limitadas y destinos
de prueba antes de ejecutar; ninguno productivo.

| Evidencia           | Criterio de aprobación                                                                      |
| ------------------- | ------------------------------------------------------------------------------------------- |
| Borrado condicional | Sólo key/generación propias exactas; generación distinta no se borra                        |
| Ausencia            | ACK insuficiente; inspección posterior, timeout ambiguo y recuperación segura               |
| Idempotencia        | Crash/worker duplicado/lease vencida sin borrar identidad reutilizada u otro tenant         |
| Retención           | Shared/external/demo/desconocido no reciben DELETE                                          |
| Cachés de imágenes  | Inventario capas/orígenes/optimizer/variantes; invalidación y probes con caché precalentada |
| Web/CDN             | 410 ficha/aliases; ausencia HTML/RSC/JSON/listados/búsquedas/filtros/sitemap                |
| Caídas              | ACK incompleto/HIT obsoleto impiden COMPLETED; backoff y recuperación durable               |
| Finalización        | Evidencia por recurso/destino; SIMULATED nunca sustituye acreditación real                  |

No levanta E3_NOT_READY automáticamente. Legacy, emisor de cobertura histórica,
claims inciertos y onboarding de sitios siguen pendientes.

### Extensión de solicitud local (posterior al cierre E4)

Extensión HTTP/Admin del 2026-10-20 validada: 28/28 HTTP/PostgreSQL, 25/25
Admin (orquestación y DOM), 26/26 API simulados; typecheck/build API/Admin y lint
focalizados OK. Execute rechaza usuario distinto del actor original, roles ajenos,
tenant ajeno y confirmación no exacta (incluido salto de línea final). Dos intentos
válidos alcanzan E3_NOT_READY, conservan raíz y registran EXECUTION_BLOCKED; la
revocación posterior bloquea execute y permite abortar. El contador inicial de
preparación es 1: se corrigió una expectativa de test que lo suponía 0.
Rechazo/timeout posterior a prepare conserva el ID para seguimiento; no se ejecutan
replays terminales ni se fabrica COMPLETED. No se probó eliminación integral con
R2/Web ni navegación real del nuevo flujo; exclusividad externa sigue pendiente.

POST de preparación y cancelación integrados con E2 y Admin, sólo para
TENANT_ADMIN. Execute HTTP agregado el 2026-10-20 con confirmación exacta y
revalidación del actor original; E3_NOT_READY sigue antes de DELETE. No hay retry
HTTP ni adaptador físico conectado. El cliente conserva la operación preparada
ante rechazo o respuesta ambigua, y deriva al seguimiento sin declarar éxito.
En la prueba HTTP/PostgreSQL se crearon exclusivamente nuevas propiedades y
usuarios sintéticos dentro del Development identificado, se conservó la raíz,
se canceló la operación y se suspendieron sus tenants y usuarios al salir.
La capacidad volvió a OFF. El harness visual E4 bloquea POST deliberadamente;
no acredita navegación ni solicitud end-to-end en navegador.

**R2 — estado actualizado 2026-10-19:** existe el bucket independiente
`valorar-development`. El usuario confirmó en Cloudflare el token limitado al
bucket y la correspondencia de `STORAGE_PUBLIC_URL`. La prueba autocontenida
autorizada creó y eliminó únicamente
`uat/property-deletion/8ea28d2a-e821-4ed0-ac8c-5ed860df9db9.txt`: PUT create-only,
HEAD con ETag/tamaño/nonce coincidentes, DELETE ordinario una vez y HEAD 404.
El objeto anterior `uat/property-deletion/08feb88b-66ad-46e3-a4b4-907301951bf1.txt`
se conservó; no se inspecciona ni elimina durante este gate de integración.

La prueba acredita funcionamiento básico, no seguridad de purgas. El usuario
confirmó que **no está acreditada la exclusividad de todos los writers**. Se
detiene la integración destructiva, sin adapter nuevo, binding, migraciones,
endpoints destructivos ni cambios al motor PostgreSQL. E3_NOT_READY incondicional.
Los controles externos y de evidencia necesarios se detallan en
`docs/04-modules/property-deletion-recovery.md`, sección Gate R2 Development.

Preflight actual: rama/HEAD preservados, identidad PostgreSQL real
`square-lab-71259415` / `br-hidden-mud-ach3itrr` / `ep-super-glade-ac3ywgv7` /
`neondb`, 41 migraciones aplicadas. Conexión SQL read-only, sin escrituras.
R2: variables obligatorias presentes, endpoint Cloudflare y URL HTTPS `.r2.dev`,
HeadBucket OK sobre `valorar-development`; cero operaciones sobre objetos.
Regresión simulada: **3 suites / 26 tests aprobados** (recovery, adaptadores del
namespace y upload controlado), incluyendo timeout, identidad distinta, lease,
ausencia posterior, retención y rechazo de writers legacy sin llamada al proveedor.
No se ejecutó integración destructiva PostgreSQL/R2 ni se acreditó concurrencia
real del proveedor. NO-GO para eliminación completa en Development.
Typecheck y build API (`nest build`), ESLint/Prettier focalizados y
`git diff --check` con la configuración normal del repositorio: OK; whitespace
de los documentos untracked también comprobado. Un intento de diff-check con
autocrlf desactivado produjo falsos positivos CRLF; se descartó esa variante,
sin normalizar archivos ajenos. Hash E3_NOT_READY preservado:
`b987c94f0605fb56e0e02bc0f0377d6bc9c013fe90e31ea89a7f0884f3abcbd3`.

**Web:** el destino `.invalid` del harness y la cobertura HTTP simulada de E3B.4
no acreditan Web/CDN reales. Se requiere sitio aislado con origins/deployment y
credenciales propios, y pruebas de ficha, aliases, listados, búsqueda, sitemap,
caché y RSC; la falta de exclusividad acreditada en R2 también impide la
eliminación completa sintética mediante el motor.

## Publicación directa

La preferencia del usuario es main sin PR tras aceptar UAT. No es autorización
actual de commit/push/deployment. Antes de publicar el conjunto acumulado E1–E4:
aceptación UAT, revisión de diff, backup/plan de migraciones productivas 001–010,
validación de destinos/secretos, orden API/Web/Admin y recuperación compatible con
schema aplicado. No restaurar código pre-E3 sobre DB migrada. Incluso una eventual
publicación sólo de UI mantiene la barrera fija.

**STOP:** sin stage/commit/push/deployment ni migraciones productivas. Publicación
y habilitación de purgas son autorizaciones separadas. E3_NOT_READY intacta.
