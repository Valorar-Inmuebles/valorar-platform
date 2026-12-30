import type { CatalogItem } from "@/lib/api/real-estate-catalog-types";
import { isAllowedTypologyFeatureSlug } from "@/lib/development/typology-feature-slugs";
import { getFeatureCategoryLabel } from "@/lib/format/feature-labels";

export function propertyCatalogGroups(type: string, features: CatalogItem[], groups: CatalogItem[], sets: CatalogItem[], context = "PROPERTY") {
  const eligible = features.filter(feature => feature.isActive && (
    context === "PROPERTY"
      ? feature.applicability?.some(row => row.isActive && row.context === context && row.propertyType === type)
      : feature.ruleState === "ENFORCED"
        ? feature.applicability?.some(row => row.isActive && row.context === context && row.propertyType === null)
        : context === "DEVELOPMENT"
          ? ["GENERAL", "SERVICE", "AMENITY"].includes(feature.category ?? "")
          : feature.category === "ROOM" && isAllowedTypologyFeatureSlug(feature.slug ?? "")
  ));
  const mapped = groups.filter(group => group.isActive).map(group => ({
    ...group,
    items: eligible.filter(feature => feature.groupId === group.id),
    sets: sets.filter(set => set.isActive && set.groupId === group.id),
  })).filter(group => group.items.length > 0);
  if (context === "PROPERTY") return mapped;
  // Catalog metadata can still be uninitialized in an older tenant environment.
  // Keep legacy selectable features available by category without creating a second catalog.
  const unmapped = eligible.filter(feature => !mapped.some(group => group.items.some(item => item.id === feature.id)));
  const categories = [...new Set(unmapped.map(feature => feature.category).filter((category): category is NonNullable<typeof category> => Boolean(category)))];
  return [...mapped, ...categories.map(category => ({
    id: `legacy-${category}`, name: getFeatureCategoryLabel(category as Parameters<typeof getFeatureCategoryLabel>[0]),
    isActive: true, items: unmapped.filter(feature => feature.category === category), sets: [] as CatalogItem[],
  }))];
}

export function selectCatalogFeature(selected: Set<string>, feature: CatalogItem, features: CatalogItem[], sets: CatalogItem[]) {
  const next = new Set(selected);
  if (!feature.id) return next;
  if (next.has(feature.id)) next.delete(feature.id);
  else {
    const set = sets.find(item => item.id === feature.optionSetId);
    if (set?.selectionMode === "SINGLE") {
      for (const member of features) if (member.optionSetId === set.id && member.id) next.delete(member.id);
    }
    next.add(feature.id);
  }
  return next;
}

export function featureAssignmentPayload<T extends { featureId: string; value: string | null }>(selected: Set<string>, assignments: T[]) {
  const previous = new Map(assignments.map(item => [item.featureId, item]));
  return [...selected].map(featureId => ({
    featureId,
    ...(previous.get(featureId)?.value != null ? { value: previous.get(featureId)!.value! } : {}),
  }));
}

/** Existing assignments retain their historical subtype; unsaved choices follow the selected type. */
export function subtypeAfterTypeChange(
  subtypeId: string,
  propertyType: string,
  savedSubtypeId: string | null,
  subtypes: CatalogItem[],
): string {
  if (!subtypeId || (savedSubtypeId && subtypeId === savedSubtypeId)) return subtypeId;
  return subtypes.some(item => item.id === subtypeId && item.isActive &&
    item.types?.some(type => type.propertyType === propertyType)) ? subtypeId : "";
}
