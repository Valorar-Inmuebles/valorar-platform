# Retirada pública durable — E3B.4

## Autoridad y alcance

PostgreSQL es la autoridad. E3_NOT_READY permanece fija; no se habilita purga.
El worker sólo procesa operaciones post-commit con raíz ausente y reservas RETIRED.
No se crean tareas al archivar/restaurar. D6 aprobado: 410 genérico para slug/alias
retirado del tenant activo; 404 para inexistente, tenant ajeno/inactivo o ficha no
publicable. No hay redirect a otra propiedad. Caída de autoridad: 503, nunca evidencia
de ausencia. Se conservan las reglas comerciales de ACTIVE/RESERVED/CLOSED/PAUSED.

## Persistencia y destinos

`PropertyPublication` mantiene una revisión monotónica por tenant.
`PropertyWebSite` registra destinos de confianza: tenant, siteId, origins exactos
(incluidos aliases), deploymentId y credentialRef (nombre de variable, no secreto).
Registro administrativo fuera de API; sin filas productivas ni inferencias desde
TenantSetting.domain. Registros inmutables: cambiar despliegue/origins exige un
procedimiento de onboarding posterior. Altas de sitios después de un tombstone
requieren conciliación, no se admiten automáticamente.

`PropertyDeletionWebTask`: FK compuesta tenant/Operation y tenant/site, propertyId,
revisión, slugs exactos ordenados, payload/digest v1, estado PENDING/LEASED/RETRY/
VERIFIED, intentos, próximo intento, lease/token, ACK, evidencia y error acotado.
Unique operation/site e ID determinístico. Operation conserva revisión y sites
congelados. Todo se registra dentro de la futura transacción DELETE, después del
retiro E3B.3; cero sitios o aliases excesivos/inválidos bloquean. Migración aditiva
008, sin backfill de tareas ni destinos. No hay referencias personales en payload.

## Next.js y caché

Next 16.2.0: proxy request-time en home, propiedades, explorar y sitemap. Consulta
autoridad sin caché, devuelve 410/404 antes del streaming y 503 ante fallo.
Rutas de inventario force-dynamic y fetch Property no-store eliminan refill stale
y stale-on-error; no se cambia caché de assets ni páginas corporativas. El coste
es más consultas al origen. Headers técnicos declaran protocolo, revisión y
deployment, más Cache-Control/CDN-Cache-Control/Vercel-CDN-Cache-Control no-store.
RSC y prefetch atraviesan la misma barrera; respuesta HTML 410 provoca navegación
documental de Next, manteniendo URL. Tabs ya abiertos/offline quedan fuera de control.

POST interno Web autentica por header, valida tamaño/sitio/tenant/deployment y
consulta la tarea durable en API antes de invalidar. Misma task con otro digest
se rechaza; repetir una task válida repite invalidación idempotente. Invalida tag
tenant con expire:0 (no SWR), home, listados/filtros/búsquedas, todas las fichas
(relacionados/metadata/JSON-LD), explorar y sitemap. No invalida el layout global.
El ACK no implica verificación. No se cachean ACKs en memoria ni se guarda secreto
en query/payload. Config: TENANT*ID, PROPERTY_WEB_SITE_ID,
PROPERTY_WEB_DEPLOYMENT_ID y PROPERTY_RETIREMENT_SECRET en Web; credentialRef
resuelve el secreto correspondiente en API. HTTPS salvo loopback de pruebas locales.
Con Turbo, usar referencias `PROPERTY_WEB_SECRET*\*`para pass-through del secreto
API; la credencial Web usa`PROPERTY_RETIREMENT_SECRET`. No se incluye ningún valor
de credencial en Git. Worker desactivado por defecto y registro sin sitios reales.

## Worker y evidencia

Claim SQL con SKIP LOCKED, lease/token y CAS; recuperación tras expiración. Sin
transacción SQL durante red. Heartbeat antes de probes y finalización condicionada
al token vigente. Retry con backoff/jitter acotado a una hora; errores enum, nunca
mensajes/URLs/headers del proveedor. Caída Web conserva RETRY. Worker opt-in por
PROPERTY_WEB_WORKER_ENABLED=true, sin endpoint público de ejecución.

Cada origen exige ACK exacto, autoridad DB actual sin raíz y con aliases retirados,
GETs normales canónicos (sin cache-buster) de todos los aliases y listingTypes
con 410, más home, listados y filtros representativos y sitemap. Se comprueban
headers/revisión/deployment/no-store, marcadores de render exitoso y ausencia de
links/IDs retirados, también JSON/RSC embebido. Redirects inesperados, stale HIT,
5xx, cuerpo inválido, revisión anterior o falta de evidencia mantienen pendiente.
Filtros infinitos se cubren por no-store/dinamismo y tests de las consultas comunes;
explorar sólo redirige al listado y no contiene inventario propio.

webState=SUCCEEDED requiere todos los sites congelados VERIFIED. COMPLETED exige
además storage SUCCEEDED y evidencia Web; no hay transición a COMPLETED en worker.
En E3B.4, recursos DELETE_AFTER_DB_COMMIT impiden COMPLETED. E3B.5 extiende el guard
mediante 009: además de publicación exige recibos de ausencia del objeto y retirada
de cachés para cada recurso físico. Sólo existen emisores simulados en tests; no se
acredita purga real de CDN de imágenes/optimizer. No se contacta R2.
Una capa no verificable, un sitio sin protocolo o un deployment distinto bloquea.
No se promete eliminación de copias descargadas, buscadores o terceros.

E3B.5 incorpora claim/tick acotado por tenant/operación para coordinar recuperación
sin consumir tareas ajenas. Tareas nuevas usan fecha de elegibilidad inicial epoch
(trabajo inmediato), evitando carreras por desfase de milisegundos entre reloj de
aplicación y DB. Los retries conservan su backoff; no se salta su vencimiento.

## Alcance de la validación y operación futura

`npm run test:property-retirement:http -w web` construye y arranca Next en modo
production exclusivamente en loopback, con API sintética; prueba caché calentada,
ficha viva, 404/410, aliases, RSC/prefetch, filtros, relacionados, sitemap, auth,
replay y caída. No despliega ni consulta sitios existentes. La suite PostgreSQL
`test:property-web:postgres` conserva operaciones explícitamente sintéticas para
IDs que nunca tuvieron raíz; no ejecuta DELETE. Sus tenants quedan suspendidos.
La prueba aislada de COMPLETED revierte su transacción.

El registro de sitios es todavía un contrato técnico, sin onboarding operativo:
acreditar todos los dominios/CDN, deployment y consumidor del inventario requiere
un gate posterior. Cambiar deploymentId o agregar sitios tras tombstones exige
conciliación/migración aditiva; editar filas inmutables no es un procedimiento.
No se certificaron CDN externos, optimizer de imágenes, Web desplegada ni storage.
El protocolo detecta HIT/STALE visible y exige revisión/no-store; la validez fuera
de Next local depende de acreditar que todas las capas respeten esos headers.
La prueba de RSC/prefetch es HTTP real; no es UAT de clicks en navegador ni una
invalidación remota del Router Cache de pestañas abiertas. Ese estado local/offline
no acredita retirada nueva y queda fuera de la evidencia del servidor.
