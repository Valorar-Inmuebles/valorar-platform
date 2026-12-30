import { describe, expect, it } from "vitest";
import { emptyPropertyFormValues, validatePropertyFormFields, validatePropertyFormValues } from "./form";
import { emptyCommercialDraft, validateCommercialDraftFields } from "./commercial-drafts";
import { emptyPriceFormValues, validatePriceFields } from "./price-form";
import { validateLocationSearch } from "./location-search-validation";

describe("G2-COM-03 field validation without domain changes", () => {
  it("collects every invalid field while preserving the legacy first-error contract", () => {
    const values = { ...emptyPropertyFormValues(), rooms: "-2", yearBuilt: "1750", totalArea: "1,234" };
    const errors = validatePropertyFormFields(values);
    expect(errors).toMatchObject({
      title: "El título es obligatorio.", propertyType: "Seleccioná un tipo de propiedad.",
      countryId: "Seleccioná un país.", rooms: "Ambientes debe ser un número entero entre 0 y 2147483647.",
      yearBuilt: "El año de construcción debe estar entre 1800 y 2100.",
    });
    expect(errors.totalArea).toBeTruthy();
    expect(validatePropertyFormValues(values)).toBe("El título es obligatorio.");
    const corrected = { ...values, title: "Casa", slug: "casa", propertyType: "HOUSE" as const,
      countryId: "ar", provinceId: "prov", departmentId: "dept", localityId: "locality",
      rooms: "2", yearBuilt: "2000", totalArea: "1,23" };
    expect(validatePropertyFormFields(corrected)).toEqual({});
    expect(validatePropertyFormFields({ ...corrected, departmentId: "" }, true)).toEqual({});
  });

  it("reports independent commercial and price errors at their inputs", () => {
    const draft = emptyCommercialDraft("draft");
    draft.prices = [emptyPriceFormValues(), emptyPriceFormValues()];
    expect(validateCommercialDraftFields(draft)).toMatchObject({
      listingType: "Seleccioná un tipo de publicación.",
      "price-0-currency": "Seleccioná una moneda.",
      "price-0-amount": "Ingresá un monto válido.",
      "price-1-currency": "Seleccioná una moneda.",
      "price-1-amount": "Ingresá un monto válido.",
    });
    expect(validatePriceFields({ amount: "0", currency: "USD", label: "" }).amount)
      .toBe("El monto debe ser mayor a 0.");
    draft.values.listingType = "RENT";
    draft.prices = [];
    expect(validateCommercialDraftFields(draft)).toEqual({});
  });

  it("requires the existing search prerequisites before requesting GEO", () => {
    const address = { street: "A", provinceId: "p", localityId: "l", country: "AR" as const };
    expect(validateLocationSearch(address)?.field).toBe("street");
    expect(validateLocationSearch({ ...address, street: "Calle", localityId: "" })?.field).toBe("localityId");
    expect(validateLocationSearch({ ...address, street: "Calle" })).toBeNull();
  });
});
