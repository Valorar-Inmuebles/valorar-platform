import { describe, expect, it } from "vitest";
import { internalCodeError, normalizeInternalCode } from "@repo/shared-types/internal-code";
import { emptyPropertyFormValues, formValuesToUpdatePayload as propertyPatch, validatePropertyFormFields } from "@/lib/property/form";
import { emptyDevelopmentFormValues, formValuesToUpdatePayload as developmentPatch, validateDevelopmentFormValues } from "./form";
import { emptyTypologyFormValues, formValuesToCreatePayload, typologyToFormValues, validateTypologyFormFields } from "./typology-form";
import type { AdminDevelopmentTypology } from "@/lib/api/types/development-typology";

describe("G2-DEV-03 D1 form compatibility", () => {
  it("normalizes pasted lowercase and rejects whitespace, accents and other alphabets", () => {
    expect(normalizeInternalCode("ab_09-x.z")).toBe("AB_09-X.Z");
    for (const code of ["A B", "Á", "Ñ", "文", "A/B", " A "]) expect(internalCodeError(code)).toMatch(/sin espacios ni tildes/);
    expect(internalCodeError("AB_09-X.Z")).toBeNull();
  });

  it("preserves an untouched historical code in both edit payloads, but rejects changing it to another invalid code", () => {
    const property = { ...emptyPropertyFormValues(), internalCode: "ANTIGUO Ñ" };
    expect(validatePropertyFormFields(property, true, property.internalCode).internalCode).toBeUndefined();
    expect(validatePropertyFormFields({ ...property, internalCode: "NUEVO Ñ" }, true, property.internalCode).internalCode).toBeTruthy();
    expect(propertyPatch({ ...property, title: "Nuevo" }, property)).not.toHaveProperty("internalCode");
    const original = { ...emptyDevelopmentFormValues(), title: "Proyecto", slug: "proyecto", shortDescription: "Resumen", description: "Descripción", internalCode: "ANTIGUO Ñ" };
    expect(developmentPatch({ ...original, title: "Nuevo" }, original)).not.toHaveProperty("internalCode");
    expect(validateDevelopmentFormValues({ ...original, internalCode: "NUEVO Ñ" }, true, original.internalCode)).toMatch(/código interno/);
  });

  it("uses equal D1 bounds for a determined surface without changing historical ranges", () => {
    const fresh = { ...emptyTypologyFormValues(), name: "3 ambientes, 70 m²", description: "Modelo", surfaceFrom: "70", surfaceTo: "70", totalCount: "5", availableCount: "0" };
    expect(validateTypologyFormFields(fresh)).toEqual({});
    expect(formValuesToCreatePayload("development-1", fresh)).toMatchObject({ surfaceFrom: 70, surfaceTo: 70, availableCount: 0 });
    const historical = { name: "Modelo", description: "Histórico", surfaceFrom: 70, surfaceTo: 80 } as AdminDevelopmentTypology;
    expect(typologyToFormValues(historical)).toMatchObject({ surfaceFrom: "70", surfaceTo: "80" });
    expect(validateTypologyFormFields({ ...fresh, availableCount: "6" }).availableCount).toBeTruthy();
  });
});
