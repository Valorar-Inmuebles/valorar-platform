import type { PropertyListingType } from "@repo/shared-types";
import type { FieldErrors } from "@/lib/ui/field-validation";
import { moneyToInputValue, parseMoneyInput } from "@repo/shared-types/format-money";
import type {
  AdminPropertyListing,
  CreatePropertyListingPayload,
  PropertyListingFormValues,
  PropertyListingStatus,
  UpdatePropertyListingPayload,
} from "@/lib/api/types/property-listing";

export function emptyListingFormValues(): PropertyListingFormValues {
  return {
    listingType: "",
    expensesAmount: "",
    expensesCurrency: "",
    isFeatured: false,
    status: "",
    publicationEnabled: false,
  };
}

export function listingToFormValues(
  listing: AdminPropertyListing,
): PropertyListingFormValues {
  return {
    listingType: listing.listingType,
    expensesAmount:
      listing.expensesAmount != null
        ? moneyToInputValue(listing.expensesAmount)
        : "",
    expensesCurrency: listing.expensesCurrency ?? "",
    isFeatured: listing.isFeatured,
    status: listing.status,
    publicationEnabled: listing.publicationEnabled,
  };
}

function parseOptionalFloat(value: string): number | undefined {
  return parseMoneyInput(value);
}

export function validateListingCreateValues(
  values: PropertyListingFormValues,
): string | null {
  return Object.values(validateListingFields(values, true))[0] ?? null;
}

export function validateListingFields(values: PropertyListingFormValues, create: boolean): FieldErrors<keyof PropertyListingFormValues> {
  const errors: FieldErrors<keyof PropertyListingFormValues> = {};
  if (create && !values.listingType) errors.listingType = "Seleccioná un tipo de publicación.";
  if (values.expensesAmount.trim() && !values.expensesCurrency) {
    errors.expensesCurrency = "Seleccioná la moneda de expensas.";
  }
  if (!create && !values.status) errors.status = "Seleccioná un estado.";
  return errors;
}

export function validateListingEditValues(
  values: PropertyListingFormValues,
): string | null {
  return Object.values(validateListingFields(values, false))[0] ?? null;
}

export function formValuesToCreatePayload(
  values: PropertyListingFormValues,
): CreatePropertyListingPayload {
  return {
    listingType: values.listingType as PropertyListingType,
    expensesAmount: parseOptionalFloat(values.expensesAmount),
    expensesCurrency: values.expensesCurrency || undefined,
    isFeatured: values.isFeatured,
  };
}

export function formValuesToUpdatePayload(
  values: PropertyListingFormValues,
  currentStatus: PropertyListingStatus,
): UpdatePropertyListingPayload {
  const payload: UpdatePropertyListingPayload = {
    expensesAmount: parseOptionalFloat(values.expensesAmount),
    expensesCurrency: values.expensesCurrency || undefined,
    isFeatured: values.isFeatured,
  };

  if (values.status && values.status !== currentStatus) {
    payload.status = values.status;
  }

  return payload;
}
