# GEO-07B.3 — preparación operativa y dry-run Development

**Histórico:** la decisión posterior GEO-07B.3-UTA adopta UTA como fuente principal.
El importador y dry-run vigentes para este gate están en
[`geo-07b3-uta-report.md`](./geo-07b3-uta-report.md); la migración pendiente
incorpora ahora también `legacyVisible` y su checksum cambió. Las cifras Georef
debajo son la ejecución anterior, no un plan de aplicación vigente.

**2026-12-17. Estado: NO-GO para aplicar ahora.** Worktree `feature/geographic-catalog-v2`, HEAD inicial `43a5f75`; sin commit/push. Migración nueva preparada, **no aplicada**. Reglas, estructura, endpoints y reproducción: [`../03-database/geo-v2-operational.md`](../03-database/geo-v2-operational.md). Fuentes locales selladas: Georef `localidades.json` SHA-256 `1513bfeacbcffe535faa552a23e0af39935c97fc2a5dd7767a4a92621f105a74` (4.028); `provincias.json` + `departamentos.json` snapshot GEO-07B.1 `48d60607036eb42468e3d681937c82b90d86a130254c2e3b035ccfa4de916020` (24 + 529); UTA XLSX `d8b2802121756c56e6f7f3502855e242db2e627327951b8ba4811e924b33d222`, proyección `5dd89f0c25f293dd2cb74103df679eb95ea3a7b10c86f32b018f663dc325c1e6` (13.521). No se consultaron nuevas fuentes.

Dry-run con identidad SQL verificada en Neon **Development** (`square-lab-71259415` / `br-hidden-mud-ach3itrr` / `ep-super-glade-ac3ywgv7` / `neondb` / `public`), conexión `default_transaction_read_only=on`, transacción repetible. [`geo-07b3-dryrun.json`](../../apps/api/resultados/geo-07b3-dryrun.json) (SHA-256 `1038482b80b5bda78d98ef34d925f26d31830f81dda71dbcb8c445fed91b7062`) contiene **24 provincias y 529 departamentos** con conteos individuales; no se invocó `--apply`. Migración `202612170001` pendiente en la base, por diseño. Antes: 20.376 localidades, todas sin departamento; 0 seleccionables V2 (columna aún no creada), 529 Department. Después **solo si se autorizasen y ejecutasen por separado migración e importación**:

| Acción prevista para 4.028 IDs Georef | Cantidad | Efecto futuro |
| --- | ---: | --- |
| `INSERT` | **570** | 570 Locality nuevas `V2_SELECTABLE`, con nuevo CUID y departamento. |
| `PROMOTE` existentes | **0** | Ningún CUID V1 tiene vínculo `VERIFIED` y departamento acreditado; solo ese caso permitiría cambiar su elegibilidad, sin tocar nombre/slug/FK. |
| `SKIP` | **0** | Primera corrida, ninguna localidad oficial ya vinculada. |
| `REVIEW` | **3.458** | 2.514 colisiones nombre/search/slug con V1; 930 categorías Entidad/Componente; 14 homónimos en fuente. No se elige automáticamente. |
| `BLOCKED`/conflictos estructurales | **0** | Ningún padre inválido en este snapshot. |
| Nuevos `GeoExternalRecord` posibles | **4.028** | Referencias separadas de identidades Valorar; solo se vincularían las 570 altas. |

**Actualmente seleccionables V2: 0. Proyección tras importación autorizada: 570** en 260 departamentos y 23 provincias; CABA 0. UTA aporta 3.811 indicios nominales con prefijo departamental comparable en provincia distinta de CABA; no convierte candidatos en equivalencias verificadas. Los parajes/asentamientos quedan fuera del importador. La segunda corrida después de una aplicación válida debería dar 0 nuevas altas, 570 `SKIP` y los demás en revisión sin duplicar referencias; esto está probado como comportamiento del motor con fixtures, **no se ejecutó una segunda importación**.

| Provincia Georef | Alta V2 proyectada | Revisión | Provincia Georef | Alta V2 proyectada | Revisión |
| --- | ---: | ---: | --- | ---: | ---: |
| 02 | 0 | 49 | 06 | 82 | 807 |
| 10 | 12 | 158 | 14 | 63 | 452 |
| 18 | 8 | 68 | 22 | 7 | 84 |
| 26 | 13 | 78 | 30 | 25 | 157 |
| 34 | 13 | 50 | 38 | 32 | 129 |
| 42 | 5 | 84 | 46 | 13 | 82 |
| 50 | 42 | 164 | 54 | 43 | 97 |
| 58 | 4 | 55 | 62 | 56 | 93 |
| 66 | 26 | 105 | 70 | 22 | 73 |
| 74 | 9 | 82 | 78 | 3 | 23 |
| 82 | 51 | 335 | 86 | 26 | 134 |
| 90 | 13 | 97 | 94 | 2 | 2 |

Los siete CUID usados por 9 Property y 1 RentalContract son «Martinez», «Olivos», «Palermo», «San fernando», «San isidro», «Tigre» y «Vicente lopez» (IDs y candidatos por departamento en GEO-07B.2B). El reporte del importador conserva sus IDs, nombres, `LEGACY_PENDING` proyectado y `departmentId=null`; **ninguno se promueve, renombra, fusiona ni recibe departamento**. CABA mantiene barrios V1 como Locality; las 49 filas Georef requieren revisión de semántica. Lanús Este/Oeste son Entidades censales y quedan en revisión; el componente «Lanús» no acredita la fila comercial V1. Tigre presenta componente y entidad homónimos; Nordelta queda como localidad comercial V1 sin referencia oficial; OSM se reserva para propuestas de barrios/subbarrios en gate posterior, con evidencia y padre acreditado, sin reprocesar PBF aquí.

## Gate siguiente

**NO-GO inmediato para escritura**: la nueva migración no está aplicada por restricción expresa, y aplicar el importador exige aprobación separada, respaldo/restauración y preflight posterior. Para avanzar: verificar checksum/status de 42/42 migraciones actuales y huellas de IDs/slugs/FKs; aprobar la migración en un gate propio y ejecutarla primero; repetir este dry-run sobre el esquema actualizado (la cifra puede cambiar); revisar nuevas opciones V1 visibles por compatibilidad, slugs/search y reporte de 529 departamentos; pedir GO explícito para aplicar únicamente las nuevas localidades simples sin promover los siete casos V1. Los selectores dependientes de seis niveles no se activan en este gate.

Validación local: Prisma `validate` y `generate` (7.8.0), typecheck API, ESLint focalizado, 19 pruebas GEO en seis suites, build habitual API/paquetes y `git diff --check` aprobaron. Se instaló el CLI Nest en un directorio temporal aislado para el build, sin cambiar dependencias versionadas. SQL GEO-07A aplicado preserva checksum `980b321e4d52026ea1ad0bf12705438f31874d37ad009da733b3020d911700a9`; el nuevo SQL, **no aplicado**, tiene checksum `7a4ec886fb69b5b258e0f2be4d253ce5e12b057f581d9a738adf9560de0c02b5`. Una segunda lectura dry-run produjo el mismo reporte sin sobrescritura.
