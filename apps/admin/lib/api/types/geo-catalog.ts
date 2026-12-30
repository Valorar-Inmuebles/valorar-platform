export const CATALOG_TABS = [
  { value: "countries", label: "Países" },
  { value: "provinces", label: "Provincias" },
  { value: "departments", label: "Partidos / Departamentos" },
  { value: "localities", label: "Localidades" },
  { value: "neighborhoods", label: "Barrios" },
  { value: "subneighborhoods", label: "Subbarrios / Zonas" },
] as const;
export type CatalogLevel = (typeof CATALOG_TABS)[number]["value"];
export type CatalogItem = {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
  iso2?: string;
  isoCode?: string | null;
  kind?: string;
  postalCode?: string | null;
  catalogStatus?: string;
  isActive?: boolean;
  country?: { name: string };
  province?: { name: string };
  department?: { name: string } | null;
  localities?: Array<{ name: string }>;
  locality?: { name: string; province: { name: string } };
  neighborhood?: { name: string };
  provenance: Array<{ source: string; status: string; relation: string }>;
};
export type CatalogPage = { items: CatalogItem[]; total: number; page: number; limit: number };
