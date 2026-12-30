import { describe, expect, it } from "vitest";
import { catalogHref, type CatalogItem } from "@/lib/api/real-estate-catalog-types";
import { featureContexts, propertyTypeFeatures, technicalIdentifier } from "./catalog-view";

const features: CatalogItem[] = [
  { id: "a", name: "Patio", isActive: true, applicability: [{ context: "PROPERTY", propertyType: "HOUSE", isActive: true }] },
  { id: "b", name: "Cochera", isActive: true, applicability: [{ context: "PROPERTY", propertyType: "HOUSE", isActive: false }, { context: "DEVELOPMENT", propertyType: null, isActive: true }] },
];

describe("catálogo SU por relaciones", () => {
  it("vincula tipos y características sólo por aplicabilidad configurada activa", () => {
    expect(propertyTypeFeatures(features, "HOUSE").map(item => item.id)).toEqual(["a"]);
    expect(featureContexts(features[1]!, { HOUSE: "Casa" })).toEqual(["Emprendimiento"]);
  });
  it("conserva rutas de filtros funcionales y genera identificadores sin alterar nombres", () => {
    expect(catalogHref("features", { groupId: "grupo-1", context: "PROPERTY", propertyType: "HOUSE" })).toContain("/caracteristicas?groupId=grupo-1&context=PROPERTY&propertyType=HOUSE");
    expect(technicalIdentifier(" Baño en suite ", "features")).toBe("bano-en-suite");
    expect(technicalIdentifier("Baño en suite", "groups")).toBe("BANO_EN_SUITE");
  });
});
