export const CATALOG_SECTIONS = [
  { value: "types", path: "tipos", label: "Tipos de inmueble", description: "Disponibilidad y relaciones de cada tipo principal." },
  { value: "subtypes", path: "subtipos", label: "Subtipos", description: "Variantes que pueden asociarse a varios tipos de inmueble." },
  { value: "groups", path: "grupos", label: "Grupos", description: "Organización visual de las características, incluidos los grupos vacíos." },
  { value: "features", path: "caracteristicas", label: "Características", description: "Características existentes, aplicabilidad configurada y disponibilidad." },
  { value: "option-sets", path: "conjuntos", label: "Conjuntos de opciones", description: "Opciones relacionadas dentro de un mismo grupo." },
  { value: "history", path: "historial", label: "Historial", description: "Cambios realizados por superadministradores." },
] as const;
export type Section = (typeof CATALOG_SECTIONS)[number]["value"];
export const CATALOG_PREVIEW_PATH = "vista-previa";
export const CATALOG_PATH = "/plataforma/catalogo-inmobiliario";
export function catalogHref(section: Section, params?: Record<string, string>) {
  const slug = CATALOG_SECTIONS.find(item => item.value === section)?.path;
  const search = new URLSearchParams(Object.entries(params ?? {}).filter(([, value]) => value));
  return `${CATALOG_PATH}/${slug}${search.size ? `?${search}` : ""}`;
}
export type CatalogItem = {
  id?: string; code?: string; slug?: string; label?: string; name?: string; category?: string;
  sortOrder?: number; isActive: boolean; isFilterable?: boolean; groupId?: string | null;
  optionSetId?: string | null; selectionMode?: string; ruleState?: string;
  types?: Array<{ propertyType: string }>;
  group?: { name: string }; optionSet?: { name: string };
  synonyms?: Array<{ term: string }>;
  applicability?: Array<{ context: string; propertyType: string | null; isActive: boolean }>;
  entityKind?: string; entityId?: string; action?: string; actorUserId?: string;
  before?: unknown; after?: unknown; createdAt?: string;
};
export type CatalogPage = { items: CatalogItem[]; total: number; page: number; limit: number };
export type CatalogImpact = { properties: number; developments: number; typologies: number; assignments: number; features?: number; optionSets?: number; subtypes?: number; types?: number; applicability?: number; impactToken: string };
export type CatalogPayload = Record<string, string | number | boolean | null | string[] | Array<{ context: string; propertyType: string | null; isActive: boolean }> | undefined>;
