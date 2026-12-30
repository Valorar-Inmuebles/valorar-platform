"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AdminTable, AdminTableBody, AdminTableCell, AdminTableHead, AdminTableHeader, AdminTableRow, AdminTableState } from "@repo/ui/admin-table";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Card } from "@repo/ui/card";
import { DropdownMenu } from "@repo/ui/dropdown-menu";
import { EditableCombobox, type EditableComboboxOption } from "@repo/ui/editable-combobox";
import { Input } from "@repo/ui/input";
import { FilterBar } from "@repo/ui/filter-bar";
import { Select } from "@repo/ui/select";
import { SidePanel, SidePanelContent, SidePanelFooter, SidePanelHeader, SidePanelTitle } from "@repo/ui/side-panel";
import { ConfirmModal } from "@repo/ui/modal";
import { useToast } from "@repo/ui/toast";
import { Tabs } from "@repo/ui/tabs";
import { geoCatalogOptionsAction, geoCatalogImpactAction, geoCatalogCreateAction, geoCatalogUpdateAction } from "@/lib/api/geo-catalog-actions";
import type { CatalogImpact } from "@/lib/api/geo-catalog";
import { CATALOG_TABS, type CatalogItem, type CatalogLevel, type CatalogPage } from "@/lib/api/types/geo-catalog";
import { formatGeoLabel } from "@/lib/geo/format-label";

type Filters = Record<string, string>;
const catalogPath = "/plataforma/catalogo-geografico";
const hierarchy: Array<{ level: CatalogLevel; id: string; label: string }> = [
  { level: "countries", id: "countryId", label: "País" },
  { level: "provinces", id: "provinceId", label: "Provincia" },
  { level: "departments", id: "departmentId", label: "Partido / Departamento / Comuna" },
  { level: "localities", id: "localityId", label: "Localidad / Barrio CABA" },
  { level: "neighborhoods", id: "neighborhoodId", label: "Barrio / Zona" },
];

function parentName(item: CatalogItem, level: CatalogLevel) {
  if (level === "provinces") return item.country?.name;
  if (level === "departments") return item.province?.name;
  if (level === "localities") return item.department?.name
    ? `${item.province?.name} · ${item.department.name}` : item.province?.name;
  if (level === "neighborhoods") return item.department?.name ? `${item.province?.name} · ${item.department.name}` : item.locality?.name && formatGeoLabel(item.locality.name);
  if (level === "subneighborhoods") return item.locality?.name ? formatGeoLabel(item.locality.name) : item.neighborhood?.name && formatGeoLabel(item.neighborhood.name);
  return "—";
}

function displayName(item: CatalogItem, level: CatalogLevel): string {
  return level === "localities" || level === "neighborhoods" || level === "subneighborhoods"
    ? formatGeoLabel(item.name) : item.name;
}

function communeLabel(item: { name: string; localities?: Array<{ name: string }> }): string {
  const barrios = item.localities?.map((locality) => formatGeoLabel(locality.name)) ?? [];
  return barrios.length ? `${item.name} · ${barrios.join(", ")}` : item.name;
}

function sourceLabel(source: string): string {
  return ({ UTA: "UTA", GEOREF: "Georef", MANUAL_GCBA: "Gobierno de la Ciudad de Buenos Aires",
    LEGACY: "Catálogo histórico", VALORAR_MANUAL: "Alta manual de Valorar" } as Record<string, string>)[source] ?? source;
}

export function GeoCatalogManager({ level, data, filters, ready }: { level: CatalogLevel; data: CatalogPage; filters: Filters; ready: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, startTransition] = useTransition();
  const [search, setSearch] = useState(filters.q ?? "");
  const [advancedOpen, setAdvancedOpen] = useState(level !== "countries");
  useEffect(() => { setSearch(filters.q ?? ""); }, [filters.q]);
  const [selected, setSelected] = useState<CatalogItem | null>(null);
  const [impact, setImpact] = useState<CatalogImpact | null>(null);
  const [impactError, setImpactError] = useState(false);
  const [formMode, setFormMode] = useState<"create" | "edit" | null>(null);
  const [formName, setFormName] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [saving, setSaving] = useState(false);
  const [statusTarget, setStatusTarget] = useState<CatalogItem | null>(null);
  const [statusImpact, setStatusImpact] = useState<CatalogImpact | null>(null);
  const [statusError, setStatusError] = useState(false);
  const impactSerial = useRef(0);
  const caba = filters.provinceIdName?.toLocaleLowerCase("es-AR") === "capital federal";
  const effectiveLevel: CatalogLevel = caba && level === "neighborhoods" ? "localities"
    : caba && level === "subneighborhoods" ? "neighborhoods" : level;
  const editable = ready && (effectiveLevel === "localities" || effectiveLevel === "neighborhoods" || effectiveLevel === "subneighborhoods") && filters.catalog !== "V1";
  const parentReady = effectiveLevel === "localities" ? Boolean(filters.provinceId && filters.departmentId)
    : effectiveLevel === "neighborhoods" ? Boolean(filters.localityId) : Boolean(filters.neighborhoodId);

  useEffect(() => {
    if (!statusTarget) return;
    let active = true;
    geoCatalogImpactAction(effectiveLevel, statusTarget.id).then((value) => {
      if (active) setStatusImpact(value);
    }).catch(() => { if (active) setStatusError(true); });
    return () => { active = false; };
  }, [statusTarget, effectiveLevel]);

  function openForm(mode: "create" | "edit", item?: CatalogItem) {
    if (mode === "edit" && item) setSelected(item);
    setFormName(item?.name ?? "");
    setPostalCode(item?.postalCode ?? "");
    setFormMode(mode);
  }

  async function submitForm() {
    if (!formName.trim() || saving) return;
    setSaving(true);
    try {
      if (formMode === "create") {
        await geoCatalogCreateAction(effectiveLevel, { name: formName.trim(),
          ...(effectiveLevel === "localities" ? { provinceId: filters.provinceId, departmentId: filters.departmentId, postalCode: postalCode.trim() } :
            effectiveLevel === "neighborhoods" ? { localityId: filters.localityId } : { neighborhoodId: filters.neighborhoodId }) });
      } else if (selected) {
        await geoCatalogUpdateAction(effectiveLevel, selected.id, { name: formName.trim(),
          ...(effectiveLevel === "localities" ? { postalCode: postalCode.trim() } : {}) });
      }
      toast.success(formMode === "create" ? "Registro creado" : "Registro actualizado");
      setFormMode(null); setSelected(null); router.refresh();
    } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo guardar el registro"); }
    finally { setSaving(false); }
  }

  async function changeStatus() {
    if (!statusTarget || saving || !statusImpact) return;
    setSaving(true);
    try {
      await geoCatalogUpdateAction(effectiveLevel, statusTarget.id, { isActive: !statusTarget.isActive });
      toast.success(statusTarget.isActive ? "Registro desactivado" : "Registro activado");
      setStatusTarget(null); router.refresh();
    } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo cambiar el estado"); }
    finally { setSaving(false); }
  }

  function showDetails(item: CatalogItem) {
    const serial = ++impactSerial.current;
    setSelected(item);
    setImpact(null);
    setImpactError(false);
    void geoCatalogImpactAction(effectiveLevel, item.id)
      .then((result) => { if (serial === impactSerial.current) setImpact(result); })
      .catch(() => { if (serial === impactSerial.current) setImpactError(true); });
  }

  function navigate(changes: Filters, resetPage = true) {
    const params = new URLSearchParams({ ...filters, level });
    for (const [key, value] of Object.entries(changes)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    if (resetPage) params.delete("page");
    startTransition(() => router.push(`${catalogPath}?${params}`));
  }

  const tabIndex = CATALOG_TABS.findIndex((tab) => tab.value === level);
  const required = level === "countries" ? [] : hierarchy.slice(0, tabIndex);
  const activeFilters = level === "localities" && filters.catalog === "V1"
    ? required.filter((item) => item.level !== "departments")
    : caba && level === "neighborhoods" ? required.filter((item) => item.level !== "localities")
    : caba && level === "subneighborhoods" ? required.filter((item) => item.level !== "neighborhoods")
    : required;
  const last = activeFilters.at(-1);
  const parentId = last ? filters[last.id] : "";

  useEffect(() => {
    if (level === "countries" || filters.countryId) return;
    let active = true;
    void geoCatalogOptionsAction("countries", "", "").then((options) => {
      if (active && options.length === 1) selectParent(0, { value: options[0]!.id, label: options[0]!.name });
    }).catch(() => { /* The combobox can still load options on demand. */ });
    return () => { active = false; };
    // The only-option lookup runs when the selected country or tab changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, filters.countryId]);

  function parentFor(nextLevel: CatalogLevel, next: Filters) {
    if (nextLevel === "provinces") return next.countryId ?? "";
    if (nextLevel === "departments") return next.provinceId ?? "";
    if (nextLevel === "localities") return next.catalog === "V1" ? next.provinceId ?? "" : next.departmentId ?? "";
    if (nextLevel === "neighborhoods") return caba ? next.departmentId ?? "" : next.localityId ?? "";
    if (nextLevel === "subneighborhoods") return caba ? next.localityId ?? "" : next.neighborhoodId ?? "";
    return "";
  }

  function selectParent(index: number, option: EditableComboboxOption | null) {
    const field = activeFilters[index];
    if (!field) return;
    const changes: Filters = { [field.id]: option?.value ?? "", [`${field.id}Name`]: option?.label ?? "" };
    for (const dependent of hierarchy.slice(hierarchy.indexOf(field) + 1)) {
      changes[dependent.id] = "";
      changes[`${dependent.id}Name`] = "";
    }
    changes.parentId = parentFor(level, { ...filters, ...changes });
    navigate(changes);
  }

  return <div className="space-y-5">
    <Tabs ariaLabel="Niveles del catálogo geográfico" value={level} items={CATALOG_TABS.map((tab) => ({ ...tab }))}
       onChange={(value) => { setSearch(""); setAdvancedOpen(value !== "countries"); navigate({ level: value, parentId: parentFor(value as CatalogLevel, filters), q: "" }); }} />
    {!ready && <p className="text-sm text-muted">Consulta global. Altas, ediciones y cambios de estado disponibles tras aplicar la migración GEO-09.</p>}
    <FilterBar className="admin-ui-toolbar" search={<form className="flex items-center gap-2" onSubmit={(event) => { event.preventDefault(); navigate({ q: search.trim() }); }}><Input type="search" aria-label={caba && level === "departments" ? "Buscar por comuna o barrio" : "Buscar por nombre"} value={search} onChange={(event) => setSearch(event.target.value)} placeholder={caba && level === "departments" ? "Número de comuna o nombre del barrio" : "Buscar por nombre…"} maxLength={100} /><Button type="submit" variant="secondary">Buscar</Button></form>}
      moreFilters={<Button type="button" variant={advancedOpen ? "primary" : "outline-primary"} aria-expanded={advancedOpen} onClick={() => setAdvancedOpen(open => !open)}>Más filtros</Button>}
      onClearAll={filters.q || activeFilters.some(field => filters[field.id]) || filters.catalog === "V1" ? () => { setSearch(""); startTransition(() => router.push(`${catalogPath}?level=${level}`)); } : undefined}
      activeFilters={[...(filters.q ? [{ id: "q", label: `Búsqueda: ${filters.q}`, onRemove: () => { setSearch(""); navigate({ q: "" }); } }] : []), ...activeFilters.flatMap((field, index) => filters[field.id] ? [{ id: field.id, label: `${field.label}: ${filters[`${field.id}Name`] || filters[field.id]}`, onRemove: () => selectParent(index, null) }] : []), ...(filters.catalog === "V1" ? [{ id: "catalog", label: "Catálogo histórico V1", onRemove: () => navigate({ catalog: "V2" }) }] : [])]} />
    {advancedOpen && <Card className="space-y-4 p-4" aria-label="Filtros adicionales">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {activeFilters.map((field, index) => {
          const ancestor = activeFilters[index - 1];
          const ancestorId = ancestor ? filters[ancestor.id] ?? "" : "";
           return <EditableCombobox key={`${level}-${field.id}-${ancestorId}`} label={field.label} placeholder={`Buscar ${field.label.toLowerCase()}`}
             preserveOrder={caba && field.level === "departments"}
            value={filters[field.id] ? { value: filters[field.id]!, label: filters[`${field.id}Name`] || filters[field.id]! } : null}
            disabled={Boolean(ancestor && !ancestorId)}
            onChange={(option) => selectParent(index, option)}
            loadOptions={async (q) => (await geoCatalogOptionsAction(field.level, ancestorId, q))
              .map((item) => ({ value: item.id, label: field.level === "departments" && caba
                ? communeLabel(item) : field.level === "localities" || field.level === "neighborhoods"
                  ? formatGeoLabel(item.name) : item.name }))} />;
        })}
      </div>
      <div className="flex flex-wrap items-end gap-3">
         {level === "localities" && <label className="flex flex-col gap-1 text-sm">Catálogo
           <Select options={[{ value: "V2", label: "Seleccionables V2" }, { value: "V1", label: "Históricas V1 (consulta)" }]} value={filters.catalog === "V1" ? "V1" : "V2"}
             onChange={(catalog) => { setSearch(""); navigate({ catalog, parentId: parentFor(level, { ...filters, catalog }), departmentId: catalog === "V1" ? "" : filters.departmentId ?? "", departmentIdName: catalog === "V1" ? "" : filters.departmentIdName ?? "", q: "" }); }} />
         </label>}
      </div>
    </Card>}
    <div className="flex items-center justify-between gap-3 text-sm text-muted">
      <span role="status">{data.total.toLocaleString("es-AR")} registros · página {data.page} de {Math.max(1, Math.ceil(data.total / data.limit))}</span>
      <div className="flex items-center gap-3">{pending && <span>Actualizando…</span>}
        {editable && <Button type="button" disabled={!parentReady} onClick={() => openForm("create")}>Nueva entidad</Button>}
      </div>
    </div>
    <AdminTable className="admin-ui-table" aria-busy={pending}>
      <AdminTableHead><AdminTableRow>
        <AdminTableHeader direction={filters.sort !== "createdAt" ? (filters.direction === "desc" ? "desc" : "asc") : null}
          onSort={() => navigate({ sort: "name", direction: filters.sort !== "createdAt" && filters.direction !== "desc" ? "desc" : "asc" })}>Nombre</AdminTableHeader>
        <AdminTableHeader>Entidad superior</AdminTableHeader>
        <AdminTableHeader>Estado</AdminTableHeader>
        <AdminTableHeader>Origen</AdminTableHeader>
        <AdminTableHeader direction={filters.sort === "createdAt" ? (filters.direction === "desc" ? "desc" : "asc") : null}
          onSort={() => navigate({ sort: "createdAt", direction: filters.sort === "createdAt" && filters.direction !== "desc" ? "desc" : "asc" })}>Alta</AdminTableHeader>
        <AdminTableHeader>Acciones</AdminTableHeader>
      </AdminTableRow></AdminTableHead>
      <AdminTableBody>{data.items.length ? data.items.map((item) => <AdminTableRow key={item.id}>
        <AdminTableCell className="font-medium">{displayName(item, level)}
          {caba && level === "departments" && item.localities && item.localities.length > 0 && <span className="block text-xs font-normal text-muted">Barrios: {item.localities.map((locality) => formatGeoLabel(locality.name)).join(", ")}</span>}
          <span className="block text-xs font-normal text-muted">{item.slug}</span></AdminTableCell>
        <AdminTableCell>{parentName(item, level)}</AdminTableCell>
        <AdminTableCell>{item.isActive === undefined
          ? <Badge variant="neutral">{item.catalogStatus === "LEGACY_PENDING" ? "Histórica V1" : item.catalogStatus === "V2_SELECTABLE" ? "Seleccionable V2" : "Sin estado configurable"}</Badge>
          : <Badge variant={item.isActive ? "success" : "warning"}>{item.isActive ? "Activo" : "Inactivo"}</Badge>}</AdminTableCell>
        <AdminTableCell>{item.provenance.length ? [...new Set(item.provenance.map((source) => sourceLabel(source.source)))].join(", ") : item.catalogStatus === "LEGACY_PENDING" ? "Catálogo histórico" : "Sin referencia"}</AdminTableCell>
        <AdminTableCell>{new Date(item.createdAt).toLocaleDateString("es-AR")}</AdminTableCell>
        <AdminTableCell><DropdownMenu ariaLabel={`Acciones de ${displayName(item, level)}`} trigger="⋯" items={[
          { id: "details", label: "Ver detalle e impacto", onSelect: () => showDetails(item) },
          ...(editable ? [
            { id: "edit", label: "Editar", onSelect: () => openForm("edit", item) },
            { id: "status", label: item.isActive ? "Desactivar" : "Activar", onSelect: () => { setStatusImpact(null); setStatusError(false); setStatusTarget(item); } },
          ] : []),
        ]} /></AdminTableCell>
      </AdminTableRow>) : <AdminTableState colSpan={6} state="empty" title={filters.q || parentId ? "Sin resultados para estos filtros" : "Todavía no hay registros en este nivel"} />}</AdminTableBody>
    </AdminTable>
    <div className="flex justify-end gap-2">
      <Button type="button" variant="secondary" disabled={pending || data.page <= 1} onClick={() => navigate({ page: String(data.page - 1) }, false)}>Anterior</Button>
      <Button type="button" variant="secondary" disabled={pending || data.page * data.limit >= data.total} onClick={() => navigate({ page: String(data.page + 1) }, false)}>Siguiente</Button>
    </div>
    <SidePanel open={Boolean(selected)} onClose={() => { impactSerial.current++; setSelected(null); }}>
       <SidePanelHeader><SidePanelTitle>{selected ? displayName(selected, level) : "Detalle"}</SidePanelTitle></SidePanelHeader>
      <SidePanelContent><dl className="space-y-3 text-sm">
        <div><dt className="font-medium">ID</dt><dd className="break-all">{selected?.id}</dd></div>
         <div><dt className="font-medium">Slug</dt><dd>{selected?.slug}</dd></div>
         {caba && level === "departments" && selected?.localities && selected.localities.length > 0 && <div><dt className="font-medium">Barrios oficiales vinculados</dt><dd>{selected.localities.map((locality) => formatGeoLabel(locality.name)).join(", ")}</dd></div>}
        {selected?.postalCode && <div><dt className="font-medium">Código postal del catálogo</dt><dd>{selected.postalCode}</dd></div>}
        <div><dt className="font-medium">Referencias y estado de correspondencia</dt><dd>{selected?.provenance.length ? selected.provenance.map((ref, index) => <p key={index}>{sourceLabel(ref.source)} · {ref.status === "VERIFIED" ? "Verificada" : ref.status === "REJECTED" ? "Rechazada" : "Pendiente"} · {ref.relation === "IDENTITY" ? "Identidad propuesta" : "Relación documentada"}</p>) : "Sin referencia documentada"}</dd></div>
        <div><dt className="font-medium">Impacto de referencias (consulta)</dt><dd>{impactError ? "No se pudo consultar el impacto." : impact
          ? `${impact.dependents} dependientes directos · ${impact.properties} propiedades · ${impact.developments} emprendimientos · ${impact.contracts} contratos`
          : "Consultando impacto…"}</dd></div>
      </dl></SidePanelContent>
    </SidePanel>
    <SidePanel open={Boolean(formMode)} onClose={() => setFormMode(null)}>
      <SidePanelHeader><SidePanelTitle>{formMode === "create" ? "Nueva entidad geográfica" : "Editar entidad geográfica"}</SidePanelTitle></SidePanelHeader>
      <SidePanelContent><div className="space-y-4">
        <p className="text-sm text-muted">{formMode === "create" ? `Entidad superior: ${filters[`${last?.id}Name`] ?? "Seleccioná la entidad superior"}. El slug se genera automáticamente.` : "Se conservan el ID, el slug y la entidad superior."}</p>
        <label className="block text-sm">Nombre<Input required maxLength={120} value={formName} onChange={(event) => setFormName(event.target.value)} /></label>
        {effectiveLevel === "localities" && <label className="block text-sm">Código postal del catálogo (opcional)
          <Input maxLength={20} value={postalCode} onChange={(event) => setPostalCode(event.target.value)} /></label>}
      </div></SidePanelContent>
      <SidePanelFooter><Button variant="secondary" onClick={() => setFormMode(null)} disabled={saving}>Cancelar</Button>
        <Button onClick={() => void submitForm()} disabled={saving || formName.trim().length < 2 || (formMode === "create" && !parentReady)}>{saving ? "Guardando…" : "Guardar"}</Button></SidePanelFooter>
    </SidePanel>
    <ConfirmModal open={Boolean(statusTarget)} onClose={() => setStatusTarget(null)}
      title={statusTarget?.isActive ? "Desactivar entidad" : "Activar entidad"}
       description={<div className="space-y-2 text-sm"><p>{statusTarget ? displayName(statusTarget, level) : ""}: {statusTarget?.isActive ? "dejará de ofrecerse en nuevas selecciones; los registros históricos conservarán su referencia." : "volverá a ofrecerse en nuevas selecciones si su padre está activo."}</p>
        {statusError ? <p>No se pudo calcular el impacto.</p> : statusImpact
          ? <p>Dependientes: {statusImpact.dependents} · Propiedades: {statusImpact.properties} · Emprendimientos: {statusImpact.developments} · Contratos: {statusImpact.contracts}</p>
          : <p>Calculando referencias…</p>}</div>}
      confirmLabel={statusTarget?.isActive ? "Desactivar" : "Activar"} loading={saving}
      confirmDisabled={!statusImpact || statusError} onConfirm={() => void changeStatus()} />
  </div>;
}
