# GEO-07B.2B — enriquecimiento territorial sin escrituras

**SHA-256 del delta JSON:** `052d39780414d6f42f91327522ec2737d06c82891434bf3fe4654a20163445d3`.

**Corte:** 2026-12-17. Delta reproducible de [`geo-07b2b-plan.json`](../../apps/api/resultados/geo-07b2b-plan.json) sobre el plan GEO-07B.2; no reconsulta Neon. Comparación por los mismos **20.376 CUID**. Capturas añadidas en `C:/cursor/valorar-geo-lab/fuentes/georef/`, con URLs efectivas, tamaños y SHA-256 en `C:/cursor/valorar-geo-lab/resultados/geo-07b2b-fuentes.json`.

La URL solicitada `asentamientos.json` redirigió al archivo oficial y devolvió **14.466** filas (`sha256:d5609eece8415a5891bad575dd67236352ae81be508fac5619e2f15142b02a93`): 10.425 `Paraje`, 3.098 `Localidad simple`, 678 `Entidad`, 252 `Componente de localidad compuesta` y 13 `Base Antártica`. **Sus 4.028 filas no-paraje/no-base son las mismas 4.028 localidades ya evaluadas por GEO-07B.2 (mismos IDs)**, no nueva cobertura. La URL estática solicitada `localidades_censales.json` redirige a un archivo que devolvió **404**; se capturó en su lugar la API oficial `https://apis.datos.gob.ar/georef/api/v2.0/localidades-censales?max=5000` con `cantidad=total=4022`, 4.022 IDs únicos (`sha256:9337ecbf69b4838c96d2c5cc1c106c573bf16ed863898760abd61b44cffea646`): 3.587 `Localidad simple` y 435 `Componente de localidad compuesta`. **3.349** IDs se solapan con localidades del primer plan; los otros **673** son agrupadores censales adicionales, no 673 localidades comerciales verificadas. Ambas capturas traen `provincia.id`, `departamento.id` y centroides; asentamientos también traen `localidad_censal.id` (frecuentemente nulo para Paraje). Se validaron padres oficiales contra `departamentos.json`; no traen código postal, ni Valorar conserva coordenadas/ID oficial por Locality.

## Cobertura comparada

| Nivel de evidencia sobre Locality V1 | Antes | Después | Significado |
| --- | ---: | ---: | --- |
| Con candidato del primer plan (incluidos 2 conflictos) | 2.986 | 2.986 | Misma evidencia GEO-07B.2, sin contarlos de nuevo. |
| Sin candidato anterior, con nuevo candidato censal | 0 | **317** | 343 filas candidatas; similitud nominal provincial, pendiente de identidad y nivel. |
| Sin candidato anterior, con solo indicio de asentamiento | 0 | **3.905** | `Paraje`/base, pista de cobertura; no elevar automáticamente a Locality seleccionable. |
| Sin candidato en estas capturas | 17.390¹ | **13.168** | Incluye Nordelta; conservar para investigación/compatibilidad. |
| **Total CUID** | **20.376** | **20.376** | **0 asignaciones acreditadas** antes y después. |

¹ `NO_MATCH` 17.389 más Nordelta (`COMMERCIAL_OWN_POSSIBLE`) 1. En total hay **5.495 filas candidatas adicionales** en todos los estados previos: 343 censales y 5.152 de asentamientos (5.151 parajes y una base). **No son 5.495 identidades nuevas.** Entre los 317 casos con candidato censal nuevo, 288 tienen también un asentamiento homónimo, seis tienen varios registros censales y **42** presentan candidatos en departamentos diferentes: los tres conteos se solapan y requieren desambiguación. **710 CUID del universo completo** presentan alternativas en departamentos distintos, incluidos candidatos anteriores. El delta registra por CUID todas las alternativas, IDs externos, tipo, departamento oficial, ID interno conocido y `hasDepartmentDisagreement`. Para 518 de 529 departamentos el ID interno puede recuperarse del plan anterior; los **11** restantes se dejan `null` en el delta, sin inventar CUID. El desglose por las 24 provincias consta en `perProvince` del JSON.

Se utilizó **solo el JSONL OSM ya extraído** (`sha256:6a10d09915c811b33ac0a47c139675ee2239e64319e6c654f54890c4864e41de`), sin releer PBF. Para prioridades, nombre o `alt_name`/`official_name` y un punto OSM a ≤3 km del centroide oficial aportan un **indicio** con ID, clase y distancia. No existe coordenada de la Locality V1 ni contención poligonal: ni dos nombres ni dos puntos cercanos acreditan una identidad o jurisdicción. El extracto OSM conserva procedencia **© OpenStreetMap contributors / ODbL 1.0**; mantenerlo separado de un eventual catálogo redistribuido. El CP legado no pudo contrastarse con fuente independiente: Georef/OSM disponibles no proporcionan cobertura postal validada para estas identidades.

## Siete localidades en uso (Development)

| Locality V1 | Uso | Candidatos oficiales y departamento propuesto para revisión | Resultado |
| --- | ---: | --- | --- |
| Martínez `cmuec7qbo0apx5cusixr2kzrw` | 1 Property | Entidad `0675601004` → San Isidro `06756`; OSM `n198402672` a 1,147 km | Candidato único, **no acreditado**. |
| Olivos `cmuec7qhg0bc45cus9ndgwial` | 1 Property | Entidad `0686101006` → Vicente López `06861`; OSM `n198407566` a 0,823 km | Candidato único, **no acreditado**. |
| Palermo `cmuec7qhh0bfw5cusiys5lwbn` | 1 RentalContract | Entidad `0209801001` → Comuna 14 `02098`; OSM `n349327383` a 0,336 km | Barrio comercial V1 vs entidad censal: **no acreditado**. |
| San Fernando `cmuec7rgz0dr95cuseedjzcdy` | 1 Property | Componente `06749010` **o** Entidad `0674901001`, ambos → partido `06749`, vinculados por `localidad_censal.id=06749010`; OSM `n198420042` cerca de ambos | No elegir identidad automáticamente. Padre partidario **propuesto para revisión**, no asignado. |
| San Isidro `cmuec7rmk0dte5cusd2oulf8b` | 2 Property | Componente `06756010` **o** Entidad `0675601005`, ambos → partido `06756`, agrupador `06756010`; OSM `n198420711` | Misma distinción censal/mercado pendiente. |
| Tigre `cmuec7ry20eux5cusetgfeoga` | 2 Property | Componente `06805010` **o** Entidad `0680501010`, ambos → partido `06805`, agrupador `06805010`; OSM `n198429487` a 0,002 km y 0,547 km respectivamente | La proximidad **no** distingue las dos identidades. |
| Vicente López `cmuec7s3q0fb35cuskfmjwqcb` | 2 Property | Componente `06861010` **o** Entidad `0686101007`, ambos → partido `06861`, agrupador `06861010`; OSM `n3761054485` | Resolver nivel antes de aprobar identidad. |

Los CUID de Departamento internos y todas las evidencias observadas están en `priority` del delta y `candidates` del plan original. En cuatro casos con componente/entidad homónimos, **ambas opciones comparten departamento oficial**, lo que permite proponer una *revisión de pertenencia* concreta, pero no acredita aún que la fila comercial V1 pertenezca allí. Ninguna de las siete tiene una referencia oficial cruzada al CUID Valorar ni posición propia; **cero aptas para actualizar `departmentId`**. No se tocó ningún contrato ni propiedad.

**CABA:** siguen 29 candidatos y 5 sin candidato oficial en las 34 filas V1; la captura censal no transforma Palermo en equivalencia de barrio. **Lanús Este/Oeste:** la fuente Georef ya incluía Entidades `0643401002` y `0643401003` bajo Partido Lanús `06434` y mismo agrupador censal `06434010`; OSM `n2982738233` / `n316535403` y límites nivel 8 aportan otra taxonomía. No hay Locality V1 llamada Lanús Este u Oeste en el catálogo; no crearlas ni convertirlas automáticamente en barrios del CUID «Lanus» `cmuec7pi5093c5cusc2dafoqq`. **Tigre:** la captura censal repite el agrupador `06805010`, no resuelve las dos identidades. **Nordelta** `cmuec7qhf0b8b5cusiaiduuvo` no aparece por nombre en ninguna de las dos nuevas capturas; OSM `n1914513178` (`place=town`) y límite `r2408835` no aportan cadena oficial hacia un departamento. Conservarlo como entidad comercial propia pendiente; no asumir Tigre por cercanía o por nombre de un límite.

## Estrategia para selectores V2

**A — conciliar íntegramente V1:** exigir evidencia individual para 20.376 CUID, resolver 13.168 sin referencia, más homonimias y categorías incompatibles. Preserva IDs directamente, pero condiciona innecesariamente la habilitación de selectores al cierre nacional: **lento**.

**B — subconjunto V2 validado dentro del catálogo único:** es el camino más rápido **si** se define un gate funcional para una *vista de elegibilidad* de `Locality` (no una segunda identidad ni un catálogo paralelo de duplicados) y un flujo de revisión global: acreditar primero los CUID prioritarios y localidades seleccionables de alcance acotado, habilitar departamento/partido/comuna ya respaldados por Georef, conservar CUID V1 no resueltos en lecturas y contratos históricos sin promoverlos automáticamente para nuevas altas. Detectar colisiones por provincia/nombre/search/slug, diferenciar censal vs comercial y resolver aliases/URLs antes de ofrecer nuevas filas. Respeta D01 (un único catálogo seleccionable) y las unicidades actuales; **B no se implementó en este gate**. Un segundo catálogo paralelo o importar masivamente 10.425 parajes introduciría identidades ambiguas y requeriría nueva decisión D01/D02, migración y contrato de UI. Mientras la elegibilidad acreditada siga en **0**, no afirmar que los selectores de localidad V2 estén listos.

## Reproducción y límites

```bash
npm run geo:localities:enrich -w api -- --source=C:/cursor/valorar-geo-lab/fuentes/georef --baseline=resultados/geo-07b2-plan.json --osm=C:/cursor/valorar-geo-lab/resultados/entidades-osm.jsonl --output=resultados/geo-07b2b-plan.json
```

Se ejecuta desde la raíz; el script no abre conexiones de red ni DB y rehúsa sobrescribir un resultado distinto. No procesa PBF, seed, Argenprop, ni asigna departamentos. Para aplicar en otro gate: obtener evidencia independiente **que vincule cada CUID V1** con una jurisdicción (o revisión administrativa documentada), verificar nivel censal/comercial y permisos de `SUPER_ADMIN`, resolver discrepancias y revalidar los 529 IDs internos con snapshot de Development antes de cualquier escritura. La sola combinación nombre+provincia+departamento del registro **fuente** no prueba identidad del registro V1.
