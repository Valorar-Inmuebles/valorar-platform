# VAL-FUNC-G1 — Aplicabilidad de campos existentes en Admin

**G1-SUP-04 (refinamiento UX local):** alta y edición integradas en Datos generales e Imágenes, conservando la matriz, la protección histórica y el PATCH diferencial. [Informe del flujo](../09-roadmap/g1-sup-04-property-ux-report.md). Las matrices y el estado de revisión G1 de abajo son antecedentes de este refinamiento.

**G1-SUP-03 (2026-12-27):** la matriz G1 de abajo es el antecedente histórico; la matriz activa en código tras G1-SUP-02 es la de [`../09-roadmap/g1-sup-02-implementation-report.md`](../09-roadmap/g1-sup-02-implementation-report.md), basada en G1-SUP-01 con cubierta opcional en FIELD. La migración de Prisma/API/Admin ya se aplicó **sólo en Neon Development original**; [`informe de aplicación`](../09-roadmap/g1-sup-03-application-report.md).

**G1-SUP-01 (solo relevamiento):** inventario contrastado con Prisma/API/Admin, agregados históricos de solo lectura en Development y referencias locales, matrices actuales completas y propuesta refinada desde el comprador/inquilino (superficie propia vs común, `totalArea` contextual para Terreno/Campo, semicubierta, plantas y hectáreas) en [`../09-roadmap/g1-sup-01-superficies-distribucion.md`](../09-roadmap/g1-sup-01-superficies-distribucion.md). La propuesta **no cambia** esta matriz vigente ni habilita campos nuevos.

Estado: **implementado localmente; UAT humana de G1 aprobada según comunicación del operador (2026-12-21)**. Este gate autoriza exclusivamente la presentación de los campos estructurados ya existentes en alta y edición de `PropertyForm`. No introduce campos, requisitos de publicación, cambios de contrato HTTP ni migraciones. Fuente de las tres matrices aprobadas: solicitud VAL-FUNC-G1; configuración tipada y exhaustiva en `apps/admin/lib/property/field-applicability.ts`.

## Aplicabilidad

El orden de cada máscara sigue las columnas indicadas. `1` visible, `0` no habitual para ese tipo.

- Cantidades: ambientes, dormitorios, baños, toilettes, cocheras.
- Superficies: total, cubierta, descubierta, frente, fondo.
- Físicas: conservación/condición, orientación, disposición, luminosidad, año de construcción.

| Tipo | Cantidades | Superficies | Físicas |
| --- | --- | --- | --- |
| APARTMENT | 11111 | 11100 | 11111 |
| HOUSE | 11111 | 11111 | 11011 |
| PH | 11111 | 11111 | 11111 |
| COUNTRY_HOUSE | 11111 | 11111 | 11011 |
| OFFICE | 10111 | 11100 | 11111 |
| COMMERCIAL | 10111 | 11111 | 11111 |
| WAREHOUSE | 00111 | 11111 | 10001 |
| INDUSTRIAL | 00111 | 11111 | 10001 |
| LAND | 00000 | 10011 | 01000 |
| FIELD | 00000 | 11100 | 10000 |
| GARAGE | 00000 | 11100 | 10000 |
| OTHER | 11111 | 11111 | 11111 |

### Relevamiento de Distribución: cantidad de plantas (propuesta, no implementada)

La matriz **vigente** de Cantidades sigue siendo, en este orden: ambientes, dormitorios, baños, toilettes y cocheras. El siguiente relevamiento agrega una **columna propuesta** para `Cantidad de plantas` del inmueble, sin alterar las cinco máscaras anteriores ni la configuración de `field-applicability.ts`:

| Tipo | Cantidades vigentes | Plantas del inmueble (propuesta) |
| --- | --- | --- |
| APARTMENT | 11111 | Opcional |
| HOUSE | 11111 | Opcional |
| PH | 11111 | Opcional |
| COUNTRY_HOUSE | 11111 | Opcional |
| OFFICE | 10111 | Opcional |
| COMMERCIAL | 10111 | Opcional |
| WAREHOUSE | 00111 | Opcional |
| INDUSTRIAL | 00111 | Opcional |
| LAND | 00000 | No habitual |
| FIELD | 00000 | No habitual |
| GARAGE | 00000 | No habitual |
| OTHER | 11111 | Opcional |

`Cantidad de plantas` describe cuántos niveles tiene **ese inmueble o unidad** (p. ej. dúplex = 2), no el valor textual `Property.floor` de su dirección ni la cantidad total de pisos de un edificio. Propuesta de captura: entero opcional positivo (1–999), con `null` para desconocido; no inferirlo de `floor`, del tipo o de una característica histórica. Para aplicarlo a inmuebles rurales o cocheras con varios niveles, revisar su aplicabilidad antes de habilitarlo. El Design System ya ofrece `AdminQuantityInput` para cantidades enteras, pero **no existe persistencia para este dato** en `Property`, DTOs de API ni catálogo de características actual. Incorporar un control editable ahora perdería el valor al guardar. Su implementación requiere aprobar un campo específico en el contrato y, si se persiste en Property, un cambio estructural Prisma/API y una migración documentada; queda fuera de este pedido por la prohibición de modificar Prisma o migrar.

## Protección histórica

- Se oculta la tarjeta de una categoría cuando no tiene campos habituales; no se limpia el estado del formulario. Campos no habituales con valor informado (incluido `0`) o con valor inicial explícitamente borrado aparecen en **Datos adicionales**, donde pueden editarse y vaciarse de forma voluntaria.
- Al cambiar tipo, si un campo actualmente habitual con valor deja de serlo, se pide confirmación con la lista de campos; cancelar mantiene el tipo y sus datos. Confirmar cambia solo la presentación. Volver al tipo anterior recupera los mismos valores en su sección habitual.
- Las características de tipo de cochera se mantienen seleccionadas al cambiar el tipo, se muestran en Datos adicionales fuera de GARAGE y no generan escrituras adicionales por el mero cambio de tipo. Sus asignaciones permanecen accesibles al volver a GARAGE.
- La serialización y el PATCH diferencial de `apps/admin/lib/property/form.ts` siguen intactos: no se envían `null` por ocultación; `null` solo representa limpieza explícita comparada con el valor guardado. No se reclasifican propiedades históricas.

## Revisión

**UAT visual G1 aprobada con observación GEO (VAL-FUNC-G1-UAT-01):** se deshabilitaron de forma reversible los selectores operativos de zonas comerciales CABA y subbarrios/sectores de Property y Development; ver [`../08-geo/geo-g1-uat01-selectors.md`](../08-geo/geo-g1-uat01-selectors.md). El ajuste GEO espera su propia revisión visual.

Pruebas focalizadas en `apps/admin/lib/property/field-applicability.spec.ts` y `property-field-applicability.spec.ts`, junto a regresiones del formulario y GEO. UAT humana de G1 aprobada según comunicación del operador; G2 conserva sus decisiones y autorizaciones independientes. La observación GEO queda documentada en su informe específico.
