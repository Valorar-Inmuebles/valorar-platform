import { describe, expect, it } from "vitest";
import { emptyCommercialDraft, hasCommercialDraftData, validateCommercialDrafts } from "./commercial-drafts";

describe("Commercial drafts before property creation", () => {
  it("allows a property with no operation and never preselects a type", () => {
    const first = emptyCommercialDraft("first");
    expect(first.values.listingType).toBe("");
    expect(hasCommercialDraftData(first)).toBe(false);
    expect(validateCommercialDrafts([first])).toBeNull();
  });
  it("validates each independent operation and price, rejecting duplicate types", () => {
    const sale = { ...emptyCommercialDraft("first"), values: { ...emptyCommercialDraft("first").values, listingType: "SALE" as const }, prices: [{ amount: "120000", currency: "USD" as const, label: "Contado" }, { amount: "130000", currency: "USD" as const, label: "Financiado" }] };
    expect(validateCommercialDrafts([sale])).toContain("un precio por moneda");
    const validSale = { ...sale, prices: [{ amount: "120000", currency: "USD" as const, label: "" }, { amount: "130000", currency: "ARS" as const, label: "" }] };
    expect(validateCommercialDrafts([validSale])).toBeNull();
    expect(validateCommercialDrafts([validSale, { ...validSale, id: "other" }])).toContain("Ya agregaste");
    expect(validateCommercialDrafts([{ ...sale, prices: [{ amount: "0", currency: "USD", label: "" }] }])).toContain("Precio 1");
    expect(validateCommercialDrafts([{ ...sale, values: { ...sale.values, listingType: "" } }])).toContain("Seleccioná");
  });
  it("allows direct commercial status changes without a publication decision", () => {
    const draft = emptyCommercialDraft("sale");
    draft.values.listingType = "SALE";
    draft.values.status = "CLOSED";
    expect(validateCommercialDrafts([draft])).toBeNull();
    draft.values.status = "ACTIVE";
    expect(validateCommercialDrafts([draft])).toBeNull();
    draft.values.status = "RESERVED";
    expect(validateCommercialDrafts([draft])).toBeNull();
    draft.values.status = "SUSPENDED";
    expect(validateCommercialDrafts([draft])).toBeNull();
    expect(draft.values.publicationEnabled).toBe(false);
  });
});
