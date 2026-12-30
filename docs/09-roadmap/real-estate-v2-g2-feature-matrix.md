# VAL-FUNC-G2 — matriz de características existentes y referencias

Estado: **reorganización de las 44 características aprobada (G2-D03/D04/D05), metadatos inicializados exclusivamente en Neon Development con `ruleState=LEGACY`; reglas nuevas todavía inertes**. Resultado: [`real-estate-v2-g2-initialization-report.md`](real-estate-v2-g2-initialization-report.md). Fuente de catálogo: `apps/api/prisma/seed-features.ts` y consulta `BEGIN READ ONLY`/`ROLLBACK` protegida sobre Neon **Development** (`ep-super-glade-ac3ywgv7`, `neondb`); 44 IDs y slugs encontrados, 181 asignaciones Property en 16 tenants, 0 Development, 0 Typology, 0 `value` no nulos allí. Los IDs son **del ambiente inspeccionado**, no claves portables para seed; usar `slug` para cotejar cada ambiente, preservar su `id`. Ninguna fila de este inventario se copió de Argenprop. Otras bases pueden contener features adicionales o asignaciones diferentes: comparar inventario antes de cualquier backfill.

Referencias **externas de solo lectura**: `../valorar-geo-lab/referencias/argenprop/formularios/GetPropertyView-*.htm` (Casa, Departamento, PH, Cochera, Hotel, Fondo de comercio, Oficina, Galpón, Local, Campo, Quinta y Terreno) y JSON homónimos. `CASA.json`/`DEPARTAMENTO.json` son **listas de subtipos**, no catálogos de features; `HOTEL.json`/`FONDO_DE_COMERCIO.json` están vacíos. Las etiquetas HTML son evidencia de vocabulario, no aprobación ni semántica transferible; conservamos los slugs propios. «Baños» en HTML es un **contador** y no justifica convertir la feature homónima en número. Abreviaturas de tipos de referencia: C casa, A departamento, PH, G cochera, H hotel, B negocio/fondo, O oficina, W galpón, L local, F campo, Q quinta, T terreno. `*` = tipo de propiedad actual sin nueva limitación, G = sólo GARAGE **para nuevas selecciones propuestas**; si una asignación fuera de G existe en otro ambiente, se retiene. Contextos: P Property, D Development, U DevelopmentTypology. I = casilla individual; S = opción única por conjunto; M = múltiples opciones por conjunto. Los contextos y tipos indicados son **candidatos**, no reglas aplicadas: hoy P admite catálogo general; D admite GENERAL/SERVICE/AMENITY y U sólo ROOM + whitelist. `P,D`/`P,U` propuestos no eliminan legados fuera de contexto. `n` = número de asignaciones P en Development; cada fila tiene D=U=0 en la foto consultada.

| ID Development (slug — nombre; categoría vigente) | Grupo propuesto | Tipo / contexto candidato; modo | Referencia HTML, sinónimo o duplicidad a resolver | Historial P `n`; decisión |
| --- | --- | --- | --- | --- |
| `cmudkzfss0006ewus37syukhz` `apto-credito` — Apto crédito; GENERAL | Características generales | * / P; I | Condición comercial; no fusionar con estado de listing | 92; definir visibilidad comercial |
| `cmudkzfv80007ewuserrfmjha` `apto-profesional` — Apto profesional; GENERAL | Características generales | * / P,D; I | A/O/PH; permiso de uso, no subtipo | 6; validar D |
| `cmudkzfwc0008ewusegj2gk5c` `uso-comercial` — Uso comercial; GENERAL | Características generales | * / P,D; I | Distinguir destino de inmueble vs giro comercial B | 1; validar D |
| `cmudkzfxg0009ewusaeo67ryf` `acepta-permuta` — Acepta permuta; GENERAL | Características generales | * / P; I | Condición comercial, no feature física | 1; evaluar salida futura sin borrar |
| `cmudkzfyn000aewusuq8mo6mt` `cochera-fija` — Cochera fija; GENERAL | Características generales | G / P; M? | A/G; posible set «asignación fija/móvil» | 0; resolver exclusividad |
| `cmudkzfzp000bewusthihy9ys` `cochera-movil` — Cochera móvil; GENERAL | Características generales | G / P; M? | A/G; alternativa a fija, no necesariamente a cubierta | 0; resolver exclusividad |
| `cmudkzg0s000cewus4jxaqmkh` `cochera-superior` — Cochera superior; GENERAL | Características generales | G / P; I? | Sin equivalencia exacta; «superior» no equivale a nivel PB | 0; aclarar significado |
| `cmudkzg1w000dewus1cxd2t9f` `cochera-cubierta` — Cochera cubierta; GENERAL | Características generales | G / P; M | A/G; cobertura de una o más cocheras | 0; set cobertura MULTIPLE |
| `cmudkzg2x000eewusvmj2du6o` `cochera-semicubierta` — Cochera semicubierta; GENERAL | Características generales | G / P; M | A/G; cobertura de una o más cocheras | 0; set cobertura MULTIPLE |
| `cmudkzg41000fewus1zznew8z` `cochera-descubierta` — Cochera descubierta; GENERAL | Características generales | G / P; M | A/G; cobertura de una o más cocheras | 0; set cobertura MULTIPLE |
| `cmudkzg53000gewus8gwfqwht` `cochera-planta-baja` — Cochera planta baja (PB); GENERAL | Características generales | G / P; M | Posición, distinta de cobertura y modalidad | 0; set ubicación MULTIPLE |
| `cmudkzg65000hewusco0k9wlj` `cochera-subsuelo` — Cochera subsuelo; GENERAL | Características generales | G / P; M | Posición, distinta de cobertura | 0; set ubicación MULTIPLE |
| `cmudkzg7b000iewusxn4f9sx1` `agua-corriente` — Agua corriente; SERVICE | Servicios | * / P,D; I | C/A/PH/H/O/W/L/F/Q/T; no confundir «agua caliente» | 2; mantener |
| `cmudkzg8e000jewuspaohl8on` `gas-natural` — Gas natural; SERVICE | Servicios | * / P,D; I | C/A/PH/H/O/W/L/F/Q/T; distinto de gas envasado | 4; mantener |
| `cmudkzg9f000kewusodgrxdcr` `gas-envasado` — Gas envasado; SERVICE | Servicios | * / P,D; I | C/A/PH/H/O/W/F/Q/T; coexistencia con natural a evaluar | 0; mantener |
| `cmudkzgai000lewusmb42tdm0` `cloacas` — Cloacas; SERVICE | Servicios | * / P,D; I | HTML «Agua cloaca» no es identidad confirmada | 2; validar sinónimo |
| `cmudkzgbl000mewus2pvs0jld` `internet` — Internet; SERVICE | Servicios | * / P,D; I | C/A/PH/H/O/W/L/Q; «Cable/Videocable» no es sinónimo | 2; mantener |
| `cmudkzgcm000newusup3c99x1` `electricidad` — Electricidad; SERVICE | Servicios | * / P,D; I | C/A/PH/H/O/W/L/F/Q/T; «Luz eléctrica» posible alias | 1; validar alias |
| `cmudkzgh0000rewus8dqc8uwm` `living` — Living; ROOM | Ambientes | * / P,U; I | C/A/PH/Q; «Living comedor» **no** equivalencia automática | 3; mantener |
| `cmudkzgi2000sewuste29dp3z` `comedor` — Comedor; ROOM | Ambientes | * / P,U; I | C/A/PH/B/Q; «comedor diario» distinto | 1; mantener |
| `cmudkzgj4000tewusgrak20tz` `cocina` — Cocina; ROOM | Ambientes | * / P,U; I | C/A/PH/H/B/O/L/Q; kitchenette distinta | 1; mantener |
| `cmudkzgmg000wewusdec5eydv` `lavadero` — Lavadero; ROOM | Ambientes | * / P,U; I | C/A/PH/H/Q; Laundry/Lavandería no alias automático | 1; mantener |
| `cmudkzgnj000xewus5gcz0kv4` `jardin` — Jardín; ROOM | Ambientes | * / P; I | A/H/L; «Jardín frente»/«Jardín fondo» no reemplazan feature | 6; definir contexto |
| `cmudkzgom000yewuslqlgio1d` `patio` — Patio; ROOM | Ambientes | * / P,U; I | C/A/PH/L/Q; whitelist U actual | 4; mantener |
| `cmudkzgpq000zewusx4dfefyd` `balcon` — Balcón; ROOM | Ambientes | * / P,U; I | C/A/PH/H/L/Q; HTML «Balcon» alias ortográfico | 4; mantener |
| `cmudkzgqu0010ewusd367y3x0` `terraza` — Terraza; ROOM | Ambientes | * / P,U; I | C/A/PH/O/L/Q; whitelist U actual | 1; mantener |
| `cmudkzgdr000oewusqgji8dr3` `banos` — Baños; ROOM | Ambientes | * / P,U; I | C/A/PH/B/O/W/L/Q; **HTML usa número**, `value` legacy no se tipa por analogía | 0; revisar duplicidad con `Property.bathrooms` |
| `cmudkzget000pewus8kuxcpcp` `bano-en-suite` — Baño en Suite; ROOM | Ambientes | * / P,U; I | Diferenciar atributo de suite/contador | 0; mantener |
| `cmudkzgfw000qewus7zcqixxi` `toilette` — Toilette; ROOM | Ambientes | * / P,U; I | C/A/PH/O/Q; contador `halfBathrooms` no es esta asignación | 0; revisar duplicidad |
| `cmudkzgk9000uewusmbsayzp8` `escritorio` — Escritorio; ROOM | Ambientes | * / P,U; I | A/PH; «Estudio» puede ser concepto distinto | 0; mantener |
| `cmudkzgld000vewus83odw8u0` `dependencia` — Dependencia; ROOM | Ambientes | * / P,U; I | C/A/PH/Q; «Dependencia de servicio» no es sinónimo probado | 0; mantener |
| `cmudkzgry0011ewusx3b26id7` `baulera` — Baulera; ROOM | Ambientes | * / P,U; I | C/A/PH/G/O/L/Q; whitelist U actual; no modifica categoría técnica | 0; conservar |
| `cmudkzgt30012ewusjtj6bumr` `pileta` — Pileta; AMENITY | Amenities | * / P,D; I | C/A/PH/H/O/Q; «piscina» alias posible | 7; validar alias |
| `cmudkzgu60013ewusg6080btt` `parrilla` — Parrilla; AMENITY | Amenities | * / P,D; I | A; «Instalación parrilla» no identidad confirmada | 6; definir contexto |
| `cmudkzgv90014ewusfjh0hogg` `quincho` — Quincho; AMENITY | Amenities | * / P,D; I | C/Q; no fusionar con salón de fiestas | 3; mantener |
| `cmudkzgwg0015ewus8bea75dw` `seguridad-24h` — Seguridad 24h; AMENITY | Seguridad | * / P,D; I | «Seguridad/Vigilancia» genérico **no** equivale a 24h | 6; alias no automático |
| `cmudkzgxk0016ewus04s8udty` `portero` — Portero; AMENITY | Seguridad | * / P,D; I | Portero físico vs portero eléctrico: ambiguo | 2; precisar nombre |
| `cmudkzgyn0017ewusjyqvg1fu` `aire-acondicionado` — Aire acondicionado; AMENITY | Equipamiento | * / P,D; I | HTML central/individual; no forzar variantes como sinónimos | 5; variantes futuras |
| `cmudkzgzq0018ewusbpdeykv3` `calefaccion` — Calefacción; AMENITY | Instalaciones | * / P,D; I | C/A/PH/H/O/L/Q; radiante/central distintas | 2; conservar grupo |
| `cmudkzh0t0019ewuseuk3p568` `ascensor` — Ascensor; AMENITY | Instalaciones | * / P,D; I | C/A/PH/H/O/Q; edificio vs propiedad; no asignar Building sin DEF-07 | 6; validar nivel |
| `cmudkzh1w001aewuspf68uako` `gimnasio` — Gimnasio; AMENITY | Amenities | * / P,D; I | A/H/O; servicio compartido o privado según contexto | 4; mantener |
| `cmudkzh30001bewusuyv4bmlm` `sum` — SUM; AMENITY | Amenities | * / P,D; I | «Salón de usos múltiples» sinónimo candidato, no «salón de fiestas» automáticamente | 4; validar alias |
| `cmudkzh42001cewusyjbuyw29` `amoblado` — Amoblado; AMENITY | Equipamiento | * / P; I | C/A/PH/Q; no es condición de precio | 1; validar contexto |
| `cmudkzh57001dewus0v2gttnb` `acepta-mascotas` — Acepta mascotas; AMENITY | Características generales | * / P; I | HTML «Permite mascotas» (C/A/PH); condición de uso comercial, no equipamiento | 3; aprobar alias/contexto |

**Cobertura:** 44 filas `PropertyFeature` del inventario (12 GENERAL, 6 SERVICE, 14 ROOM, 12 AMENITY). Baulera queda en **Ambientes**, calefacción en **Instalaciones** y condiciones comerciales temporalmente en **Características generales**. **Accesibilidad** y **Características constructivas** permanecen vacíos hasta aprobar candidatas. «Portero» y «Cochera superior» se mantienen sin reinterpretación. Las filas son **existentes**, no ampliaciones; grupo, sets, sinónimos y aplicabilidad son metadatos previstos, no asignaciones actuales.

## Aplicabilidad por tipo: 44 filas y Hotel evaluado

La matriz siguiente **no activa validaciones**: se preparan metadatos inertes (`ruleState=LEGACY`) hasta que API/consumidores y verificación por ambiente autoricen `ENFORCED`. `U` = universal entre los 12 tipos actuales; `R` = restringida para nuevas selecciones según lista; `C` = clasificación pendiente y **se conserva el comportamiento vigente**, con sugerencia entre paréntesis que no se persiste como prohibición. Códigos: `HS` HOUSE, `AP` APARTMENT, `PH`, `OF` OFFICE, `CM` COMMERCIAL, `WH` WAREHOUSE, `IN` INDUSTRIAL, `LD` LAND, `FD` FIELD, `GA` GARAGE, `CH` COUNTRY_HOUSE, `OT` OTHER; `HT` HOTEL evaluado pero aún **sin valor enum ni regla persistida**. `+HT` indica candidatura para Hotel; `HT?` requiere contrato de Hotel. D = Development y T = DevelopmentTypology; las categorías/whitelist actuales siguen controlando altas hasta la activación explícita. No se aplican reglas de Property a Development porque no tiene `PropertyType`. La falta de tipología en esta tabla **no borra asignaciones anteriores**.

| Slug existente | Estado y tipos Property propuestos | Hotel | Contextos propuestos | Modalidad y condición histórica |
| --- | --- | --- | --- | --- |
| `apto-credito` | C (HS AP PH OF CM WH IN LD FD GA CH OT) | HT? | P | I; condición comercial, sin restringir aún |
| `apto-profesional` | R: HS AP PH OF CM CH OT | HT? | P,D | I; mantener referencias fuera de regla |
| `uso-comercial` | C (CM OF WH IN LD HS AP PH CH OT) | HT? | P,D | I; no equiparar a transferencia de negocio |
| `acepta-permuta` | C (todos) | HT? | P | I; condición comercial temporal |
| `cochera-fija` | R: GA | — | P | M (asignación), no SINGLE sobre toda la propiedad |
| `cochera-movil` | R: GA | — | P | M (asignación), puede coexistir si hay varias cocheras |
| `cochera-superior` | C (GA) | — | P | I; significado no comprobado, sin set |
| `cochera-cubierta` | R: GA | — | P | M (cobertura), permite cocheras distintas |
| `cochera-semicubierta` | R: GA | — | P | M (cobertura), sin exclusividad global |
| `cochera-descubierta` | R: GA | — | P | M (cobertura), sin exclusividad global |
| `cochera-planta-baja` | R: GA | — | P | M (ubicación), independiente de cobertura |
| `cochera-subsuelo` | R: GA | — | P | M (ubicación), independiente de modalidad |
| `agua-corriente` | U | +HT | P,D | I |
| `gas-natural` | U | +HT | P,D | I; no excluir automáticamente gas envasado |
| `gas-envasado` | U | +HT | P,D | I |
| `cloacas` | U | +HT | P,D | I; alias «Agua cloaca» no aprobado |
| `internet` | U | +HT | P,D | I |
| `electricidad` | U | +HT | P,D | I; sinónimo inequívoco «Luz eléctrica» |
| `banos` | C (HS AP PH OF CM WH IN CH OT) | HT? | P,T | I; `Property.bathrooms`/contador distinto, no derivar |
| `bano-en-suite` | R: HS AP PH CH OT | HT? | P,T | I |
| `toilette` | C (HS AP PH OF CM WH IN CH OT) | HT? | P,T | I; `Property.halfBathrooms` distinto |
| `living` | R: HS AP PH CH OT | HT? | P,T | I |
| `comedor` | R: HS AP PH CH OT | +HT | P,T | I; no fusionar «comedor diario» |
| `cocina` | R: HS AP PH OF CM CH OT | +HT | P,T | I |
| `escritorio` | R: HS AP PH OF CM CH OT | HT? | P,T | I; estudio puede ser distinto |
| `dependencia` | R: HS AP PH CH OT | HT? | P,T | I |
| `lavadero` | R: HS AP PH CH OT | +HT | P,T | I; Laundry/Lavandería distinto |
| `jardin` | R: HS AP PH CH FD OT | +HT | P | I; jardín privado vs compartido |
| `patio` | R: HS AP PH CH CM OT | HT? | P,T | I |
| `balcon` | R: HS AP PH CH OF CM OT | +HT | P,T | I; «Balcon» normalización ortográfica |
| `terraza` | R: HS AP PH CH OF CM OT | HT? | P,T | I |
| `baulera` | R: HS AP PH CH OF CM GA OT | HT? | P,T | I; grupo Ambientes |
| `pileta` | R: HS AP PH CH FD OT | +HT | P,D | I; «Piscina» sinónimo inequívoco |
| `parrilla` | R: HS AP PH CH FD OT | HT? | P,D | I |
| `quincho` | R: HS AP PH CH FD OT | HT? | P,D | I |
| `seguridad-24h` | U | +HT | P,D | I; no equiparar «Seguridad» genérica |
| `portero` | C (HS AP PH OF CM WH IN LD FD GA CH OT) | HT? | P,D | I; persona/equipo ambiguo |
| `aire-acondicionado` | U | +HT | P,D | I; central e individual pueden coexistir |
| `calefaccion` | U | +HT | P,D | I; grupo Instalaciones |
| `ascensor` | R: HS AP PH OF CM WH IN CH OT | +HT | P,D | I; nivel edificio futuro DEF-07 |
| `gimnasio` | R: HS AP PH OF CM CH OT | +HT | P,D | I |
| `sum` | R: HS AP PH OF CM CH OT | HT? | P,D | I; «Salón de usos múltiples» alias inequívoco |
| `amoblado` | R: HS AP PH OF CM CH OT | HT? | P | I |
| `acepta-mascotas` | C (HS AP PH OF CM CH OT) | HT? | P | I; «Permite mascotas» alias inequívoco, regla comercial pendiente |

Los ocho slugs `cochera-*` conservan su categoría `GENERAL` y selección múltiple actual: sets propuestos `GARAGE_ALLOCATION` (`fija`, `movil`), `GARAGE_COVERAGE` (`cubierta`, `semicubierta`, `descubierta`) y `GARAGE_LOCATION` (`planta-baja`, `subsuelo`), **los tres MULTIPLE** a nivel propiedad; las dimensiones no se reemplazan entre sí. «Superior» queda individual y pendiente. Una futura entidad Cochera permitiría `SINGLE` **por cochera individual**, no por Property con varias plazas. Opciones SINGLE de techo/piso quedan sólo como candidatas hasta aprobar identidad y cardinalidad. Histórico incompatible se identifica comparando regla efectiva, sin borrar el vínculo ni su `value`.

## Ampliaciones y nuevas candidatas, separadas del inventario

| Candidato | Evidencia de referencia | Decisión antes de alta |
| --- | --- | --- |
| `acceso-movilidad-reducida` (Accesibilidad) | C/A; la referencia distingue acceso físico | Candidata nueva, evaluar contexto P/D y comprobación de duplicados fuera de Development. |
| `montacargas`, `grupo-electrogeno` (Instalaciones) | W/O/H; atributos de equipamiento pesado | Candidatas nuevas, determinar pertenencia inmueble/edificio y si ya existen en otros ambientes. |
| `tipo-techo-*` (Características constructivas) | W/PH ofrecen varias opciones | Candidata de set SINGLE sólo tras definir dominio y cobertura, no copiar todas las variantes. |
| `hotel-habitaciones`, `hotel-estrellas`, `hotel-plazas`, `fondo-recaudacion-mensual` | H/B en HTML como **números**, no casillas | **No crear `PropertyFeature`** para esos datos: pertenecen al estudio de campos tipados y unidades/precisión de DEF-03/11. |
| Subtipos `Estándar`, `Piso`, `Semipiso`, `Dúplex`, `Tríplex`, `Loft`, `Penthouse`, `Chalet`, `Cabaña` | JSON C/A sólo contiene opciones análogas; «PH»/«Casa quinta» allí no son subtipos aquí | Son **subtipos de DEF-02**, no features. Códigos locales estables; «Estándar» no se backfillea. |

No se cargará ninguna candidata hasta aprobación de identidad, grupo, tipos, contextos, cardinalidad y efecto sobre filtros. Revisar colisiones de alias por idioma/acentos antes de publicar búsqueda; el texto de terceros no constituye una asignación ni un registro histórico de Valorar.

### Referencias completas: opciones concretas sin importación automática

Se revisaron los **13 HTML** `GetPropertyView-*.htm` y los **13 JSON** de formularios en `F:/cursor/valorar-geo-lab/referencias/argenprop/formularios` (la ruta solicitada `C:/cursor/...` se corresponde en este entorno con `F:/cursor/...`). Sólo `CASA.json` y `DEPARTAMENTO.json` tienen opciones (subtipos); los otros 11 JSON están vacíos. Los HTML de Casa/Departamento/PH/Quinta/Oficina muestran pisos, Galpón/PH/Casa/Quinta muestran techos; Hotel y Fondo muestran además campos estructurados. El vocabulario HTML se transcribe como evidencia, **no** como seeds aprobados.

| Conjunto candidato | Valores literales encontrados | Aplicabilidad y decisión |
| --- | --- | --- |
| Techo Galpón | Techo de astori; de bovedilla; de cabriada; de chapa; de dos agua; de fibrocemento; de galvanizado; de hormigón; de losa; de parabólico; de tinglado; de zinc | WAREHOUSE; INDUSTRIAL sólo previa corroboración. Material, geometría y estructura están **mezclados**, por tanto no forman aún un único set SINGLE; «astori» requiere definición. |
| Techo PH/Casa/Quinta | Techo de chapa; de losa; de pizarra; de teja; de teja colonial; de teja francesa | PH, HOUSE, COUNTRY_HOUSE. Teja colonial/francesa son variantes; no duplicar el material general sin reglas de jerarquía. |
| Tipo de piso | Piso de alfombra; de baldosa; de cerámicos; de cerámicos y baldosas; de flotante y cerámicos; de goma; de madera; de parquet; de pinotea; de porcelanato; de roble eslavonia; de vinilo | Casa, Departamento, PH, Oficina y Quinta. Varias superficies pueden coexistir en un inmueble; `MULTIPLE` por propiedad o `SINGLE` **por ambiente** futuro, no exclusión global ahora. |
| Acceso a cochera | Acceso ascensor; acceso horizontal; acceso rampa fija; acceso rampa móvil | Referencia Cochera; instalación/accesibilidad, opción candidata separada de asignación/cobertura/ubicación, no seed. |
| Rasgos rurales/comerciales/industriales | «Distancia al pavimento», «Cantidad de hectáreas», «Zonificación», «Fot», «Fos», «Metros de la esquina», «Altura del techo», «Ancho de la entrada», «Alto de la entrada», «Recaudación mensual» | Medidas/texto estructurado con unidades/precisión o datos comerciales de DEF-03/11; **no** `PropertyFeature`. «FOT» no equivale a una opción boolean. |
| Hotel | «Habitaciones», «Estrellas», «Plazas», «Pisos», «Personal», «Cubiertos», «Habita. por piso», «Rentabilidad anual»; amenidades «Gimnasio», «Pileta», «Sauna», «Restaurant», «Grupo electrogeno» | Las primeras son cantidades/porcentajes o comercio estructurado; las últimas son candidatas de catálogo sólo si no existen (`gimnasio`, `pileta` ya existen). No asignar capacidad hotelera a `value String?`. |
| Instalaciones/equipamiento industrial | Galpón: «Balanza», «Bombeador», «Caldera», «Fuerza motriz», «Gas industrial», «Grua», «Motores», «Porton», «Tanque de agua», «Tanque de incendio», «Refrigeración» | Candidatos separados por significado en Instalaciones/Equipamiento/Seguridad, validar por WAREHOUSE/INDUSTRIAL; «Montacargas» y «Grupo electrogeno» son las únicas altas entre estos tres aprobadas para evaluación. «Portón corredizo/levadizo» son variantes, no sinónimos de Portero. |
| Ambientes/comercio | Local: «Altillo», «Archivo», «Azotea», «Bar», «Depósito», «Vestuario», «Entrepiso», «Sotano», «Boxes»; Fondo: «Depósito», «Entrepiso», «Planta», «Vestidor» | Ambientes candidatos sin trasladar automáticamente a Property; un negocio puede no tener inmueble (DEF-11). «Baño»/«Baños» no reemplaza `bathrooms`. |
| Instalaciones/servicios comerciales | Local: «Agua caliente central», «Ascensores de servicios», «Ascensores pricipales» [sic], «Doble circulación», «Limpieza», «Conmutador» | Distintas de `ascensor`/`agua-corriente`; normalizar ortografía si se aprueban. «Agua cloaca» no se fusiona sin evidencia con `cloacas`. |
| Agro/rural y accesibilidad de suelo | Campo/Terreno: «Aguadas», «Alambrado perimetral», «Arboleda», «Bebedero», «Bretes», «Corral», «Forestación», «Haras», «Mangas», «Molino», «Potrero», «Tambo», «Tratamiento de efluentes», «Pendiente plana/empinada/moderada/muy empinada», «Costa al lago/mar/río» | Candidatos rurales, topografía y costa en dimensiones distintas; clasificar pertenencia terreno vs actividad. «Ganadería»/«Agricultura» y «Agrícola/Frutícola/Forestal/Ganadero/Granja/Harás/Mixto/Tambo» son actividades o subtipos posibles, no automáticamente features. |
| Hotel: subtipos y servicios | «Hotel», «Hotel alojamiento», «Hotel familiar», «Hotel hostería», «Hotel pasajeros», «Hotel posada», «Hotel resort»; «Bar», «Biblioteca», «Laundry», «Lavanderia», «Limpieza», «Ropa de cama», «Toallas», «Juegos para chicos», «Sauna», «Restaurant», «Salón público», «Vestuario» | Subtipos candidatos sólo para un futuro HOTEL enum; prestaciones y ambientes no duplican `lavadero`, `gimnasio`, `pileta` ni los campos estructurados de capacidad. |

Las **tres candidatas aprobadas para evaluación** se identifican antes de cualquier seed: `acceso-movilidad-reducida` (nombre «Acceso para personas con movilidad reducida», grupo Accesibilidad, `GENERAL` legacy compatible, `I`, `P` HOUSE/APARTMENT/PH/OFFICE/COMMERCIAL/COUNTRY_HOUSE y `D` condicionado a acceso común; Hotel candidato), `montacargas` (grupo Instalaciones, `AMENITY` técnico compatible, `I`, P WAREHOUSE/INDUSTRIAL/COMMERCIAL/OFFICE, D según infraestructura común, Hotel pendiente) y `grupo-electrogeno` (nombre «Grupo electrógeno», grupo Instalaciones, `AMENITY` técnico compatible, `I`, P WAREHOUSE/INDUSTRIAL/OFFICE/COMMERCIAL/HOUSE/HOTEL candidato, D cuando sea común). Los tres slugs se verifican contra **cada ambiente** antes de alta; la categoría de los nuevos no reinterpreta categorías legacy. La aprobación de evaluar estas identidades **no autoriza sembrarlas** hasta validar su nivel P/D y la coexistencia con catálogo local.

Sinónimos de búsqueda inequívocos propuestos por `featureId` existente (no nuevas features): `pileta` ↔ «piscina», `electricidad` ↔ «luz eléctrica», `sum` ↔ «salón de usos múltiples», `acepta-mascotas` ↔ «permite mascotas», `balcon` ↔ «balcón» (normalización). No fusionar «seguridad» con `seguridad-24h`, «portero» con portero eléctrico, «calefacción» con un sistema específico, «living comedor» con living/comedor, «cocina kitchenette» con cocina, ni «montacargas» con ascensor. La búsqueda normalizada debe resolver colisiones antes de habilitarse.
