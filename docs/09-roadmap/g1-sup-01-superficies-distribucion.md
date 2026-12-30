# G1-SUP-01 — Relevamiento integral de Superficies y Distribución

**Estado: matriz funcional recomendada para aprobación, sin implementación.** Rama `feature/admin-v2-ux`. Revisión de código/documentos, HTML locales y agregados **de solo lectura** en Neon Development original; sin escrituras, cambios de esquema, API, Admin o Web. Las matrices propuestas no sustituyen la matriz G1 vigente hasta una aprobación y un gate de implementación posteriores. Refinamiento desde la información que necesita el comprador/inquilino: superficie de uso propio, exterior propio y terreno, sin confundirlas con espacios comunes.

## Fuentes y límites

- Persistencia: `apps/api/prisma/schema.prisma` (`Property`), `docs/03-database/property-domain.md` y `current-schema.md`. Contratos: `apps/api/src/modules/property/dto/{create-property,update-property,property-response}.dto.ts`, `property.service.ts`.
- Admin: `apps/admin/lib/property/{field-applicability,form}.ts`, `apps/admin/components/property/{property-form,property-structured-field}.tsx`, `apps/admin/components/shared/admin-quantity-input.tsx`; matriz y pruebas en `docs/04-modules/real-estate-v2-g1.md` y `field-applicability.spec.ts`. Contrato de publicación: `packages/property-rules/src/evaluate-publication-checks.ts`.
- Evidencia externa **local**: `F:/cursor/valorar-geo-lab/referencias/argenprop/formularios/GetPropertyView-*.htm` (13 HTML); se examinaron etiquetas, unidades e identificadores de inputs, sin consultar el sitio ni copiar datos a la plataforma. Los JSON homónimos son principalmente opciones de subtipos, no una fuente de magnitudes. `docs/09-roadmap/real-estate-v2-g2-feature-matrix.md` documenta su procedencia y límites. No se presupone permiso de importación ni equivalencia semántica.
- `docs/04-modules/real-estate-v2-functional.md` DEF-03 exige definir nivel, unidades y aplicabilidad **antes** de crear columnas. El plan `real-estate-v2-technical-plan.md` desaconseja usar `PropertyFeatureAssignment.value String?` como almacén de magnitudes tipadas.
- Contraste histórico: transacción `BEGIN READ ONLY`/`ROLLBACK`, identidad verificada `square-lab-71259415` / `br-hidden-mud-ach3itrr` / `ep-super-glade-ac3ywgv7` / `neondb.public`; agregados sin IDs ni datos individuales. Esta muestra **no** certifica la semántica de un valor histórico ni representa otros ambientes.

## 1. Inventario actual (Property)

Todos los campos estructurados de **superficie/dimensión y distribución** de `Property`. En API, Create DTO los declara opcionales y Update DTO hereda `PartialType`; `PropertyResponseDto` devuelve `number | null`. Son columnas nullable, no valores de `PropertyListing`, `Development` ni edificio. No hay restricción cruzada entre superficies, ni obligatoriedad al guardar o al activar una operación.

| Campo técnico | Denominación Admin | Persistencia | Unidad | Validación actual y obligatoriedad |
| --- | --- | --- | --- | --- |
| `totalArea` | Superficie total | `Decimal? @db.Decimal(10,2)` | m² | Opcional; DTO `@IsNumber @Min(0)`; Admin 0–99.999.999,99, máximo dos decimales. No se calcula. Significado histórico de «total» no acreditado por tipo. |
| `coveredArea` | Superficie cubierta | `Decimal? @db.Decimal(10,2)` | m² | Idem superficie total; sin comparación con total. |
| `uncoveredArea` | Superficie descubierta | `Decimal? @db.Decimal(10,2)` | m² | Idem; **ya existe**, no es un campo a agregar. |
| `lotFront` | Frente | `Decimal? @db.Decimal(10,2)` | metros lineales | Idem rango/precisión Admin; DTO `@IsNumber @Min(0)`; no calcula superficie del lote. |
| `lotDepth` | Fondo | `Decimal? @db.Decimal(10,2)` | metros lineales | Idem frente; no presume parcela rectangular. |
| `rooms` | Ambientes | `Int?` | unidades | Opcional; DTO `@IsInt @Min(0)`, sin máximo explícito; Admin 0–2.147.483.647 en validación de formulario, control de captura habitual 0–999 (un histórico mayor permanece visible). |
| `bedrooms` | Dormitorios | `Int?` | unidades | Idem ambientes. |
| `bathrooms` | Baños | `Int?` | unidades | Idem ambientes; distinto de toilettes. |
| `halfBathrooms` | Toilettes | `Int?` | unidades | Idem ambientes. |
| `parkingSpaces` | Cocheras | `Int?` | plazas | Idem ambientes; es cantidad de plazas, no tipo/cobertura de cochera. |

El UI usa `NumericInput` de Mira: cantidades enteras con `AdminQuantityInput`, superficies y longitudes con coma o punto y dos decimales. `form.ts` distingue vacío (`undefined` al crear, `null` en PATCH si se vació expresamente) de **0**. La API exige números JSON y mínimo 0, pero no limita por DTO la escala decimal ni el máximo del Admin; Prisma/PostgreSQL limitan `Decimal(10,2)` y `Int`. Conservar esa discrepancia hasta un gate de contrato; no asumir que `maxLength` del input sustituye validación API. Los cinco primeros se serializan directamente, sin conversión ni suma, en `property.service.ts`; el DTO de respuesta convierte `Decimal` a `number`.

**Datos relacionados que NO son distribución:** `Property.floor String?` es el **piso de la dirección** (admite PB, entrepisos, etc.), no una cantidad. `Property.yearBuilt Int?` es el año de construcción, no niveles. `Property.condition`, orientación, disposición y luminosidad son otras características físicas. No existe `semicoveredArea`, `hectares`, `plantCount` ni `buildingFloorCount` en Property. Tampoco hay entidad Building persistida en el contrato actual. La **superficie del terreno de LAND/FIELD puede capturarse en `totalArea` con denominación contextual**, pero los valores ya guardados no acreditan automáticamente ese significado; ninguna semicubierta puede inferirse. Una característica de catálogo llamada «baño» no reemplaza `bathrooms`.

### Fotografía histórica agregada (Neon Development original, 2026-12-27)

| Tipo presente | Propiedades | `totalArea` informado | `coveredArea` informado | `uncoveredArea` / `lotFront` / `lotDepth` informados |
| --- | ---: | ---: | ---: | ---: |
| HOUSE | 729 | 6 | 6 | 0 / 0 / 0 |
| APARTMENT | 18 | 18 | 18 | 0 / 0 / 0 |
| PH | 2 | 2 | 2 | 0 / 0 / 0 |
| OFFICE | 2 | 2 | 2 | 0 / 0 / 0 |
| LAND | 2 | 2 | 0 | 0 / 0 / 0 |

Total: **753 propiedades**, 30 con `totalArea` y 28 con `coveredArea`; cero con descubierto o frente/fondo informados. En 23 de las 28 con total y cubierta, total > cubierta; en cinco, total = cubierta. No hay FIELD en esta muestra. Los dos terrenos tienen sólo total, pero **no hay procedencia que pruebe que sea superficie catastral**. No inferir semicubierta a partir de diferencias ni superficie descubierta a partir de la parcela, ni usar estos conteos para reetiquetar históricos. El listado Web, la ficha técnica y el JSON-LD consumen `totalArea` sin una distinción técnica de alcance, de modo que una reinterpretación silenciosa cambiaría su significado público.

## 2. Matriz G1 actual — alta y edición

Aplicabilidad habitual idéntica en **ambos** modos de `PropertyForm`. Leyenda `✓` = campo visible en su sección, `—` = no habitual; un valor histórico informado (incluido 0) o borrado explícitamente se muestra en **Datos adicionales**, aunque aparezca `—`. No equivale a prohibir escribir el dato por API. Orden técnico: T=`totalArea`, C=`coveredArea`, D=`uncoveredArea`, F=`lotFront`, L=`lotDepth`; A=`rooms`, Do=`bedrooms`, B=`bathrooms`, To=`halfBathrooms`, Co=`parkingSpaces`.

| Tipo | T | C | D | F | L | A | Do | B | To | Co |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| APARTMENT | ✓ | ✓ | ✓ | — | — | ✓ | ✓ | ✓ | ✓ | ✓ |
| HOUSE | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| PH | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| COUNTRY_HOUSE | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| OFFICE | ✓ | ✓ | ✓ | — | — | ✓ | — | ✓ | ✓ | ✓ |
| COMMERCIAL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ | ✓ |
| WAREHOUSE | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | ✓ | ✓ | ✓ |
| INDUSTRIAL | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | ✓ | ✓ | ✓ |
| LAND | ✓ | — | — | ✓ | ✓ | — | — | — | — | — |
| FIELD | ✓ | ✓ | ✓ | — | — | — | — | — | — | — |
| GARAGE | ✓ | ✓ | ✓ | — | — | — | — | — | — | — |
| OTHER | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

Confirmada contra los doce objetos de `PROPERTY_FIELD_APPLICABILITY`, el orden de `FIELD_GROUPS` y `field-applicability.spec.ts`. La ubicación postal (`floor`) no cambia según esta matriz. Al cambiar tipo, Admin conserva todos los valores y avisa cuando una selección deja de ser habitual; no hace limpieza ni PATCH por mera ocultación.

## 3. Matriz definitiva recomendada — para aprobación, NO activa

**Perspectiva del comprador/inquilino:** ¿qué área se transfiere o se disfruta como parte individual del inmueble y qué área es compartida? `✓` = campo opcional aplicable a **espacios propios o individualizados de esa unidad**; `—` = no habitual en la captura principal. Los valores históricos no habituales siguen accesibles. No introducir `lotArea` en esta matriz: `totalArea` es la única superficie total, con etiqueta contextual **«Superficie total»** en inmueble construido/individualizado y **«Superficie del terreno»** en LAND/FIELD. Hectáreas en Campo es unidad alternativa para **ese mismo total**, no otro número independiente. El cambio de tipo por sí solo nunca renombra la procedencia histórica ni convierte una superficie en otra.

Superficies: T=`totalArea` (etiqueta contextual); C=`coveredArea`; S=**nueva** `semiCoveredArea`; D=`uncoveredArea`, **ya existente**; F/L=`lotFront`/`lotDepth` del terreno individual cuando corresponden; ha=opción de entrada/presentación del mismo T en Campo. Todas las áreas en m² excepto la captura opcional ha; F/L en metros lineales.

| Tipo | Etiqueta T para nueva captura | T | C | S | D | F | L | ha |
| --- | --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| APARTMENT | Superficie total | ✓ | ✓ | ✓ | ✓ | — | — | — |
| HOUSE | Superficie total | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — |
| PH | Superficie total | ✓ | ✓ | ✓ | ✓ | — | — | — |
| COUNTRY_HOUSE | Superficie total | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — |
| OFFICE | Superficie total | ✓ | ✓ | ✓ | ✓ | — | — | — |
| COMMERCIAL | Superficie total | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — |
| WAREHOUSE | Superficie total | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — |
| INDUSTRIAL | Superficie total | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — |
| LAND | Superficie del terreno | ✓ | — | — | — | ✓ | ✓ | — |
| FIELD | Superficie del terreno | ✓ | — | — | — | — | — | ✓ |
| GARAGE | Superficie total | ✓ | ✓ | ✓ | ✓ | — | — | — |
| OTHER | Superficie total | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — |

F/L en COMMERCIAL/OTHER se muestra solo si la parcela corresponde individualmente al inmueble; en lotes comunes o arrendados no describe la unidad. En PH no se ofrece como habitual porque el frente/fondo suele pertenecer a la parcela compartida; un valor legado permanece visible. LAND y FIELD no muestran D por el mero hecho de ser terreno a cielo abierto: **terreno ≠ superficie descubierta de una unidad edificada**. Campo tampoco presenta «cubierta» genérica: una vivienda o instalación dentro del campo necesita pertenencia/medición específica, no absorber la hectárea de la parcela. Si la unidad declarada como OTHER es solo suelo, debe explicitarse su alcance antes de usar T como terreno; no reetiquetar automáticamente. La posibilidad de capturar área de parcela separada de T para CASA/QUINTA/industrial **se difiere** hasta acreditar el caso de usuario que necesite simultáneamente superficie total de la unidad y superficie jurídica del lote; `lotFront × lotDepth` no sustituye esa prueba.

### Ámbito propio frente a espacio común

| Tipos / ejemplo de uso | C (interior cubierto propio) | S (propio techado abierto) | D (exterior propio sin techo) | No incluir sin atribución separada |
| --- | --- | --- | --- | --- |
| APARTMENT / PH / OFFICE | Ambientes y anexos cubiertos individualizados. | Balcón o galería semicubierta de la unidad. | Patio o terraza descubierta individualizada. | Hall, azotea, jardín, terraza, cochera y pasillos comunes del edificio. Un derecho de **uso exclusivo** sobre bien común no se convierte por sí solo en propiedad privativa. |
| HOUSE / COUNTRY_HOUSE | Interior construido y anexos cubiertos propios. | Galería techada abierta y cochera semicubierta propia, si la medida pertenece al inmueble. | Patio, jardín, terraza o sector exterior propio medido. | Caminos, jardines y servicios comunes de urbanización; no confundir D con toda la parcela. |
| COMMERCIAL / WAREHOUSE / INDUSTRIAL | Local, nave, depósito u oficinas cubiertas de la unidad. | Alero, galería o dársena cubierta abierta de uso propio. | Patio, playa de maniobras, estacionamiento o carga **individualizados** a la unidad. | Playa de maniobras, muelle, acceso o estacionamiento compartidos; capacidad de cocheras no es superficie. |
| GARAGE | Superficie del espacio de estacionamiento cerrado propio. | Plaza propia semicubierta, p. ej. bajo cubierta abierta. | Plaza propia descubierta. | Rampas, circulación y playa de maniobras comunes. C/S/D clasifican **la superficie**, no multiplican el conteo de plazas. |
| LAND / FIELD | No habitual: la parcela no es «cubierta» por tener construcciones ajenas o mejoras sin medir por unidad. | No habitual. | No habitual: suelo abierto se expresa con T contextual. | Construcciones, jardines o infraestructuras comunes/terceras no se suman al total ni se registran como D por defecto. |

Una superficie **común de uso exclusivo** es jurídicamente distinta de superficie propia. Hasta modelar su régimen/atribución, no se agrega a C/S/D ni a T mediante supuestos; conservar evidencia o descripción separada según contrato aplicable. Las cifras propuestas refieren a áreas medidas del objeto individual, sin sumas de sectores superpuestos ni zonas que el anuncio no adjudica.

Distribución: A, Do, B, To y Co mantienen los significados anteriores; P=**nueva** `Cantidad de plantas del inmueble`. Ningún P corresponde a `Property.floor` ni a pisos de Building.

| Tipo | A | Do | B | To | Co | P |
| --- | :---: | :---: | :---: | :---: | :---: | :---: |
| APARTMENT | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| HOUSE | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| PH | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| COUNTRY_HOUSE | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| OFFICE | ✓ | — | ✓ | ✓ | ✓ | ✓ |
| COMMERCIAL | ✓ | — | ✓ | ✓ | ✓ | ✓ |
| WAREHOUSE | — | — | ✓ | ✓ | ✓ | ✓ |
| INDUSTRIAL | — | — | ✓ | ✓ | ✓ | ✓ |
| LAND | — | — | — | — | — | — |
| FIELD | — | — | — | — | — | — |
| GARAGE | — | — | — | — | — | — |
| OTHER | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

`P` en APARTMENT/PH/OFFICE permite unidades de varios niveles (p. ej. dúplex), **no** cantidad de pisos del edificio. En un futuro Building, los pisos del edificio serían un atributo del edificio, con su propio permiso y pertenencia; no copiarlo a todas las unidades. Campo/cochera pueden tener construcciones o niveles, pero su aplicabilidad ordinaria requiere revisión de casos reales antes de ampliar `P`. «Cantidad de plantas» es el único campo de distribución nuevo propuesto; las cinco cantidades actuales mantienen su aplicabilidad vigente. Estas matrices no cambian `field-applicability.ts` hasta aprobación e implementación.

### Evidencia comparativa local, sin trasplante de contrato

En los HTML locales: Casa/PH/Quinta/Local/Galpón usan input `*.CantidadPlantas` («Plantas»); Departamento contiene `Edificio.CantidadPisos` («Cant. de pisos»), **nivel edificio**. Departamento distingue `Departamento.SuperficieSemicubierta` y `*.SuperficieDescubierta`; Casa/Quinta tienen `*.SuperficieTerreno` además de cubierta/descubierta; Campo distingue `Campo.CantidadHectareas` y `Campo.SuperficieCubiertaCasa`. La presencia de un «Terreno» separado en Casa **evidencia** que a veces el comprador requiere simultáneamente área de parcela y superficie total construida; no prueba que todos los inmuebles deban recibir otra columna ahora. Cochera muestra Ancho/Altura; Galpón Altura del techo, Ancho/Alto de entrada y conteos de oficinas/naves; Local muestra «Superficie de planta/entrepiso/subsuelo» como mediciones descriptivas. En Departamento las longitudes de frente/fondo observadas pertenecen a `Edificio`, no a la unidad. El HTML tiene límites propios (p. ej. 0–99 para «Plantas»); **no** se adoptan como validación de Valorar sin decisión propia. «Cubierta» y «Descubierta» de una unidad no describen el lote completo por sí mismas.

**Otros candidatos detectados, fuera de la matriz base:** ancho/altura libre de cochera; altura de techo y dimensiones de acceso para WAREHOUSE/INDUSTRIAL; cantidad de oficinas/naves; superficie de depósito y medidas por planta/ambiente. Requieren definir si pertenecen a Property, Building o ambientes repetibles (DEF-07/08), su unidad, multiplicidad y valor de búsqueda antes de abrir columnas. FOT/FOS, zonificación y distancia al pavimento tienen semántica separada; no agregarlos a suma de superficies ni usar texto libre como magnitud. HOTEL y negocio/fondo no forman parte de los **12** valores actuales de `PropertyType`; no se les asigna máscara anticipadamente.

## 4. Reglas funcionales propuestas y cuestiones de aprobación

1. **Ámbito y etiqueta:** T=`totalArea` sigue siendo **un solo dato persistido**. Para nuevos inmuebles construidos: «Superficie total» de la unidad/objeto individual; incluye solo áreas propias del mismo ámbito y nivel declarado, nunca el edificio entero por ser una unidad en él. Para LAND/FIELD: «Superficie del terreno», área de la parcela incluida en esa operación (no una suma de cubierto y descubierto). Un `totalArea` histórico carece de metadato de significado: conservar su valor, etiqueta neutral «Superficie total (dato histórico)» si no se acredita alcance y la presentación Web vigente hasta decisión de compatibilidad. Ni el tipo ni la búsqueda de ubicación prueban superficie propia; una edición no reclasifica el valor anterior implícitamente.
2. **C/S/D:** superficies cubiertas, semicubiertas y descubiertas son **mediciones opcionales e independientes** de la unidad, nunca campos de terreno a cielo abierto. Galería bajo techo abierto → S, patio/jardín/terraza sin cubierta de uso propio → D, interior → C; una playa de maniobras solo se informa como D si es área individualizada de la unidad, no compartida. Plaza de cochera: C/S/D según cobertura de su superficie propia; no crear tres importes por la misma plaza. Una cubierta parcial exige áreas medidas no superpuestas; sin mensura no prorratear por porcentajes arbitrarios. Espacios comunes y bienes comunes de uso exclusivo requieren alcance jurídico propio, no se suman automáticamente a T/C/S/D.
3. **Unidades:** superficies m² hasta dos decimales; F/L metros lineales hasta dos. FIELD permite entrada **opcional en ha para el mismo T**, además de m²: 1 ha = 10.000 m²; una conversión de unidad confirmada por el usuario no es inferir otra superficie. Para persistir m² en `Decimal(10,2)` la captura actual soportaría hasta 9.999,999999 ha; proponer hasta cuatro decimales ha dentro del rango representable, o justificar ampliar **la precisión de `totalArea`**, no agregar `lotArea`. Preservar el dato/unidad de captura para relectura en ha si el contrato lo exige; una unidad de entrada nullable puede bastar si se conserva la magnitud, la precisión requerida se decide en el gate. No convertir históricos automáticamente, ni convertir cantidades rurales no acreditadas.
4. **Cantidades:** P entero opcional positivo si se informa (propuesta 1–999), `null` = no informado; no derivar de `floor` (texto) ni del conteo de pisos del edificio. Las cinco cantidades actuales aceptan 0 y `null` diferenciados y no ganan límites nuevos retroactivos. S nueva puede ser 0 explícito o `null` distinto de ausencia. Para T de terreno, 0 nuevo no representa una parcela medida: sugerir positivo si informado, sin invalidar `totalArea=0` histórico ni PATCH ajenos a superficie.
5. **Obligatoriedad:** ninguna magnitud nueva o vigente se exige al **guardar borrador** ni por mero cambio de tipo; **no** se agregan requisitos de publicación a la activación existente (propiedad activa, imagen/portada y precio principal) sin gate de checklist por tipo/listing y prueba de impacto en activos e históricos. Los campos propuestos son opcionales, salvo una eventual decisión explícita y versionada para nuevas publicaciones.
6. **Relaciones y preservación:** C/S/D pueden describir componentes de T solo si la fuente declara igual ámbito y superficies disjuntas; **no calcular T, C, S, D, área de parcela o hectáreas por resta/suma automática**, ni imponer T=C+S+D, T≥C o T=F×L a registros existentes. Una entrada explícita en ha admite conversión de **unidad** controlada sin obtener una superficie nueva por inferencia. En registros nuevos un aviso de posible inconsistencia puede ser informativo, no bloqueo automático. No limpiar históricos, inferir D desde T−C, o poner la superficie de LAND/FIELD en D. `null`, 0 y valor positivo tienen significados distintos. Cambiar de tipo o editar otra sección no modifica ninguna superficie.

**Para aprobar antes de construir:** (a) si la etiqueta contextual LAND/FIELD se activa solo para nuevos valores o para históricos auditados individualmente, y la salida Web; (b) propiedad vs derecho de uso exclusivo común en un futuro contrato; (c) precisión máxima/escala y unidad de captura ha; (d) necesidad demostrada de **dos superficies de ámbito distinto** para casa/quintas/comercio (solo entonces reconsiderar `lotArea`); (e) eventual régimen de validación informativa y ubicación futura de medidas de edificio/ambiente. Ninguna de estas cuestiones autoriza por sí sola una migración.

## 5. Impacto técnico y ruta aditiva eventual (NO ejecutar en G1-SUP-01)

| Capa | Cambios sujetos a gate posterior | Compatibilidad |
| --- | --- | --- |
| Prisma/DB | Proponer únicamente `Property.semiCoveredArea Decimal?`, `propertyPlantCount Int?` y, si se exige persistir procedencia de entrada ha, una unidad de captura nullable ligada a `totalArea`. **Reutilizar `totalArea` para terreno LAND/FIELD; no agregar `lotArea` ni `landAreaM2` en este gate.** Evaluar ampliación de precisión del mismo `totalArea` solo por rango rural acreditado. Los pisos del edificio pertenecerían a un futuro Building tenant-scoped, no a `Property.floor`. | Migración **aditiva** documentada junto a Prisma (`AGENTS.md`) solo tras aprobación; columnas NULL sin default/backfill ni reetiquetado histórico; no crear columnas de área derivada. No alterar filas, IDs, slugs o tenant. |
| API | DTO Create/Update/Response opcionales para S/P; unidad ha explícita con validación decimal y conversión de **unidad** controlada para T, sin suma ni inferencia. Separar semántica de entrada nueva por tipo de lectura antigua, permisos y aislamiento tenant actuales; revisar importaciones, filtros, read models SQL y Swagger. | POST antiguos siguen válidos; PATCH diferencial omite campos no tocados, no sobreescribe superficie de registros antiguos, no exige medida en publicación. Probar 0/null, rangos ha, cambio de tipo, unidad, tenant y PATCH ajenos. |
| Admin | Ampliar tipos y formulario G1 por tipo para S/P, etiqueta contextual de T y unidad ha solo en Campo; `NumericInput`/`AdminQuantityInput` Mira. Vista explícita de superficies propias vs comunes, datos históricos sin procedencia bajo etiqueta neutral y Datos adicionales para no habituales. | Misma UI en alta/edición, sin cambios GEO; no inferir de dimensiones ni convertir automáticamente campos legacy. UAT de 12 tipos, ownership, móvil/desktop y roles autorizados. |
| Consumidores | Auditar `apps/web` (ficha, ficha técnica, tarjetas, JSON-LD), listados/SEO e integraciones que leen `totalArea` antes de cambiar su etiqueta o exponer S/ha. | No cambiar `apps/web` en este gate; el `totalArea` histórico conserva su presentación pública hasta decisión de compatibilidad. |

Secuencia a aprobar posteriormente: baseline/inventario por ambiente y respaldo → especificación de identidad y validación → Prisma **más** migración SQL **más** documentación en el mismo cambio estructural → API compatible → Admin → pruebas de históricos/permisos → habilitación/UAT separada. No ejecutar SQL, migración, seed o escrituras de verificación durante este relevamiento. Revertir el binario no debe requerir eliminar columnas ni datos; no hacer rollback destructivo de magnitudes ya capturadas.
