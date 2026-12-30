# ADMIN-UX — tooltips de acciones sólo con icono

**Rama:** `feature/admin-v2-ux`. Relevamiento transversal de componentes y rutas `apps/admin` por JSX (`button`, `Button`, `Link`, `AdminIconButton` y `AdminIconLink`), controles del kit `packages/ui/src` y Design System. La representación no cambia según rol; se conserva visibilidad y autorización existente para SU, Tenant Admin y Agente. Ninguna consulta o acción de negocio modificada.

## Inventario y tratamiento

| Área/pantallas revisadas | Controles de icono | Solución |
| --- | --- | --- |
| Propiedades: listado, header, cards de Comercialización, publicaciones, precios, filtros, formularios, SidePanels y galería | Acciones en filas/card, menú de operación, ampliación/orden/reordenación de fotos, diálogos, filtros y fecha | `AdminIconButton`/`AdminIconLink`; `Tooltip` en controles aislados, kit y galería. |
| Emprendimientos/Tipologías: listados, detalle, formularios y galerías | Galería compartida, cierres de SidePanel/modal, filtros, fechas | Tooltip compartido en UI Kit y galería. Las acciones de tablas son botones **con texto**. |
| Alquileres: contratos, detalle, vencimientos, obligaciones, conceptos, personas | Flechas del mes, filtros/chips, fechas, cierre de paneles | Tooltip en flechas y primitives; acciones textuales sin tooltip redundante. |
| Comunicaciones: vistas de atención, historial, recepción y configuración | Filtros, fechas, cierre de paneles/avisos | Tooltip de primitives compartidas. Botones operativos de texto conservados. |
| Usuarios, roles y permisos, perfil | Editar/menú en usuarios; avatar de perfil, navegación; iconos de matriz de permisos | `AdminIconButton`/Tooltip en acciones. Matriz de permisos = **indicadores no interactivos** (sin tooltip de acción). Visibilidad de contraseña = botón con texto. |
| Tenants y catálogos geográfico/inmobiliario | Navegación colapsada, filtros/chips, cierres y fechas | Tooltip compartido; tablas y formularios tienen acciones con texto. Contexto SU conservado. |
| Layout, dashboard y configuración | Header (sidebar, ancho, búsqueda, avatar), navegación colapsada, búsqueda global, menús y avisos | Tooltip en actions de icono y enlaces sin texto; navegación expandida/dashboards con texto quedan sin tooltip redundante. |
| Primitives `@repo/ui` presentes en Admin | `SidePanel`, `Modal`, `Toast`, `CopyInput`, `FilterChip`, `DatePicker`, `EditableCombobox`, `SearchCombobox` | Tooltip del kit, sin cambiar sus acciones ni su DOM interactivo. Select, paginación y botones de ordenamiento **tienen texto visible**. |

`Tooltip` del ejemplo del repositorio se normalizó como primitive de UI Kit de **texto plano**: portal con posicionamiento y ajuste de viewport, hover retardado, foco inmediato y descripción accesible. `AdminIconButton` y `AdminIconLink` eliminan `title` nativo. Galería y navegación colapsada también dejan de depender de `title`. Se evita duplicar tooltips sobre botones con texto e iconos decorativos.

## Validación y UAT

**Resultado técnico:** pruebas focalizadas UI **37/37** (tooltip, overlays, combobox y primitives) y Admin **10/10** (icon-only en menú, cards de Comercialización, SidePanels). Regresión de Propiedades completada. Typecheck Admin y UI aprobados; build Admin completado. ESLint UI completo y Admin sobre los archivos de este gate aprobaron con cero warnings; ESLint Admin completo tiene **4 warnings preexistentes**, sin errores (variable sin usar en página de características de emprendimiento, dependencia de hook en tipologías, `<img>` de avatar y variable de entorno fuera de `turbo.json`); comprobación Admin completa de errores con `eslint . --quiet` aprobada. `git diff --check` aprobado (Git advierte conversión LF/CRLF en este worktree Windows). API `:3002/api/docs` y Admin `:3011/login` responden HTTP 200 tras la reconstrucción; manifest de middleware presente.

**UAT visual:** pendiente: el navegador de escritorio no está conectado a esta sesión. No se ha revisado visualmente el Admin autenticado por rol ni los viewports. La prueba DOM no equivale a inspección humana.

**Seguimiento de servicio:** el arranque inicial en background de `:3011` terminó tras el chequeo HTTP. Se comprobó la caída, se verificó `BUILD_ID` y se reinició como proceso independiente (`node next start --port 3011`, PID 33160); `/login` volvió a responder HTTP 200 y el puerto quedó escuchando. API `:3002/api/docs` continuó en HTTP 200.

Sin cambios de Prisma, API, `apps/web` ni base de datos; sin migraciones, commit, push, merge ni despliegue.
