# G1-SUP-02 — Superficies, distribución y unicidad de precios

**Continuación:** migración aplicada únicamente en Neon Development original durante G1-SUP-03 (2026-12-27), con evidencia en [`g1-sup-03-application-report.md`](g1-sup-03-application-report.md). Los estados «NO aplicado» de este documento describen el checkpoint previo.

**Estado 2026-12-27:** implementación preparada localmente en `feature/admin-v2-ux`; la migración `202612270001_property_surfaces_price_currency_unique` **NO se aplicó**. Se preservan cambios locales G1/G2 anteriores. La API/Admin nuevos requieren aplicar la migración antes de admitir escrituras con nuevos campos; no se desplegaron. No se alteró `apps/web`.

## Contrato funcional y matriz definitiva

Se conserva `totalArea` en m² para todo inmueble; en LAND/FIELD la captura nueva se titula **Superficie del terreno**, en los demás **Superficie total**. El dato anterior sin unidad explícita se presenta en Admin como «Superficie total (dato histórico; alcance sin acreditar)»; nunca se clasifica por tipo. La salida Web existente se conserva. `coveredArea`, `semiCoveredArea` y `uncoveredArea` describen áreas propias medidas, no superficies comunes; no se calculan entre sí ni desde `totalArea`, frente o fondo. Cambiar tipo nunca limpia valores, incluso cero y campos no habituales (Datos adicionales). `propertyPlantCount` es número de niveles de la unidad, no `floor` postal ni pisos de un edificio.

`✓` = opcional y habitual; `—` = no habitual, históricos permanecen editables. T=total; C=cubierta; S=semicubierta; D=descubierta; F=frente; L=fondo; ha=unidad de entrada alternativa de T; A=ambientes, Do=dormitorios, B=baños, To=toilettes, Co=cocheras, P=plantas.

| Tipo | T | C | S | D | F | L | ha | A | Do | B | To | Co | P |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| APARTMENT | ✓ | ✓ | ✓ | ✓ | — | — | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| HOUSE | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| PH | ✓ | ✓ | ✓ | ✓ | — | — | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| COUNTRY_HOUSE | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| OFFICE | ✓ | ✓ | ✓ | ✓ | — | — | — | ✓ | — | ✓ | ✓ | ✓ | ✓ |
| COMMERCIAL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ | — | ✓ | ✓ | ✓ | ✓ |
| WAREHOUSE | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | — | ✓ | ✓ | ✓ | ✓ |
| INDUSTRIAL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | — | ✓ | ✓ | ✓ | ✓ |
| LAND | ✓ | — | — | — | ✓ | ✓ | — | — | — | — | — | — | — |
| FIELD | ✓ | ✓ | — | — | — | — | ✓ | — | — | — | — | — | — |
| GARAGE | ✓ | ✓ | ✓ | ✓ | — | — | — | — | — | — | — | — | — |
| OTHER | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

FIELD cubierta opcional es la excepción aprobada respecto de la propuesta G1-SUP-01. Las cinco cantidades previas y los campos físicos mantienen sus reglas; la matriz de físicos sigue en `real-estate-v2-g1.md`. No se exigen nuevos valores para guardar ni para publicar. No se crea `lotArea` ni superficies calculadas.

## Persistencia y contrato HTTP

- `Property.totalArea Decimal(14,2)?`: m² hasta 999.999.999.999,99. Amplía `Decimal(10,2)` sin perder valores. `semiCoveredArea Decimal(10,2)?` permite cero y hasta 99.999.999,99. `propertyPlantCount Int?` admite 1–999. `totalAreaUnit PropertyAreaUnit?` (`M2`, `HA`) solo se informa al capturar `totalArea` explícitamente; NULL en legacy conserva semántica desconocida, incluso LAND/FIELD.
- POST/PATCH antiguos con `totalArea` numérico en m² siguen funcionando. FIELD acepta alternativamente `totalAreaHa` **string decimal sin miles** (1–8 enteros, hasta seis decimales); el servicio multiplica con `Prisma.Decimal` por 10.000 y persiste m² exactamente a centésimas, con unidad `HA`. No combinar ambas entradas; HA solo para FIELD. El máximo de entrada 99.999.999,999999 ha equivale exactamente al máximo m². El contrato devuelve `totalArea` numérico m², `totalAreaUnit` nullable y `totalAreaHa` string sólo para HA, sin cambiar la lectura anterior. `totalArea: null` limpia también la unidad; ausencia en PATCH no cambia superficie ni unidad. `semiCoveredArea` admite cero/null; plantas sólo positivo/null.
- Admin presenta entrada y unidad FIELD con `Select`/`NumericInput` Mira y aritmética entera para conversión; `AdminQuantityInput` recibe mínimo 1 para plantas y mínimo 0 para los conteos anteriores. El PATCH diferencial evita cambiar una superficie histórica por cambiar de tipo o editar otra sección. La visualización de nuevas mediciones ocurre en las mismas secciones de alta/edición y en Datos adicionales para valores no habituales.
- Precio: índice único PostgreSQL/Prisma `PropertyPrice_listingId_currency_key` por `(listingId,currency)`. `label` anterior permanece visible; moneda inmutable. El servicio conserva aislamiento tenant, advisory lock por listing, chequeo previo y 409; una colisión concurrente P2002 del nuevo índice también devuelve 409. Se mantiene un principal por listing, promoción y comercializaciones independientes.

## Preflight, SQL y aplicación controlada (etapa siguiente, requiere autorización separada)

1. Identificar explícitamente project `square-lab-71259415`, branch `br-hidden-mud-ach3itrr`, endpoint/host directo `ep-super-glade-ac3ywgv7.sa-east-1.aws.neon.tech`, DB `neondb`, schema `public`. Usar sólo `.env.development.local`, guard `npm run db:dev:check -w api`; confirmar que la conexión no es pooled ni endpoint productivo. No imprimir secretos.
2. Antes de ejecutar, establecer ventana de escrituras detenidas y respaldo recuperable verificado (dump custom/directo + posibilidad PITR). `npm exec -w api -- tsx scripts/property-price-readonly-audit.ts` usa `BEGIN READ ONLY`/`ROLLBACK` y verifica identidad remota; detenerse ante cualquier duplicado, sin borrar ni modificar filas. Repetir conteos y capturar checksum SQL, lista/estado de migraciones (`npm run db:dev:migrate:status -w api`; Prisma devuelve código 1 **esperable** al detectar la migración pendiente) y conteos/nulls/sumas de Property/PropertyPrice en transacción read-only. Verificar que sólo esta migración esté pendiente y que no haya migraciones fallidas.
3. Revisar `migration.sql`: `BEGIN` + lock de writers sobre precios, recheck de duplicados y `RAISE EXCEPTION` antes de DDL; widen lossless de decimal; columnas nullable sin defaults ni backfill; checks sólo sobre nuevas columnas; índice único global por listing y moneda. `COMMIT` atómico: el índice también impide duplicados de escritores ajenos al API. La creación de índice y ALTER TABLE toman locks: elegir ventana adecuada. **No ejecutar** `migrate dev`, `db push`, seeds ni DDL manual; sólo tras autorización usar `npm run db:dev:migrate:deploy -w api` con wrapper y conexión directa verificada.
4. Postflight en sólo lectura: `npm exec -w api -- tsx scripts/g1-sup-02-postflight.ts` verifica identidad, migración única, checksum, tipos/precisión, NULL/defaults, checks, índice único y cero duplicados/unidades huérfanas. Comparar además con el snapshot preflight: conteos, IDs y totales históricos idénticos, columnas nuevas NULL para los 753 registros previos; 120 precios y ninguna combinación `(listingId,currency)` repetida ni cambio de principal/moneda/listing; 45 migraciones anteriores conservadas. Repetir `migrate:status`, sin UAT de escritura automática. Otras bases/producción requieren gate propio.
5. Si falla el preflight o se detectan conflictos, **STOP**; no corregir datos automáticamente. Si falla la migración antes del COMMIT, PostgreSQL revierte todo el DDL; verificar `migrate:status` y esquema antes de reintentar (no editar una migración aplicada). Si falla postflight o la aplicación binaria, detener escrituras y restaurar desde respaldo/PITR coordinado con el operador; preferir volver a la versión de aplicación anterior compatible con columnas aditivas. Nunca `DROP COLUMN`, `migrate reset` ni eliminación de precios como rollback improvisado: datos nuevos podrían perderse.

**Evidencia read-only en Development original 2026-12-27:** 120 precios / 120 listings, cero grupos `(tenantId,listingId,currency)` duplicados. Identidad verificada por el script. No acredita ausencia futura: revalidar inmediatamente antes de aplicar.

## Validación local

- Prisma 7.10.1: `format`, `validate`, `generate` OK. `migrate:status` protegido identificó 46 migraciones en archivos y **sólo** `202612270001_property_surfaces_price_currency_unique` pendiente (código de salida 1 esperado por Prisma con migración pendiente).
- API/Admin: typechecks y builds OK; ESLint de los archivos intervenidos OK; pruebas focalizadas de conversión/DTO/tenant/patch/precios y de matriz/formulario pasaron. `git diff --check` OK. La revisión humana visual autenticada sigue correspondiendo a la etapa UAT posterior a la aplicación del esquema.
- No se ejecutó `migrate deploy`, DDL/seed/backfill, escritura UAT, commit, push ni despliegue.
