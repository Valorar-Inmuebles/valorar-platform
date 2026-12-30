# GEO-07C.2 — catálogo nacional de barrios preparado

**Alcance:** worktree `feature/geographic-catalog-v2`; procesamiento offline de las 24 jurisdicciones con fuente OSM local, localidades UTA V2 y los 24/529 polígonos oficiales Georef. CABA se comprueba contra el GeoJSON GCBA; Córdoba capital contra el KMZ municipal con 423 barrios oficiales y 62 no oficiales. Los cuatro barrios de GEO-07C.1 se incluyen por su misma identidad OSM y padre UTA, sin regenerarlos. Sin seed, escritura de datos ni migración.

**Resultado final (Development solo lectura):** **2.635 altas proyectadas**, 0 reutilizaciones, **0 conflictos del importador** y 0 barrios existentes en los padres evaluados. El lote cubre 198 localidades, 116 departamentos y 17 provincias; se procesaron los candidatos de las **24 jurisdicciones**, aunque siete no aportaron altas con evidencia suficiente. Entre las 2.635 altas están las cuatro GEO-07C.1. El primer lote de puntos solo con padre geométrico se redujo al exigir un límite de barrio homónimo o corroboración oficial de Córdoba. JSON de entrada SHA-256 `bd3dfd0444d38c363f11c02e3c2af573eec39cfee9f23720267f634bc868dc63`. El dry-run acreditó proyecto Neon `square-lab-71259415`, branch `br-hidden-mud-ach3itrr`, endpoint `ep-super-glade-ac3ywgv7`, `neondb.public`. **Neighborhood permanece en 0; no se ejecutó `--apply`.**

De **20.207 objetos OSM `place=suburb/quarter/neighbourhood`** examinados, más Nordelta (`place=town`) incorporado explícitamente a pendientes: 2.635 aptos (incluidos cuatro piloto), **17.523 pendientes** y **50 posibles subbarrios**. Entre los pendientes hay **294 posibles urbanizaciones privadas**, 25 candidatos duplicados dentro del lote y 65 nombres que chocan con localidades UTA; además 47 puntos CABA coinciden nominalmente con barrios que ya son localidades. Estos últimos tres subconjuntos no son aditivos entre sí ni equivalen a conflictos de la transacción. Ejemplos de revisión territorial: 104 límites de barrio que alcanzan otro padre acreditado, 79 discrepancias OSM/Georef y 20 padres poligonales ambiguos. Otros 4.081 puntos con padre conocido carecen de segundo límite/constancia oficial de barrio; **no se importan**.

### Desglose por provincia

`Pendientes` incluye candidatos privados y duplicados. Los 3.139 pendientes sin provincia acreditada (sobre todo objetos sin coordenada) se listan aparte; no se asignan por proximidad. El detalle de cada departamento está en `geo-07c2-national-breakdown.json` y los INSERT reales por departamento en `geo-07c2-national-dryrun.json`.

| Jurisdicción | Altas | Pendientes con provincia | Posibles subbarrios |
| --- | ---: | ---: | ---: |
| CABA | 0 | 48 | 35 |
| Buenos Aires | 546 | 2.423 | 13 |
| Catamarca | 163 | 207 | 0 |
| Chaco | 135 | 243 | 0 |
| Chubut | 20 | 902 | 0 |
| Córdoba | 292 | 1.477 | 1 |
| Corrientes | 120 | 469 | 0 |
| Entre Ríos | 87 | 381 | 0 |
| Formosa | 0 | 145 | 0 |
| Jujuy | 1 | 857 | 0 |
| La Pampa | 41 | 124 | 0 |
| La Rioja | 10 | 76 | 0 |
| Mendoza | 0 | 525 | 0 |
| Misiones | 206 | 1.080 | 0 |
| Neuquén | 160 | 563 | 0 |
| Río Negro | 192 | 706 | 0 |
| Salta | 36 | 744 | 0 |
| San Juan | 0 | 1.396 | 0 |
| San Luis | 0 | 301 | 0 |
| Santa Cruz | 94 | 390 | 0 |
| Santa Fe | 513 | 749 | 1 |
| Santiago del Estero | 19 | 111 | 0 |
| Tierra del Fuego, Antártida e Islas del Atlántico Sur | 0 | 196 | 0 |
| Tucumán | 0 | 271 | 0 |
| Sin provincia acreditada | 0 | 3.139 | 0 |
| **Total** | **2.635** | **17.523** | **50** |

## Artefactos

| Artefacto | Contenido |
| --- | --- |
| [`geo-07c2-national-neighborhoods.json`](../../apps/api/resultados/geo-07c2-national-neighborhoods.json) | Lote revisable, solo padres acreditados, origen/ID/versión/coordenada y pruebas de contención. Único JSON alimentado al importador. |
| [`geo-07c2-national-pending.json`](../../apps/api/resultados/geo-07c2-national-pending.json) | Candidatos pendientes, incluidos datos sin coordenada, suburbios, conflictos de límites, urbanizaciones privadas y barrios no oficiales. Motivo individual; no forman parte del lote. |
| [`geo-07c2-national-subneighborhoods.json`](../../apps/api/resultados/geo-07c2-national-subneighborhoods.json) | Subdivisiones posibles de barrios/localidades, sin importación ni aprobación de jerarquía. |
| [`geo-07c2-national-breakdown.json`](../../apps/api/resultados/geo-07c2-national-breakdown.json) | Motivos y desglose por provincia/departamento; incluye cobertura geométrica. |
| [`geo-07c2-national-dryrun.json`](../../apps/api/resultados/geo-07c2-national-dryrun.json) | Comparación read-only con padres y correspondencias reales de Neon Development: IDs, INSERT, SKIP, QUARANTINE. |

## Evidencia y exclusiones

El PBF `argentina-261215.osm.pbf` (SHA-256 `b94b4cc37b56d9babc7a692b102ce0f290648036ea808f1cfb6a6d942e424a2e`) se recorrió en streaming para relaciones seleccionadas, vías y nodos: 3.349 límites candidatos a localidad (30 incompletos), 1.284 administrativos OSM (73 incompletos) y 7.060 límites candidatos a barrio (52 incompletos). Cada familia se valida por anillos cerrados y huecos antes de usarla. Los polígonos oficiales Georef se descargaron como archivos completos de una sola vez, sin uso masivo de la API: [provincias](https://apis.datos.gob.ar/georef/api/v2.0/provincias.geojson) SHA-256 `b086852064c26813d9f607c82c91b4e74e18ea83fd21993ddedd473cf8495af5`; [departamentos](https://apis.datos.gob.ar/georef/api/v2.0/departamentos.geojson) SHA-256 `31afdfe5983b6d7648eba1eafc7a5a8fe3c591abdca4b17c311c08c75d361e92`. Córdoba [KMZ Catastro 2023](https://gobiernoabierto.cordoba.gob.ar/datos/recurso/18854/Barrio_1.kmz), SHA-256 `a0cb45b0323717c8b9249866dd39be04257e33cec11a1b1d958ef48f8a01d8c5`.

Los IDs/relaciones de los **24 polígonos provinciales y 529 departamentales Georef** coinciden con el catálogo previamente importado. OSM corrobora 22 provincias y 480 departamentos administrativos; la falta de una geometría OSM no autoriza inventar un padre y los desacuerdos se separan. Se identificaron 1.344 polígonos de localidad candidatos a un único código UTA. De las 2.631 altas automáticas, **2.625** tienen límite de barrio OSM homónimo y **39** se corroboran además con barrio oficial Córdoba (ambos mecanismos pueden coincidir); las otras seis dependen de polígono oficial de Córdoba sin segundo límite OSM. El lote no promete cubrir todos los barrios reales del país.

El centroide UTA solo comprueba que una localidad **homónima** cae dentro de un polígono OSM de esa localidad y en el departamento Georef acreditado; nunca se usa distancia entre puntos para asignar hijos. Se exige después contención del nodo del barrio en esa localidad y, además, un límite de barrio homónimo o uno municipal oficial de Córdoba. Ambigüedad entre padres, topónimo ya localidad UTA, falta de segunda evidencia de barrio, límites incompletos y posibles recortes de urbanización se apartan. Para CABA, los 48 barrios oficiales ya son localidades; `place=quarter/neighbourhood` en esos polígonos pasa a posibles subáreas, nunca a un barrio duplicado. Los 307 registros UTA en cuarentena GEO-07B.3 no pueden fungir como padres. La muestra Argenprop no se amplió.

## Licencias y estado de importación

Se investigaron [ODbL/OSMF, Georef CC BY 4.0, GCBA CC BY 2.5 AR y Córdoba CC-BY-SA-AR](geo-07c2-source-licensing.md). El lote es **apto técnico para dry-run**, pero una base de barrios derivada de OSM cruzada con UTA/Georef puede requerir distribución ODbL del derivado, atribución visible y compatibilidad de los datos oficiales. El importador rechaza cualquier `--apply` con fuente OSM hasta acreditar estos puntos y aprobar un mecanismo de publicación. No se atribuye aprobación legal a la existencia de una licencia abierta ni al uso de tablas separadas.

Contrato y reproducción: [`geo-v2-neighborhoods-national.md`](../03-database/geo-v2-neighborhoods-national.md).

**Validación local:** 4 tests Python focalizados de geometrías/identidad oficial y 7 tests Jest (planner Neighborhood + UTA), `check-types` API, ESLint focalizado y `git diff --check` pasaron. Prisma Client se regeneró correctamente en el prebuild. `npm run build -w api` no concluyó porque el entorno instalado no contiene el ejecutable de desarrollo `nest` (`@nestjs/cli` figura declarado en `devDependencies` pero no está presente en `node_modules`); no se modificaron dependencias ni lockfile para eludirlo. No hubo commit ni push.
