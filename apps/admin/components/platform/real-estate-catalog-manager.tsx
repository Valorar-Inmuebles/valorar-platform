"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AdminTable, AdminTableBody, AdminTableCell, AdminTableHead, AdminTableHeader, AdminTableRow, AdminTableState } from "@repo/ui/admin-table";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Card } from "@repo/ui/card";
import { Input } from "@repo/ui/input";
import { FilterBar } from "@repo/ui/filter-bar";
import { Select } from "@repo/ui/select";
import { SidePanel, SidePanelContent, SidePanelFooter, SidePanelHeader, SidePanelTitle } from "@repo/ui/side-panel";
import { ConfirmModal } from "@repo/ui/modal";
import { useToast } from "@repo/ui/toast";
import { CatalogNavigation } from "@/components/platform/catalog-navigation";
import { AdminCheckbox } from "@/components/shared/admin-checkbox";
import { AdminQuantityInput } from "@/components/shared/admin-quantity-input";
import { realEstateCreateAction, realEstateImpactAction, realEstateUpdateAction } from "@/lib/api/real-estate-catalog-actions";
import { CATALOG_SECTIONS, CATALOG_PATH, CATALOG_PREVIEW_PATH, catalogHref, type CatalogItem, type CatalogPage, type CatalogImpact, type CatalogPayload, type Section } from "@/lib/api/real-estate-catalog-types";
import { catalogLabel, categoryLabels, contextLabels, propertyTypeFeatures, technicalIdentifier } from "@/lib/catalog/catalog-view";
import { validateCatalogForm } from "@/lib/catalog/catalog-form";
import { catalogWritePayload } from "@/lib/catalog/catalog-payload";

const categories = ["GENERAL", "SERVICE", "ROOM", "AMENITY"].map(value => ({ value, label: categoryLabels[value] ?? value }));
const contexts = ["PROPERTY", "DEVELOPMENT", "DEVELOPMENT_TYPOLOGY", "BUILDING"];
const contextName = contextLabels;

type Props = { section: Section; data: CatalogPage; filters: Record<string, string>; groups: CatalogItem[]; sets: CatalogItem[]; types: CatalogItem[]; subtypes: CatalogItem[]; features: CatalogItem[] };
function identity(section: Section, item: CatalogItem) { return section === "types" ? item.code! : item.id!; }
const display = catalogLabel;

export function RealEstateCatalogManager({ section, data, filters, groups, sets, types, subtypes, features }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, startTransition] = useTransition();
  const [search, setSearch] = useState(filters.q ?? "");
  const [advancedOpen, setAdvancedOpen] = useState(Boolean(filters.groupId || filters.optionSetId || filters.category || filters.propertyType || filters.context || filters.isActive));
  const [selected, setSelected] = useState<CatalogItem | null | undefined>(undefined);
  const [form, setForm] = useState<CatalogPayload>({});
  const [impact, setImpact] = useState<CatalogImpact | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [error, setError] = useState("");

  function navigate(changes: Record<string, string>) {
    const query = new URLSearchParams(filters);
    for (const [key, value] of Object.entries(changes)) { if (value) query.set(key, value); else query.delete(key); }
    if (!("page" in changes)) query.delete("page");
    startTransition(() => router.push(catalogHref(section, Object.fromEntries(query))));
  }
  function open(item: CatalogItem | null) {
    if (submittingRef.current) return;
    setSelected(item); setImpact(null); setError("");
    setForm(item ? {
      name: display(item), sortOrder: item.sortOrder, isActive: item.isActive,
      isFilterable: item.isFilterable, groupId: item.groupId, optionSetId: item.optionSetId,
      propertyTypes: item.types?.map(row => row.propertyType),
      synonyms: item.synonyms?.map(row => row.term), applicability: item.applicability?.map(row => ({ ...row })),
    } : section === "features" ? { name: "", category: "GENERAL", groupId: filters.groupId || sets.find(set => set.id === filters.optionSetId)?.groupId || null, optionSetId: filters.optionSetId || null, synonyms: [], applicability: [] }
      : section === "option-sets" ? { name: "", code: "", selectionMode: "MULTIPLE", groupId: "" }
      : section === "subtypes" ? { name: "", code: "", propertyTypes: [] }
      : { name: "", code: "" });
    if (item && section !== "history") void loadImpact(item);
  }
  async function loadImpact(item: CatalogItem) {
    try {
      const result = await realEstateImpactAction(section, identity(section, item));
      if (result.ok) setImpact(result.value);
      else setError(result.message);
    } catch { setError("No se pudo consultar el impacto. Intentá de nuevo."); }
  }
  function set(key: string, value: CatalogPayload[string]) { setForm(previous => ({ ...previous, [key]: value })); setError(""); setConfirm(false); }
  function review() {
    if (submittingRef.current) return;
    if (section === "history" || selected === undefined) return;
    const payload = catalogWritePayload(section, form, selected === null, impact?.impactToken);
    const message = validateCatalogForm(section, payload, selected === null, groups, sets, types);
    if (message) { setError(message); return; }
    if (selected && !impact) { setError("Consultá el impacto antes de continuar."); return; }
    setError(""); setConfirm(true);
  }
  async function save() {
    if (submittingRef.current || !confirm || section === "history" || selected === undefined) return;
    const payload = catalogWritePayload(section, form, selected === null, impact?.impactToken);
    const message = validateCatalogForm(section, payload, selected === null, groups, sets, types);
    if (message) { setConfirm(false); setError(message); return; }
    if (selected && !impact) { setConfirm(false); setError("Consultá el impacto antes de continuar."); return; }
    submittingRef.current = true;
    setSubmitting(true); setError("");
    try {
      const result = selected
        ? await realEstateUpdateAction(section, identity(section, selected), payload)
        : await realEstateCreateAction(section, payload);
      if (!result.ok) {
        setError(result.message);
        setConfirm(false);
        if (selected && result.status === 412) void loadImpact(selected);
        return;
      }
      setConfirm(false);
      setSelected(undefined);
      router.refresh(); // Refresh the current URL, including search filters and page.
      toast.success(selected ? "Registro actualizado" : "Registro creado");
    } catch { setConfirm(false); setError("No se pudo conectar con el servidor. Conservamos tus cambios para que puedas reintentar."); }
    finally { submittingRef.current = false; setSubmitting(false); }
  }
  const groupOptions = [{ value: "", label: "Todos los grupos" }, ...groups.map(item => ({ value: item.id!, label: display(item) }))];
  const typeOptions = [{ value: "", label: "Todos los tipos" }, ...types.map(item => ({ value: item.code!, label: display(item) }))];
  const setOptions = [{ value: "", label: "Sin conjunto" }, ...sets.filter(item => item.groupId === form.groupId).map(item => ({ value: item.id!, label: display(item) }))];

  return <div className="space-y-5">
    <CatalogNavigation section={section} />
    {section === "features" && <p className="text-sm text-muted">Las 44 características existentes conservan el comportamiento anterior (LEGACY). La aplicabilidad configurada es informativa y aún no restringe las asignaciones.</p>}
    {section !== "history" && <FilterBar className="admin-ui-toolbar"
      search={<form className="flex items-center gap-2" onSubmit={event => { event.preventDefault(); navigate({ q: search.trim() }); }}><Input type="search" aria-label="Buscar por nombre o identificador" placeholder="Buscar por nombre o identificador…" value={search} maxLength={100} onChange={event => setSearch(event.target.value)} /><Button type="submit" variant="secondary">Buscar</Button></form>}
      moreFilters={section === "features" || section === "subtypes" || section === "option-sets" ? <Button type="button" variant={advancedOpen ? "primary" : "outline-primary"} aria-expanded={advancedOpen} onClick={() => setAdvancedOpen(open => !open)}>Más filtros</Button> : undefined}
      onClearAll={Object.keys(filters).some(key => key !== "limit") ? () => { setSearch(""); startTransition(() => router.push(catalogHref(section))); } : undefined}
      activeFilters={Object.entries(filters).filter(([key, value]) => key !== "limit" && key !== "page" && Boolean(value)).map(([key, value]) => ({ id: key, label: `${{ q: "Búsqueda", groupId: "Grupo", optionSetId: "Conjunto", propertyType: "Tipo", context: "Contexto", category: "Categoría", isActive: "Estado" }[key] ?? key}: ${key === "groupId" ? groups.find(item => item.id === value)?.name ?? value : key === "optionSetId" ? sets.find(item => item.id === value)?.name ?? value : key === "propertyType" ? types.find(item => item.code === value)?.label ?? value : value}`, onRemove: () => { if (key === "q") setSearch(""); navigate({ [key]: "" }); } }))}
    />}
    {advancedOpen && section !== "history" && <Card className="space-y-3 p-4" aria-label="Filtros avanzados">
      {section === "subtypes" && <label className="block max-w-xs text-sm">Tipo de inmueble<Select options={typeOptions} value={filters.propertyType ?? ""} onChange={propertyType => navigate({ propertyType })} /></label>}
      {section === "option-sets" && <label className="block max-w-xs text-sm">Grupo<Select options={groupOptions} value={filters.groupId ?? ""} onChange={groupId => navigate({ groupId })} /></label>}
      {section === "features" && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="text-sm">Grupo<Select options={groupOptions} value={filters.groupId ?? ""} onChange={groupId => navigate({ groupId, optionSetId: "" })} /></label>
        <label className="text-sm">Contexto<Select options={[{ value: "", label: "Todos" }, ...contexts.map(value => ({ value, label: contextName[value] ?? value }))]} value={filters.context ?? ""} onChange={context => navigate({ context, ...(context !== "PROPERTY" ? { propertyType: "" } : {}) })} /></label>
        <label className="text-sm">Tipo de inmueble<Select options={typeOptions} value={filters.propertyType ?? ""} disabled={Boolean(filters.context && filters.context !== "PROPERTY")} onChange={propertyType => navigate({ propertyType, context: propertyType ? "PROPERTY" : filters.context ?? "" })} /></label>
        <label className="text-sm">Conjunto<Select options={[{ value: "", label: "Todos" }, ...sets.filter(item => !filters.groupId || item.groupId === filters.groupId).map(item => ({ value: item.id!, label: display(item) }))]} value={filters.optionSetId ?? ""} onChange={optionSetId => { const set = sets.find(item => item.id === optionSetId); navigate({ optionSetId, ...(set ? { groupId: set.groupId ?? "" } : {}) }); }} /></label>
        <label className="text-sm">Estado<Select options={[{ value: "", label: "Todos" }, { value: "true", label: "Activo" }, { value: "false", label: "Inactivo" }]} value={filters.isActive ?? ""} onChange={isActive => navigate({ isActive })} /></label>
        <label className="text-sm">Categoría histórica<Select options={[{ value: "", label: "Todas" }, ...categories]} value={filters.category ?? ""} onChange={category => navigate({ category })} /></label>
      </div>}
    </Card>}
    <div className="flex items-center justify-between gap-3 text-sm text-muted"><span role="status">{data.total} registros · página {data.page} de {Math.max(1, Math.ceil(data.total / data.limit))}{pending ? " · Actualizando…" : ""}</span>{section !== "types" && section !== "history" && <Button onClick={() => open(null)}>Crear</Button>}</div>
    <AdminTable className="admin-ui-table" aria-busy={pending}><AdminTableHead><AdminTableRow><AdminTableHeader>{section === "history" ? "Fecha" : "Nombre"}</AdminTableHeader><AdminTableHeader>{section === "history" ? "Entidad" : "Relaciones"}</AdminTableHeader><AdminTableHeader>{section === "history" ? "Cambio" : "Estado"}</AdminTableHeader><AdminTableHeader>Acciones</AdminTableHeader></AdminTableRow></AdminTableHead>
      <AdminTableBody>{data.items.length ? data.items.map((item, index) => <AdminTableRow key={item.id ?? item.code ?? index}>
        <AdminTableCell>{section === "history" ? new Date(item.createdAt!).toLocaleString("es-AR") : display(item)}</AdminTableCell>
        <AdminTableCell>{section === "history" ? CATALOG_SECTIONS.find(entry => entry.value === item.entityKind)?.label ?? "Catálogo" : section === "features" ? <>{item.group?.name ?? "Sin grupo"}{item.optionSet && <span className="block text-xs text-muted">{item.optionSet.name}</span>}{item.applicability?.filter(row => row.isActive).length ?? 0} aplicaciones configuradas</> : section === "subtypes" ? <>{item.types?.length ?? 0} tipos <Link prefetch={false} className="block text-xs font-medium text-primary underline" href={catalogHref("types")}>Ver tipos</Link></> : section === "option-sets" ? <>{item.group?.name ?? "Sin grupo"} · {item.selectionMode === "SINGLE" ? "Selección única" : "Selección múltiple"}<Link prefetch={false} className="block text-xs font-medium text-primary underline" href={catalogHref("features", { optionSetId: item.id! })}>{features.filter(feature => feature.optionSetId === item.id).length} características · Ver detalle</Link></> : section === "types" ? <><Link prefetch={false} className="block text-xs font-medium text-primary underline" href={catalogHref("subtypes", { propertyType: item.code! })}>{subtypes.filter(subtype => subtype.types?.some(type => type.propertyType === item.code)).length} subtipos · Administrar</Link><Link prefetch={false} className="block text-xs font-medium text-primary underline" href={catalogHref("features", { context: "PROPERTY", propertyType: item.code! })}>{propertyTypeFeatures(features, item.code!).length} características · Ver detalle</Link><Link prefetch={false} className="block text-xs font-medium text-primary underline" href={`${CATALOG_PATH}/${CATALOG_PREVIEW_PATH}?propertyType=${encodeURIComponent(item.code!)}`}>Vista previa</Link></> : section === "groups" ? <><Link prefetch={false} className="block text-xs font-medium text-primary underline" href={catalogHref("features", { groupId: item.id! })}>{features.filter(feature => feature.groupId === item.id).length} características · Administrar</Link><Link prefetch={false} className="block text-xs font-medium text-primary underline" href={catalogHref("option-sets", { groupId: item.id! })}>{sets.filter(set => set.groupId === item.id).length} conjuntos · Administrar</Link></> : "Organización visual"}</AdminTableCell>
        <AdminTableCell>{section === "history" ? item.action === "CREATE" ? "Alta" : "Edición" : <Badge variant={item.isActive ? "success" : "warning"}>{item.isActive ? "Activo" : "Inactivo"}</Badge>}</AdminTableCell>
        <AdminTableCell>{section === "history" ? <Button variant="secondary" onClick={() => open(item)}>Ver cambio</Button> : <Button variant="secondary" onClick={() => open(item)}>Ver / editar</Button>}</AdminTableCell>
      </AdminTableRow>) : <AdminTableState colSpan={4} state="empty" title={Object.keys(filters).some(key => key !== "limit") ? "No hay coincidencias" : "No hay registros"} />}</AdminTableBody>
    </AdminTable>
    <div className="flex justify-end gap-2"><Button variant="secondary" disabled={data.page <= 1 || pending} onClick={() => navigate({ page: String(data.page - 1) })}>Anterior</Button><Button variant="secondary" disabled={data.page * data.limit >= data.total || pending} onClick={() => navigate({ page: String(data.page + 1) })}>Siguiente</Button></div>
    <SidePanel open={selected !== undefined} onClose={() => { if (!submitting) setSelected(undefined); }}>
      <SidePanelHeader><SidePanelTitle>{section === "history" ? "Detalle del cambio" : selected ? `Editar ${display(selected)}` : "Nuevo registro"}</SidePanelTitle></SidePanelHeader>
      <SidePanelContent className="space-y-4">
        {section === "history" && selected ? <div className="space-y-4 text-sm"><p>Entidad: {selected.entityKind} · {selected.entityId}</p><p>Operación: {selected.action}</p><p>Fecha: {new Date(selected.createdAt!).toLocaleString("es-AR")}</p><h3 className="font-semibold">Antes</h3><pre className="overflow-auto rounded bg-muted p-3">{JSON.stringify(selected.before, null, 2)}</pre><h3 className="font-semibold">Después</h3><pre className="overflow-auto rounded bg-muted p-3">{JSON.stringify(selected.after, null, 2)}</pre></div> : <>
          <label className="block text-sm">Denominación<Input value={String(form.name ?? "")} maxLength={120} onChange={event => set("name", event.target.value)} /></label>
          {section !== "history" && <details className="rounded-lg border border-border p-3 text-sm"><summary className="cursor-pointer font-medium">Información técnica</summary><p className="mt-2 text-muted">{section === "types" ? "Código del tipo" : section === "features" ? "Identificador permanente (slug)" : "Código permanente"}: <code className="break-all text-foreground">{selected ? selected.code ?? selected.slug ?? selected.id : technicalIdentifier(String(form.name ?? ""), section) || "Se generará desde el nombre"}</code></p><p className="mt-1 text-muted">Los identificadores existentes no se modifican.</p></details>}
          {(section === "types" || section === "subtypes" || section === "groups" || section === "features") && <AdminQuantityInput label="Orden" value={form.sortOrder == null ? "" : String(form.sortOrder)} max={100000} onChange={value => set("sortOrder", value === "" ? undefined : Number(value))} disabled={submitting} />}
          {!selected && section === "features" && <label className="block text-sm">Categoría histórica<Select options={categories} value={String(form.category ?? "GENERAL")} onChange={value => set("category", value)} /></label>}
          {(section === "features" || section === "option-sets") && <label className="block text-sm">Grupo *<Select options={[{ value: "", label: "Seleccionar grupo" }, ...groupOptions.slice(1)]} value={String(form.groupId ?? "")} onChange={value => { setForm(previous => ({ ...previous, groupId: value || null, optionSetId: null })); setError(""); setConfirm(false); }} /></label>}
          {section === "option-sets" && !selected && <label className="block text-sm">Modo de selección<Select options={[{ value: "SINGLE", label: "Única" }, { value: "MULTIPLE", label: "Múltiple" }]} value={String(form.selectionMode ?? "MULTIPLE")} onChange={value => set("selectionMode", value)} /></label>}
          {section === "features" && <><label className="block text-sm">Conjunto de opciones<Select options={setOptions} value={String(form.optionSetId ?? "")} onChange={value => set("optionSetId", value || null)} /></label><label className="block text-sm">Sinónimos (uno por línea)<textarea className="w-full rounded-lg border border-border p-2" rows={3} value={(form.synonyms as string[] ?? []).join("\n")} onChange={event => set("synonyms", event.target.value.split("\n").map(term => term.trim()).filter(Boolean))} /></label>
            <div className="space-y-2 text-sm"><p className="font-semibold">Aplicabilidad configurada</p><p className="text-muted">Metadatos; las reglas activas permanecen en modo histórico.</p>{contexts.map(context => <div key={context} className="space-y-1 rounded-lg border p-2"><strong>{contextName[context]}</strong>{(context === "PROPERTY" ? types.map(type => ({ key: type.code!, label: display(type) })) : [{ key: "", label: "General" }]).map(({ key, label }) => {
              const rows = form.applicability as Array<{ context: string; propertyType: string | null; isActive: boolean }> ?? [];
              const checked = rows.some(row => row.context === context && row.propertyType === (key || null) && row.isActive);
               return <label key={key} className="flex items-center gap-2"><AdminCheckbox checked={checked} onChange={event => set("applicability", [...rows.filter(row => !(row.context === context && row.propertyType === (key || null))), { context, propertyType: key || null, isActive: event.target.checked }])} />{label}</label>;
             })}</div>)}</div><label className="flex items-center gap-2 text-sm"><AdminCheckbox checked={Boolean(form.isFilterable)} onChange={event => set("isFilterable", event.target.checked)} />Disponible en filtros</label></>}
           {section === "subtypes" && <div className="space-y-2 text-sm"><p className="font-semibold">Tipos relacionados (los vínculos existentes se conservan)</p>{types.map(type => <label key={type.code} className="flex items-center gap-2"><AdminCheckbox disabled={Boolean(selected?.types?.some(row => row.propertyType === type.code))} checked={(form.propertyTypes as string[] ?? []).includes(type.code!)} onChange={event => set("propertyTypes", event.target.checked ? [...(form.propertyTypes as string[] ?? []), type.code!] : (form.propertyTypes as string[] ?? []).filter(code => code !== type.code))} />{display(type)}</label>)}</div>}
           <label className="flex items-center gap-2 text-sm"><AdminCheckbox checked={form.isActive !== false} onChange={event => set("isActive", event.target.checked)} />Disponible para nuevas selecciones</label>
          {selected && <Card className="space-y-2 p-3 text-sm"><h3 className="font-semibold">Impacto global (sin datos de otros tenants)</h3>{impact ? <p>{impact.properties} propiedades / asignaciones · {impact.developments} emprendimientos · {impact.typologies} tipologías · {impact.features ?? 0} características · {impact.optionSets ?? 0} conjuntos · {impact.subtypes ?? 0} subtipos</p> : <p>Consultando impacto…</p>}<Button variant="secondary" onClick={() => void loadImpact(selected)}>Actualizar impacto</Button></Card>}
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        </>}
      </SidePanelContent>
       <SidePanelFooter><Button variant="secondary" disabled={submitting} onClick={() => { setSelected(undefined); setError(""); }}>Cerrar</Button>{section !== "history" && <Button disabled={submitting || Boolean(selected && !impact)} onClick={review}>{submitting ? "Guardando…" : "Revisar y guardar"}</Button>}</SidePanelFooter>
    </SidePanel>
     <ConfirmModal open={confirm} onClose={() => { if (!submittingRef.current) setConfirm(false); }} title="Confirmar cambio de catálogo" description={impact ? `Impacto: ${impact.properties} propiedades / asignaciones, ${impact.developments} emprendimientos, ${impact.typologies} tipologías. Las referencias históricas se conservarán.` : "Se creará un registro global del catálogo."} confirmLabel={submitting ? "Guardando…" : "Guardar cambio"} loading={submitting} onConfirm={() => void save()} />
  </div>;
}
