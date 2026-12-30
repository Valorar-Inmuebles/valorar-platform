import type { PropertyListingStatus } from "@/lib/api/types/property-listing";
import type { FieldErrors } from "@/lib/ui/field-validation";
import { moneyToInputValue, parseMoneyInput } from "@repo/shared-types/format-money";
import type {
  AdminPropertyPrice,
  CreatePropertyPricePayload,
  PropertyPriceFormValues,
  UpdatePropertyPricePayload,
} from "@/lib/api/types/property-price";

const PUBLISHABLE_LISTING_STATUSES: PropertyListingStatus[] = [
  "ACTIVE",
  "PAUSED",
  "RESERVED",
];

export function emptyPriceFormValues(): PropertyPriceFormValues {
  return {
    amount: "",
    currency: "",
    label: "",
  };
}

export function priceToFormValues(
  price: AdminPropertyPrice,
): PropertyPriceFormValues {
  return {
    amount: moneyToInputValue(price.amount),
    currency: price.currency,
    label: price.label ?? "",
  };
}

function parseAmount(value: string): number | undefined {
  return parseMoneyInput(value);
}

export function validatePriceFormValues(
  values: PropertyPriceFormValues,
): string | null {
  return Object.values(validatePriceFields(values))[0] ?? null;
}

export function validatePriceFields(values: PropertyPriceFormValues): FieldErrors<keyof PropertyPriceFormValues> {
  const errors: FieldErrors<keyof PropertyPriceFormValues> = {};
  if (!values.currency) errors.currency = "Seleccioná una moneda.";
  const amount = parseAmount(values.amount);
  if (amount === undefined) errors.amount = "Ingresá un monto válido.";
  else if (amount <= 0) errors.amount = "El monto debe ser mayor a 0.";
  return errors;
}

export function formValuesToCreatePayload(
  values: PropertyPriceFormValues,
): CreatePropertyPricePayload {
  const payload: CreatePropertyPricePayload = {
    amount: parseAmount(values.amount)!,
    currency: values.currency as CreatePropertyPricePayload["currency"],
  };

  const label = values.label.trim();
  if (label) payload.label = label;

  return payload;
}

export function formValuesToUpdatePayload(
  values: PropertyPriceFormValues,
  original?: AdminPropertyPrice,
): UpdatePropertyPricePayload {
  const payload: UpdatePropertyPricePayload = {
    amount: parseAmount(values.amount),
  };

  if (values.label.trim() !== (original?.label ?? "")) payload.label = values.label.trim();

  return payload;
}

export function canDeletePrice(
  priceCount: number,
  listingStatus: PropertyListingStatus,
): boolean {
  if (priceCount > 1) return true;
  return !PUBLISHABLE_LISTING_STATUSES.includes(listingStatus);
}

export function getDeleteBlockedReason(
  priceCount: number,
  listingStatus: PropertyListingStatus,
): string | null {
  if (canDeletePrice(priceCount, listingStatus)) return null;
  return "No podés eliminar el único precio de una publicación activa, pausada o reservada.";
}
