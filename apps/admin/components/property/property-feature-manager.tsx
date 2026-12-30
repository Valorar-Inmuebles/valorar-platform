"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@repo/ui/button";
import { ErrorMessage } from "@repo/ui/form-field";
import { useToast } from "@repo/ui/toast";
import { PropertyCatalogPicker } from "./property-catalog-picker";
import { featureAssignmentPayload } from "@/lib/property/catalog-selection";
import { replacePropertyFeatureAssignmentsAction } from "@/lib/api/property-feature-actions";
import type { AdminPropertyFeature, AdminPropertyFeatureAssignment } from "@/lib/api/types/property-feature";
import type { CatalogItem } from "@/lib/api/real-estate-catalog-types";

type Props = {
  propertyId: string; propertyType?: string; catalog: AdminPropertyFeature[];
  assignments: AdminPropertyFeatureAssignment[];
  catalogGroups?: CatalogItem[]; catalogFeatures?: CatalogItem[]; catalogSets?: CatalogItem[];
};

export function PropertyFeatureManager({ propertyId, propertyType = "", catalog, assignments, catalogGroups = [], catalogFeatures = [], catalogSets = [] }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState(() => new Set(assignments.map(item => item.featureId)));
  const initial = new Set(assignments.map(item => item.featureId));
  const dirty = selected.size !== initial.size || [...selected].some(id => !initial.has(id));
  const signature = assignments.map(item => item.featureId).sort().join(",");
  useEffect(() => { setSelected(new Set(assignments.map(item => item.featureId))); }, [signature, assignments]);

  const save = () => {
    setError(null);
    startTransition(async () => {
      const result = await replacePropertyFeatureAssignmentsAction(propertyId, { features: featureAssignmentPayload(selected, assignments) });
      if (!result.ok) { setError(result.error); toast.error(result.error); return; }
      toast.success("Características guardadas correctamente.");
      router.refresh();
    });
  };
  return <div className="space-y-4">
    <div className="flex items-center justify-between gap-3"><p className="text-sm text-muted">{selected.size} características seleccionadas</p><Button onClick={save} loading={pending} disabled={!dirty || pending}>Guardar características</Button></div>
    {error && <ErrorMessage>{error}</ErrorMessage>}
    <PropertyCatalogPicker propertyType={propertyType} groups={catalogGroups} features={catalogFeatures.length ? catalogFeatures : catalog.map(item => ({ ...item, applicability: [{ context: "PROPERTY", propertyType, isActive: true }] }))} sets={catalogSets} assignments={assignments} selected={selected} onChange={setSelected} disabled={pending} />
    <div className="flex justify-end"><Button onClick={save} loading={pending} disabled={!dirty || pending}>Guardar características</Button></div>
  </div>;
}
