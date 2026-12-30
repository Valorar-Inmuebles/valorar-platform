import type { PropertyListingFormValues } from "@/lib/api/types/property-listing";
import type { PropertyPriceFormValues } from "@/lib/api/types/property-price";
import { emptyListingFormValues, validateListingCreateValues, validateListingFields } from "@/lib/property/listing-form";
import { validatePriceFormValues, validatePriceFields } from "@/lib/property/price-form";
import type { FieldErrors } from "@/lib/ui/field-validation";
import { availablePriceCurrencies } from "@/lib/property/price-currencies";
import type { ListingActivationFacts } from "@/lib/property/listing-activation";
import type { PropertyListingStatus } from "@/lib/api/types/property-listing";

export type CommercialDraft = {
  id: string;
  values: PropertyListingFormValues;
  prices: PropertyPriceFormValues[];
  primaryIndex: number;
};

export function emptyCommercialDraft(id: string): CommercialDraft {
  return { id, values: { ...emptyListingFormValues(), status: "DRAFT", publicationEnabled: false }, prices: [], primaryIndex: 0 };
}

export function hasCommercialDraftData(draft: CommercialDraft): boolean {
  return Boolean(draft.values.listingType || draft.values.status === "CLOSED" || draft.values.expensesAmount || draft.values.expensesCurrency || draft.values.isFeatured || draft.prices.length);
}

export function validateCommercialDraft(draft: CommercialDraft, facts?: ListingActivationFacts): string | null {
  const error = validateListingCreateValues(draft.values);
  if (error) return error;
  for (const [index, price] of draft.prices.entries()) {
    const priceError = validatePriceFormValues(price);
    if (priceError) return `Precio ${index + 1}: ${priceError}`;
    if (!availablePriceCurrencies(draft.prices, index).some(option => option.value === price.currency)) {
      return "Sólo se permite un precio por moneda en cada comercialización.";
    }
  }
  if (draft.prices.length && (draft.primaryIndex < 0 || draft.primaryIndex >= draft.prices.length)) return "Seleccioná un precio principal.";
  if (draft.values.publicationEnabled) {
    if (!facts?.propertyIsActive || !facts.hasCoverImage || facts.imageCount < 1 ||
      (draft.values.status === "ACTIVE" && draft.prices.length === 0)) {
      return "Para publicar se necesita una propiedad activa con imagen y portada; Disponible también requiere precio principal.";
    }
  }
  return null;
}

export function validateCommercialDraftFields(draft: CommercialDraft): FieldErrors<string> {
  const errors: FieldErrors<string> = { ...validateListingFields(draft.values, true) };
  for (const [index, price] of draft.prices.entries()) {
    const priceErrors = validatePriceFields(price);
    for (const [key, message] of Object.entries(priceErrors)) errors[`price-${index}-${key}`] = message;
    if (price.currency && !availablePriceCurrencies(draft.prices, index).some(option => option.value === price.currency))
      errors[`price-${index}-currency`] = "Sólo se permite un precio por moneda en cada comercialización.";
  }
  if (draft.prices.length && (draft.primaryIndex < 0 || draft.primaryIndex >= draft.prices.length))
    errors["primaryIndex"] = "Seleccioná un precio principal.";
  return errors;
}

export function validateCommercialDrafts(drafts: CommercialDraft[], facts?: ListingActivationFacts): string | null {
  const types = new Set<string>();
  for (const draft of drafts) {
    if (!hasCommercialDraftData(draft)) continue;
    const error = validateCommercialDraft(draft, facts);
    if (error) return error;
    if (types.has(draft.values.listingType)) return "Ya agregaste una comercialización de este tipo.";
    types.add(draft.values.listingType);
  }
  return null;
}

export function initialListingStatusTransitions(status: PropertyListingStatus | ""): PropertyListingStatus[] {
  return status && status !== "DRAFT" ? [status] : [];
}
