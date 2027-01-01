# PROJECT_STATE

> **VAL-REF-01 — guardado geográfico de Emprendimientos (2027-01-01):** corrección Admin del PATCH diferencial GEO: cuando cambia un identificador territorial se envía la jerarquía completa (país, provincia, departamento/comuna, localidad/barrio y niveles opcionales); la confirmación del mapa sólo actualiza coordenadas. La hidratación del departamento V2 y los registros legacy sin cambio territorial no disparan migración implícita ni revalidación de referencias históricas. Errores geográficos en español junto al control, reutilizando el editor y la validación de campos de Propiedades. Suite focal Development 27/27, traducción de errores 4/4, typecheck, lint focal y build Admin aprobados. Sin cambios API/Prisma/GEO, migración ni escritura de prueba productiva. [Contrato y cobertura](docs/04-modules/developments.md#val-ref-01--guardado-geográfico-de-emprendimientos).

> **RELEASE-PROD-R1 — promoción y operación completadas; cierre documental bajo guardas de despliegue (2026-12-30):** Neon Production 48/48, Web `dpl_BJ6o4HWB6eWPq6BZNYBXdc47f88r` en `www.valorarinmuebles.com.ar` (sitemap XML 200) y Admin V2 `dpl_81YFTiYQSxkJFCKX2oKoFGXbTW2E` en `valorar-platform-admin.vercel.app`, aprobado funcionalmente por el operador. API Railway `2de84b0f-81ea-4111-9f99-524134cd5a33` @ `81dc181` con conexión propietaria original escribible y `PGOPTIONS` ausente. Rol temporal de login eliminado; operador reabrió Admin, uploads y jobs, sin eventos retenidos; MailerSend/Meta sin webhooks configurados. Bypasses de protección generados accidentalmente en Web/Admin revocados tras confirmar el operador que no tenían consumidores. Se verificaron los cinco triggers habilitados, sin deployments retroactivos, y Web/API/Admin saludables; se vuelven a proteger **temporalmente** para publicar esta actualización documental sin build automático. El cierre definitivo exige verificar de nuevo triggers ON, aliases, colas y `origin/main` después del push. Los deployments anteriores Vercel continúan disponibles. [Informe](docs/09-roadmap/release-prod-execution-report.md). Los bloques siguientes son estados históricos.

> **RELEASE-PROD-R1 — barrera Admin, login del operador habilitado con permisos acotados (2026-12-30):** tras dos POST `/api/auth/login` del staged que devolvieron 500 por SQLSTATE `25006` de API read-only, se ensayó rol aislado. Prisma `User.updatedAt @updatedAt` obligó a ampliar la autorización: el operador aprobó `UPDATE` **solo de `User.lastLoginAt` y `User.updatedAt`**. El rol temporal `release_prod_r1_auth_gate` en Neon Production tiene SELECT sobre 70 tablas, sin membresías/CREATE/otros UPDATE/INSERT/DELETE; conexión directa y proceso Railway comprobaron denegación `42501` de UPDATE Property y permiso de actualización inocua de ambos metadatos de User sin filas. Railway API candidata @ `81dc181` está ahora en `f01e9c31-ca6e-4e99-b05b-50913fdf9dc8` con esa credencial temporal y sin PGOPTIONS; URL original guardada en directorio privado para restauración, luego revocar grants y DROP ROLE tras cero conexiones. Web nueva sigue 200 con sitemap XML; Admin histórico conserva alias y Admin V2 `dpl_81YFTiYQSxkJFCKX2oKoFGXbTW2E` está staged. Operador avisado para **único login y lectura funcional**, pendiente su aprobación: no promover Admin, no reabrir cargas R2/jobs/webhooks/escrituras comerciales ni triggers antes de superar barreras. La nota RELEASE-PROD-R1 siguiente describe el STOP histórico previo a esta intervención. [Informe](docs/09-roadmap/release-prod-execution-report.md).

> **RELEASE-PROD-R1 (2026-12-30) — STOPPED en barrera Admin autenticado, ventana de mantenimiento aún activa:** se aclaró que `gitProviderOptions.createDeployments=disabled` regula GitHub Deployments, no builds Vercel. Web/Admin tienen Ignored Build Step `exit 0` probado con cancelación de redeploy histórico y `autoAssignCustomDomains=false`; Railway API/Web/Admin autodeploy OFF, sin builds Vercel pendientes ni nuevo push (`origin/main=81dc181`). Neon Production ya tiene **48/48** migraciones, 0 fallidas, con dump fresco restaurado en aislamiento, originales/visibilidad sin diferencias y R2 632/632 sin drift. API candidata Railway `3e105e11-e2b1-44d5-a49a-a55772758a75` @ `81dc181` sirve GET pero continúa con `PGOPTIONS` read-only demostrado por SQLSTATE 25006. Web candidata Vercel `dpl_BJ6o4HWB6eWPq6BZNYBXdc47f88r` @ checkout `81dc181` pasó 4/4 `PRE04 MATCH` y está promovida: `www.valorarinmuebles.com.ar` y apex apuntan a ella; Home/listados/fichas/robots y sitemap XML 200. Admin V2 `dpl_81YFTiYQSxkJFCKX2oKoFGXbTW2E` pasó 2/2 MATCH y permanece **staged sin promoción**; `valorar-platform-admin.vercel.app` continúa en `dpl_GnpDYgKjDmQZzWARQALWKqHZJ7c5` histórico. No hay sesión productiva previa del operador; el login escribe `User.lastLoginAt` y la API usa rol propietario, de modo que levantar PGOPTIONS habilitaría indiscriminadamente escrituras comerciales. **No hacerlo para la prueba.** Se requiere decisión específica sobre mecanismo limitado (p. ej. rol temporal SELECT + UPDATE solo de `lastLoginAt`, previamente diseñado/ensayado/autorizado) o sesión válida por vía segura. Mantener operadores, cargas, jobs y webhooks pausados hasta resolver la barrera; no restaurar datos ni reactivar triggers. El incidente incluye un período breve con API histórica read-only OFF, revertido sin diferencias en 21.849 evidencias originales, y la creación automática de un bypass Admin por `vercel curl` (sin exponer el secreto), pendientes de conciliación. [Informe detallado](docs/09-roadmap/release-prod-execution-report.md).

> **RELEASE-PROD (2026-12-30) — STOPPED antes del mantenimiento de datos:** `main` remoto avanzó de `43a5f75` a `81dc181254442be8a4f96b3b9e791d85b8b90942` (squash con árbol idéntico a `feature/admin-v2-ux`). Railway API/Web/Admin quedaron con auto-deploy OFF y sus deployments históricos; Vercel Web/Admin siguen configurados `createDeployments=disabled`, **pero el push creó dos deployments Git** (`dpl_8etWfYcNuVbzWS1qCpfqGh3p5KfC` Web, `dpl_DjpMppuhMuzM9AhDMMR4BWqF7HQn` Admin). Se cancelaron ambos antes de promover; los cinco triggers permanecen OFF por precaución. Los aliases principales siguen en sus deployments históricos, la web y API respondieron 200, Neon conserva 41/48 migraciones finalizadas (44 entradas incluyendo tres revertidas) y las 10 tablas de control no muestran drift. **No se activó PGOPTIONS, no hubo backups frescos, migración, despliegue Railway ni promoción Vercel; R2 no se escribió.** Investigar por qué Vercel lanzó builds pese al control `disabled`, bloquear y verificar también esa ruta efectiva y cualquier cola antes de nuevo push o de continuar el runbook. [Informe de ejecución](docs/09-roadmap/release-prod-execution-report.md).

> **RELEASE-PRE-04 (2026-12-30, GO condicionado para INICIAR RELEASE-PROD controlado, no ejecutado):** evidencia PRE-02/03/03A preservada; Railway y Vercel son **Hobby**. Documentados controles efectivos por etapa de cinco triggers, promoción manual Railway por SHA (GraphQL `serviceInstanceDeployV2`) y Vercel Production staged `--skip-domain`/promote sin cambio de alias hasta validar; 48/48 antes de crear/iniciar API candidata. Se detectó defecto SEO Current directo: `NEXT_PUBLIC_SITE_URL` ausente; `/robots.txt` 200 anuncia `http://localhost:3000/sitemap.xml`, listado emite canonical/og:url localhost; sitemap Current todavía 404 como `/404` HIT aunque build declara ruta. Corregir configuración Web Production **antes del staged**, exigir XML 200, 19/19 visibles y 0/17 ocultos para promover; no tocar caché Current. Bypass accidental Web único `automation-bypass`, default `isEnvVar=true`; Admin cero; sin consumidor en código/env de Current, posibles dependencias externas pendientes de comprobación y revocación selectiva autorizada. Variables protegidas no leídas: nuevo `scripts/release-pre-04-vercel-config-check.mjs` invocado por prebuild Web/Admin, opt-in y solo booleans MATCH/MISMATCH, ensayado localmente contra fixture privada/fallos; debe ejecutarse efectivamente en build staged Production o STOP. Mecanismo de mantenimiento probado en PostgreSQL aislado y fuente API histórica: `PGOPTIONS=-c default_transaction_read_only=on` permite GET, rechaza UPDATE con SQLSTATE 25006; requiere redeploy controlado SHA viejo, drain de conexiones y control externo de R2/workers/webhooks antes de migrar. Se dejaron detenidos los contenedores locales PRE tras la prueba. [Acta/runbook PRE-04](docs/09-roadmap/release-pre-04-operational-readiness.md). **Una autorización conjunta del operador** pendiente para comenzar ventana, cambios controlados de triggers/config, pausa de escrituras, backups frescos, migraciones, staged/promociones y revocación selectiva; cada etapa tiene STOP. Sin escrituras Neon/R2, configuración cloud, despliegues, push/merge ni RELEASE-PROD durante PRE-04. Candidato runtime no cambiado; `prebuild` de Web/Admin sí incorpora el chequeo opt-in sin impacto por defecto.

> **RELEASE-PRE-03A cierre ampliado (2026-12-30, NO-GO material):** sin repetir los respaldos, migraciones ni matrices acreditados abajo, Vercel CLI autenticada en scope `leomosqueras-projects` verificó Web `prj_K7qkOiC6oLetIGMxye2GiY1w63NE` / Current `dpl_Fug3yPSvyC4mWBFHbngGH6hWwBoA` y Admin `prj_NLQksfskP661WpDXnGiTkDYxcWSK` / Current `dpl_GnpDYgKjDmQZzWARQALWKqHZJ7c5`, ambos READY @ `43a5f75b26894c16334f3f5884d75befcc19b05d`, repo `Valorar-Inmuebles/valorar-platform`, branch `main`, roots `apps/web` y `apps/admin`, auto-deploy Git **enabled**, cero deploy hooks. Variables Production Web `API_URL`/`TENANT_ID` y Admin `API_URL` presentes pero `sensitive`/`decrypted=false`: igualdad exacta no acreditada; correspondencia funcional read-only de catálogo Web/API Railway 12/12 slugs página 1, 6/7 página 2 y detalle de la restante 200. Sitemap Current figura dinámico en log de build, pero Vercel sirve 404 en `/404` estático con cache HIT; no hay reglas de routing a nivel proyecto, y la causa interna exacta no se acreditó. Queda preparado, **no ejecutado**, el plan de desactivar/verificar los tres auto-deploys Railway y los dos Vercel antes de push, conservar GET públicos, respaldo fresco SQL/R2, bloquear escritores, migrar 41→48 y verificar postflight **antes** de cualquier arranque API candidata, promover servicios uno a uno y revertir por deployment ID. No existe aún bloqueo efectivo probado de escrituras históricas ni de los cinco triggers; el sitemap live no responde XML 200. **NO-GO** hasta comparar tres destinos protegidos sin revelar valores, ejecutar y acreditar los controles en autorización separada y resolver el sitemap del artefacto a promover. **Incidente:** la consulta anterior `vercel curl` generó automáticamente un bypass de protección para Web; el proyecto ahora presenta una entrada `protectionBypass`, sin exposición del secreto. Pendiente revisión/revocación por operador bajo autorización separada; no afirmar ausencia de todo cambio cloud. [Informe definitivo](docs/09-roadmap/release-pre-03a-final-blockers-resolution.md#cierre-ampliado-vercel-production-valores-protegidos-y-sitemap-30122026). Sin commit/push/merge/despliegue, escritura Neon/R2 ni RELEASE-PROD.

> **RELEASE-PRE-03A (2026-12-29, NO-GO material):** R2 lectura y recuperación acreditadas: **632 objetos / 371.771.979 bytes**, **623/623** claves SQL presentes; backup privado SHA-256 **632/632** y recuperación selectiva 3/3, inventario posterior sin drift. Neon read-only 10/10 tablas SQL sin drift. Railway CLI autenticada confirmó deployment API Production **`7b07dad6-598d-4498-b12a-8598967a2855`**, SHA **`3f1f8898148f49a187c5e3e7ccc056435d2f85b6`** e image digest registrado; Web/Admin Railway Current `43a5f75b26894c16334f3f5884d75befcc19b05d`. Los **tres** servicios Railway Production usan GitHub `main`, auto-deploy **on**, `checkSuites=false`, Watch Paths `apps/{api,web,admin}/**` respectivamente. Matriz local: API fuente activa + esquemas 41/48 y 48/48 conserva listados públicos JSON completos (19 Property/17 Development); API candidata + 48/48 conserva IDs, auth/tenant por tres roles, alquileres y lecturas Admin; Web y Admin históricos/candidatos reconstruidos contra API candidata pasan HTTP focalizado (Admin 9/9 páginas SSR por roles; sitemap Web 200 XML con 19/19 visibles y 0/17 ocultos); Admin histórico también pasó auth/SSR con API fuente activa + 48/48. Builds Admin requirieron Webpack y fixture offline de fuente, no acreditan identidad binaria/visual con Vercel ni todas las escrituras. **P0 abierto:** falta control acreditado del orden de despliegue ante triggers Railway simultáneos y settings/triggers/destinos efectivos de Vercel; sitemap público continúa 404 (una reconsulta transitoria 503 y luego 404). API candidata sobre esquema original falló antes (`42703`), de modo que un push sin control podría romper el sitio. Vercel CLI local sin sesión; no cambiar Web sin diagnóstico live. [Acta y runbook PRE-03A](docs/09-roadmap/release-pre-03a-final-blockers-resolution.md). Baselines PRE-02 intactos; fixtures solo en tercera DB aislada. Sin escrituras cloud, cambios de infraestructura, commit, push, merge ni RELEASE-PROD.

> **RELEASE-PRE-03 (2026-12-29, NO-GO):** baseline RELEASE-PRE-02 intactos: PostgreSQL 17 local aislado conserva dos bases (41/48 original y 48/48 migrada), backup y equivalencia por ID sin repetir dump/migraciones. Preflight Production con rol read-only/TLS revalidado; 10 tablas clave, incluidos Property/Listing/Price/Image, Development/Image/Typology, RentalContract, StorageUploadIntent y migraciones, tienen **conteos y huellas de filas sin cambios** frente al respaldo. Referencias storage privadas: 647 vínculos/623 keys únicas/24 compartidas, sin prueba de existencia física. Token R2 aportado no logró listar: negociación TLS `EPROTO`/handshake failure antes de HTTP, también desde Docker; directorio privado ACL-restringido vacío, **sin backup R2**. Vercel Web/Admin `Current` según operador @ `43a5f75` = SHA Git completo `43a5f75b26894c16334f3f5884d75befcc19b05d`, Web histórico Next 16.2.0; API Railway observada con mensaje que coincide con `3f1f889...`, pero **SHA de artefacto activo no acreditado**; Railway API/Web auto-deploy `main` sin Wait for CI según operador. Sitemap live 404 con guard AVAILABLE, candidato local Next 16.5.3 entrega XML 200 con stub loopback; no se atribuyó causa ni se cambió runtime. Matriz crítica de API/Web/Admin con artefactos live, R2 recuperable y triggers efectivos pendientes: **no autoriza RELEASE-PROD**. Ver [acta y runbook condicionado](docs/09-roadmap/release-pre-03-production-readiness-final.md). Sin commit/push/merge/escrituras/despliegues.

> **RELEASE-PRE-02 (2026-12-29, NO-GO productivo):** identidad live de Neon Production `square-lab-71259415` / `br-rapid-bread-acsu0836` / endpoint directo `ep-mute-sun-ac6nva0v` acreditada mediante rol `valorar_release_audit` read-only con TLS y privilegios de catálogo. Production 41/48 finalizadas, siete pendientes reales (GEO V2, G2, superficies/precios, publicación comercial y de emprendimientos). `pg_dump -Fc` PostgreSQL 17.12 en directorio privado ACL-restringido: 967.036 bytes, SHA-256 `8ae4ca1c2f1ea28a40003050f51cd326895a7cd7c6ee89f22c1b9718c27de560`; restauración local real sin red con comparación exacta de 21.985 evidencias y migraciones 7/7 aplicadas **solo allí**. 55 tablas de negocio/21.794 filas conservaron por ID todas las columnas anteriores; conjuntos visibles/ocultos por ID sin diferencias: Listing 19/18, Property 19/17, Development 17/1. P0 aún abiertos: artefactos/versiones/triggers actuales Railway/Vercel, compatibilidad real API/Web/Admin durante rollout y punto recuperable de objetos R2; sitemap público 404 pese a robots. Web candidata Next 16.5.3 sin critical según audit; versión live desconocida. **No se autorizó ni ejecutó RELEASE-PROD**, push, commit, escrituras Neon ni modificaciones de Development. Ver [informe y runbook](docs/09-roadmap/release-pre-02-production-audit.md).

> **RELEASE-PRE-01 (2026-12-29, NO-GO productivo):** se corrigió localmente el P0 de dependencia Web: Next 16.2.0 → **16.5.3** en `apps/web` y lock, sin cambio de UI, rutas, SEO ni lógica. `npm audit --workspace web --omit=dev` bajó de 1 critical/4 high/2 moderate a **0 critical/2 high/1 moderate**; Web 18/18 tests, typecheck y build, API 1160/1161 (1 omitida), Admin 439/439 y builds cruzados aprobados. Una aserción Web previa incorrecta sobre formato de precios se actualizó al resultado existente sin alterar runtime. Lint global Web: 0 errores/4 warnings anteriores (`--max-warnings 0` falla). Se localizaron **IDs históricos** del Neon Production `valorar-db`/`br-rapid-bread-acsu0836`/`ep-mute-sun-ac6nva0v`, pero no conexión de lectura actual, acceso a panel Neon/Vercel/Railway ni versión desplegada acreditada. No se consultó Production ni se generó/ensayó respaldo productivo; no pueden comprobarse migraciones 47/48 sobre datos reales ni conjuntos de visibilidad. Development conserva wrapper `api-compiled` sin flag de escritura. Ver [informe y plan actualizado](docs/09-roadmap/release-pre-01-blocker-resolution.md). Sin push, merge, PR, migración o despliegue.

> **RELEASE-PRE (2026-12-28, NO-GO para Production):** el operador confirmó UAT funcional aprobada de Propiedades, Comercialización, Emprendimientos y Tipologías después de G2-DEV-03A; la cobertura visual exhaustiva por rol y viewport no fue acreditada. Se cerró la ventana de escrituras UAT en Neon Development y se repuso `:3002` con wrapper `api-compiled` sin flag de escritura (mensaje `BLOCKED (read-only)`). API/Admin/UI Kit tienen suites y builds locales aprobados con Node 22; Development 48/48. Falta identidad y auditoría de solo lectura verificada de Production, inventarios de visibilidad histórica 47/48 y respaldo restaurable; Web tiene aviso crítico de Next 16.2.0 que requiere gate propio. Plan, clasificación P0/P1/P2 y autorizaciones en [informe RELEASE-PRE](docs/09-roadmap/release-pre-production-readiness.md). No autoriza RELEASE-PROD.

> **G2-DEV-03A (2026-12-28, UAT no aprobada):** se detectó que G2-DEV-03 no integraba Características en alta ni en el formulario general de edición; el informe original queda rectificado. Se corrige con `PropertyCatalogPicker` en la composición común después de Ubicación, Comercialización antes de Ubicación, sin guardado independiente. Las características pendientes se incluyen en los guardados generales, avance y publicación con recuperación por ID y reintento; contratos API tenant-scoped intactos, sin migraciones ni escrituras automáticas. Evidencia técnica y estado operativo: [informe G2-DEV-03A](docs/09-roadmap/g2-dev-03a-report.md). UAT visual/autenticada humana pendiente.

> **G2-DEV-03 (2026-12-28, corrección técnica lista para re-UAT humana):** Emprendimientos adopta tabs Datos generales/Unidades/Imágenes, guardado de borrador antes de navegación, comercialización/características en Datos generales, editor compartido de ubicación/mapa y cantidades sin spinners. Tipologías D1 nuevas persisten superficie determinada como `surfaceFrom=surfaceTo`; rangos históricos intactos. Código interno centralizado en Admin/API con mayúsculas y formato A-Z/0-9/`-._`, sin normalización de registros existentes. Publicación explícita desde alta/edición con guardado previo y revisión fresca; tabla de tipologías con AdminTable y acciones icono/Tooltip. Guard Development original y esquema **48/48**, sin migración ni escrituras automáticas. API 147 suites/1160 passed/1 skipped; Admin 72 archivos/432 passed; UI Kit 51/51; typechecks, lint focal y builds aprobados. API compilada `:3002` y Admin compilado `:3011` activos desde este worktree; wrapper mantiene autorización temporal UAT. Sin commit/push/merge/despliegue ni UAT visual/autenticada por IA. [Informe y guía UAT](docs/09-roadmap/g2-dev-03-report.md).

> **G2-DEV-02 (2026-12-28, GO técnico para UAT humana):** migración `202612280001_development_explicit_publication` aplicada **sólo** a Neon Development original `square-lab-71259415` / `br-hidden-mud-ach3itrr` / `ep-super-glade-ac3ywgv7` / `neondb.public`. Guard protegido, única pendiente, respaldo íntegro y manifiesto por ID fuera de Git; postflight **48/48** y conservación exacta de 11 tablas. Había **0 Development/Typology/Images** y conjuntos visibles/ocultos `[]/[]`; 755 Property, 124 Listing, 123 Price, 368 PropertyImage, 183 asignaciones y 77 accesos conservaron IDs y filas completas. API compilada `:3002` y Admin compilado `:3011` activos desde este worktree; wrapper habilitó temporalmente escrituras UAT sólo en Development original. Sin seeds, backfills extra, escrituras de prueba Neon/R2, `apps/web`, commit/push, despliegue ni UAT humana. Typechecks, builds, UI Kit 51/51, API 146 suites/1156 passed/1 skipped y Admin 70 archivos/427 passed aprobados en regresión secuencial tras timeouts por carga paralela. [Respaldo, checksums, estado y UAT](docs/09-roadmap/g2-dev-02-application-report.md). No inferir aplicación en otros entornos.

> **G2-DEV-01 (2026-12-28, preparación local condicionada):** integración G2 para Emprendimientos/Tipologías, asignaciones históricas tenant-scoped, galería confirmada y avance de alta a Imágenes. El operador autorizó **preparar sin aplicar** publicación explícita de Development con snapshot exacto de visibilidad histórica y nuevos proyectos no publicados, manteniendo D1 para tipologías/unidades. Prisma, migración `202612280001_development_explicit_publication` y API/Admin de publicación preparados; **Neon Development permanece en 47 migraciones aplicadas y la 48 está pendiente**. Regresión posterior: API 146 suites/1156 tests aprobados/1 omitido; Admin 69 archivos/425 aprobados más 2 focales de publicación; UI Kit 51/51; typechecks, lint focalizado, builds y diff check aprobados. Se detuvieron API `:3002` y Admin `:3011` antes de los builds nuevos; estos no están servidos. No servir el build nuevo de API/Admin contra ese esquema ni habilitar escrituras UAT; sin cambios `apps/web`, migración aplicada, escrituras Neon/R2, commit/push ni UAT humana. [Informe y plan](docs/09-roadmap/g2-dev-01-report.md).

> **G2-PROPERTY-CLOSE (2026-12-28, cierre funcional y checkpoint local):** el operador confirma que la UAT humana del flujo de Propiedades funciona correctamente, incluidos los refinamientos hasta G2-COM-05. Se mantiene independiente la cobertura visual: no quedó documentado en esta sesión un recorrido autenticado exhaustivo por SUPER_ADMIN/TENANT_ADMIN/AGENT y viewport angosto/desktop. Auditoría de rama `feature/admin-v2-ux` sobre HEAD inicial `35b752b`; cambios acumulados de Admin V2, SU, catálogo G2, Propiedades G1/G2, multimedia, migraciones aprobadas, tests y documentación. Neon Development original comprobado con wrapper protegido por lectura: `square-lab-71259415` / `br-hidden-mud-ach3itrr` / `ep-super-glade-ac3ywgv7` / `neondb.public`; **47/47** migraciones finalizadas, `prisma validate` válido. API `:3002` restablecida por `api-compiled` sin flag UAT: `BLOCKED (read-only)`; sin nuevas migraciones, seeds ni escrituras de prueba en Neon/R2. Regresión Admin **421/421**; API **1145 aprobadas, 1 omitida**; UI Kit **51/51**; typechecks y builds Admin/API aprobados. Lint focalizado de API/Admin aprobado; global Admin 0 errores y 4 warnings anteriores, global API conserva deuda fuera del alcance (319 errores en 61 archivos al barrido inicial); ver [informe de cierre](docs/09-roadmap/g2-property-close-report.md). **Próximo bloque funcional: Emprendimientos y Tipologías (no iniciado).**

> **G2-COM-05 (2026-12-28, wizard y galería Propiedades):** `CopyInput` compartido Slug/Código interno con icono 16 px, área 32 px, tooltip/teclado y confirmación temporal; `PropertyCommercialCard` presenta un solo estado web sin confundirlo con la situación comercial. El footer de alta/edición ofrece avance primario a Imágenes con la validación y el guardado seguro de la pestaña, sin PATCH vacío en edición limpia, sin publicación implícita y con estados de guardado/navegación que bloquean doble envío y acción general; falla sin perder datos/ID. `PropertyImageManager` consume inmediatamente el objeto de imagen persistido del contrato Admin/API ya existente, preserva orden/portada ante refresh rezagado y habilita galería compartida tras la primera carga sin reingresar; durante transferencias bloquea sólo acciones de orden/portada/borrado y conserva permisos `canEdit`. Pruebas Propiedades **248/248**, UI Kit **51/51**, typecheck, lint focalizado, build Admin y diff check aprobados; lint Admin completo con los 4 warnings anteriores (0 errores). API `:3002` y Admin reconstruido `:3011` HTTP 200. Sin cambios Prisma/API NestJS/web/BD/storage, migraciones, escrituras automáticas, commit ni push. [Design System](docs/07-admin/admin-v2-design-system.md#wizard-y-galería-de-propiedades-g2-com-05) e [informe](docs/09-roadmap/g2-com-05-property-wizard-gallery-report.md). **UAT visual/autenticada pendiente** por navegador desconectado.

> **G2-COM-04 (2026-12-28, publicación principal de Propiedades):** acción visible en alta y encabezado de Datos generales/Imágenes con guardado previo seguro, confirmación por operación apta y retirada individual/total confirmada. Preselección de alta una sola vez por sesión (también tras agregar portada); históricos, retiradas y bloqueadas requieren selección manual. Estado derivado del header y KPIs separados de aptitud y visibilidad; el `PATCH` existente por operación se reconcilia con relecturas secuenciales, sin publicación implícita ni falsa confirmación global ante fallos. Suite Propiedades **239/239**, typecheck, lint focalizado y build Admin aprobados; lint Admin completo conserva 4 warnings anteriores (0 errores); diff check aprobado. API `:3002` y Admin reconstruido en `:3011` HTTP 200. Sin cambios Prisma/API/web/BD de este gate, migración, escritura automática, commit ni push. [Contrato](docs/04-modules/property-commercial-publication.md#g2-com-04--decisión-web-visible-a-nivel-de-propiedad) e [informe](docs/09-roadmap/g2-com-04-property-publication-report.md). **UAT visual humana autenticada por rol y viewport pendiente**: navegador no conectado.

> **ADMIN-UX (2026-12-28, tooltips icon-only):** inventario transversal de Admin (Propiedades, Emprendimientos, Tipologías, Comercialización, galerías, Alquileres, Comunicaciones, Usuarios/RBAC, Tenants, catálogos, configuración y layout). `Tooltip` en `@repo/ui` de texto plano en portal con hover/foco, descripción accesible y posicionamiento fuera de superficies con clipping; aplicado a `AdminIconButton`/`AdminIconLink`, primitives, galerías, navegación colapsada y controles sueltos. Patrón obligatorio en Design System/AGENTS. UI focalizada **37/37**, Admin focalizada **10/10**, typecheck y build Admin aprobados. ESLint focalizado sin warnings; Admin completo presenta 4 warnings previos (0 errores). UAT visual autenticada pendiente por navegador desconectado. Informe: [`docs/09-roadmap/admin-ux-action-tooltips-report.md`](docs/09-roadmap/admin-ux-action-tooltips-report.md). Sin cambios en Prisma, API, web o BD durante este gate; sin commit/push.

> **G2-COM-03A (2026-12-27, correcciones UAT Admin):** el `submit` de SidePanels de Comercialización/precios se aísla del formulario principal aunque React propague eventos de portales; el formulario padre sólo procesa submits propios. Cards compartidos: Editar directo con `squarePen`, Quitar borrador directo con `trash2`, menú `ellipsis` únicamente para acciones extra permitidas; sin eliminación de operaciones persistidas. Pruebas reales de portal para confirmación por clic/Enter, errores/foco por ámbito, cancelar, guardar/avanzar y paneles de edición/precios. Suite Propiedades **220/220**, typecheck, lint focalizado, build Admin y diff check aprobados; API/Admin 3002/3011 HTTP 200. Ver [`docs/09-roadmap/g2-com-03a-property-uat-report.md`](docs/09-roadmap/g2-com-03a-property-uat-report.md). UAT humana final pendiente.

> **G2-COM-03 (2026-12-27, refinamiento Admin para UAT):** Comercialización usa sección/card compartidos en alta y edición, acción outline en header, badges y menú de operación condicionado por permisos/estado/persistencia. Validación por campo tras intento con foco/scroll y corrección en vivo para Propiedad, SidePanel comercial y precio; búsqueda GEO valida requisitos locales y traduce fallos sin modificar la ubicación confirmada. Mensajes informativos a ancho completo y Design System actualizado. Suite Propiedades **213/213**, typecheck, ESLint focalizado y build Admin aprobados. Admin 3011 y API 3002 responden HTTP 200; API protegida mantiene escrituras UAT temporales en Development original. **UAT visual autenticada pendiente** por navegador desconectado. Informe: [`docs/09-roadmap/g2-com-03-property-ux-report.md`](docs/09-roadmap/g2-com-03-property-ux-report.md). Sin cambios Prisma, migraciones, `apps/web`, escrituras automáticas de prueba ni commit.

> **G2-COM-02 (2026-12-27, Neon Development original):** aplicada exclusivamente `202612270002_property_listing_independent_publication` tras detener API 3002, confirmar identidad protegida y única migración pendiente, respaldar e inventariar por ID. Prisma **47/47**; postflight read-only confirmó las mismas 753 propiedades, 120 operaciones, 120 precios, 357 imágenes y relaciones inventariadas, estados/fechas intactos, 87 PAUSED sin reclasificación y los **mismos 33 IDs visibles y 87 IDs ocultos**, con `publicationDecidedAt=NULL` en históricos. API/Admin reconstruidos y disponibles en 3002/3011 con escrituras UAT temporalmente autorizadas en Development; ninguna escritura automática de prueba. Respaldo, hashes y procedimiento: [`docs/09-roadmap/g2-com-02-application-report.md`](docs/09-roadmap/g2-com-02-application-report.md).

> **G2-COM-01 (2026-12-27, etapa anterior):** separación de situación comercial por operación y publicación web explícita. Prisma, API, Admin y migración de snapshot histórico preparados entonces sin aplicar; la aplicación posterior consta arriba en G2-COM-02. Auditoría previa: 120 operaciones, 33 visibles, 87 PAUSED ocultas. Ver [`docs/04-modules/property-commercial-publication.md`](docs/04-modules/property-commercial-publication.md) y [`docs/09-roadmap/g2-com-01-implementation-report.md`](docs/09-roadmap/g2-com-01-implementation-report.md).

## Proyecto

Valorar Platform

Plataforma SaaS inmobiliaria multi-tenant orientada a:

* Sitios web inmobiliarios.
* Gestión de propiedades.
* Gestión de emprendimientos.
* Gestión de agentes.
* Gestión de leads.
* CRM inmobiliario.

---

## Foco actual del producto

**G1-SUP-04 — corrección comercial UAT (2026-12-27):** alta y edición comparten campos y presentación de precios del SidePanel. El selector de estado vuelve al alta; Vendida/Alquilada se guarda directamente desde DRAFT sin publicación previa, y el wizard reconcilia estado, precios y principal antes de navegar sin reescribir la selección. ACTIVE conserva su checklist y las opciones contextuales no se recortan por navegación. Ver `docs/09-roadmap/g1-sup-04-property-ux-report.md`.

**G1-SUP-04 (2026-12-27, implementación local para UAT):** alta y edición de Propiedades con dos pestañas Mira (Datos generales e Imágenes) y nueve secciones en la misma composición, con Comercialización inmediatamente después de Responsables. Visibilidad y requisitos web por card comercial; eliminación definitiva accesible sólo desde acciones de propiedad archivada para TENANT_ADMIN, sin abrir la barrera de ejecución. Tipo/Subtipo al inicio, Características y Comercialización integradas en el detalle, rutas índice antiguas compatibles por redirección. Alta valida y guarda operaciones como borrador antes de navegar por ID; fallos parciales conservan ID y estado, reintentos reconcilian operaciones/precios; resultados inciertos de la creación exigen comprobación antes de reintentar. Edición guarda cambios diferenciales antes de Imágenes sin alterar estados existentes. Sin migración, seeds, escrituras automáticas, cambios en `apps/web`, commit ni push. Informe: [`docs/09-roadmap/g1-sup-04-property-ux-report.md`](docs/09-roadmap/g1-sup-04-property-ux-report.md).

**G1-SUP-03 (2026-12-27, Neon Development original):** migración `202612270001_property_surfaces_price_currency_unique` aplicada **exclusivamente** en `square-lab-71259415` / `br-hidden-mud-ach3itrr` / `ep-super-glade-ac3ywgv7` / `neondb.public`, con backup custom actualizado fuera de Git e inventario read-only por huella. Prisma 46/46; postflight de columnas, precisión, checks, checksum SQL e índice único aprobado; 753 Property, 120 listings y 120 precios íntegros, sin duplicados ni valores nuevos históricos. API y Admin reconstruidos para UAT en 3002/3011 con habilitación temporal de escrituras UAT de catálogo existente. Sin seeds, backfills ni escrituras de prueba automáticas. Informe: [`docs/09-roadmap/g1-sup-03-application-report.md`](docs/09-roadmap/g1-sup-03-application-report.md).

**G1-SUP-02 (2026-12-27, checkpoint previo a G1-SUP-03):** superficies semicubiertas y plantas nullable, `totalArea` reutilizado/ampliado para terreno FIELD/LAND y captura exacta de ha en FIELD con unidad explícita; históricos sin procedencia intactos. Prisma, DTOs, API y formulario Admin ampliados; `PropertyPrice` agrega unicidad por `(listingId,currency)`. En este checkpoint la migración estaba pendiente; su aplicación posterior en Development original se registra arriba (G1-SUP-03). Contrato y matriz: [`docs/09-roadmap/g1-sup-02-implementation-report.md`](docs/09-roadmap/g1-sup-02-implementation-report.md).

**VAL-FUNC-G2-SU-UX (2026-12-21, refinamiento local para UAT):** navegación de catálogo en rutas funcionales independientes (`tipos`, `subtipos`, `grupos`, `caracteristicas`, `conjuntos`, `historial` y `vista-previa`) con relaciones y enlaces de administración; lista inicial de 44 features, filtros dependientes, vista previa de metadatos por tipo/contexto y generación de identificadores sólo en altas. Header SU con buscador compacto de inmobiliarias y retorno a plataforma global confirmado mediante borrado de cookie httpOnly en la ruta existente de Admin. Sin cambios Nest/Prisma/paquetes, reglas LEGACY intactas, escrituras de UAT aún pendientes. Ver [`docs/09-roadmap/real-estate-v2-g2-api-su-report.md`](docs/09-roadmap/real-estate-v2-g2-api-su-report.md).

**VAL-FUNC-G2-API-SU (2026-12-21, implementación local en revisión):** nueva API de consulta autenticada `/real-estate-catalog/:level` y administración global `/platform/real-estate-catalog` (tipos, subtipos, grupos, características, conjuntos, impacto e historial); página SU `/plataforma/catalogo-inmobiliario` con seis secciones. Es una ampliación opt-in; `PropertyFeature.ruleState` permanece `LEGACY` y los contratos de asignación y formularios anteriores no se modificaron. Se bloquearon códigos principales nuevos, edición de claves/categorías/selectionMode, borrado físico y retirada de sinónimos/vínculos históricos. La API SU exige SUPER_ADMIN global; actualizaciones usan preflight de impacto, token y transacción serializable con auditoría. Detalle y límites: [`docs/09-roadmap/real-estate-v2-g2-api-su-report.md`](docs/09-roadmap/real-estate-v2-g2-api-su-report.md). Sin escrituras UAT autenticadas, commits ni despliegue.

**VAL-FUNC-G2-INIT (2026-12-21):** catálogo G2 **inicializado sólo en Neon Development original** tras guard, respaldo verificado, 45/45 migraciones y catálogos vacíos. 12 tipos, nueve subtipos/12 vínculos, nueve grupos, tres sets MULTIPLE, cuatro sinónimos, 274 reglas de metadata y 44 features mapeadas con `ruleState=LEGACY`. Propiedades 753, asignaciones 181 P / 0 D / 0 U, IDs/estados/valores históricos conservados, cero subtipos automáticos. El primer intento falló antes de insertar por retorno `void` del lock y se verificó rollback; tras corrección focalizada se inicializó; segunda ejecución efectiva `already-initialized`, huellas 12/12 sin cambios. Informe: [`docs/09-roadmap/real-estate-v2-g2-initialization-report.md`](docs/09-roadmap/real-estate-v2-g2-initialization-report.md). **GO técnico para solicitar gate de API/SU; sin API, UI, reglas activas, seed de candidatas, commit ni despliegue.**

**VAL-FUNC-G2-STRUCT-APPLY (2026-12-21):** migración **exclusivamente estructural** `202612210001_property_catalog_g2_structure` aplicada mediante wrapper Prisma a Neon Development original `square-lab-71259415` / `br-hidden-mud-ach3itrr` / `ep-super-glade-ac3ywgv7` / `neondb.public`, tras nuevo dump custom completo de ese destino y preflight sin cambios. Postflight: **45/45** migraciones, 8 tablas/20 índices/8 FKs/2 checks verificados; checksum SQL coincide, 44 features con IDs/estados conservados, 753 propiedades, 181 asignaciones P (16 tenants), 0 D/U y 0 `value` no nulos; catálogos G2 vacíos, sin subtipos asignados ni reglas activas. Backup y detalle: [`docs/09-roadmap/real-estate-v2-g2-structural-preflight.md`](docs/09-roadmap/real-estate-v2-g2-structural-preflight.md). **Inicialización G2 NO ejecutada ni autorizada**, API/Admin sin despliegue. Las líneas siguientes son antecedentes de esta aplicación, no la situación actual del esquema Development.

**VAL-FUNC-G2-PREFLIGHT (2026-12-21):** preflight de solo lectura sobre Neon Development original `br-hidden-mud-ach3itrr` confirmó 44/45 migraciones (sólo G2 pendiente), 44 features, 181 asignaciones Property y 0 D/U, sin valores ni incompatibilidades tenant; deriva histórica de índices/nombres y tabla técnica extra registrada, sin sincronizar. SQL aditivo e inicializador con protección frente a estados parciales revisados. **GO técnico condicionado para solicitar autorización de migración exclusivamente estructural; no se ejecutó ni se autorizó aún migración/seed.** Plan, respaldo y propuesta de clasificación de techos: [`docs/09-roadmap/real-estate-v2-g2-structural-preflight.md`](docs/09-roadmap/real-estate-v2-g2-structural-preflight.md).

**VAL-FUNC-G2-STRUCT (2026-12-21):** aprobado diseño G2-D01–D06 y autorizado preparar Prisma/migración/seeds localmente. Schema, migración aditiva `202612210001_property_catalog_g2_structure`, inicialización protegida y matriz ampliada preparados **sin ejecutar en bases**; ninguna escritura Neon ni cambio de API funcional. `HOTEL` diferido del enum por impacto inmediato en DTO/consumidores; `BusinessTransfer` diferido por contrato comercial. Ver [`docs/09-roadmap/real-estate-v2-g2-pre-report.md`](docs/09-roadmap/real-estate-v2-g2-pre-report.md) y [`docs/09-roadmap/real-estate-v2-g2-feature-matrix.md`](docs/09-roadmap/real-estate-v2-g2-feature-matrix.md). Gate de migración/inicialización separado pendiente. Las entradas históricas siguientes describen el checkpoint anterior, no la autorización vigente de preparación local.

**VAL-FUNC-G2 — diseño tras checkpoint local (2026-12-21):** rama `feature/admin-v2-ux` consolidada en commits locales `fe73966` (GEO), `b458a5b` (G1) y `624ac4e` (multimedia); sin push/merge/despliegue. Aprobados funcionalmente `HOTEL` y `BUSINESS_TRANSFER`, transferencia de negocio sin/con inmueble o en local alquilado, subtipo opcional y preservación histórica. Propuesta técnica, matriz de 44 features con IDs Development y plan/gates en [`docs/03-database/real-estate-v2-g2-catalog-proposal.md`](docs/03-database/real-estate-v2-g2-catalog-proposal.md), [`docs/09-roadmap/real-estate-v2-g2-feature-matrix.md`](docs/09-roadmap/real-estate-v2-g2-feature-matrix.md) y [`docs/09-roadmap/real-estate-v2-g2-pre-report.md`](docs/09-roadmap/real-estate-v2-g2-pre-report.md). **No se modificó Prisma, Neon ni R2; inventario Neon sólo lectura; autorización G2 de implementación/migración pendiente.** Las líneas siguientes de G2-PRE son antecedentes de la propuesta inicial.

**VAL-FUNC-G2-PRE (2026-12-21):** UAT humana de G1 y MEDIA-01/02/UAT-02 aprobada según comunicación del operador; DEF-09A aprobado funcionalmente. Diseño documental del catálogo inmobiliario V2 DEF-01/02/04/05/06: [`docs/09-roadmap/real-estate-v2-g2-pre-report.md`](docs/09-roadmap/real-estate-v2-g2-pre-report.md) y [`docs/03-database/real-estate-v2-g2-catalog-proposal.md`](docs/03-database/real-estate-v2-g2-catalog-proposal.md). **GO para revisión del diseño; NO-GO para código/schema/migración/datos G2** hasta decisiones y autorizaciones separadas. Los estados pendientes de las líneas históricas siguientes son antecedentes, no el cierre actual.

**VAL-FUNC-MEDIA-02-UAT-02 (2026-12-21):** cuatro fotografías cargadas efectivamente en R2 Development en UAT; refinamiento local Admin de advertencia histórica, portada, estado guardado y drag & drop con manipulador en galería y lista. Sin cambio API/Prisma/storage. Pendiente UAT humana de orden, portada y arrastre nativo; detalle en [`docs/09-roadmap/real-estate-v2-media-02-report.md`](docs/09-roadmap/real-estate-v2-media-02-report.md).

**VAL-FUNC-MEDIA-02 — DEF-09A (2026-12-20):** contrato transaccional API para orden + portada, promoción por orden, eliminación múltiple e idempotencia tenant-scoped de registro; Admin usa una galería/lista compartida y reintenta registro con la misma clave sin repetir el PUT. Implementación local pendiente de UAT autenticada y aprobación. [`docs/09-roadmap/real-estate-v2-media-02-report.md`](docs/09-roadmap/real-estate-v2-media-02-report.md). Sin Prisma ni migración.

**VAL-FUNC-MEDIA-01 — fotografías (2026-12-20):** carga compartida Property/Development con cola y progreso real en Admin, sin cambios de contratos ni datos. DEF-09A incorporada a documentación funcional. Orden = portada requiere contrato atómico de API y promoción por orden en eliminaciones; no se implementaron las vistas ni la gestión múltiple que prometen esa invariante. Detalle, límites y autorización pendiente en [`docs/09-roadmap/real-estate-v2-media-01-report.md`](docs/09-roadmap/real-estate-v2-media-01-report.md).

**VAL-FUNC-G1-UAT-01 — selectores GEO de formularios (2026-12-20):** G1 visual aprobado con observación puntual. Ajuste local en Admin: zonas comerciales CABA y subbarrios/sectores operativos ocultos sin solicitudes de carga; barrios oficiales y relaciones históricas preservados. Contrato y UAT pendientes: [`docs/08-geo/geo-g1-uat01-selectors.md`](docs/08-geo/geo-g1-uat01-selectors.md). El catálogo SU continúa íntegro.

**VAL-FUNC-G1 — aplicabilidad de campos por tipología (2026-12-20):** implementación local de la matriz aprobada en alta/edición Admin; protección histórica, confirmación del cambio de tipo y PATCH diferencial descritos en [`docs/04-modules/real-estate-v2-g1.md`](docs/04-modules/real-estate-v2-g1.md). Pendiente de UAT y aprobación humana. No habilita otros gates ni migraciones.

**VAL-FUNC-01B — Valorar Inmobiliario V2 (2026-12-20):** las doce definiciones
funcionales DEF-01–DEF-12 están aprobadas y consolidadas en
[`docs/04-modules/real-estate-v2-functional.md`](docs/04-modules/real-estate-v2-functional.md).
Alternativas, compatibilidad y roadmap por gates:
[`docs/09-roadmap/real-estate-v2-technical-plan.md`](docs/09-roadmap/real-estate-v2-technical-plan.md).
**Solo documentación:** no se aprobaron cambios arquitectónicos, código,
migraciones, aplicación de datos ni despliegue. Primera propuesta sujeta a gate:
reorganización por tipo de campos existentes exclusivamente en Admin. Los 12 tipos
actuales, catálogo de cuatro categorías y reglas Property/Listing/Price continúan
vigentes. Preservar la integración Admin V2 + GEO V2 y su UAT antes de nuevos gates.

**Rental Management V1 — Migraciones A+B + refinamiento B.1** ✅ (baseline consolidado y versionado)

**Rental Management V1.1 — Fases 1–3 + UI Foundation Fase 4 + Fases 5A–5E** ✅ (wizard completo hasta configuración previa de avisos)

**Rental Communications V1 — C1–C4 CLOSED en development** ✅ Persistence Foundation, planner/orquestación, Email/MailerSend y Meta WhatsApp con inbound mínimo implementados; **C1–C4 aprobados en UAT integral sobre `rental-management-dev`**. C4 incluye read models/API, estado de atención inbound, Centro de Comunicaciones Admin, comunicaciones dentro del contrato y configuración tenant-wide de avisos. Métricas/alertas y señales `Notification` permanecen pendientes.

**Siguiente foco:** **C5 — Operación productiva**. C5 no se inicia ni se diseña en este cierre.

Documentación: `docs/04-modules/rental-management-v1.md`, `docs/04-modules/rental-communications-v1.md`, `docs/03-database/rental-domain.md`

**Fase 6 — Plataforma (Super Admin)** ✅

Documentación: `docs/07-admin/fase6-plataforma-super-admin.md`

**Fase 5 — Administración Base** ✅ + QA refinamiento (roles UX, permisos legibles, políticas de propiedad configurables, responsable comercial)

Documentación: `docs/07-admin/fase5-admin-base.md`

---

## Geo Catalog (GEO-001 + GEO-002) ✅

**VAL-INTEGRATION-02 (2026-12-20):** GEO V2 se integró localmente en
`feature/admin-v2-ux` sobre la referencia visual Admin V2, preservando
las 44 migraciones y la administración geográfica SU. Esta rama será la
única continuidad funcional y visual **una vez aprobada la UAT integrada**.
Hasta esa aprobación, conservar los respaldos locales de ambas ramas y no
avanzar a producción. No se aplicaron migraciones ni se importaron datos
durante la integración.

**GEO-09 UAT-FIX-01 (2026-12-20):** navegación del catálogo SU conserva
`level` y filtros al elegir país, autoselecciona país único, limpia sólo
descendientes y mantiene resultados, búsqueda, orden y paginación en las seis
pestañas. API filtra por país antes de elegir provincia; fixtures de dos pruebas
Property actualizados al comportamiento aprobado. Suite Admin 292/292.
Detalle: `docs/08-geo/geo-09-catalog-administration-report.md`.

**GEO-09-APPLY — migración aplicada en Neon Development original (2026-12-20):**
Preflight protegido confirmó 43 migraciones y una única pendiente;
`202612200001_geo_catalog_basic_admin` aplicada una vez. Postflight de
solo lectura y Prisma status confirman 44/44, conteos V1/V2 y referencias
conservados. Escrituras del SU habilitadas por el esquema; UAT autenticada
de operaciones pendiente sin registros de prueba persistentes. Detalle:
`docs/08-geo/geo-09-catalog-administration-report.md`.

**GEO-09 cierre operativo simplificado (antecedente):**
Locality V2, Neighborhood y SubNeighborhood tienen altas, edición sin reparentado
ni cambio de slug, estado controlado, procedencia y registro mínimo de actor SU.
Migración aditiva GEO-09 para dos flags y una tabla de operación; ante el
esquema anterior Admin/API continuaban en modo lectura. Detalle y
decisión de aplicación: `docs/08-geo/geo-09-catalog-administration-report.md`.

**GEO-09 — administración global (gate de consulta, 2026-12-20):**
Plataforma incorpora pantalla SU global protegida con seis pestañas, búsqueda
y filtros dependientes, paginación/orden server-side, separación V1/V2,
procedencia e impacto de referencias. CABA presenta barrios oficiales como
Locality y zonas comerciales como Neighborhood. Altas, ediciones y ciclo de
vida requieren migración aditiva de `isActive` en cuatro niveles y auditoría
append-only; propuesta separada, no aplicada. Sin escrituras ni datos nuevos.
Detalle: `docs/08-geo/geo-09-catalog-administration-report.md`.

**GEO-08B UAT-02 — refinamiento de combobox (2026-12-20):**
`EditableCombobox` y `use-floating-panel` miden la altura real para abrir a
4 px arriba/abajo, reajustan en resize/scroll/filtrado y muestran carga dentro
del input. Los campos dependientes de Admin mantienen sitio y placeholder mientras
cargan, con resultados reutilizados por padre. Sin cambios en catálogo, DB ni
permisos. Detalle: `docs/08-geo/geo-08b-uat02-report.md`.

**GEO-08B UAT-01 — selector CABA sin comuna visible (2026-12-20):**
Admin Property/Development comparte País → Provincia → Barrio (48 `Locality`
oficiales de CABA) → Subbarrio / zona condicional; el `departmentId` real de la
comuna se resuelve al seleccionar el barrio y continúa validado por la API.
Fuera de CABA conserva Partido/Departamento → Localidad y edición V1 histórica.
Solo lectura y UI, sin cambios de datos/esquema/permisos. Evidencia:
`docs/08-geo/geo-08b-uat01-report.md`.

**GEO-08B-APPLY — CABA, aplicado solo en Neon Development (2026-12-19):**
48 barrios oficiales UTA V2 distribuidos en 15 comunas, preservados como
`Locality`. UI CABA «Barrio» → «Subbarrio / zona» opcional (`Neighborhood`
con padre `Locality`), sin nivel ficticio ni migración; fuera de CABA se
mantienen cuatro niveles operativos. 10 zonas GCBA documentadas (6 Palermo,
4 Belgrano) aplicadas con respaldo previo confirmado por operador;
7 candidatas pendientes no aplicadas. `Neighborhood` = 10,
`SubNeighborhood` = 0. Dry-run repetido tras aplicar: 0 INSERT, 10 SKIP,
0 QUARANTINE; 48 barrios y 43 migraciones preservados. Etiquetas visuales
normalizadas sin reescribir catálogo. Fuente/licencias centralizadas en
`docs/08-geo/sources-and-licenses.md`; evidencia y límites en
`docs/08-geo/geo-08b-caba-apply-report.md`.

**GEO-08A — selectores V2 funcionales en Admin (2026-12-18):** alta/edición
de Property y Development con país → provincia → partido/departamento/comuna →
localidad UTA V2; barrio opcional solo si existe. Ubicaciones V1 conservadas en
ediciones sin migración automática. La API valida padres y `V2_SELECTABLE`.
Sin importación de GEO-07C.2, sin barrio/subbarrio nuevo, sin cambio de esquema.
Ver `docs/08-geo/geo-08a-selectors-report.md`.

**GEO-07C.2 — investigación conservada, sin aplicación (2026-12-18):**
20.207 objetos OSM procesados en las 24 jurisdicciones, cotejados con polígonos
oficiales Georef (24 provincias/529 departamentos), límites OSM y Córdoba/GCBA.
JSON de 2.635 Neighborhood técnicamente importables (incluye 4 piloto), 17.523
pendientes y 50 posibles subbarrios. Dry-run protegido Development: 2.635 INSERT,
0 SKIP, 0 conflictos. El catálogo sigue con 0 Neighborhood; `--apply` OSM
bloqueado hasta acreditar atribución, distribución ODbL y compatibilidad de
fuentes. Informe: `docs/08-geo/geo-07c2-national-neighborhood-report.md`.

**GEO-07C.1 — piloto de barrios preparado, sin aplicar (2026-12-18):**
4 `Neighborhood` candidatos acreditados por municipio + punto OSM dentro del
polígono de su `Locality` UTA V2: 3 Lanús, 1 Tigre; 0 CABA porque sus 48 barrios
oficiales ya son localidades. Dry-run Neon Development: 4 altas, 0 conflictos;
Neighborhood sigue en 0. Detalle en `docs/08-geo/geo-07c1-neighborhood-pilot-report.md`.

**GEO-07B.3-UTA-APPLY (2026-12-18, solo Neon Development):** migración
`202612170001_geographic_catalog_v2_operational` aplicada; catálogo único
33.590 Locality: 20.376 V1 con IDs/slugs/FKs intactos y visibilidad legacy,
13.214 altas UTA `V2_SELECTABLE` bajo departamentos Georef; 307 filas UTA
en cuarentena. 24 provincias, 529 departamentos; 43/43 migraciones, sin fallas.
Dry-run posterior: 0 altas, 13.214 reutilizaciones. Evidencia y gate en
`docs/08-geo/geo-07b3-uta-apply-report.md`. Producción no consultada.

Catálogo geográfico global de Argentina alineado al mercado inmobiliario. Documentación: `docs/08-geo/`.

Migraciones: `202607010001_geo_catalog` … `202607010006_property_geo_fks`

Modelo: Country → Province → Locality → Neighborhood (opcional). Barrios CABA = Localities. Campos `slug` + `search` auto-generados vía `@repo/geo-text`.

API pública: `GET /geo/provinces`, `GET /geo/localities/search`, `GET /geo/provinces/:id/localities`, `GET /geo/localities/:id/neighborhoods`

Integración Property (GEO-002): FKs en Property + Admin select/autocomplete + Web hero/filtros. Compatibilidad legacy durante transición.

---

## Estado Actual

**Eliminación Property — alta ordinaria local:** POST Property registra evidencia
`VERIFIED_NEW_IDENTITY` en la misma transacción que el INSERT y exige cobertura
storage creada por trigger. No acredita raíces legacy/import/seed ni levanta
`E3_NOT_READY`; adaptadores reales, destinos y operación productiva siguen NO-GO.

**E4 R2 local:** PUT controlado nuevo guarda metadata de adquisición y scope;
adaptador R2 verifica ledger y HEAD. La ruta DELETE ordinaria exige exclusividad
acreditada, lease y marcador durable con observación previa; su binding Nest
sigue OFF hasta verificar credenciales/otros accesos R2. Coordinador enlazado
con verificación de URL pública de imágenes fail-closed hasta acreditar la
política no-store de toda la cadena de entrega. Web usa outbox Next/Vercel y
probes por destino con headers CDN revisados; destinos productivos aún requieren
onboarding y verificación. Sin scheduler ni
liberación de `E3_NOT_READY`. No se realizaron DELETE remotos.

**Preparación de publicación E1–E4 (2026-10-21):** serie de commits locales,
sin push ni aplicación productiva. Producción verificada sólo en lectura: 31
migraciones aplicadas, 001–010 pendientes. La 007 no admite convivencia transparente
con el generador de slugs de main; se propone ventana de escrituras detenidas,
migración manual → API → Admin/Web. Railway tiene triggers main sin predeploy de
migraciones; backup/PITR Neon y coordinación Vercel pendientes de acreditar.
Detalle acotado y secuencia en `docs/09-roadmap/property-permanent-deletion-e4.md`.

**Extensión local posterior a E4 — solicitud reversible:** HTTP POST tenant-scoped
para preparar una eliminación con confirmación ELIMINAR e idempotencia E2; POST
para abortar antes del commit aun tras revocación. Admin enlaza confirmación a
PREPARED y al seguimiento, sin declarar eliminación. La confirmación ahora envía
también execute HTTP sobre el ID durable; revalida el actor original y registra
E3_NOT_READY sin borrar. El rechazo/timeout conserva seguimiento, nunca éxito
ficticio. E3_NOT_READY permanece fijo, sin worker ni adaptador de purga real.
**Ensayo aislado 2026-10-20: PASS Admin → API → PostgreSQL → R2 → Web → COMPLETED**
(`cmvg7eba50005hsusug9ixtt4`). Harness Jest no desplegable, sólo fixture nuevo y
objeto adquirido en la corrida en `valorar-development`; un DELETE ordinario,
recuperación de respuesta perdida sin repetir DELETE, retirada Web local verificada.
56 tablas preexistentes preservadas; capacidad OFF y usuarios/tenant de ensayo
deshabilitados. No acredita exclusividad de writers productivos ni UAT visual
responsive/teclado completa. Contrato E3B.5 y barrera productiva intactos;
NO-GO para ejecución productiva/publicación en main; sin migraciones nuevas.
Contrato: `docs/04-modules/property-deletion-admin.md`.

**Property Permanent Deletion E4 — Admin/local:** configuración SU con confirmación
y CAS, revisión informativa E2/E3B en ficha TENANT_ADMIN, ConfirmModal con texto
ELIMINAR y ejecución deshabilitada, seguimiento durable mediante GET tenant-scoped.
Harness no desplegable para UAT Development con fixtures nuevos; smoke HTTP/SSR
de cinco roles aprobado. Browser desconectado: UAT visual pendiente. Sin migraciones
E4 (41/41), purgas, cambios Auth ni storage real. GO para UAT local; NO-GO para
publicación inmediata/habilitación productiva. `E3_NOT_READY` incondicional.
Contrato: `docs/04-modules/property-deletion-admin.md`; recorrido, evidencia y gate
R2/Web separado: `docs/09-roadmap/property-permanent-deletion-e4.md`. STOP.

**Property Permanent Deletion E1 — autorización (local, 2026-10-15):** capacidad
tenant OFF por defecto, configuración exclusiva SU con versión/CAS y auditoría,
permiso independiente `property.permanent_delete` sólo para `TENANT_ADMIN`.
Propietario/Administrador se mapean a ese rol por aprobación explícita; SU no es
ejecutor. API de capacidad efectiva y elegibilidad informativa, sin purga ni
DELETE nuevo; archivado/restauración conservan sus reglas. Migración
`202610150001_property_permanent_deletion_authorization` aplicada sólo a
Development `br-hidden-mud-ach3itrr` / `ep-super-glade-ac3ywgv7`.
Contrato: `docs/04-modules/property-permanent-deletion.md`; evidencia y pendientes:
`docs/09-roadmap/property-permanent-deletion-e1.md`.

**Property Permanent Deletion E2 — motor durable (local, 2026-10-15):** operaciones,
manifiesto y eventos persistidos; idempotencia, locks, expiración/aborto y retry
internos. FK RentalContract→Property RESTRICT y coordinación PostgreSQL sobre
Property/listings/precios/imágenes/features/accesos. Migración
`202610150002_property_deletion_engine` aplicada exclusivamente en el mismo
Development. Política histórica diferida por aprobación explícita. Barrera fija
`E3_NOT_READY`: ejecución física no disponible, sin endpoint destructivo.
Contrato: `docs/04-modules/property-deletion-engine.md`; cierre:
`docs/09-roadmap/property-permanent-deletion-e2.md`. E3A definió D1–D7.

**Property Permanent Deletion E3B.1 — historia contractual (local, 2026-10-15):**
registro inmutable de vínculos actuales/futuros, observación desde INSERT y bloqueo
conservador de legacy. La revisión separa observación de cobertura acreditada:
sin evidencia explícita de identidad realmente nueva, toda alta/import/recreación
permanece bloqueada. Sin emisor productivo de certificaciones. Migración aditiva
`202610150004_property_contract_history_evidence`; 003 preservada. Migración original
`202610150003_property_contract_history` aplicada exclusivamente al mismo
Development (35/35 al cierre E3B.1). Revisión: 32 tests PostgreSQL E2/E3B.1,
22 HTTP/PostgreSQL E1 y 37 API focalizados aprobados. `E3_NOT_READY` sigue fijo;
E3B.3–E3B.5 pendientes.
Evidencia: `docs/09-roadmap/property-permanent-deletion-e3b.md`.

**E3B.2 — ownership de imágenes (local):** canal backend controlado, ledger de
intenciones/adquisición, fuentes demo explícitas, guards de identidad/exclusividad
y manifiesto de recursos V2 deduplicado. Migraciones aditivas 005/006 sólo en
Development (37/37); sin backfill ni certificación legacy. PUT firmado no acredita
asentamiento; remove individual sólo desvincula metadata. E3_NOT_READY intacta.
Contrato: `docs/04-modules/property-image-ownership.md`. Cierre y pruebas en E3B.
Gates de ese cierre: 978 tests API aprobados/1 skip, 23 HTTP/PostgreSQL,
42 PostgreSQL motor; Prisma, typecheck/build y lint OK.

**E3B.3 — identidad (local):** reservas durables de ID global, slug/aliases por
tenant y tupla opaca de origen aprobada; claims de importación antes de PUT,
protecciones DB para API/seed/batch y retiro transaccional preparado en E2.
Migración 007 sólo en Development (38/38), sin retiro real ni DELETE. internalCode
se conserva en auditoría y se libera sólo tras COMPLETED; E3_NOT_READY intacta.
Contrato: `docs/04-modules/property-identity-retirement.md`; evidencia y límites en
`docs/09-roadmap/property-permanent-deletion-e3b.md`. E3B.5 pendiente.

**E3B.4 — retirada pública durable (local):** outbox por destino, revisión tenant,
leases/reintentos y verificación posterior al ACK. Next 16.2 devuelve 410 real antes
del streaming; inventario dinámico/no-store, invalidación tenant-scoped y 404 sin
divulgar identidades ajenas. Migración 008 sólo en Development (39/39). Prueba HTTP
con Next en build de producción local y API simulada; cero destinos reales/R2.
Los fixtures post-commit usan IDs que nunca tuvieron Property, sin DELETE.
Contrato: `docs/04-modules/property-web-retirement.md`; cierre E3B.4 en roadmap.
E3B.5 fue autorizado posteriormente; `E3_NOT_READY` permanece fija.

**E3B.5 — integración recuperable (local):** coordinador post-commit con leases/CAS,
validación durable V2, retiro exact-object/cachés simulado, outbox tenant/operación
y COMPLETED sólo con evidencia de todos los recursos/destinos. Migraciones 009/010
sólo en Development (41/41). Harness Jest excluido del build, autorizado expresamente
para DELETE/cascadas de fixtures nuevos; 17 Properties sintéticas retiradas, ningún
dato preexistente modificado en las 25 tablas auditadas, cero llamadas R2 reales.
Suite API: 120 suites, 1008 aprobados/1 skip; integración 9/9, motor 42/42,
identidad 21/21, Web 8/8 y E1 23/23. Contrato: `property-deletion-recovery.md`;
evidencia en roadmap E3B. No hay binding/scheduler/endpoint de purga productiva.
NO-GO para E4 operativa hasta acreditar adapters, cachés y condiciones de rollout.
E3_NOT_READY incondicional; E4 no iniciado. STOP.

**Configuración UX B2 — seguridad backend de contraseña (local):** endpoint
`PATCH /users/me/password`, reautenticación bcrypt, política 12 caracteres/
72 bytes UTF-8, CAS y ventana móvil PostgreSQL de cinco admisiones/15 minutos.
Migración aditiva `202610130001_password_change_rate_limit` aplicada sólo al
destino development validado `br-hidden-mud-ach3itrr` / `ep-super-glade-ac3ywgv7`.
JWT existentes conservados; revocación diferida. Cierre de vías propias legacy;
UI de Perfil implementada posteriormente en B3. Contrato en `docs/04-modules/auth.md`.
Evidencia: `docs/09-roadmap/config-password-b2.md` (26 tests PostgreSQL,
typecheck/build API y lint B2 limpio; deuda de lint global preexistente).
Preparado en `release/release2-password-profile-20261014`; sin push ni
deployment. P1.3, Rental, RealData y overlays preservados.

**Configuración UX B3 — Perfil (local):** información personal y seguridad en
cards/formularios independientes, dos columnas desktop y una mobile. Cliente y
Server Action para B2, validación Unicode/UTF-8 sin transformar contraseñas,
medidor local orientativo, errores por código, espera 429 y limpieza tras éxito.
Seguridad disponible para Super Admin sin tenant. Sin cambios backend/schema,
DB writes ni modificaciones de RealData/Rental/P1.3/overlays. UAT visual real
pendiente por navegador desconectado. Preparado junto con B2 en la rama Release
2, sin push ni deployment. Evidencia: `docs/09-roadmap/config-profile-b3.md`.

**Property List P1.3A — reglas y contrato:** publicabilidad compartida alineada con
la Web para CLOSED (precio opcional), activación hacia ACTIVE con precio siempre
obligatorio, predicados de atención reutilizables y adaptación explícita de claves
Dashboard → Admin. Contrato y capacidades del futuro `GET /properties/list` en
`docs/04-modules/property-list-contract.md`. Sin cambios de schema ni datos en P1.3A.

**Property List P1.3B — read model API:** `GET /properties/list` implementado,
aditivo y tenant/visibility-scoped; filtros/sorting/paginación 20/50/100 en PostgreSQL,
contadores autorizados y capacidades por fila en snapshot REPEATABLE READ.
Integración SQL real y medición reproducible en DB aislada; evidencia en
`docs/09-roadmap/property-list-read-model-p1-3b.md`. Sin cambios de schema/migraciones.
La integración del listado Admin se implementó posteriormente en P1.3C.

**Property List P1.3C — Admin local:** el listado de `apps/admin` consume exclusivamente
`GET /properties/list` con búsqueda/filtros/sorting/paginación URL y acciones según
capacidades. Evidencia y alcance en `docs/09-roadmap/property-list-admin-p1-3c.md`.
Funcionalidades principales aprobadas manualmente: listado, filtros/búsqueda,
sorting, paginación y responsive 390/768. UAT complementario (roles, teclado,
navegación histórica/red lenta e imágenes autenticadas) pendiente.
Versionado local; sin push/deployment. P1.3D no iniciado.

**Publicación por operación — fix local de UAT:** mutaciones PropertyListing
autorizadas sobre Property padre con RBAC/políticas existentes; acciones Publicar,
Reactivar y Pausar en Comercialización, checklist destino ACTIVE y refresh único
de ficha. Gates técnicos y acciones principales aprobados; comprobaciones
complementarias por rol, checklist/enlaces y efecto visual Web/ISR pendientes.
Evidencia: `docs/09-roadmap/property-listing-publication-fix.md`.

**RealData local — tooling de sólo lectura:** launcher independiente con endpoint
allowlisted, guard de identidad Neon, conexiones read-only, bloqueo de mutaciones
HTTP y aislamiento de credenciales de storage/mensajería. Versionado local;
la preparación y el cierre Git sólo verificaron código/tests offline, sin conectar
a la branch. Procedimiento: `docs/02-architecture/local-realdata.md`.

Fase: Foundation + **Auth Foundation v1** ✅ + Property API + Admin UI + Web Premium ✅ + **Fase 5 Administración Base** ✅ + **Fase 6 Plataforma (Super Admin)** ✅ + **Rental Management A+B** ✅

Infraestructura inicial:

* GitHub
* Vercel
* Railway
* Neon PostgreSQL

Dominio Property v1: migrado (`202606150001_property_foundation`, `202606150002_property_location_v1_1`).

Auth Foundation v1: ✅ implementado (migración `20260616125024_auth_foundation`, AuthModule, JWT cookie, TenantGuard, admin login/middleware, seeds). Documentación: `docs/04-modules/auth.md`. RBAC API (`@Roles`) diferido v1.1.

Roadmap Property API: `docs/09-roadmap/property-api-roadmap.md`

Property Complete MVP: `docs/04-modules/property-complete-mvp.md`

Lead Domain v1: documentado y congelado (inquiry-centric). `docs/03-database/lead-domain.md`

Public Web: documentación en `docs/06-web/*`. Fases 1–6 ✅. **Web Premium (Fase 4)** ✅ — hero search-first, GEO completo, cards/filtros premium, share, landing SEO `/explorar/`.

Admin UI: documentación en `docs/07-admin/*`. Property Domain v1 ✅. **Comercialización UX unificada** ✅. **Ficha ejecutiva de propiedad (Fase 2)** ✅. **Dashboard operativo (Fase 3)** ✅. **Administración Base (Fase 5)** ✅ — Organización, Usuarios, Roles/permisos, Perfil, `@repo/rbac`, scoping Property por rol. **Plataforma Super Admin (Fase 6)** ✅ — CRUD tenants, suspender/reactivar, área `/plataforma`, KPIs, SidePanels, seguridad API/UI.

Desarrollo local: convención de puertos web **3000** / admin **3001** / api **3002**; `npm run dev` levanta las tres apps con guard `verify:workspace` (`predev`). Ver `docs/02-architecture/monorepo.md`.

---

## Arquitectura

Monorepo Turborepo.

```txt
apps/
├── web
├── admin
└── api

packages/
├── icons
├── ui
├── shared-types
├── eslint-config
└── typescript-config
```

---

## Stack Tecnológico

Frontend:

* Next.js
* TypeScript
* TailwindCSS

Backend:

* NestJS
* Prisma ORM

Base de datos:

* PostgreSQL

Infraestructura:

* Vercel
* Railway
* Neon

---

## Módulos Implementados

### Foundation (schema + migración)

* Tenant (`status`: ACTIVE | SUSPENDED)
* User (`passwordHash`, `isActive`, `lastLoginAt`, índice `User_tenantId_idx`)
* UserRole
* TenantSetting

Migración auth: `20260616125024_auth_foundation`.

Documentación: `docs/03-database/current-schema.md`, `docs/04-modules/auth.md`

### Auth Foundation v1 (API + Admin) ✅

* `AuthModule` — `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`
* JWT stateless en cookie httpOnly `access_token` (bcrypt, Passport JWT)
* `JwtAuthGuard`, `TenantGuard` en Property admin API (4 módulos)
* `RolesGuard` + `@Roles()` implementados en código — **no aplicados** (v1.1)
* Admin: login UI, middleware, BFF cookie cross-port, `TenantSwitcher` (SUPER_ADMIN — select de tenants activos)
* Nav admin filtra por rol (UI); sesión vía `GET /auth/me`
* Seed dev: tenant `demo` + 3 usuarios (`super@valorar.dev`, `admin@demo.valorar.dev`, `agent@demo.valorar.dev`)

Documentación: `docs/04-modules/auth.md`, `docs/09-roadmap/auth-implementation-plan.md`

### Geo Catalog (GEO-001 + GEO-002) ✅

* Catálogo global: `Country`, `Province`, `Locality`, `Neighborhood`
* `GeoModule` — endpoints públicos, cache, autocomplete localidades
* Property: FKs geo + compatibilidad legacy
* Admin + Web integrados con catálogo
* Seeds opt-in: `SEED_GEO_CATALOG=true`
* Migraciones: `202607010001_geo_catalog` … `202607010006_property_geo_fks`
* Documentación: `docs/08-geo/`

### Property Domain v1 (API — Property entity)

* `PropertyModule` en `apps/api/src/modules/property`
* CRUD admin protegido con `JwtAuthGuard` + `TenantGuard`; `tenantId` / `createdById` inferidos del JWT
* Arquitectura: Controller → Service → Repository → Prisma
* `PrismaService` global
* `PrismaExceptionFilter` global (P2002, P2003, P2025)
* Swagger en `/api/docs` con request/response DTOs
* Soft delete vía `isActive = false`
* Slug e `internalCode` únicos por tenant
* Validación de existencia de tenant al crear
* Escrituras multi-tenant safe (`updateMany` con `tenantId`)
* Query DTOs con `class-validator` (`ListPropertiesQueryDto`; `tenantId` removido — resuelto por TenantGuard)

### Property Domain v1 (API — PropertyListing entity)

* `PropertyListingModule` en `apps/api/src/modules/property-listing`
* CRUD admin: `POST/GET/PATCH/DELETE /property-listings`
* Arquitectura: Controller → Service → Repository → Prisma
* Soft delete vía `status = CLOSED` (no borrado físico); reactivación `CLOSED → ACTIVE`
* Un listing por `listingType` (SALE, RENT, TEMPORARY_RENT) por Property; listings cerrados se reactivan
* Validación: Property existe, pertenece al tenant y `isActive = true` al crear/activar
* `status` default: `DRAFT`
* Transiciones de estado validadas en Service (incluye `CLOSED → ACTIVE`)
* Activación (`→ ACTIVE`) requiere al menos un `PropertyPrice`
* `publishedAt` en primera activación; `closedAt` al cerrar, `null` al reactivar
* Escrituras multi-tenant safe (`updateMany` con `tenantId`)

### Property Domain v1 (API — PropertyPrice entity)

* `PropertyPriceModule` en `apps/api/src/modules/property-price`
* CRUD admin: `POST/GET/PATCH/DELETE /property-prices`
* Arquitectura: Controller → Service → Repository → Prisma
* Borrado físico en Foundation
* Validación: PropertyListing existe y pertenece al tenant
* Un solo `isPrimary = true` por listing; exactamente uno cuando hay precios; transacciones Prisma al crear/actualizar/eliminar principal
* Primer precio del listing auto `isPrimary = true`
* `amount > 0`; `currency` obligatorio (`ARS` | `USD`)
* Regla vigente en API G2: un precio por moneda; índice único G1-SUP-02 pendiente de aplicación
* No eliminar único precio si listing `ACTIVE`, `PAUSED` o `RESERVED`; permitido en `DRAFT` / `CLOSED`
* Promoción automática al eliminar o desmarcar precio principal (si hay alternativas)
* DELETE devuelve snapshot pre-borrado; Swagger con `@ApiQuery`
* Escrituras multi-tenant safe (`updateMany` / `deleteMany` con `tenantId`)

### Property Domain v1 (API — PropertyImage entity)

* `PropertyImageModule` en `apps/api/src/modules/property-image`
* CRUD admin: `POST/GET/PATCH/DELETE /property-images`
* Arquitectura: Controller → Service → Repository → Prisma
* Metadata only en Foundation (sin upload físico ni storage providers)
* Validación: Property existe, pertenece al tenant y `isActive = true` al crear
* Una sola `isCover = true` por Property; transacciones Prisma al crear/actualizar/eliminar portada
* Primera imagen de la Property auto `isCover = true`
* Promoción automática al eliminar portada (imagen más antigua restante)
* `sortOrder` persistido; drag & drop pendiente
* Borrado físico en Foundation
* DELETE devuelve snapshot pre-borrado; Swagger con `@ApiQuery`
* Escrituras multi-tenant safe (`updateMany` / `deleteMany` con `tenantId`)

### Property Domain v1 (API — Public Property)

* `PublicPropertyModule` en `apps/api/src/modules/public-property`
* Solo lectura, sin JWT: `GET /public/properties`, `GET /public/properties/featured`, `GET /public/properties/:slug`
* Arquitectura: Controller → Service → Repository → Prisma
* Regla de publicación web: `Property.isActive = true` + listing `ACTIVE` (con precio `isPrimary`) **o** `RESERVED` (precio opcional → UI “Consultar precio”) + imagen `isCover`
* Listado paginado con filtros: `listingType`, `propertyType`, `city`, `neighborhood`, precio, `currency`, `bedrooms`, `bathrooms`
* Destacadas: `PropertyListing.isFeatured = true`, orden `publishedAt desc` (solo `ACTIVE` con precio)
* Detalle por `slug` con galería, listing visible, precio principal nullable, features activas y `availableListingTypes` (multi-operación)
* Filtro por rango/moneda de precio: excluye listings sin precio primario
* Orden público actual: `Property.updatedAt desc` (no hay sort por precio; si se agrega, nulls last)

Pendiente en Property API (Property Complete MVP): features admin, storage upload, resolución tenant por dominio. Ver `docs/04-modules/property-complete-mvp.md`.

### Property Domain v1 (schema + migración)

* Property
* PropertyListing
* PropertyPrice
* PropertyImage
* PropertyFeature
* PropertyFeatureAssignment
* PropertyAgentAccess

Documentación: `docs/03-database/property-domain.md`

Migración: `202606150001_property_foundation`, `202606150002_property_location_v1_1`

### Rental Management V1 — Migración fundacional A ✅

* Schema y migración `202609090001_rental_foundation_a`: `Contact`, `ContactPoint`, `RentalConcept`, `RentalContract` y `TenantSetting.timeZone`.
* Conceptos base tenant-scoped con backfill idempotente para tenants existentes y alta automática para tenants nuevos.
* API NestJS con arquitectura Controller → Service → Repository, guards de autenticación/tenant/permisos y validación explícita de referencias cross-tenant.
* RBAC mínimo: lectura, creación/edición/finalización de contratos y gestión contextual de contactos.
* Admin: `/alquileres`, alta/detalle/edición de contratos, contactos dentro del flujo y `/configuracion/conceptos-alquiler`.
* La Migración C (avisos/comunicaciones) permanece pendiente.
* A dejó la activación sin `RENT` hasta B; B ya incorporó esa invariante sin duplicar importe en `RentalContract`.

### Rental Management V1 — Migración B ✅

* Schema y migración `202609090002_rental_obligation_engine_b`: `RentalObligation`, `RentalObligationOccurrence` y `RentalFulfillment`.
* Motor monetario recurrente/único con fechas `@db.Date`, regla 29/30/31, snapshots e idempotencia por `periodKey`.
* Horizonte operativo: mes local actual y dos siguientes; ejecución al crear/editar y endpoint manual, sin scheduler.
* API tenant-scoped para obligaciones, agenda, importes variables, cumplimiento total y reversión auditable/transaccional.
* Activación contractual exige `RENT`; cierre desactiva obligaciones y cancela sólo vencimientos futuros pendientes, preservando historia.
* Admin: obligaciones y agenda en ficha contractual, más vista global `/alquileres/vencimientos`.
* RBAC: `rental.obligation.manage` y `rental.fulfillment.manage`; reversión limitada a manager/admin.
* Migración C (avisos/comunicaciones, planner/dispatcher y canales) permanece pendiente.

Documentación: `docs/04-modules/rental-management-v1.md`, `docs/03-database/rental-domain.md`.

### Rental Management V1 — Refinamiento correctivo B.1 ✅

* Schema y migración `202609100001_rental_uat_refinement_b1`: dirección contractual estructurada, `RentalContractParty`, `RentalContractNotificationRoute` y documento opcional de contacto.
* Contratos con múltiples inquilinos y propietarios; activación exige al menos un inquilino con contacto activo.
* Selección persistente de un punto activo y compatible por canal y persona, sin implementar envíos ni automatizaciones.
* Precarga editable desde propiedades activas o archivadas del tenant, sin modificar la propiedad ni resincronizar el snapshot contractual.
* API, aislamiento tenant y formularios admin actualizados. Migración C permanece pendiente.

Documentación: `docs/04-modules/rental-management-v1.md`, `docs/03-database/rental-domain.md`.

### Rental Management V1.1 — Fase 1 ✅

* Migración `202609190001_rental_contract_identity_renewal_v1_1`: número interno tenant-scoped, secuencia atómica, documento canónico, renter primary y autorrelación de renovación.
* Backfills determinísticos de `ALQ-000001` y primary por `createdAt ASC, id ASC`, preservando IDs contractuales.
* Edición transaccional diff/upsert que preserva IDs de partes y rutas compatibles.
* Activación con fecha final, duración mínima de un mes calendario, exactamente un renter primary y obligación `RENT` activa.
* Endpoint `POST /rental-contracts/:id/renew`, sucesor único concurrent-safe y copia selectiva sin occurrences, fulfillments ni obligaciones puntuales.
* RBAC `rental.contract.renew` para super admin, tenant admin y manager.
* Migración C permanece pendiente.

Documentación: `docs/04-modules/rental-management-v1.md`, `docs/03-database/rental-domain.md`, `docs/03-database/current-schema.md`.

### Rental Management V1.1 — Fase 2 ✅

* Migración `202609190002_rental_rent_revision_obligation_rules_v1_1`: historial append-only `RentalRentValueRevision`, política de vencimiento fija/manual, recurrencia 1–12 y flags previos a avisos.
* Backfill conservador: revisión inicial sólo para `RENT` con importe existente; los `DRAFT` sin importe permanecen incompletos sin inventar valores ni convertir su modalidad.
* `adjustmentIntervalMonths` nullable preserva contratos legacy; nuevas activaciones exigen valor 1–12, `RENT` mensual/fijo e importe con revisión inicial válida.
* Las revisiones recalculan únicamente occurrences futuras aplicables que continúan `PENDING`; preservan cumplidas, canceladas y períodos anteriores.
* Vencimientos manuales usan `dueDate = null` y se muestran como “Fecha pendiente”, sin fechas ficticias.
* API y Admin exponen configuración pendiente, próxima actualización, revisiones y edición manual de vencimiento dentro del flujo existente.
* Se reutiliza `rental.obligation.manage`; no se agregaron permisos ni se inició el refactor visual integral.
* Historial contractual, notificaciones globales y Migración C permanecen pendientes.

Documentación: `docs/04-modules/rental-management-v1.md`, `docs/03-database/rental-domain.md`, `docs/03-database/current-schema.md`.

### Rental Management V1.1 — Fase 3 ✅

* Migración `202609190003_rental_history_operational_read_models_v1_1`: `RentalContractEvent` append-only, tenant-scoped e indexado por contrato/fecha y tipo/fecha.
* Los cambios de partes, activación, finalización, cancelación, revisiones de alquiler y renovación registran eventos en la misma transacción; no se fabricó historia previa.
* `GET /rental-contracts/:id/history` unifica eventos contractuales con fulfillment/reversal existentes, con filtros y paginación descendente.
* Listados de contratos y vencimientos operan server-side con búsqueda, filtros, sorting allowlisted y paginación; `OVERDUE` sigue derivado y `dueDate = null` nunca vence.
* Property y Contact disponen de búsquedas Rental tenant-scoped, compactas y paginadas; Property incluye activos e inactivos.
* Read models de General y Dashboard priorizan estado operativo, atención y actividad disponible, sin inventar comunicaciones.
* Se reutiliza `rental.read`; no se agregaron permisos ni cambios visuales Admin.
* Notificaciones internas, refactor visual y Migración C permanecen pendientes.

Documentación: `docs/04-modules/rental-management-v1.md`, `docs/03-database/rental-domain.md`, `docs/03-database/current-schema.md`.

### Rental Management V1.1 — Fase 5A ✅

* `/alquileres` es el Resumen operacional: contratos activos, obligaciones pendientes del período, atención, próximos a vencer, cumplimiento acumulado y actividad contractual real.
* No se muestran avisos/comunicaciones ni gráficos históricos sin datos: Migración C continúa no iniciada y el read model actual no expone una serie mensual.
* `/alquileres/contratos` consume búsqueda, filtros GEO/estado/por vencer, sorting allowlisted y paginación server-side.
* El listado usa la proyección compacta de contratos y un próximo vencimiento resuelto en la misma consulta proyectada, sin requests por fila.
* Navegación Rental distingue Resumen, Contratos y Vencimientos; Fase 5B, detalle, historial visual y refactor de Vencimientos siguen pendientes.
* UI basada en primitives compartidas de Fase 4 (`AdminTable`, `FilterBar`, `Pagination`, `DropdownMenu`, `Tabs`, `Badge`) con estados loading/error/empty/sin resultados.

Documentación: `docs/04-modules/rental-management-v1.md`, `PROJECT_STATE.md`.

### Rental Management V1.1 — Fase 5B ✅

* Alta y edición reutilizan el mismo wizard en `/alquileres/crear` y `/alquileres/:id/editar`; el Stepper deja visibles los cinco pasos y sólo habilita Información básica y Partes.
* Información básica usa búsqueda Property server-side, incluye activas e inactivas, permite contrato sin Property y precarga una dirección contractual que permanece editable e independiente.
* La vigencia usa `DatePicker`, deshabilita la fecha final hasta definir inicio y valida un mínimo de un mes calendario al continuar; el borrador conserva las reglas incompletas admitidas por el dominio.
* Partes admite múltiples inquilinos y propietarios, garantiza una UX de referente principal y persiste mediante el diff/upsert existente sin borrar y recrear asociaciones.
* El `SidePanel` busca Contact server-side por nombre/documento/email/teléfono, permite alta y administración de ContactPoints, principales y capacidades WhatsApp/SMS, sin configurar rutas de aviso del contrato.
* El flujo protege cambios sin guardar, contempla estados de búsqueda/envío/error/empty/disabled y reutiliza primitives compartidas (`Stepper`, `SearchCombobox`, `DatePicker`, `SidePanel`, `Tabs`, `DropdownMenu`, `Toast`, `ConfirmModal`).
* Fase 5C completa Alquiler, Obligaciones y Avisos sin cambios de schema ni inicio de Migración C.

Documentación: `docs/04-modules/rental-management-v1.md`, `PROJECT_STATE.md`.

### Rental Management V1.1 — Fase 5C ✅

* El wizard compartido completa Alquiler, Obligaciones y Avisos para alta y edición, manteniendo IDs estables y guardado de borradores incompletos admitidos por el dominio.
* Alquiler utiliza una experiencia específica para `RENT`: importe localizado, moneda, día mensual, intervalo 1–12, estado legacy pendiente y próxima actualización; los cambios de valor con historial usan revisiones con fecha efectiva.
* Obligaciones adicionales se crean/editan en `SidePanel`, distinguen recurrentes/puntuales, importe fijo/variable, vigencia y vencimiento fijo/manual; `RENT` permanece como obligación principal no desactivable desde el wizard.
* Avisos persiste únicamente rutas por inquilino/canal/ContactPoint y flags `includeInNotice`/`showAmount`; la vista previa es derivada y no se guarda ni representa un envío.
* La activación reutiliza las invariantes backend existentes y orienta al paso asociado cuando la validación falla.
* No se implementaron proveedores, templates, scheduler, planner, dispatch, delivery ni reglas temporales; Migración C continúa no iniciada.
* No hubo cambios de schema ni migraciones.

Documentación: `docs/04-modules/rental-management-v1.md`, `PROJECT_STATE.md`.


### Rental Management V1.1 — Fase 5D ✅

* El detalle `/alquileres/:id` consume el read model General y presenta cabecera operativa, alquiler vigente, información contractual, partes, obligaciones, configuración previa de avisos, observaciones, renovaciones y próximos vencimientos reales.
* La pestaña Historial consume `GET /rental-contracts/:id/history` con tabla, filtros server-side por categoría/tipo/rango y paginación descendente; los eventos sin actor conservan “Sin actor registrado”.
* `/alquileres/vencimientos` usa período mensual, categorías con conteos reales, búsqueda/filtros/sorting/paginación server-side y representa explícitamente fecha o importe pendientes.
* El registro, edición de fecha/importe y consulta/reversión de cumplimiento se realizan en `SidePanel`; las acciones contractuales secundarias usan confirmación y RBAC existente.
* No se fabrican comunicaciones ni actividad, no hubo cambios de schema/API y Migración C continúa no iniciada.
* Renovación visual completa permanece para Fase 5E; Fase 5D únicamente enlaza el borrador generado al wizard existente.

Documentación: `docs/04-modules/rental-management-v1.md`, `PROJECT_STATE.md`.

### Rental Management V1.1 — Fase 5E ✅

* `/alquileres/:id/renovar` presenta la comparación Contrato actual → Nuevo contrato con datos reales del read model General y una composición responsive.
* `Más acciones` respeta `rental.contract.renew`, estados `ACTIVE`/`ENDED` y la existencia de un sucesor; un `DRAFT` existente se continúa sin crear otro.
* `Continuar con renovación` usa `POST /rental-contracts/:id/renew` y navega al wizard compartido sobre el nuevo contrato `DRAFT`; el frontend no replica reglas de copia ni modifica el contrato anterior.
* Los conflictos concurrentes se traducen, refrescan la relación real y ofrecen acceso al sucesor cuando queda disponible.
* Detalle General expone `Renovado como ALQ-xxxxxx` y `Renovación de ALQ-xxxxxx` como relaciones navegables.
* No hubo cambios de schema, migraciones ni dominio; Migración C continúa no iniciada.

Documentación: `docs/04-modules/rental-management-v1.md`, `PROJECT_STATE.md`.

### Rental Communications V1 — C0 ✅

* Arquitectura canónica provider-agnostic: policy tenant-wide → planner → dispatch agrupado → deliveries independientes por canal → attempts → adapters.
* Email/MailerSend y WhatsApp/Meta Cloud API son los canales/providers iniciales planificados; SMS y overrides por contrato quedan diferidos.
* Elegibilidad, bloqueos previos al provider, agrupación, idempotencia DB, leases, revalidación, snapshots y retries quedaron definidos.
* Planner y delivery processing permanecen separados; el repositorio no tiene scheduler/queue/worker versionado y el mecanismo de ejecución desplegado continúa abierto.
* Seguridad multi-tenant, RBAC, secretos, webhooks, observabilidad, Admin y fases C1–C4 quedaron especificados.
* C0 fue exclusivamente documental; su foundation se implementó posteriormente en C1.

Documentación: `docs/04-modules/rental-communications-v1.md`, `docs/04-modules/rental-management-v1.md`, `docs/03-database/rental-domain.md`.

### Rental Communications V1 — C1 ✅

* Migración `202609210001_rental_communications_c1`: policy tenant-wide, planning issues, dispatch N:M occurrences, deliveries, attempts y webhook receipts.
* Backfill determinístico de una policy por tenant con defaults ON/3/ON/ON/3/10:00; no se creó historia de comunicaciones ficticia.
* Idempotencia, rangos, canales operativos, ciclos de estado y relaciones tenant-scoped protegidos por constraints/índices de PostgreSQL además del dominio.
* `rental.reminder.manage` se asigna a Super Admin, Tenant Admin y Manager; API tenant-safe para GET/PUT policy y lectura paginada de issues/dispatches/deliveries/attempts.
* Credenciales MailerSend/Meta son platform-wide y quedan exclusivamente en runtime/secret store. No se persisten secretos ni payloads crudos.
* C1 no incorporó planner, scheduler, workers, providers, templates reales, webhooks HTTP, retry manual, Admin visual ni capacidad de envío; el planner/orquestación no enviable se agregó posteriormente en C2.

Documentación: `docs/04-modules/rental-communications-v1.md`, `docs/04-modules/rental-management-v1.md`, `docs/03-database/rental-domain.md`, `docs/03-database/current-schema.md`.

### Rental Communications V1 — C2 ✅

* `ReminderPlannerService.run(now, { dryRun })` implementa timezone, ventana
  solapada, PRE/DUE/POST, elegibilidad y agrupación determinística sin depender
  del reloj ni de infraestructura de scheduler.
* Dispatches y deliveries EMAIL/WhatsApp convergen mediante las constraints C1;
  SMS no opera. Los bloqueos de fecha, importe, ruta y ContactPoint generan
  planning issues deduplicadas/autorresolubles, no fallos de provider.
* Revalidación pre-attempt conserva exclusiones parciales e inmutabilidad
  posterior; claim/release usa leases compare-and-set y el schedule técnico
  queda preparado para C3.
* El runner development usa el guard de `rental-management-dev`, dry-run por
  defecto y `--apply` explícito. No existe scheduler productivo.
* Sin schema/migración nueva, providers, templates finales, attempts reales,
  webhooks HTTP, Admin, Notification ni capacidad de envío.

Documentación: `docs/04-modules/rental-communications-v1.md`, `docs/04-modules/rental-management-v1.md`, `docs/03-database/rental-domain.md`, `docs/03-database/current-schema.md`.

### Rental Communications V1 — C3A ✅

* Adapter Email/MailerSend concreto sobre el puerto provider-agnostic, mediante
  HTTP oficial y sin dependencia SDK adicional; Rental/Planner no importan al
  proveedor.
* Procesamiento `claim → revalidate → render → snapshot/attempt → provider`,
  snapshots inmutables desde el primer attempt, respuestas normalizadas y
  retries C2. La aceptación MailerSend deja el delivery `SENT`, nunca
  `DELIVERED`.
* Template transaccional versionado en código con HTML y text/plain,
  subject determinístico y montos condicionados por `showAmount`.
* Webhook MailerSend firmado sobre raw body, deduplicado y monotónico; persiste
  digest y evento normalizado, nunca payload crudo.
* Cierre operacional real en `rental-management-dev`: MailerSend aceptó el
  outbound con HTTP `202`, el email fue recibido y los eventos
  `activity.sent`/`activity.delivered` verificaron HMAC y quedaron `APPLIED`.
  El delivery finalizó `DELIVERED` con dos receipts, sin duplicados ni errores.
* En Email, `SENT` representa aceptación del provider y `DELIVERED` confirmación
  de entrega. `READ` deriva de tracking best-effort de apertura, no acredita de
  forma inequívoca lectura humana. Gmail no emitió eventos de apertura durante
  la prueba y esto no se considera un fallo de integración.
* Configuración platform-wide y fail-closed mediante
  `MAILERSEND_API_TOKEN`, `MAILERSEND_FROM_EMAIL`,
  `MAILERSEND_FROM_NAME` y `MAILERSEND_WEBHOOK_SIGNING_SECRET`.
* Runner development de un único delivery: preview enmascarada por defecto y
  envío sólo con `--apply --send` más
  `MAILERSEND_DEVELOPMENT_ALLOWED_RECIPIENT` exacto. No existe scheduler
  productivo ni procesamiento masivo automático.
* Sin cambios de schema/migración. C4 permanece pendiente.

Documentación: `docs/04-modules/rental-communications-v1.md`, `docs/03-database/rental-domain.md`, `docs/03-database/current-schema.md`.

### Rental Communications V1 — C3B ✅

* Adapter HTTP Meta WhatsApp Cloud API detrás del puerto provider-agnostic,
  template configurable por nombre/idioma/parámetros y aceptación normalizada a
  `SENT` con `providerMessageId`.
* Pipeline compartido `claim → revalidate → render → snapshot → Attempt → Meta`,
  retries C2, clasificación sanitizada y runner development con allowlist,
  dry-run por defecto y doble gate `--apply --send`.
* Webhook dedicado GET/POST: challenge con verify token, HMAC SHA-256 sobre raw
  body, scope WABA/Phone Number ID, deduplicación y estados monotónicos
  `SENT/DELIVERED/READ/FAILED`.
* Migración `202609210002_rental_communications_c3b` aplicada únicamente en
  `rental-management-dev`: `CommunicationInboundMessage` tenant-scoped,
  deduplicada y correlacionable opcionalmente con ContactPoint, Contact,
  RentalContract y Delivery.
* Inbound conserva texto y metadata mínima sin payload crudo ni descarga de
  media; no responde, no interpreta, no crea fulfillments ni modifica contratos.
* Post-cierre: operación de dominio `reset` (runner dev `db:dev:reminder-reset`,
  `--apply`) que reabre a `PENDING` un delivery en dead-end (`FAILED` o
  `PROCESSING` con lease vencido sin attempt activo) con CAS tenant-scoped,
  reabre el Dispatch terminal a `READY`, conserva Attempts/histórico y crea un
  attempt nuevo en el siguiente envío.
* UI/Admin y scheduler productivo quedan fuera de C3B (C4 no fue iniciado). La
  activación externa del webhook y la prueba real WhatsApp **sí se validaron en
  UAT** dentro del cierre de C3B (ver evidencia y requisito `subscribed_apps`
  en la documentación del módulo).
* Transform del destinatario en la frontera Meta/WhatsApp: E.164 sigue siendo
  la representación canónica del dominio (allowlist/snapshots intactos); el
  adapter deriva la forma Meta para AR vía `libphonenumber-js`
  (`+54 9 11 3171-6941` → `54111531716941`) con fail-closed para AR inválido y
  sin reglas nuevas para otros países; inbound normaliza `from`/`wa_id` a E.164
  canónico (la forma `54111531716941` correlaciona con `+5491131716941`).
  `META_131030` se mantiene como error genérico `VALIDATION`/`PROVIDER_UNAVAILABLE`
  sin semántica no confirmada.
* Evidencia UAT real del cierre (development): outbound AR validado en vivo
  (Attempt #3 `ACCEPTED` con wamid y recepción física del destinatario
  autorizado, token System User sin caducidad); webhook App configurado con
  `messages`; requisito operativo descubierto y cumplido: la App debe figurar en
  `/{WABA_ID}/subscribed_apps` para recibir eventos; inbound real validado
  end-to-end con HMAC real, transformación Meta → E.164 y correlación a
  ContactPoint/Contact/Contract (ALQ-000001); Delivery/Dispatch `null` ante
  ambigüedad (dos deliveries al mismo destino, por diseño); inbound no genera
  Fulfillment ni respuesta automática (0 nuevos). `DELIVERED`/`READ` reales del
  mensaje UAT no observados porque el outbound precedió a la corrección de
  `subscribed_apps` — no es fallo del sistema. `messages:v26.0` suscripto vs API
  outbound `v25.0` queda como observación técnica a alinear, no blocker.

Documentación: `docs/04-modules/rental-communications-v1.md`, `docs/03-database/rental-domain.md`, `docs/03-database/current-schema.md`.

### Rental Communications V1 — C4A.1 ✅

* Read models/API de comunicaciones (Admin) sobre el schema existente, **sin
  migraciones**: `GET /rental-reminder-communications/contracts/:contractId/history`,
  `GET /rental-reminder-communications/inbound` y
  `GET /rental-reminder-communications/summary` bajo `rental.read`;
  `POST /rental-reminder-communications/deliveries/:id/retry` bajo
  `rental.reminder.manage` (respuesta `200`; `404`/`409` con razón canónica).
* Historial por contrato: dispatches con occurrences (concepto/`dueDate`) y
  deliveries con attempts; filtros `eventType`/`dispatchStatus`/`channel`
  (el canal restringe tanto los dispatches como sus deliveries al canal);
  orden `scheduledFor desc, id desc` y attempts por `attemptNumber asc`.
* Inbound: filtros `contractId`/`contactId` y ventana `receivedAt [from, to)`;
  `sender.address` enmascarado, correlación de delivery y `externalReplyLink`
  como PII funcional (`https://wa.me/<dígitos>`, sin logs).
* Summary: conteos del día local del tenant (`TenantSetting.timeZone`, default
  `America/Argentina/Buenos_Aires`) con ventana `[inicio de día local, +24h)`.
* Enmascaramiento de teléfonos/emails (patrón del runner) y errores
  sanitizados; nunca payloads crudos, tokens, `providerMessageId`, metadata
  inbound ni snapshots internos.
* Retry reutiliza la operación de dominio `manualResetFailedDelivery`; sin
  envíos sincrónicos, sin scheduler y sin cambios de schema/índices/permisos.
* Gates verdes: tests focalizados (DTOs, repos, service, controller/RBAC,
  canal en history), typecheck API, lint/prettier y `git diff --check`.
* Sin UI Admin, sin C4B (implementado por separado), sin métricas/alertas ni
  señales `Notification`.

Documentación: `docs/04-modules/rental-communications-v1.md`.

### Rental Communications V1 — C4B ✅

* Estado de atención inbound (Admin) con migración
  `202609220001_rental_communications_c4b_inbound_attention` aplicada a
  `rental-management-dev`: `readAt`, `acknowledgedAt` y `acknowledgedById`
  (FK `User` `ON DELETE SET NULL`), índice `(tenantId, acknowledgedAt)` y sin
  backfill (el inbound histórico queda `readAt = null, acknowledgedAt = null`).
* Semántica `RECEIVED → READ → ACKNOWLEDGED` derivada de timestamps, no del
  provider ni del Delivery: leer es idempotente (primer `readAt` se conserva,
  compare-and-set `readAt IS NULL`), atender implica leer
  (`acknowledgedAt != null → readAt != null`) y no existe deshacer un
  acknowledge en V1.
* Acciones tenant-scoped bajo `rental.reminder.manage` sin permisos nuevos:
  `POST /rental-reminder-communications/inbound/:id/read` y
  `POST /rental-reminder-communications/inbound/:id/acknowledge` (`200 OK`;
  `404` tenant-negative con `{ok:false, reason:'NOT_FOUND'}`; acknowledge
  repetido devuelve el estado existente con `alreadyAcknowledged: true` y nunca
  sobrescribe el actor/timestamp original — actor `user.id`, `null` para
  `SUPER_ADMIN`).
* `GET /inbound` expone `readAt`/`acknowledgedAt`/`acknowledgedBy {id, name}` y
  filtros `unread`/`unacknowledged` (booleans lenient); summary agrega
  `inboundUnacknowledged` (`acknowledgedAt IS NULL`; sin `inboundUnread`).
* Sin UI, sin C4C, sin push/responder WhatsApp, sin Fulfillment, sin audit log
  paralelo ni metadata provider; no muta contract/delivery/dispatch/fulfillment.
* Nota dev: el historial `_prisma_migrations` de `rental-management-dev` fue
  reparado (re-registro con checksums reales sha256 de cada archivo) tras
  quedar inconsistente por un drift pre-existente de la herramienta; el schema
  de la base permaneció intacto y `migrate status` vuelve a reportar
  "up to date" (30/30).
* Gates verdes: preflight dev, migración aplicada + `migrate status`/checksums
  OK, tests C4B focalizados (192 en el módulo, incluida regresión C4A.1),
  typecheck API, lint/prettier y `git diff --check`.

Documentación: `docs/04-modules/rental-communications-v1.md`, `docs/03-database/rental-domain.md`, `docs/03-database/current-schema.md`.

### Rental Communications V1 — C4C (tooling UAT visual) ✅

* Fixture canónico, reproducible e idempotente de Rental Communications
  para UAT de `/alquileres/comunicaciones`, ejecutable con
  `npm run db:dev:rental-fixtures -w api` (dry-run por defecto; `--apply` para
  escribir; `--now <ISO>` opcional). Registrado en `db-development.ts`, **sin**
  integración con `db:dev:seed`.
* Reutiliza `validateDevelopmentDatabaseTarget` (runner + service): exige
  `VALORAR_DATABASE_ENV=development`, rechaza el endpoint protegido
  `ep-mute-sun-ac6nva0v` y baseline/production.
* Sólo tenant demo (`demo`, resuelto por `DEMO_TENANT_SLUG`) y admin demo
  (`admin@demo.valorar.dev`, TENANT_ADMIN): falla claro si falta el seed.
* Dataset: policy upsert 3/ON/ON/3 (sendTime 600), `TenantSetting.timeZone`
  = `America/Argentina/Buenos_Aires`, sequence `max(existente,1)`, contracto
  `ALQ-000001` ACTIVE, parties renter+co-renter, rutas EMAIL/WHATSAPP (sólo
  renter), obligaciones RENT (due hoy) + EXPENSES (due hoy+3,
  `showAmount true`); PRE_DUE → 2 DELIVERED (dispatch COMPLETED); DUE → EMAIL
  SENT + WHATSAPP FAILED (dispatch PARTIALLY_COMPLETED, retry-eligible);
  1 planning issue OPEN `NO_ENABLED_ROUTE` co-renter; 3 inbound WhatsApp
  sintéticos (msg1 sin ack, msg2 leído+ack por el admin demo, msg3 correlacionado
  por `deliveryId` con el delivery WHATSAPP PRE_DUE — valida que el historial
  global solo cuenta respuestas ligadas por deliveryId).
* Idempotente: ids `fx-c4c-*` determinísticos, cleanup scoped
  `tenantId` + ids fixture, timestamps relativos a la ejecución en tz tenant
  (summary real 2/3/2/1/1/2 verificado tras `--apply`).
* Cero evidencia provider: `statusSource INTERNAL`, `providerMessageId` null
  en deliveries/attempts, `fx-wamid-*` sintético en inbound, sin
  WebhookReceipt ni llamadas externas. Plan puro con snapshots
  `PENDING_C3` espejo del planner.
* Nota de fidelidad: 1 solo issue OPEN curado; un planner real detectaría 2
  `NO_ENABLED_ROUTE` (uno por occurrence) — diferencia documentada.
* Gates verdes: tests focalizados del plan+service (22), typecheck API,
  lint/prettier y `git diff --check`.

Documentación: `docs/04-modules/rental-communications-v1.md` (sección C4C).

### Rental Communications V1 — C4C.1 ✅ (Centro de comunicaciones Admin)

* `/alquileres/comunicaciones` convertido en centro operativo con 3 tabs:
  **Historial de avisos** (default), **Respuestas recibidas**, **Requieren atención**.
* **Historial global**: read-model puro `GET /rental-reminder-communications/history`
  bajo `rental.read`; per-contrato `contracts/:contractId/history` intacto.
  Fila = 1 `RentalReminderDispatch` con canales agrupados; sin payloads
  provider/metadata/secrets/enums crudos; destinos máx 2 líneas + "+N más"
  (completos en SidePanel); conceptos "Alquiler" / "Alquiler + varios";
  estados multicanal vía único mapper `buildDispatchStatusSummary`;
  respuestas (— o 💬 count, correlacionadas **sólo** por
  `CommunicationInboundMessage.deliveryId`); retry elegible (FAILED +
  attemptCount<4 + permiso `rental.reminder.manage`).
* **SidePanel**: snapshots congelados (contentSnapshot/policySnapshot/
  recipientSnapshot/template refs); read-only; nunca reconstruir desde datos
  actuales.
* **FilterBar**: búsqueda "Buscar por contrato o destinatario..." (internalNumber
  - nombre vía pre-query Contact); Desde/Hasta DatePicker (Hasta inclusivo→
    exclusivo); selects Estado/Canal/Evento; persistir en URL.
* **Columnas ▾**: localStorage namespaced
  `valar:rental-communications:history:columns`; Fecha/hora, Estado, Acciones
  obligatorias; post-mount para SSR-safe; responsive `hidden sm/md/lg:table-cell`.
* **Sorting** server-side default `scheduledFor desc` + tie-break `id desc`;
  allowlist `scheduledFor|internalNumber|status|eventType`.
* **Paginación** server-side default 20 (20/50/100); filtro/sort/pageSize nuevo
  → página 1.
* **Acciones "⋯"**: Ver detalle, Ver contrato, Reintentar si elegible; row-click
  abre SidePanel con `stopPropagation` en links/buttons.
* **Tabs** orden fijo + URL estable; KPI quick filters
  (`buildHistoryQuickFilter`); fixture C4C incluido como tooling development-only.
* **Respuestas recibidas**: lista inbound de C4B (mark read / acknowledge por
  mensaje); **Requieren atención**: cola manage-only (retry de deliveries
  fallidas + planning issues).
* Estado: C4C.1 CLOSED; UAT funcional y visual aprobado. Gates: tests
  focalizados, typecheck API/Admin/shared-types/ui/icons, lint, Prettier y
  `git diff --check`.

### Rental Management V1 — C1–C4 ✅ CLOSED en development

* **UAT integral aprobado:** `0 BLOCKERS` y `0 SHOULD FIX BEFORE C5`. El cierre
  valida como conjunto coherente Contrato → Partes → Obligaciones → Avisos →
  Policy → Planner → Dispatch/Delivery → Historial → Inbound → Atención/Retry.
* Contrato `ALQ-000001` `ACTIVE` y vigente, con Geo canónico Argentina →
  Capital Federal → Palermo; partes, ContactPoints y rutas EMAIL/WHATSAPP
  persistidos y coherentes con la vista General.
* Obligaciones activas de Alquiler y Expensas, occurrences con vencimiento,
  importe, moneda y estado coherentes con el contrato y con Vencimientos.
* Policy tenant-wide verificada: PRE_DUE `ON/3`, DUE `ON`, POST_DUE `ON/3`,
  horario `10:00` y timezone efectiva
  `America/Argentina/Buenos_Aires`.
* Planner real ejecutado mediante runner development protegido en `dryRun=true`:
  sin escrituras ni llamadas a providers; elegibilidad, ventana, timezone,
  offset PRE_DUE y issues de planificación observados de forma segura.
* Fixture materializado auditado: 2 dispatches, 4 deliveries, 4 attempts, 1
  planning issue, 3 inbound, 0 WebhookReceipts y 0 Fulfillments. El historial
  global y el historial contractual exponen los mismos dispatches e IDs.
* Inbound correlacionado con Contact, ContactPoint y Contract; `mark read` y
  `acknowledge` validados por estado/actor, y el contador de no atendidos deriva
  de `acknowledgedAt IS NULL`. La delivery FAILED conserva retry eligibility
  (`attemptCount=1`, máximo 4) sin ejecutar el retry durante esta pasada.
* RBAC confirmado: lecturas bajo `rental.read`; policy PUT, retry, mark read y
  acknowledge bajo `rental.reminder.manage`, sin permisos nuevos. Scoping por
  `tenantId` confirmado en contratos, occurrences, comunicaciones, inbound,
  policy y mutaciones mediante tests y repositorios existentes.
* **Evidencia provider real previa, separada del fixture C4C:** MailerSend
  outbound real validado; Meta WhatsApp outbound real para AR validado; Meta
  inbound webhook real validado; normalización E.164 ↔ representación Meta
  validada. Estas evidencias pertenecen a C3A/C3B y no al dataset sintético.
* **Fixture C4C:** development-only, determinístico e idempotente, utilizado
  para UAT Admin/integración; sin provider IDs reales, con
  `statusSource=INTERNAL`, sin WebhookReceipts y sin llamadas externas. No se
  presenta como evidencia de providers.
* Pendiente no bloqueante: agregar un script npm explícito
  `db:dev:reminder-planner` que delegue al runner protegido existente. Es una
  mejora de tooling/ergonomía de development y no bloquea C5.
* Los pendientes futuros ya documentados, incluido Stepper/completitud del
  wizard, permanecen fuera del cierre y no se elevan a blocker.

Documentación: `docs/04-modules/rental-communications-v1.md`.

### Lead Domain v1 (documentado)

* Lead (inquiry-centric — consulta capturada)
* LeadStatus
* LeadSource
* LeadAssignment
* LeadActivity
* LeadTag
* LeadTagAssignment

Documentación: `docs/03-database/lead-domain.md`

Modelo: cada lead es una consulta individual; no representa un contacto único.

### Admin UI (`apps/admin`) — Property Domain v1

Documentación: `docs/07-admin/admin-modules.md`, `docs/07-admin/admin-nav.md`

* Shell: `(auth)` / `(dashboard)`, `MainLayout`, sidebar colapsable, `nav-config.ts`, `PageShell`, `PropertyPageShell`, `PropertySubNav`, `ToastProvider`
* Auth v1: login `/login`, middleware, sesión JWT, logout, `TenantSwitcher`
* Toda operación vía NestJS API con cookie reenviada — sin acceso directo a Prisma

**Property CRUD** ✅

* Rutas: `/propiedades`, `/propiedades/crear`, `/propiedades/[id]`
* Server Actions + revalidación; archivar vía `isActive = false`

**PropertyListing CRUD** ✅

* Rutas: `/propiedades/[id]/publicaciones`, `/crear`, `/[listingId]`
* Transiciones de estado; cierre lógico (`CLOSED`)

**PropertyPrice CRUD** ✅

* Ruta: `/propiedades/[id]/publicaciones/[listingId]/precios`
* Tabla + SidePanel; badge «Principal» + acción «Marcar principal»

**PropertyImage CRUD** ✅

* Ruta: `/propiedades/[id]/imagenes`
* Grid + SidePanel; badge «Portada» + acción «Usar como portada»
* Metadata manual (`storageKey`, `url`, `altText`, `sortOrder`) — sin upload físico

**Publicabilidad web** ✅

* Panel checklist en `/propiedades/[id]` (regla espejo de Public API)
* Badges derivados: Publicada / Borrador comercial / Archivada
* Columna Web en publicaciones + enlaces «Ver en web» por operación

Pendiente admin: RBAC API (v1.1), configuración (usuarios/inmobiliaria/tenants), upload storage.

---

## Módulos Pendientes

### Migración Houzez → Valorar — **PUBLISH_MIGRATION_COMPLETED**

* Documentación: `docs/04-modules/houzez-migration.md`
* Rama: `feature/houzez-migration`
* Estado operativo: **`PUBLISH_MIGRATION_COMPLETED`** (ola `publish` del dump actual: **19/19** en production tenant `demo`)
* CLI: `npm run migration:houzez -- audit|dry-run|import` · prep local: `migration:houzez:prepare-images`
* **No ejecutar `import` sin pedido explícito nuevo.** El CLI advierte el cierre operativo; no hard-bloquea futuros borradores/pending.
* Piloto WP `5312` importado (idempotencia vía `MigrationSourceRef`)
* WP `10613` importada como `SALE`/`RESERVED` **sin** `PropertyPrice` → UI **“Consultar precio”**; filtros por precio la excluyen
* Pipeline imágenes: **`houzez-webp-v2`** — EXIF rotate → trim `edge-fill-v1` → fit 1600×1200 → WebP q82/e4
* Presentación: cards/covers/miniaturas 16:9 + `object-cover`; lightbox `object-contain` + fondo oscuro
* Gate localidad: Locality CABA resolved + allowlist (`Parque Avellaneda` CABA, `Ramos Mejía` Buenos Aires)
* `MIGRATION_MAX_PROPERTY_IMAGES=60` **solo** scope `migration-houzez`; producto/admin upload sigue en **30**
* Fuera de alcance ahora: `draft` / `pending` / `expired` del dump — **no** iniciar sin auditoría read-only nueva
* Checkpoint Neon documentado histórico: `checkpoint-pre-houzez-cleanup` (pre-cleanup). **Pendiente manual:** crear/confirmar snapshot Neon **posterior** a las 19 importadas
* Upgrade imágenes piloto: `migration:houzez:upgrade-pilot-images`

### Auth Foundation v1.1 (RBAC API)

* Aplicar `RolesGuard` + `@Roles()` en endpoints admin según matriz RBAC
* `PropertyAccessGuard` (dominio Property) — futuro

### Foundation (campos futuros)

* `TenantSetting.facebookUrl`, `TenantSetting.instagramUrl`, `TenantSetting.linkedinUrl` (redes ya en schema; UI parcial)

### Public Web (`apps/web`)

* Documentación: `docs/06-web/public-web-architecture.md`, `public-web-ui.md`, `component-inventory.md`, `frontend-roadmap.md`
* Fase 1 ✅: App Router `(site)`, Header (7 ítems + menú hamburguesa), Footer, TailwindCSS v4, Geist, metadata/OG/robots, branding vía env, placeholders de rutas
* Fase 2 ✅: Home (hero, buscador UI, destacadas/recientes vía Public Property API, categorías), `PublicPropertyCard`, branding real (`public/brand/`), `@repo/shared-types`
* Fase 3 ✅: Listado `/propiedades` (filtros sidebar/drawer, URL sync, paginación, empty/loading states, SEO dinámico)
* Fase 4 ✅: Detalle `/propiedades/[slug]` (galería, precio, features, descripción, mapa placeholder, relacionadas, `ListingTypeSwitcher`, metadata dinámica)
* Fase 6 ✅: SEO & production hardening (sitemap dinámico, robots, JSON-LD Organization/RealEstateListing/BreadcrumbList, metadata OG/canonical por página, manifest, security headers, error boundary global)
* Pendiente Fase 5+: Emprendimientos completos, performance (Fase 7)

Roadmap frontend: `docs/06-web/frontend-roadmap.md`

### Property Complete MVP (foco actual)

Documentación: `docs/04-modules/property-complete-mvp.md`

| Fase | Alcance | Prioridad | Estado |
| ---- | ------- | --------- | ------ |
| A | Features end-to-end (seed, CRUD, assignment, admin tab, web) | P0 | ⏳ |
| B | Ficha técnica completa (admin + public DTO + web) | P0 | ⏳ |
| C | Storage + galería (upload, portada, reorder, delete) | P0 | ⏳ |
| D | Publicación (checklist, validaciones soft, slug server-side) | P1 | ⏳ |
| E | Buscador avanzado (features, condition, más filtros) | P2 | ⏳ |

Foundation ya implementado: Property, PropertyListing, PropertyPrice, PropertyImage API; Public API; admin CRUD + publicabilidad; web Fases 1–6.

### Property Domain v1 (Foundation — completado)

* Property API Foundation — ✅
* PropertyListing API Foundation — ✅
* PropertyPrice API Foundation — ✅
* PropertyImage API Foundation (metadata) — ✅
* Public Property API — ✅
* UI admin Property Domain v1 — ✅ (shell + CRUD + publicabilidad + multi-operación + auth v1)

Pendiente post-MVP: RBAC API, configuración admin, dashboard, `PropertyAgentAccess`.

Roadmap técnico API: `docs/09-roadmap/property-api-roadmap.md`

### Development Domain D1 (Emprendimientos) ✅

* Entidad independiente de Property: `Development`, `DevelopmentImage`, `DevelopmentFeatureAssignment`, `DevelopmentTypology`
* API admin: `/developments`, `/development-images`, `/developments/:id/features`, `/development-typologies`
* API pública: `/public/developments`
* Admin UI: `/emprendimientos` (listado, ficha ejecutiva, tabs Datos/Comercialización/Características/Imágenes/Tipologías)
* Web: `/emprendimientos`, `/emprendimientos/[slug]`
* Orden editorial: `Development.sortOrder` (migración `202608210001_development_sort_order`)
* Migración de datos: `docs/04-modules/developments-data-migration.md` — lote `local-developments-v1` importado (16 emprendimientos / 87 imágenes) con `--target=production` explícito (tenant `demo`, bucket `valorarinmuebles-images-prod`, Neon auditado)
* Migración schema: `202607020004_development_foundation`
* Documentación: `docs/03-database/development-domain.md`, `docs/04-modules/developments.md`

### Lead Domain v1 (lógica de negocio)

* API / Services / Controllers
* UI admin y formularios web
* Consolidación de contactos (`Client`, `LeadInterest`) — futuro

### Infraestructura de desarrollo local ✅

* Puertos: web **3000**, admin **3001**, api **3002**
* `npm run dev` (Turbo) levanta web + admin + api
* Frontends: default `API_URL=http://localhost:3002`
* API: `DATABASE_URL` obligatorio; `import "dotenv/config"` en bootstrap; Swagger en `/api/docs`
* Plantillas: `apps/*/.env.example`

Documentación: `docs/02-architecture/monorepo.md`, READMEs de cada app.

---

## Convenciones

* Base de datos en inglés.
* Código en inglés.
* Interfaz de usuario en español.
* Arquitectura multi-tenant desde el inicio.
* Todo cambio estructural debe documentarse.
