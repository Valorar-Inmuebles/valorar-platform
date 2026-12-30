# GEO-07B.3-UTA — UTA principal, dry-run Development

**Estado: preparado, sin migrar ni importar. GO condicionado para un gate posterior de aplicación en Development**: aplicar primero la migración pendiente y repetir el dry-run sobre el esquema actualizado; autorizar únicamente las filas `INSERT` y mantener la cuarentena intacta. Sin commit ni push. Contrato y ejecución: [`geo-v2-uta-import.md`](../03-database/geo-v2-uta-import.md). Este informe reemplaza **la recomendación de fuente** del reporte histórico [GEO-07B.3 Georef](./geo-07b3-report.md), no sus evidencias.

Fuente: XLSX UTA existente `Listado de Localidades - 17-12-2026.xlsx` (SHA-256 `d8b2802121756c56e6f7f3502855e242db2e627327951b8ba4811e924b33d222`), **13.521 filas**, proyección con coordenadas [`geo-07b3-uta-full.json`](../../apps/api/resultados/geo-07b3-uta-full.json) (SHA-256 `570b514fcd4512f44076b7fc358afd195d4fb27a9be182983bdbca12b7597b46`). Padres: snapshot Georef de provincias + departamentos, SHA-256 conjunto `48d60607036eb42468e3d681937c82b90d86a130254c2e3b035ccfa4de916020`. Sin descargas nuevas ni OSM.

Dry-run **solo lectura** en Neon Development `square-lab-71259415` / `br-hidden-mud-ach3itrr` / `ep-super-glade-ac3ywgv7` / `neondb` / `public`. El [JSON completo](../../apps/api/resultados/geo-07b3-uta-dryrun.json) tiene SHA-256 `6ea599f8bbfdeb98f4299d5e0a8ab69c1ae4bb98d0102f2453d1f676dd40ba0e`. Las 20.376 Locality existentes se mantienen intactas, 0 V2 seleccionables actuales; la nueva migración **todavía no aplicada** añade visibilidad V1. No hubo UPDATE, ni relación legada modificada.

| Resultado previsto sobre 13.521 filas UTA | Cantidad |
| --- | ---: |
| Altas `V2_SELECTABLE` nuevas | **13.214** |
| Reutilizaciones UTA ya vinculadas (`SKIP`) | **0** en primera corrida |
| Reutilizaciones V1 por coincidencia de nombre | **0**; prohibidas sin correspondencia acreditada |
| Seleccionables V2 proyectadas tras aplicación | **13.214** |
| Cuarentena individual | **307** |
| Conflictos estructurales que detienen el lote | **0** |

Cuarentena: **14** filas de los siete códigos 2020 repetidos (ambos integrantes aislados), **7** códigos no estándar (tres longitudes y cuatro alfanuméricos), **38** padres no acreditados, **224** rótulos de departamento discordantes, **24** nombres ambiguos dentro del departamento. Cada fila incluye número de fila XLSX, código, nombre, provincia, departamento y motivo en el JSON. Estas excepciones **no** bloquean otras localidades. Los slugs V2 se diferencian con el código UTA y el padre Georef; nombres y slugs V1 permanecen. La pertenencia CABA se acredita por provincia + número/nombre de comuna UTA y nombre de comuna Georef, sin igualar sus códigos.

## Cobertura (altas / cuarentena por provincia Georef)

| Provincia | Altas | Cuarentena | Provincia | Altas | Cuarentena |
| --- | ---: | ---: | --- | ---: | ---: |
| 02 | 48 | 0 | 06 | 2.288 | 44 |
| 10 | 471 | 0 | 14 | 1.388 | 8 |
| 18 | 624 | 2 | 22 | 785 | 1 |
| 26 | 157 | 0 | 30 | 592 | 5 |
| 34 | 642 | 0 | 38 | 382 | 27 |
| 42 | 135 | 12 | 46 | 274 | 115 |
| 50 | 397 | 0 | 54 | 366 | 2 |
| 58 | 235 | 2 | 62 | 238 | 8 |
| 66 | 1.021 | 4 | 70 | 213 | 3 |
| 74 | 333 | 3 | 78 | 68 | 0 |
| 82 | 853 | 3 | 86 | 1.153 | 46 |
| 90 | 533 | 14 | 94 | 18 | 8 |

Hay altas en **las 24 provincias y 517 departamentos**. El JSON enumera los **529** departamentos Georef (8 con solo cuarentena y 4 sin filas UTA: `06218`, `94008`, `94011`, `94015`) más 3 grupos de prefijo sin padre, total 532 claves de cobertura. Los siete CUID V1 usados por Property/RentalContract siguen históricos, sin promoción ni cambio de relaciones. Las altas UTA guardarán código 2020/2010 como texto, nombre, rótulos de gobierno local/provincia/departamento, coordenadas y procedencia/hash en el registro externo y su evidencia; sus referencias son `PENDING` respecto de una nueva Locality, sin inferir equivalencia con V1.

## Gate

**GO condicionado solo para la secuencia Development**: revisar aprobación del SQL pendiente y su nuevo checksum, aplicar esa migración en gate autorizado, verificar `legacyVisible=true` en las 20.376 filas históricas, repetir dry-run y comparar el reporte antes de invocar `--apply`. En caso de divergencias del snapshot/identidad, cambios en la cobertura, fallas de constraints o importación concurrente: **NO-GO y replanificación**. La cuarentena se revisará por separado; no se exige resolverla para incorporar las 13.214 filas acreditadas. Ninguna acción de escritura se ejecutó en este gate.

Checksum del SQL **pendiente** tras incorporar visibilidad V1: `fea5fa400fc4aae308249592fbb1be3ea30414673aa4321a30f18da21fbf5b31`; la migración aplicada GEO-07A conserva `980b321e4d52026ea1ad0bf12705438f31874d37ad009da733b3020d911700a9`. Validaciones: Prisma format/validate/generate, typecheck API, ESLint focalizado, pruebas GEO y resolutores de importación, build habitual API y `git diff --check`.
