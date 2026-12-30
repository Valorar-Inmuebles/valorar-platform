"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge } from "@repo/ui/badge";
import { Card } from "@repo/ui/card";
import { Select } from "@repo/ui/select";
import { AdminCheckbox } from "@/components/shared/admin-checkbox";
import { CatalogNavigation } from "@/components/platform/catalog-navigation";
import { CATALOG_PATH, catalogHref, type CatalogItem } from "@/lib/api/real-estate-catalog-types";

const contextLabels: Record<string, string> = { PROPERTY: "Propiedad", DEVELOPMENT: "Emprendimiento", DEVELOPMENT_TYPOLOGY: "Tipología", BUILDING: "Edificio" };
const contexts = Object.entries(contextLabels).map(([value, label]) => ({ value, label }));
const label = (item: CatalogItem) => item.name ?? item.label ?? "";

export function CatalogPreview({ types, groups, sets, subtypes, features, initialType, initialContext }: { types: CatalogItem[]; groups: CatalogItem[]; sets: CatalogItem[]; subtypes: CatalogItem[]; features: CatalogItem[]; initialType?: string; initialContext?: string }) {
  const [propertyType, setPropertyType] = useState(types.some(item => item.code === initialType) ? initialType! : types[0]?.code ?? "");
  const [context, setContext] = useState(initialContext && contextLabels[initialContext] ? initialContext : "PROPERTY");
  const [showInactive, setShowInactive] = useState(false);
  const matching = features.filter(feature => (showInactive || feature.isActive) && feature.applicability?.some(row => row.isActive && row.context === context && (context !== "PROPERTY" || row.propertyType === propertyType)));
  const applicableSubtypes = context === "PROPERTY" ? subtypes.filter(item => item.types?.some(type => type.propertyType === propertyType) && (showInactive || item.isActive)) : [];

  return <div className="space-y-5">
    <CatalogNavigation section="preview" />
    <Card className="space-y-4 p-5"><p className="text-sm text-muted">Simulación de lectura de los metadatos configurados; <strong>no representa las reglas activas</strong> ni modifica fichas o asignaciones. Regla efectiva: comportamiento anterior.</p>
      <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm">Tipo de inmueble<Select value={propertyType} options={types.map(item => ({ value: item.code!, label: label(item) }))} onChange={setPropertyType} disabled={context !== "PROPERTY"} /></label><label className="text-sm">Contexto<Select value={context} options={contexts} onChange={setContext} /></label></div>
      {context !== "PROPERTY" && <p className="text-sm text-muted">En este contexto la configuración es general y no depende de un tipo de inmueble.</p>}
       <label className="flex items-center gap-2 text-sm"><AdminCheckbox checked={showInactive} onChange={event => setShowInactive(event.target.checked)} />Incluir registros inactivos</label>
    </Card>
     {context === "PROPERTY" && <Card className="space-y-2 p-5"><h2 className="font-semibold">Subtipos asociados ({applicableSubtypes.length})</h2><p className="text-sm text-muted">La selección de subtipo sigue siendo opcional.</p>{applicableSubtypes.length ? <div className="flex flex-wrap gap-2">{applicableSubtypes.map(item => <span key={item.id} className="inline-flex items-center gap-1"><Badge variant="neutral" className="admin-badge-md">{label(item)}</Badge>{!item.isActive && <Badge variant="warning" className="admin-badge-sm">Inactivo</Badge>}</span>)}</div> : <p className="text-sm text-muted">Sin subtipos configurados.</p>}<Link prefetch={false} className="text-sm font-medium text-primary underline" href={catalogHref("subtypes", { propertyType })}>Administrar subtipos</Link></Card>}
    <p role="status" className="text-sm text-muted">{matching.length} características con aplicabilidad configurada para {contextLabels[context]?.toLowerCase()}{context === "PROPERTY" ? ` · ${types.find(item => item.code === propertyType)?.label ?? ""}` : ""}.</p>
     {groups.map(group => { const items = matching.filter(feature => feature.groupId === group.id); if (!items.length) return null; return <Card key={group.id} className="space-y-3 p-5"><div className="flex items-center justify-between gap-3"><h2 className="font-semibold">{label(group)}</h2><Badge variant="neutral" className="admin-badge-sm">{items.length}</Badge></div><div className="flex flex-wrap gap-2">{items.map(feature => <span key={feature.id} className="inline-flex items-center gap-1"><Badge variant="neutral" className="admin-badge-md">{label(feature)}{feature.optionSetId && <span className="ml-1 text-muted">· {sets.find(set => set.id === feature.optionSetId)?.name ?? "Conjunto"}</span>}</Badge>{!feature.isActive && <Badge variant="warning" className="admin-badge-sm">Inactiva</Badge>}</span>)}</div><Link prefetch={false} className="text-sm font-medium text-primary underline" href={catalogHref("features", { groupId: group.id!, ...(context === "PROPERTY" ? { context, propertyType } : { context }) })}>Administrar características</Link></Card>; })}
    {!matching.length && <Card className="p-6 text-sm text-muted">No hay características con metadatos de aplicabilidad para esta combinación. Esto no modifica la selección ni el comportamiento histórico.</Card>}
    <Link href={`${CATALOG_PATH}/caracteristicas`} prefetch={false} className="text-sm font-medium text-primary underline">Ver todas las características</Link>
  </div>;
}
