import { describe, expect, it } from "vitest";
import { catalogWritePayload } from "./catalog-payload";
import type { CatalogPayload, Section } from "@/lib/api/real-estate-catalog-types";

const polluted: CatalogPayload = {
  name: "Tabla de planchar", sortOrder: "3", isActive: true,
  code: "OLD_CODE", slug: "old-slug", category: "GENERAL", selectionMode: "MULTIPLE",
  groupId: "group", optionSetId: "set", isFilterable: true,
  propertyTypes: ["HOUSE"], synonyms: ["Plancha"],
  applicability: [{ context: "PROPERTY", propertyType: "HOUSE", isActive: true, id: "read-model-id", featureId: "feature" } as unknown as { context: string; propertyType: string; isActive: boolean }],
  impactToken: "stale-token", ruleState: "ENFORCED",
};

describe("payloads del catálogo SU por contrato API", () => {
  const cases: Array<[Exclude<Section, "history">, string[], string[]]> = [
    ["types", [], ["name", "sortOrder", "isActive", "impactToken"]],
    ["subtypes", ["code", "name", "sortOrder", "isActive", "propertyTypes"], ["name", "sortOrder", "isActive", "propertyTypes", "impactToken"]],
    ["groups", ["code", "name", "sortOrder", "isActive"], ["name", "sortOrder", "isActive", "impactToken"]],
    ["features", ["slug", "name", "category", "sortOrder", "isActive", "isFilterable", "groupId", "optionSetId", "synonyms", "applicability"], ["name", "sortOrder", "isActive", "isFilterable", "groupId", "optionSetId", "synonyms", "applicability", "impactToken"]],
    ["option-sets", ["code", "name", "groupId", "selectionMode", "isActive"], ["name", "groupId", "isActive", "impactToken"]],
  ];

  it.each(cases)("proyecta campos admitidos de %s para alta y edición", (section, createKeys, updateKeys) => {
    if (section !== "types") {
      const create = catalogWritePayload(section, polluted, true);
      expect(Object.keys(create).sort()).toEqual(createKeys.sort());
      expect(create.impactToken).toBeUndefined();
      expect(create.code ?? create.slug).toBe(section === "features" ? "tabla-de-planchar" : "TABLA_DE_PLANCHAR");
      expect(create.sortOrder).toBe(section === "option-sets" ? undefined : 3);
    }
    const update = catalogWritePayload(section, polluted, false, "current-token");
    expect(Object.keys(update).sort()).toEqual(updateKeys.sort());
    expect(update.impactToken).toBe("current-token");
    expect(update.code).toBeUndefined();
    expect(update.slug).toBeUndefined();
    expect(update.category).toBeUndefined();
    expect(update.selectionMode).toBeUndefined();
  });

  it("envía únicamente campos DTO en las reglas de aplicabilidad, sin metadatos de lectura", () => {
    const payload = catalogWritePayload("features", polluted, true);
    expect(payload.applicability).toEqual([{ context: "PROPERTY", propertyType: "HOUSE", isActive: true }]);
    expect(payload.selectionMode).toBeUndefined();
    expect(payload.propertyTypes).toBeUndefined();
    expect(payload.ruleState).toBeUndefined();
  });

  it("omite campos ausentes y conserva la eliminación explícita de relaciones", () => {
    expect(catalogWritePayload("features", { name: "Tabla de planchar", category: "GENERAL", groupId: "group", optionSetId: null }, true))
      .toEqual({ name: "Tabla de planchar", category: "GENERAL", groupId: "group", optionSetId: null, slug: "tabla-de-planchar" });
  });
});
