import type { CatalogItem, Section } from "@/lib/api/real-estate-catalog-types";

export const contextLabels: Record<string, string> = {
  PROPERTY: "Propiedad", DEVELOPMENT: "Emprendimiento", DEVELOPMENT_TYPOLOGY: "Tipología", BUILDING: "Edificio",
};
export const categoryLabels: Record<string, string> = {
  GENERAL: "General", SERVICE: "Servicio", ROOM: "Ambiente", AMENITY: "Amenity",
};
export function catalogLabel(item: CatalogItem) { return item.name ?? item.label ?? ""; }
export function technicalIdentifier(name: string, section: Section) {
  const words = name.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ñ/gi, "n").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "");
  return section === "features" ? words.toLowerCase() : words.toUpperCase().replace(/-/g, "_");
}
export function featureContexts(feature: CatalogItem, typeLabels: Record<string, string>) {
  const active = feature.applicability?.filter(row => row.isActive) ?? [];
  const property = active.filter(row => row.context === "PROPERTY").map(row => typeLabels[row.propertyType ?? ""] ?? row.propertyType ?? "");
  const other = active.filter(row => row.context !== "PROPERTY").map(row => contextLabels[row.context] ?? row.context);
  return [...other, ...(property.length ? [`Propiedad: ${property.join(", ")}`] : [])];
}
export function propertyTypeFeatures(features: CatalogItem[], propertyType: string) {
  return features.filter(item => item.applicability?.some(row => row.isActive && row.context === "PROPERTY" && row.propertyType === propertyType));
}
