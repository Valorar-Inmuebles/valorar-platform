"use client";

import { useState } from "react";
import { SystemIcon } from "@repo/icons";
import { Badge } from "@repo/ui/badge";
import { Card, CardContent } from "@repo/ui/card";
import { Input } from "@repo/ui/input";
import { Select } from "@repo/ui/select";
import { AdminCheckbox } from "@/components/shared/admin-checkbox";
import type { CatalogItem } from "@/lib/api/real-estate-catalog-types";
import { propertyCatalogGroups, selectCatalogFeature } from "@/lib/property/catalog-selection";
import { PropertyInfoState } from "./property-info-state";

type Props = {
  propertyType: string;
  context?: "PROPERTY" | "DEVELOPMENT" | "DEVELOPMENT_TYPOLOGY";
  features: CatalogItem[];
  groups: CatalogItem[];
  sets: CatalogItem[];
  assignments: Array<{ featureId: string; name: string; value: string | null }>;
  selected: Set<string>;
  onChange: (value: Set<string>) => void;
  disabled?: boolean;
};

export function PropertyCatalogPicker({ propertyType, context = "PROPERTY", features, groups, sets, assignments, selected, onChange, disabled }: Props) {
  const visible = propertyCatalogGroups(propertyType, features, groups, sets, context);
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(visible[0]?.id ? [visible[0].id] : []));
  const q = search.trim().toLocaleLowerCase("es");
  const hasMatches = visible.some(group => group.items.some(item => !q || item.name?.toLocaleLowerCase("es").includes(q) || item.synonyms?.some(synonym => synonym.term.toLocaleLowerCase("es").includes(q))));
  const historical = assignments.filter(item => selected.has(item.featureId) && !visible.some(group => group.items.some(feature => feature.id === item.featureId)));
  const choose = (feature: CatalogItem) => onChange(selectCatalogFeature(selected, feature, features, sets));

  return <div className="space-y-4">
    <Input type="search" leftIcon={<SystemIcon name="search" className="size-4" />} aria-label="Buscar características por nombre o sinónimo" placeholder="Buscar por nombre o sinónimo…" value={search} onChange={event => setSearch(event.target.value)} disabled={disabled} />
    {!hasMatches && <PropertyInfoState>{q ? "No se encontraron características para esta búsqueda." : "No hay características disponibles para este tipo de inmueble."}</PropertyInfoState>}
    {visible.map(group => {
      const items = group.items.filter(item => !q || item.name?.toLocaleLowerCase("es").includes(q) || item.synonyms?.some(synonym => synonym.term.toLocaleLowerCase("es").includes(q)));
      if (!items.length) return null;
      const single = group.sets.filter(set => set.selectionMode === "SINGLE" && items.some(item => item.optionSetId === set.id));
      const count = group.items.filter(item => selected.has(item.id!)).length;
      const open = Boolean(q) || expanded.has(group.id!);
      return <Card key={group.id}>
        <details open={open}>
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 text-sm font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden" onClick={event => {
            event.preventDefault();
            const next = new Set(expanded);
            if (next.has(group.id!)) next.delete(group.id!);
            else next.add(group.id!);
            setExpanded(next);
          }}>
            <span>{group.name}</span>
            <span className="flex items-center gap-3">
              <Badge variant="neutral" className="admin-badge-sm">{count} seleccionadas</Badge>
              <SystemIcon name="chevronDown" className={`size-4 text-muted transition-transform ${open ? "rotate-180" : ""}`} />
            </span>
          </summary>
          <CardContent className="space-y-3 border-t border-border pt-4">
            {single.map(set => {
              const members = group.items.filter(item => item.optionSetId === set.id);
              const choices = q ? members.filter(item => items.includes(item) || selected.has(item.id!)) : members;
              return <div key={set.id} className="space-y-2 text-sm"><p>{set.name}</p>
                <Select aria-label={set.name ?? "Opción"} value={members.find(item => selected.has(item.id!))?.id ?? ""} options={[{ value: "", label: "Ninguna" }, ...choices.map(item => ({ value: item.id!, label: item.name! }))]} disabled={disabled} onChange={id => {
                  const next = new Set(selected);
                  for (const member of members) next.delete(member.id!);
                  if (id) next.add(id);
                  onChange(next);
                }} />
              </div>;
            })}
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{items.filter(item => !single.some(set => set.id === item.optionSetId)).map(item => <label key={item.id} className="flex items-center gap-2 text-sm"><AdminCheckbox checked={selected.has(item.id!)} disabled={disabled} onChange={() => choose(item)} />{item.name}</label>)}</div>
          </CardContent>
        </details>
      </Card>;
    })}
    {historical.length > 0 && <Card><CardContent className="space-y-2 pt-4">
      <p className="text-sm font-medium">Selecciones históricas</p>
      <p className="text-sm text-muted">Se conservan aunque ya no estén disponibles para nuevas selecciones.</p>
      {historical.map(item => <label key={item.featureId} className="flex items-center gap-2 text-sm"><AdminCheckbox checked disabled={disabled} onChange={() => { const next = new Set(selected); next.delete(item.featureId); onChange(next); }} />{item.name}</label>)}
    </CardContent></Card>}
  </div>;
}
