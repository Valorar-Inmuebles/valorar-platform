# G2-COM-03A — correcciones UAT de Propiedades

**Rama/worktree:** `feature/admin-v2-ux`, `F:/cursor/valorar-platform-admin-v2`. Continuación acotada de [G2-COM-03](g2-com-03-property-ux-report.md).

## Resultado técnico

- Causa observada: el SidePanel se monta con `createPortal` en `document.body`, por lo que no hay formularios HTML anidados; aun así, React hace ascender su evento `submit` por el árbol de componentes hasta el `onSubmit` de Propiedades. El footer vincula explícitamente su botón `form="commercial-draft-form"`. El formulario comercial compartido y el de precios detienen la propagación de su submit; el handler general además ignora eventos cuyo `target` no es el formulario general. Sus validaciones, errores, scroll y foco se mantienen independientes en alta y edición. Cancelar no guarda la propiedad; Guardar/Avanzar siguen validando el formulario general.
- El card comercial compartido usa `AdminIconButton` y `SystemIcon` para Editar (`squarePen`), Quitar borrador (`trash2`) y Más opciones (`ellipsis`). Borradores: sólo Editar y Quitar; persistidas: Editar y menú de Publicar/Retirar/Cerrar según estado/permisos, con confirmación existente para cerrar. No existe eliminación persistida autorizada en el contrato, así que no aparece una papelera para esa operación. El menú no duplica acciones directas. Botones cuadrados outline con `title` y `aria-label` de la primitive.
- El Design System documenta la independencia de formularios con portal y el patrón de acciones directas/menú para Admin; implementación inicial únicamente en Propiedades.

## Validación y UAT

Las pruebas focalizadas de interacción utilizan el SidePanel real (sin mock del portal), clic y Enter; verifican propiedad vacía + borrador comercial válido, panel inválido y foco contenido, errores previos de la propiedad preservados al cancelar, Guardar borrador/Imágenes, edición y panel de precios. Las pruebas de cards comprueban acciones por persistencia, estado y permiso, y ausencia de duplicidades. `npx vitest run lib/property --reporter=dot --silent`: **33 archivos, 220/220 pruebas aprobadas**. Typecheck Admin, ESLint focalizado Admin/icons sin warnings, build Admin y `git diff --check` aprobados. Tras reconstruir y verificar `.next/server/middleware-manifest.json`, Admin `http://localhost:3011/login` y API `http://localhost:3002/api/docs` respondieron HTTP 200. No se reconstruyó API ni se cambió su autorización temporal UAT sobre Neon Development original. Logs de Admin: `C:/Users/leomo/AppData/Local/Temp/opencode/g2-com-03a-admin-3011.{out,err}.log`.

**UAT humana:** las observaciones provienen de la UAT autenticada indicada por el operador; estas correcciones tienen verificación técnica automatizada. No se declara aprobada una nueva UAT humana sin una inspección autenticada posterior.

Sin cambios Prisma, API, reglas comerciales o `apps/web`; sin migraciones, escrituras automáticas de prueba en Neon, commit, push, merge o despliegue.
