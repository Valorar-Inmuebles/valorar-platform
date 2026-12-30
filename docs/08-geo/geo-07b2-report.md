# GEO-07B.2 — Informe de conciliación de localidades existentes

**Continuación:** [GEO-07B.2B](./geo-07b2b-report.md) enriquece este plan sin reemplazar su línea base ni asignar departamentos.

**Estado (2026-12-17):** análisis concluido, solo lectura. Entorno verificado: Neon proyecto `square-lab-71259415`, branch `br-hidden-mud-ach3itrr`, endpoint `ep-super-glade-ac3ywgv7`, base `neondb`, esquema `public`. Plan completo: [`../../apps/api/resultados/geo-07b2-plan.json`](../../apps/api/resultados/geo-07b2-plan.json), SHA-256 `40c3350749117587781c4114f7ae7bcaffbf3e48199b618a739dc4acf6661037`. El script y la regla de reproducción están en [`../03-database/geo-v2-locality-reconciliation.md`](../03-database/geo-v2-locality-reconciliation.md). Dos ejecuciones sucesivas produjeron el mismo hash, sin escribir en la base.

Fuentes: 4.028 localidades Georef con `provincia.id`, `departamento.id`, categoría y localidad censal; 529 relaciones oficiales de departamentos importadas en GEO-07B.1; 20.376 Locality actuales; 23.398 filas SQL legadas de las que el seed seleccionó 20.376. Los archivos contienen `sourceId`, `provincia_cod`, CP y `cod` alfanumérico propio, **sin** ID Georef, departamento ni coordenada. El `sourceId` no quedó persistido en `Locality`; el CP está en Valorar/legado, **no** en la captura de localidades Georef. `cod` y prefijo telefónico no identifican un departamento oficial. Hay 11 filas legadas activas con nombre vacío que se conservan como 11 Locality sin nombre: figuran `NO_MATCH` y requieren revisión de calidad, no geocodificación supuesta. Los 20.376 CUID conservan evidencia de posible fila legada, pero esa reconstrucción no acredita identidad Georef.

Comprobación focalizada de `cod`: 23.398 valores únicos (ej. `SF-ZBO1NH`), **cero** coincidencias literales con los 4.028 IDs de localidad Georef o los 529 IDs de departamento Georef. El prefijo es propio del dump y no acredita jurisdicción departamental.

## Clasificación nacional

| Resultado | Cantidad | Acción en GEO-07B.2 |
| --- | ---: | --- |
| `ACCREDITABLE_EVIDENCE` | **0** | Ninguna escritura autorizable con las pruebas actuales. |
| `CANDIDATE_UNIQUE` | **2.844** | Pendiente; nombre+provincia no prueba identidad. |
| `MULTIPLE_CANDIDATES` | **140** | Revisar entidades censales/componentes homónimos. |
| `NO_MATCH` | **17.389** | Conservar sin inferir inexistencia ni pertenencia departamental. |
| `COMMERCIAL_OWN_POSSIBLE` | **1** | Nordelta BA; jurisdicción pendiente. |
| `TERRITORIAL_CONFLICT` | **2** | «El tunal» y «Eltunal» (Salta): dos CUID apuntan a un único Georef `66112020`; no elegir ni fusionar automáticamente. |
| **Total** | **20.376** | **0 aptas para asignación**. |

| Provincia ISO | Total | Único pendiente | Múltiple | Sin match | Comercial posible | Conflicto |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| AR-C | 34 | 29 | 0 | 5 | 0 | 0 |
| AR-B | 2009 | 561 | 48 | 1399 | 1 | 0 |
| AR-K | 817 | 106 | 19 | 692 | 0 | 0 |
| AR-X | 1714 | 391 | 15 | 1308 | 0 | 0 |
| AR-W | 1109 | 68 | 0 | 1041 | 0 | 0 |
| AR-H | 678 | 84 | 0 | 594 | 0 | 0 |
| AR-U | 305 | 55 | 1 | 249 | 0 | 0 |
| AR-E | 1075 | 143 | 6 | 926 | 0 | 0 |
| AR-P | 519 | 47 | 1 | 471 | 0 | 0 |
| AR-Y | 659 | 112 | 5 | 542 | 0 | 0 |
| AR-L | 660 | 84 | 0 | 576 | 0 | 0 |
| AR-F | 436 | 70 | 5 | 361 | 0 | 0 |
| AR-M | 1414 | 119 | 8 | 1287 | 0 | 0 |
| AR-N | 493 | 93 | 0 | 400 | 0 | 0 |
| AR-Q | 416 | 53 | 1 | 362 | 0 | 0 |
| AR-R | 327 | 76 | 5 | 246 | 0 | 0 |
| AR-A | 1075 | 92 | 3 | 978 | 0 | 2 |
| AR-J | 809 | 53 | 6 | 750 | 0 | 0 |
| AR-D | 1039 | 74 | 2 | 963 | 0 | 0 |
| AR-Z | 195 | 23 | 0 | 172 | 0 | 0 |
| AR-S | 921 | 313 | 5 | 603 | 0 | 0 |
| AR-G | 1671 | 123 | 4 | 1544 | 0 | 0 |
| AR-T | 1910 | 73 | 6 | 1831 | 0 | 0 |
| AR-V | 91 | 2 | 0 | 89 | 0 | 0 |
| **Total** | **20376** | **2844** | **140** | **17389** | **1** | **2** |

## Casos prioritarios

Siete CUID están referenciados por **9 Property y 1 RentalContract**; ninguno tiene evidencia acreditada suficiente. «Martinez» (1 Property, Georef `0675601004`), «Olivos» (1, `0686101006`) y «Palermo» (1 contrato, Georef entidad `0209801001` en Comuna 14) son candidatos únicos **pendientes**. «San fernando» (1), «San isidro» (2), «Tigre» (2) y «Vicente lopez» (2) presentan múltiples registros censales Georef con el mismo nombre normalizado; sus candidatos y categorías están en el JSON. No se cambia el snapshot contractual.

**CABA:** 34 Locality actuales representan barrios de mercado; 29 candidatos únicos a registros Georef y 5 sin match («Comunicaciones», «La Boca», «Velez Sarfield», «Villa Gral. Mitre», «Zona Puerto»). «Palermo» coincide por nombre con una **Entidad** bajo Comuna 14, sin que ello acredite que las dos representaciones tengan la misma identidad funcional. **Lanús:** Valorar «Lanus» tiene candidato normalizado Georef `06434010` (componente de localidad compuesta) en Partido Lanús `06434`; no se verifica identidad por esa semejanza. **Tigre:** Georef `06805010` componente y `0680501010` entidad son dos candidatos, no un match resoluble. **Nordelta:** CUID preservado, sin registro de localidad Georef homónimo; no se asigna Tigre por cercanía o intuición.

Las **7 colisiones** de `Locality.search` afectan 14 CUID: `eltunal` (Salta), `alpapuca` (Santiago del Estero), `cachiyaco` y `lacavera` (Tucumán), `monteagudo` (Formosa), `chacayco` (Neuquén) y `lote8escuela179` (La Pampa). `eltunal` es además el conflicto muchos-a-uno de ID Georef; los otros seis grupos no se fusionan ni resuelven por búsqueda. Todos los CUID aparecen identificados en `cases.searchCollisions` del plan.

## Plan de aplicación de casos acreditados

**NO-GO para asignar departamentos ahora:** el conjunto `eligibleForAssignment=true` está vacío. El JSON separa el destino sugerido (`proposedDepartmentId`) de una asignación acreditada; ninguno de los 2.844 candidatos únicos se puede aplicar por nombre. Para un siguiente gate: obtener referencia oficial cruzada o prueba territorial independiente, resolver clases censales vs localidades de mercado y los conflictos, verificar con administrador global autorizado (`VERIFIED`, método, evidencia, actor y fecha), generar lote sólo de CUID con evidencia aprobada, revalidar provincia por FK compuesta y ejecutar dry-run antes de aprobar cualquier escritura. `NO_MATCH`, posibles localidades comerciales y conflictos permanecen sin departamento hasta acreditación; ni Locality, Property, Development ni RentalContract fueron modificados.
