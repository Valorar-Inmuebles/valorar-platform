"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@repo/ui/button";
import { ErrorMessage } from "@repo/ui/form-field";
import { useToast } from "@repo/ui/toast";
import { PropertyCatalogPicker } from "@/components/property/property-catalog-picker";
import { featureAssignmentPayload } from "@/lib/property/catalog-selection";
import { replaceDevelopmentTypologyFeatureAssignmentsAction } from "@/lib/api/development-typology-feature-actions";
import type { AdminPropertyFeature } from "@/lib/api/types/property-feature";
import type { AdminDevelopmentTypologyFeatureAssignment } from "@/lib/api/types/development-typology-feature";
import type { CatalogItem } from "@/lib/api/real-estate-catalog-types";

type Props = {
  typologyId: string; developmentId: string; catalog: AdminPropertyFeature[];
  assignments: AdminDevelopmentTypologyFeatureAssignment[];
  groups: CatalogItem[]; features: CatalogItem[]; sets: CatalogItem[];
};

export function DevelopmentTypologyFeatureManager({ typologyId, developmentId, catalog, assignments, groups, features, sets }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState(() => new Set(assignments.map(item => item.featureId)));
  const [saved, setSaved] = useState(() => new Set(assignments.map(item => item.featureId)));
  const dirty = selected.size !== saved.size || [...selected].some(id => !saved.has(id));
  const signature = assignments.map(item => item.featureId).sort().join(",");
  useEffect(() => { const next = new Set(assignments.map(item => item.featureId)); setSelected(next); setSaved(next); }, [signature, assignments]);
  const save = () => {
    setError(null);
    startTransition(async () => {
      const result = await replaceDevelopmentTypologyFeatureAssignmentsAction(typologyId, { features: featureAssignmentPayload(selected, assignments) }, developmentId);
      if (!result.ok) { setError(result.error); toast.error(result.error); return; }
      setSaved(new Set(selected));
      toast.success("Características de la tipología guardadas.");
      router.refresh();
    });
  };
  return <div className="space-y-4 border-t border-border pt-6">
    <div className="flex items-center justify-between gap-3"><div><h3 className="text-sm font-semibold">Características de la tipología</h3><p className="text-sm text-muted">{selected.size} características propias seleccionadas</p></div><Button type="button" variant="secondary" onClick={save} loading={pending} disabled={!dirty || pending}>Guardar características</Button></div>
    {error && <ErrorMessage>{error}</ErrorMessage>}
    <PropertyCatalogPicker context="DEVELOPMENT_TYPOLOGY" propertyType="" groups={groups} features={features.length ? features : catalog.map(item => ({ ...item, isActive: item.isActive, ruleState: "LEGACY" }))} sets={sets} assignments={assignments} selected={selected} onChange={setSelected} disabled={pending} />
  </div>;
}
