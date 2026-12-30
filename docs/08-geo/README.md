# Geo Catalog

GEO-08A: [selectores V2 en Property y Development](geo-08a-selectors-report.md).

GEO-08C: [código postal manual y opcional](geo-08c-postal-code.md).

GEO-09: [administración geográfica SU — consultas y propuesta de ciclo de vida](geo-09-catalog-administration-report.md).

GEO-07C.2: [lote nacional de barrios y dry-run](geo-07c2-national-neighborhood-report.md)
([condiciones de fuentes/ODbL](geo-07c2-source-licensing.md)); sin aplicación.



Módulo transversal de catálogo geográfico para Valorar Platform.



## Objetivo



Normalizar la información geográfica de Argentina mediante un catálogo global de plataforma, alineado al **mercado inmobiliario**:



```txt

Country → Province → Locality → Neighborhood (opcional)

```



Independiente de `Property`. Integración **GEO-002** ✅ — Property, Admin y Web.



## Capital Federal



Los barrios de CABA (Palermo, Belgrano, Caballito, …) son **localidades** de la provincia Capital Federal, no neighborhoods.



## Modelo



Catálogo global sin `tenantId`. Campos de negocio + `slug` y `search` auto-generados vía `@repo/geo-text`.

## slug y search

- `slug` → URLs SEO (expuesto en API)
- `search` → búsquedas internas (indexado, no expuesto)
- Generados automáticamente desde `name` — nunca editables



## Importación



Los datos iniciales se cargan desde dumps SQL legacy (`provincias.sql`, `localidades.sql`). Esos archivos son **solo fuente de importación**.



El seed importa únicamente localidades activas, deduplicadas por provincia + nombre.



## Documentación



| Documento | Contenido |

| --------- | --------- |

| [functional-model.md](./functional-model.md) | Reglas de negocio |

| [database-design.md](./database-design.md) | Modelo de datos |

| [api.md](./api.md) | Endpoints REST |

| [implementation-guide.md](./implementation-guide.md) | Seeds y desarrollo local |

| [status.md](./status.md) | Estado e hitos |
| [geo-07b2-report.md](./geo-07b2-report.md) | Conciliación read-only de localidades V1 en Development y plan reproducible |
| [geo-07b2b-report.md](./geo-07b2b-report.md) | Enriquecimiento offline con censales/asentamientos y evaluación de selectores V2 |
| [geo-07b3-report.md](./geo-07b3-report.md) | Catálogo operativo V2 preparado y dry-run del importador, sin aplicación |
| [geo-07b3-uta-report.md](./geo-07b3-uta-report.md) | Decisión UTA posterior: importador operativo, excepciones y dry-run Development |
| [geo-07b3-uta-apply-report.md](./geo-07b3-uta-apply-report.md) | Migración, importación UTA y postflight aplicados solo en Development |



## Estado



GEO-001 y GEO-002 cerrados. Ver [status.md](./status.md).

# GEO-07C.1

Piloto de barrios preparado (Lanús/Tigre), sin importación real ni migración:
[`geo-07c1-neighborhood-pilot-report.md`](geo-07c1-neighborhood-pilot-report.md).
