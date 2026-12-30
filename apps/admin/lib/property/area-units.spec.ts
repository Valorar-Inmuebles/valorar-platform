import { describe, expect, it } from "vitest";
import { hectaresToSquareMetres, squareMetresToHectares } from "./area-units";
import { emptyPropertyFormValues, formValuesToUpdatePayload, validatePropertyFormValues } from "./form";

describe("surface capture without historical inference", () => {
  it("round-trips six hectare decimals and the rural upper bound without floating-point multiplication", () => {
    expect(hectaresToSquareMetres("0,000001")).toBe("0.01");
    expect(hectaresToSquareMetres("99999999,999999")).toBe("999999999999.99");
    expect(squareMetresToHectares("999999999999.99")).toBe("99999999.999999");
  });

  it("only patches the area when the operator explicitly changes it or its unit", () => {
    const saved = { ...emptyPropertyFormValues(), propertyType: "FIELD" as const, totalArea: "20000", totalAreaUnit: "" as const };
    expect(formValuesToUpdatePayload({ ...saved, propertyType: "HOUSE" }, saved)).toEqual({ propertyType: "HOUSE" });
    expect(formValuesToUpdatePayload({ ...saved, totalAreaUnit: "HA", totalAreaHa: "2" }, saved)).toEqual({ totalAreaHa: "2" });
    expect(formValuesToUpdatePayload({ ...saved, totalArea: "" }, saved)).toEqual({ totalArea: null });
  });

  it("keeps new plants optional but rejects zero; accepts an optional covered FIELD area", () => {
    const values = { ...emptyPropertyFormValues(), propertyType: "FIELD" as const, coveredArea: "0" };
    // Existing required identification/GEO fields are irrelevant to this field-level check;
    // supply the standard valid form context.
    const valid = { ...values, title: "Campo", slug: "campo-test", countryId: "ar",
      provinceId: "ba", departmentId: "dept", localityId: "loc" };
    expect(validatePropertyFormValues(valid)).toBeNull();
    expect(validatePropertyFormValues({ ...valid, propertyPlantCount: "0" })).toContain("Cantidad de plantas");
    expect(validatePropertyFormValues({ ...valid, propertyPlantCount: "2" })).toBeNull();
    expect(validatePropertyFormValues({ ...valid, totalAreaUnit: "HA", totalAreaHa: "0,000001" })).toBeNull();
    expect(validatePropertyFormValues({ ...valid, totalAreaUnit: "HA", totalAreaHa: "0,0000001" })).not.toBeNull();
  });
});
