import type { PropertyType } from "@repo/shared-types";
import type { PropertyFormValues } from "@/lib/api/types/property";

export const FIELD_GROUPS = {
  quantities: ["rooms", "bedrooms", "bathrooms", "halfBathrooms", "parkingSpaces", "propertyPlantCount"],
  surfaces: ["totalArea", "coveredArea", "semiCoveredArea", "uncoveredArea", "lotFront", "lotDepth"],
  physical: ["condition", "orientation", "layout", "brightness", "yearBuilt"],
} as const;

export type StructuredField = (typeof FIELD_GROUPS)[keyof typeof FIELD_GROUPS][number];
export type FieldGroup = keyof typeof FIELD_GROUPS;

export const FIELD_LABELS: Record<StructuredField, string> = {
  rooms: "Ambientes",
  bedrooms: "Dormitorios",
  bathrooms: "Baños",
  halfBathrooms: "Toilettes",
  parkingSpaces: "Cocheras",
  propertyPlantCount: "Cantidad de plantas",
  totalArea: "Superficie total (m²)",
  coveredArea: "Superficie cubierta (m²)",
  semiCoveredArea: "Superficie semicubierta (m²)",
  uncoveredArea: "Superficie descubierta (m²)",
  lotFront: "Frente (m)",
  lotDepth: "Fondo (m)",
  condition: "Condición",
  orientation: "Orientación",
  layout: "Disposición",
  brightness: "Luminosidad",
  yearBuilt: "Año de construcción",
};

type Applicability = { [G in FieldGroup]: readonly (typeof FIELD_GROUPS)[G][number][] };

const all = FIELD_GROUPS;
export const PROPERTY_FIELD_APPLICABILITY = {
  APARTMENT: { quantities: all.quantities, surfaces: ["totalArea", "coveredArea", "semiCoveredArea", "uncoveredArea"], physical: all.physical },
  HOUSE: { quantities: all.quantities, surfaces: all.surfaces, physical: ["condition", "orientation", "brightness", "yearBuilt"] },
  PH: { quantities: all.quantities, surfaces: ["totalArea", "coveredArea", "semiCoveredArea", "uncoveredArea"], physical: all.physical },
  COUNTRY_HOUSE: { quantities: all.quantities, surfaces: all.surfaces, physical: ["condition", "orientation", "brightness", "yearBuilt"] },
  OFFICE: { quantities: ["rooms", "bathrooms", "halfBathrooms", "parkingSpaces", "propertyPlantCount"], surfaces: ["totalArea", "coveredArea", "semiCoveredArea", "uncoveredArea"], physical: all.physical },
  COMMERCIAL: { quantities: ["rooms", "bathrooms", "halfBathrooms", "parkingSpaces", "propertyPlantCount"], surfaces: all.surfaces, physical: all.physical },
  WAREHOUSE: { quantities: ["bathrooms", "halfBathrooms", "parkingSpaces", "propertyPlantCount"], surfaces: all.surfaces, physical: ["condition", "yearBuilt"] },
  INDUSTRIAL: { quantities: ["bathrooms", "halfBathrooms", "parkingSpaces", "propertyPlantCount"], surfaces: all.surfaces, physical: ["condition", "yearBuilt"] },
  LAND: { quantities: [], surfaces: ["totalArea", "lotFront", "lotDepth"], physical: ["orientation"] },
  FIELD: { quantities: [], surfaces: ["totalArea", "coveredArea"], physical: ["condition"] },
  GARAGE: { quantities: [], surfaces: ["totalArea", "coveredArea", "semiCoveredArea", "uncoveredArea"], physical: ["condition"] },
  OTHER: { quantities: all.quantities, surfaces: all.surfaces, physical: all.physical },
} as const satisfies Record<PropertyType, Applicability>;

export function applicableFields(type: PropertyType | "", group: FieldGroup): readonly StructuredField[] {
  return type ? PROPERTY_FIELD_APPLICABILITY[type][group] : [];
}

export function additionalFields(values: PropertyFormValues, baseline: PropertyFormValues, group: FieldGroup): StructuredField[] {
  const applicable = new Set(applicableFields(values.propertyType, group));
  return FIELD_GROUPS[group].filter((field) => !applicable.has(field) &&
    (values[field] !== "" || baseline[field] !== ""));
}

export function fieldsAffectedByTypeChange(values: PropertyFormValues, nextType: PropertyType): StructuredField[] {
  if (!values.propertyType || values.propertyType === nextType) return [];
  return (Object.keys(FIELD_GROUPS) as FieldGroup[]).flatMap((group) => {
    const next = new Set(applicableFields(nextType, group));
    return applicableFields(values.propertyType, group).filter((field) =>
      !next.has(field) && values[field] !== "");
  });
}
