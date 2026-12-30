import { describe, expect, it } from "vitest";
import { validateCatalogForm } from "./catalog-form";
import type { CatalogItem, Section } from "@/lib/api/real-estate-catalog-types";

const groups = [{ id: "g", name: "Equipamiento", isActive: true }] as CatalogItem[];
const sets = [{ id: "s", groupId: "g", name: "Opciones", isActive: true }] as CatalogItem[];
const types = [{ code: "HOUSE", label: "Casa", isActive: true }] as CatalogItem[];
const check = (section: Section, form: Parameters<typeof validateCatalogForm>[1], creating = true) => validateCatalogForm(section, form, creating, groups, sets, types);

describe("validación de altas y ediciones del catálogo", () => {
  it("exige denominación e identificador técnico válido antes de enviar", () => {
    expect(check("groups", { name: "A" })).toMatch(/denominación/);
    expect(check("features", { name: "!!!", category: "GENERAL", groupId: "g" })).toMatch(/identificador/);
    expect(check("groups", { name: "Equipamiento" })).toBeNull();
  });
  it("exige grupos y relaciones compatibles, sin vincular características a subtipos", () => {
    expect(check("features", { name: "Tabla de planchar", category: "GENERAL" })).toMatch(/grupo/);
    expect(check("features", { name: "Tabla de planchar", category: "GENERAL", groupId: "g", optionSetId: "otro" })).toMatch(/conjunto/);
    expect(check("features", { name: "Tabla de planchar", category: "GENERAL", groupId: "g", optionSetId: "s" })).toBeNull();
    expect(check("option-sets", { name: "Opciones", selectionMode: "MULTIPLE", groupId: "g" })).toBeNull();
    expect(check("subtypes", { name: "Cabaña", propertyTypes: [] })).toMatch(/tipo/);
    expect(check("subtypes", { name: "Cabaña", propertyTypes: ["HOUSE"] })).toBeNull();
    expect(check("types", { name: "Casa" }, false)).toBeNull();
  });
});
