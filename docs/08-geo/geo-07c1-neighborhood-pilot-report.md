# GEO-07C.1 — barrios piloto, solo dry-run Development (2026-12-18)

**Resultado:** cuatro barrios concretos listos en [`geo-07c1-pilot-neighborhoods.json`](../../apps/api/resultados/geo-07c1-pilot-neighborhoods.json), SHA-256 `643b91b69ecc83c1f556301d3ffd93c8b204c0726294a3612ad9f3f79c5dec82`. El [dry-run](../../apps/api/resultados/geo-07c1-pilot-dryrun.json) devolvió 4 INSERT, 0 SKIP y 0 QUARANTINE, sobre Development proyecto `square-lab-71259415`, branch `br-hidden-mud-ach3itrr`, endpoint `ep-super-glade-ac3ywgv7`, `neondb.public`. En los tres padres implicados hay cero barrios preexistentes. **No se aplicó importación ni migración; producción no se consultó.**

## Lote

| Zona | Barrio | Padre `Locality` UTA (ID real en Development) | Departamento/provincia | Evidencia |
| --- | --- | --- | --- | --- |
| Lanús | Villa Caraza | Lanús Oeste `cmxsjarh60djok0uszz10awsj` | Lanús / Buenos Aires | [Municipio](https://www.lanus.gob.ar/municipiodelanus), [OSM nodo 198442095](https://www.openstreetmap.org/node/198442095) dentro de `r2546263` |
| Lanús | Villa Diamante | Lanús Oeste `cmxsjarh60djok0uszz10awsj` | Lanús / Buenos Aires | Municipio, [OSM nodo 198434054](https://www.openstreetmap.org/node/198434054) dentro de `r2546263` |
| Lanús | Villa Independencia | Monte Chingolo `cmxsjarh60djmk0us5vix7g75` | Lanús / Buenos Aires | Municipio, [OSM nodo 2825519202](https://www.openstreetmap.org/node/2825519202) dentro de `r2545607` |
| Tigre | Las Tunas | General Pacheco `cmxsjanq606nzk0us98rsb44s` | Tigre / Buenos Aires | [Municipio: «barrio Las Tunas de General Pacheco»](https://www.tigre.gob.ar/novedades/detalle/3075), [OSM nodo 8893834912](https://www.openstreetmap.org/node/8893834912) dentro de `r1943943` |

Cada fila JSON aporta código UTA del padre, ID OSM, coordenada, relación de límite, referencia municipal y hash de captura de límites. Los polígonos son auxiliares del preflight, no se persisten en `Neighborhood`. El PBF local OSM es el snapshot `b94b4cc37b56d9babc7a692b102ce0f290648036ea808f1cfb6a6d942e424a2e` (15-12-2026). `extract-pilot-osm-boundaries.py` recorrió el PBF en tres pasadas para reunir **solo** 17 relaciones elegidas y sus ways/nodes; todas las relaciones ensamblaron un anillo exterior sin faltantes. Captura auxiliar: `C:/cursor/valorar-geo-lab/resultados/pilot-boundaries.json`. Georef acredita padres departamentales previamente importados; UTA acredita las localidades ya seleccionables, sin reclasificarlas.

## Clasificación por zona

Los conteos de OSM siguientes son **puntos** `place=suburb/quarter/neighbourhood` contenidos en los polígonos recortados; los conteos oficiales y OSM se superponen, y los ejemplos pendientes no son categorías aditivas. Ninguna etiqueta OSM por sí sola se importa.

| Zona | Registros encontrados | Aptos | Urbanizaciones privadas | Posibles subbarrios | Duplicados / solapamientos | Pendientes de revisión |
| --- | --- | ---: | --- | --- | --- | --- |
| CABA | 48 polígonos oficiales GCBA; 83 puntos OSM (48 suburb, 10 quarter, 25 neighbourhood) | 0 | 0 acreditadas en este recorte | Palermo Soho, Palermo Hollywood, Las Cañitas y otros nombres comerciales OSM | Los 48 barrios oficiales son `Locality` V2 UTA: 46 nombres literales, «La Boca» ↔ «BOCA», «Villa Gral. Mitre» ↔ «VILLA GENERAL MITRE» | 35 puntos OSM `quarter/neighbourhood`, sin alta en esta fase |
| Lanús | Municipio enumera 41 barrios; 42 puntos OSM (41 quarter, 1 neighbourhood) bajo límites piloto | 3 | 0 acreditadas en este recorte | Lanús Centro, Monte Chingolo Centro (revisión de nivel) | 3 cotejos municipio/OSM admitidos; Villa General Belgrano muestra comercial con padre Lanús no coincide con contención en Gerli | 39 puntos OSM restantes; resolver topónimos, padres y alcance antes de ampliar |
| Tigre | 16 puntos OSM (1 suburb, 3 quarter, 12 neighbourhood) bajo límites piloto; 1 nombre municipal acreditado | 1 | Nordelta/Nuevo Delta y barrios privados: análisis separado, 0 importados | Sectores internos de Nordelta, 0 importados | Dos puntos «Baires» en Don Torcuato; no se fusionan por nombre | 15 puntos OSM restantes y clasificación de Nordelta/privados |

En Lanús la muestra previa de Argenprop ubica «Villa General Belgrano» bajo Lanús y «Villa Independencia» bajo Monte Chingolo; el nodo OSM `n2800219474` de Villa General Belgrano cae en la relación Gerli `r1431446`, por lo que **se excluye**, sin aceptar el padre comercial. Lanús Este, Lanús Oeste, Gerli, Remedios de Escalada de San Martín, Valentín Alsina y Monte Chingolo ya son localidades UTA: no se insertan como barrios. «Villa Talleres» de la muestra comercial no se seleccionó: el nodo/borde OSM homónimo encontrado corresponde a Bahía Blanca, no acredita el barrio de Lanús.

Tigre: Benavídez, Rincón de Milberg y General Pacheco son localidades UTA. Nordelta aparece como `place=town` y relación administrativa OSM `r2408835`, y el [municipio describe Nuevo Delta como localidad desarrollada a partir de Nordelta](https://www.tigre.gob.ar/tigre/actualidad); su naturaleza de urbanización no autoriza duplicarla como barrio ni adjudicarla a Benavídez/Rincón por proximidad. El resto de barrios privados queda en candidatos, sin tipo ni importación automática.

## Fuentes y reutilización

- [GCBA, Barrios](https://data.buenosaires.gob.ar/dataset/barrios), [GeoJSON descargable](https://data.buenosaires.gob.ar/dataset/barrios/resource/1c3d185b-fdc9-474b-b41b-9bd960a3806e/download): 48 polígonos, copia local `C:/cursor/valorar-geo-lab/fuentes/gcba/barrios.geojson`, SHA-256 `c24fabd01c61b889388f0a8cfd9ca4757c1f57583c0ffd1b4ed3b96d768bb655`. Portal indica **CC BY 2.5 Argentina**: atribución al Gobierno de la Ciudad y enlace a licencia al reutilizar. No se crean duplicados.
- [Municipio de Lanús](https://www.lanus.gob.ar/municipiodelanus): lista de 41 barrios, sin geometría descargable ni correspondencia explícita de cada barrio a una de las seis localidades en esa página. [Municipio Tigre](https://www.tigre.gob.ar/novedades/detalle/3075): nombra explícitamente Las Tunas de General Pacheco; [delegaciones](https://www.tigre.gob.ar/urbanismo/delegaciones) y [datos abiertos](https://datosabiertos.tigre.gob.ar/) no proporcionaron un dataset verificable de polígonos de barrios de las zonas piloto. Estas páginas se usan como evidencia de nombre, no como dataset masivo; licencia específica de reutilización no acreditada.
- [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright), **ODbL 1.0** para los datos: atribución obligatoria y evaluación de obligaciones de share-alike/Produced Work antes de consolidar o publicar el catálogo derivado. Los nodos y relaciones se limitan a las tres zonas; no se hizo importación automática.
- [Georef](https://www.argentina.gob.ar/georef) y [UTA](https://unidades-territoriales.obraspublicas.gob.ar/localities) ya estaban incorporados para las altas V2. El XLSX UTA local no contiene metadatos de licencia; no se redistribuye. La muestra local Argenprop (`fuentes/argenprop/argenprop-lanus-piloto.json`) solo sirve de comparación limitada; **sin nueva extracción ni redistribución** y sin permiso de reutilización acreditado.

Contrato y comandos: [`geo-v2-neighborhoods-pilot.md`](../03-database/geo-v2-neighborhoods-pilot.md). Tests focalizados del planner, typecheck y ESLint de archivos tocados pasaron. Sin commit ni push.
