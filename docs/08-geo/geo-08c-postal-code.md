# GEO-08C — Código postal manual

Decisión final: `Property.postalCode` y `Development.postalCode` son campos
opcionales y editables por el usuario. El catálogo `Locality.postalCode` conserva
sus valores históricos, pero no se utiliza para completar códigos en inmuebles,
ni se infieren equivalencias entre V1 y V2.

La búsqueda Geoapify sigue sugiriendo ubicaciones y coordenadas, sin transferir
`postcode` al contrato ni al formulario. Confirmar un resultado, arrastrar el
marcador o cambiar la localidad no cambia el código postal. En altas sólo se
guarda el valor enviado por el formulario; en ediciones, omitir `postalCode`
conserva el existente y enviarlo explícitamente permite modificarlo o vaciarlo.

Sin cambios de esquema, datos, migraciones, permisos ni catálogo geográfico.
