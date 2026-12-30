import { describe, expect, it } from "vitest";
import { emptyTypologyFormValues, formValuesToUpdatePayload, validateTypologyFormFields } from "./typology-form";
import type { AdminDevelopmentTypology } from "@/lib/api/types/development-typology";

describe("typology numeric and optional data", () => {
  it("rejects partial and invalid numbers before sending them to the API", () => {
    expect(validateTypologyFormFields({ ...emptyTypologyFormValues(), name: "A", description: "B", totalCount: "12bad", surfaceFrom: "2.123" })).toMatchObject({ totalCount: expect.any(String), surfaceFrom: expect.any(String) });
  });
  it("clears only explicitly emptied historical amounts and counts", () => {
    const previous = { totalCount: 20, availableCount: 0, surfaceFrom: 35, surfaceTo: 40, priceFrom: 100, currency: "USD" } as AdminDevelopmentTypology;
    const values = { ...emptyTypologyFormValues(), name: "Modelo", description: "Descripción", totalCount: "20", availableCount: "0", surfaceFrom: "35", surfaceTo: "40", currency: "" as const };
    expect(formValuesToUpdatePayload(values, previous)).toMatchObject({ totalCount: 20, availableCount: 0, priceFrom: null, currency: null });
  });
});
