import type { CatalogPayload, Section } from "@/lib/api/real-estate-catalog-types";
import { technicalIdentifier } from "./catalog-view";

// Keep this projection aligned with CatalogService.validate's per-level allowlist.
const editableFields = {
  types: ["name", "sortOrder", "isActive"],
  subtypes: ["name", "sortOrder", "isActive", "propertyTypes"],
  groups: ["name", "sortOrder", "isActive"],
  features: ["name", "sortOrder", "isActive", "isFilterable", "groupId", "optionSetId", "synonyms", "applicability"],
  "option-sets": ["name", "groupId", "isActive"],
} as const satisfies Record<Exclude<Section, "history">, readonly (keyof CatalogPayload)[]>;

export function catalogWritePayload(section: Exclude<Section, "history">, form: CatalogPayload, creating: boolean, impactToken?: string): CatalogPayload {
  const payload: CatalogPayload = {};
  for (const field of editableFields[section]) {
    if (form[field] !== undefined) payload[field] = form[field];
  }
  if (payload.sortOrder !== undefined) payload.sortOrder = Number(payload.sortOrder);
  if (section === "features" && form.applicability !== undefined) {
    payload.applicability = (form.applicability as Array<{ context: string; propertyType: string | null; isActive: boolean }>).map(row => ({
      context: row.context, propertyType: row.propertyType ?? null, isActive: row.isActive,
    }));
  }
  if (creating) {
    payload[section === "features" ? "slug" : "code"] = technicalIdentifier(String(form.name ?? ""), section);
    if (section === "features") payload.category = form.category;
    if (section === "option-sets") payload.selectionMode = form.selectionMode;
  } else {
    payload.impactToken = impactToken;
  }
  return payload;
}
