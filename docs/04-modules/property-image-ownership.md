# Ownership de imágenes — E3B.2

Contrato aprobado: D3 de E3A y canal backend controlado elegido explícitamente
por el usuario. E3_NOT_READY continúa cerrado. No se ejecutan borrados físicos.

## Evidencia

`PropertyStorageCoverage` registra el inicio de observación de nuevas raíces;
no se backfillea legacy. Una raíz anterior, aun sin imágenes, puede tener uploads
huérfanos desconocidos y bloquea preparación.
El POST ordinario de Property comprueba esta cobertura en su transacción de alta;
si el trigger no la asentó, el alta se revierte. No certifica raíces anteriores.

`StorageUploadIntent` es el ledger tenant-scoped de intención/adquisición. Conserva
Property técnico, operación UUID, backend (digest de endpoint/bucket), namespace,
key, URL canónica, origen, digest del contenido, estado y recibo/generación/fecha.
Identidad física única global: excepción técnica necesaria para impedir doble
adjudicación, sin exponer lecturas cross-tenant. La identidad y recibos asentados
son inmutables; no se eliminan filas para hacer pasar elegibilidad.

Uploads controlados: persistir ISSUED → reclamar UPLOADING por CAS → un PUT
create-only sin retries automáticos ni credenciales de escritura al navegador →
SETTLED sólo con recibo del adaptador, creando metadata atómicamente. No mantener
transacción SQL durante red. Crash/timeout deja UPLOADING y bloquea purga, incluso
si el objeto existe; no hay reconciliador que infiera finalización con HEAD/TTL.
Los PUT nuevos incluyen metadata técnica de adquisición/tenant/Property/digest
para cotejar por HEAD; un marcador `acquisition-v1` no equivale a una versión
inmutable ni permite DELETE condicional por sí mismo. El lock de raíz en
claim/settlement impide confirmar uploads tras marcar la propiedad.
Repetir operación finalizada devuelve la misma imagen; payload distinto es conflicto.

PUT firmado existente: intención previa, sin asentamiento automático. Metadata
cliente, URL, key, ETag aislado o vencimiento no prueban ownership. Importaciones
Houzez/upgrades no se recertifican: sus imágenes quedan UNKNOWN sin recibo propio.
Genéricos/Development usan namespaces distintos y no pueden escribir keys del canal
controlado ni adjuntarlas como avatar/logo/imagen ajena.

`PropertyImageProvenance` conserva evidencia explícita de fuentes externas/demo
con fingerprint exacto de metadata, origen confiable y digest. No existe DTO ni
endpoint para emitir certificados. Seed emite STATIC_DEMO únicamente para assets
del manifiesto versionado al crear nuevas imágenes; no clasifica filas anteriores.

## Clasificación y writers

- OWNED_EXCLUSIVE: intención controlada SETTLED, identidad/recibo completos,
  propietario coherente, una sola referencia, sin productores pendientes. Única
  clase cuya acción futura es DELETE_AFTER_DB_COMMIT.
- SHARED_RETAINED: adquisición acreditada expresamente no exclusiva; RETAIN.
- EXTERNAL_REFERENCE: procedencia externa acreditada y fingerprint coincidente;
  RETAIN. Host distinto por sí solo no es evidencia.
- STATIC_DEMO: manifiesto/asset versionado acreditado; RETAIN.
- UNKNOWN: cualquier ausencia/contradicción; BLOCK.

Namespace `owned-v1/` reservado al canal controlado. Guards estructurales cubren
INSERT/UPDATE/DELETE de PropertyImage (API, imports, seed, bulk, administración),
referencias desde DevelopmentImage, avatar y logo. Impiden adoptar keys ajenas,
alterar identidad acreditada y añadir referencias a un objeto exclusivo. Reordenar
y cambiar alt/portada sigue permitido si la raíz no está marcada. El remove
individual desvincula metadata sin DeleteObject; ledger preserva el objeto huérfano
para futura conciliación. No se ejecuta ese remove durante las pruebas de este gate.

La migración aditiva 006 fija `PropertyImage.id = StorageUploadIntent.id` para
objetos exclusivos. La PK de imagen impide duplicados incluso con snapshots
REPEATABLE READ; no se depende sólo de contar referencias tras tomar un lock.
005 aplicada se conserva intacta. No se reescriben datos existentes.

Orden: raíz Property → ledger de objeto. E2 ya serializa raíz; emisión y settlement
toman el mismo lock. Se deniega compartir el namespace controlado entre raíces,
incluido otro tenant. Las referencias compartidas explícitas conservan el objeto.
Ningún writer de importación recibe credenciales para `owned-v1/` desde la API.

## Manifiesto V2

Extiende Operation/Resource E2, sin segundo motor: tenant/Property, política,
árbol y recursos deduplicados por identidad física o fingerprint de referencia.
Incluye evidencia, clasificación, acción, estado NOT_STARTED e identificador
determinístico. Incluye intents huérfanos de la raíz; cualquier no asentado bloquea.
Revalidación al preparar/ejecutar/retry; manifiestos V1 no se promueven a V2.
Resources antiguos conservan contenido; campos nuevos nullable. No cambia cleanup
ni agrega workers. Las reservas definitivas pertenecen a gates posteriores.

Las garantías son sobre consumidores administrados y writers del repositorio.
Credenciales externas con acceso arbitrario al bucket y aliases CDN no registrados
requieren cierre operativo antes de habilitar purgas. El adapter real se implementa
pero sólo se prueba con simulados en este gate; no se habilita eliminación.
