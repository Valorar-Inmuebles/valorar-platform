import { describe, expect, it } from "vitest";
import { featureAssignmentPayload, propertyCatalogGroups, selectCatalogFeature, subtypeAfterTypeChange } from "./catalog-selection";
import type { CatalogItem } from "@/lib/api/real-estate-catalog-types";

const groups = [{ id: "g", name: "Equipamiento", isActive: true }, { id: "empty", name: "Vacío", isActive: true }] as CatalogItem[];
const sets = [{ id: "s", groupId: "g", selectionMode: "SINGLE", isActive: true }] as CatalogItem[];
const features = ["a", "b", "c"].map((id, index) => ({ id, name: id, isActive: true, groupId: "g", optionSetId: index < 2 ? "s" : null, applicability: [{ context: "PROPERTY", propertyType: "HOUSE", isActive: true }] })) as CatalogItem[];

describe("selector de características G2 para propiedades", () => {
  it("separa el catálogo del proyecto del de la tipología y conserva reglas LEGACY", () => {
    const items = [
      { id: "service", category: "SERVICE", slug: "internet", ruleState: "LEGACY" },
      { id: "room", category: "ROOM", slug: "living", ruleState: "LEGACY" },
      { id: "enforced", category: "ROOM", slug: "living", ruleState: "ENFORCED", applicability: [{ context: "DEVELOPMENT", propertyType: null, isActive: true }] },
      { id: "wrong", category: "SERVICE", slug: "gas-natural", ruleState: "ENFORCED", applicability: [{ context: "PROPERTY", propertyType: "HOUSE", isActive: true }] },
    ].map(item => ({ ...item, name: item.id, groupId: "g", isActive: true })) as CatalogItem[];
    expect(propertyCatalogGroups("", items, groups, sets, "DEVELOPMENT")[0]?.items.map(item => item.id)).toEqual(["service", "enforced"]);
    expect(propertyCatalogGroups("", items, groups, sets, "DEVELOPMENT_TYPOLOGY")[0]?.items.map(item => item.id)).toEqual(["room"]);
  });
  it("omite grupos vacíos y metadatos fuera del tipo o contexto", () => {
    expect(propertyCatalogGroups("HOUSE", features, groups, sets).map(group => group.id)).toEqual(["g"]);
    expect(propertyCatalogGroups("LAND", features, groups, sets)).toEqual([]);
    expect(propertyCatalogGroups("HOUSE", features.map(item => ({ ...item, applicability: [{ context: "DEVELOPMENT", propertyType: null, isActive: true }] })), groups, sets)).toEqual([]);
  });
  it("cambia una selección única sin retirar selecciones independientes", () => {
    const next = selectCatalogFeature(new Set(["a", "c"]), features[1]!, features, sets);
    expect([...next].sort()).toEqual(["b", "c"]);
    expect([...selectCatalogFeature(next, features[1]!, features, sets)]).toEqual(["c"]);
  });
  it("preserva valores históricos al enviar las asignaciones", () => {
    expect(featureAssignmentPayload(new Set(["historical", "b"]), [{ featureId: "historical", value: "0", name: "Anterior", slug: "anterior", category: "GENERAL" }])).toEqual([{ featureId: "historical", value: "0" }, { featureId: "b" }]);
  });
  it("limpia el subtipo incompatible sin guardar y conserva sólo el histórico persistido", () => {
    const subtypes = [{ id: "duplex", isActive: true, types: [{ propertyType: "HOUSE" }] },
      { id: "field", isActive: true, types: [{ propertyType: "FIELD" }] }] as CatalogItem[];
    expect(subtypeAfterTypeChange("duplex", "FIELD", null, subtypes)).toBe("");
    expect(subtypeAfterTypeChange("duplex", "FIELD", "duplex", subtypes)).toBe("duplex");
    expect(subtypeAfterTypeChange("duplex", "FIELD", "other", subtypes)).toBe("");
    expect(subtypeAfterTypeChange("field", "FIELD", null, subtypes)).toBe("field");
  });
});
