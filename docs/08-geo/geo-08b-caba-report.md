# GEO-08B — cobertura CABA y zonas comerciales (2026-12-19)

**Actualización posterior:** las 10 zonas fueron aplicadas únicamente en Neon Development durante GEO-08B-APPLY; el postflight actual está en [`geo-08b-caba-apply-report.md`](./geo-08b-caba-apply-report.md). Los conteos y el dry-run siguientes describen el estado **anterior** a esa aplicación.

## Cobertura operativa

Lectura real de Neon Development `square-lab-71259415 / br-hidden-mud-ach3itrr / ep-super-glade-ac3ywgv7 / neondb.public`: **48 Locality UTA V2 en las 15 comunas `COMMUNE`**, con correspondencia externa UTA en las 48, sin duplicarlas en Neighborhood. Distribución:

| Comuna | Barrios oficiales (`Locality` V2) | Cantidad |
| --- | --- | ---: |
| 1 | Constitución, Monserrat, Puerto Madero, Retiro, San Nicolás, San Telmo | 6 |
| 2 | Recoleta | 1 |
| 3 | Balvanera, San Cristóbal | 2 |
| 4 | Barracas, Boca, Nueva Pompeya, Parque Patricios | 4 |
| 5 | Almagro, Boedo | 2 |
| 6 | Caballito | 1 |
| 7 | Flores, Parque Chacabuco | 2 |
| 8 | Villa Lugano, Villa Riachuelo, Villa Soldati | 3 |
| 9 | Liniers, Mataderos, Parque Avellaneda | 3 |
| 10 | Floresta, Monte Castro, Vélez Sarsfield, Versalles, Villa Luro, Villa Real | 6 |
| 11 | Villa del Parque, Villa Devoto, Villa General Mitre, Villa Santa Rita | 4 |
| 12 | Coghlan, Saavedra, Villa Pueyrredón, Villa Urquiza | 4 |
| 13 | Belgrano, Colegiales, Núñez | 3 |
| 14 | Palermo | 1 |
| 15 | Agronomía, Chacarita, Parque Chas, Paternal, Villa Crespo, Villa Ortúzar | 6 |

## Lote investigado (sin aplicación)

`apps/api/resultados/geo-08b-caba-zones.json`: **10 zonas con denominación y padre documentados**. Palermo (Comuna 14, ID `cmxsjapao09myk0us8q7euhwh`): Palermo Soho, Palermo Hollywood, Palermo Chico, Palermo Botánico, Alto Palermo, Las Cañitas (6). Belgrano (Comuna 13, ID `cmxsjaryp0eq6k0us35bl476m`): Belgrano C, Belgrano R, Barrio Chino, Bajo Belgrano (4). Son denominaciones comerciales/urbanas, **no límites administrativos oficiales** ni polígonos de exclusividad; algunas pueden solaparse. `source=MANUAL_GCBA` y `externalId=valorar:caba:...` son claves internas de idempotencia, no IDs asignados por GCBA. Las correspondencias futuras permanecerían `PENDING`; el dry-run no acredita identidad externa `VERIFIED`.

`apps/api/resultados/geo-08b-caba-pending.json`: **7 candidatos excluidos**, Palermo Viejo (zona paraguas de Soho/Hollywood), Palermo Pacífico, Palermo Nuevo, Villa Freud/Palermo Sensible, Barrancas de Belgrano, Barrio River (revisar Núñez) y Barrio Norte (padre exclusivo no acreditado). No se usan candidatos OSM ni el lote nacional GEO-07C.2; no se consultó Argenprop.

Fuentes: [Turismo GCBA — los infinitos Palermos](https://turismo.buenosaires.gob.ar/es/article/la-creatividad-porte%C3%B1a-en-los-infinitos-%E2%80%9Cpalermos%E2%80%9D), [recorrido GCBA Belgrano](https://buenosaires.gob.ar/relaciones-federales-y-vinculacion-interjurisdiccional/conociendo-ba-autoguiado/belgrano), [GCBA Barrio Chino](https://buenosaires.gob.ar/gcaba_historico/barrio-chino-0). [Términos GCBA](https://buenosaires.gob.ar/inicio/terminos-y-condiciones): CC BY 2.5 Argentina; mantener atribución «Gobierno de la Ciudad de Buenos Aires» y enlace de licencia en UI/datos publicados. La [ficha GCBA Barrios](https://data.buenosaires.gob.ar/dataset/barrios) y Georef documentan barrios/comunas oficiales, no la oficialidad de las zonas comerciales. Los códigos UTA del padre solo se consultaron en el catálogo V2 ya incorporado; su propia condición de redistribución se sigue revisando conforme a `geo-07c2-source-licensing.md`.

Mecanismo: reutiliza `import-neighborhoods.ts` y `planNeighborhoods` (incremental, chequeo de identidad externa/padre/slug, cuarentena ante conflicto, sin borrar). GEO-08B añade comprobación de `parentLocalityId` contra el código UTA resuelto; los lotes antiguos sin este campo conservan su ruta anterior. Dry-run sobre Development con conexión de solo lectura:

```bash
npm run db:dev:geo-neighborhoods-pilot -w api -- --source=resultados/geo-08b-caba-zones.json --report=resultados/geo-08b-caba-dryrun.json
```

Resultado: **10 INSERT, 0 SKIP, 0 QUARANTINE**; 6 en Comuna 14/Palermo y 4 en Comuna 13/Belgrano. SHA-256 lote `c3330a766f915cdffdb3d487cd2f0c41a1a9d14785e6e5877b841d93bd06bbe0`. En la base siguen **0 Neighborhood y 0 SubNeighborhood**. No se ejecutó `--apply`, seed ni migración.

## Admin

En CABA el cuarto selector muestra **Barrio** (`Locality`); cuando exista alguna zona cargada bajo ese ID, el quinto muestra **Subbarrio / zona** (`Neighborhood`) como opcional. Sin opciones, el quinto permanece oculto, incluso durante esta UAT sin aplicación de datos. En el resto del país se mantienen los cuatro niveles operativos. `EditableCombobox` conserva apertura sin escribir, filtro y valor por ID. Las etiquetas en mayúsculas se formatean solo al pintar el control; los acentos añadidos explícitamente se basan en [Municipio de Lanús](https://www.lanus.gob.ar/municipiodelanus) y denominaciones oficiales GCBA. `Locality.name`, slugs, IDs, referencias y valores legacy no se alteraron. El mismo campo compartido se usa en Property y Development.

## Comprobaciones y UAT

Typecheck API/Admin/UI Kit, ESLint focalizado, 10 pruebas API (plan incremental y validación de escritura), 38 pruebas Admin (formulario Property/Development, cascada y nombres), 3 pruebas del combobox, builds habituales API/Admin y `git diff --check`: aprobados. En API, una prueba GEO-08A anterior tenía el tipo de parámetro demasiado estrecho para sus propios casos con `undefined`; se ajustó esa anotación sin cambiar el servicio.

Admin construido y servido mediante `next start` en `http://127.0.0.1:3014/login`; API Development en `http://localhost:3002`. Proxy Admin verificado: 15 comunas para Capital Federal, Comuna 14 → `PALERMO`, 0 zonas cargadas. La inspección del bundle de cliente confirma etiquetas Barrio/Subbarrio; la revisión visual con sesión queda para UAT humana. Sin publicación, commit ni push.
