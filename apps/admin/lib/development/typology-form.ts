import type { AdminDevelopmentTypology } from "@/lib/api/types/development-typology";
import type {
  CreateDevelopmentTypologyPayload,
  DevelopmentTypologyFormValues,
  UpdateDevelopmentTypologyPayload,
} from "@/lib/api/types/development-typology";
import type { PriceCurrency } from "@/lib/api/types/development";

export function emptyTypologyFormValues(): DevelopmentTypologyFormValues {
  return {
    name: "",
    description: "",
    totalCount: "",
    availableCount: "",
    surfaceFrom: "",
    surfaceTo: "",
    priceFrom: "",
    currency: "",
  };
}

export function typologyToFormValues(
  typology: AdminDevelopmentTypology,
): DevelopmentTypologyFormValues {
  return {
    name: typology.name,
    description: typology.description,
    totalCount: typology.totalCount?.toString() ?? "",
    availableCount: typology.availableCount?.toString() ?? "",
    surfaceFrom: typology.surfaceFrom?.toString() ?? "",
    surfaceTo: typology.surfaceTo?.toString() ?? "",
    priceFrom: typology.priceFrom?.toString() ?? "",
    currency: typology.currency ?? "",
  };
}

function parseOptionalInt(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (!/^\d+$/.test(trimmed)) return undefined;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) ? parsed : undefined;
}

function parseOptionalFloat(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) return undefined;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function validateTypologyFormValues(
  values: DevelopmentTypologyFormValues,
): string | null {
  if (!values.name.trim()) return "El nombre es obligatorio.";
  if (!values.description.trim()) return "La descripción es obligatoria.";

  const totalCount = parseOptionalInt(values.totalCount);
  const availableCount = parseOptionalInt(values.availableCount);

  if (values.totalCount.trim() && (totalCount === undefined || totalCount < 1)) {
    return "Cantidad total debe ser un número entero válido.";
  }

  if (values.availableCount.trim() && availableCount === undefined) {
    return "Cantidad disponible debe ser un número entero válido.";
  }

  if (
    totalCount != null &&
    availableCount != null &&
    availableCount > totalCount
  ) {
    return "Las unidades disponibles no pueden superar el total.";
  }

  const surfaceFrom = parseOptionalFloat(values.surfaceFrom);
  const surfaceTo = parseOptionalFloat(values.surfaceTo);

  if (values.surfaceFrom.trim() && (surfaceFrom === undefined || surfaceFrom <= 0)) {
    return "Superficie desde debe ser un número válido.";
  }

  if (values.surfaceTo.trim()) {
    if (surfaceTo === undefined || surfaceTo <= 0) {
      return "Superficie hasta debe ser un número mayor a 0.";
    }
    if (surfaceFrom != null && surfaceTo < surfaceFrom) {
      return "Superficie hasta debe ser mayor o igual a superficie desde.";
    }
  }

  const priceFrom = parseOptionalFloat(values.priceFrom);
  if (values.priceFrom.trim()) {
    if (priceFrom === undefined || priceFrom <= 0) {
      return "Precio desde debe ser un número mayor a 0.";
    }
    if (!values.currency) {
      return "Seleccioná una moneda si indicás un precio.";
    }
  }

  if (values.currency && !values.priceFrom.trim()) {
    return "Indicá un precio desde si seleccionás una moneda.";
  }

  return null;
}

export function validateTypologyFormFields(values: DevelopmentTypologyFormValues): Partial<Record<keyof DevelopmentTypologyFormValues, string>> {
  const errors: Partial<Record<keyof DevelopmentTypologyFormValues, string>> = {};
  if (!values.name.trim()) errors.name = "El nombre es obligatorio.";
  if (!values.description.trim()) errors.description = "La descripción es obligatoria.";
  const total = parseOptionalInt(values.totalCount);
  const available = parseOptionalInt(values.availableCount);
  if (values.totalCount.trim() && (total === undefined || total < 1)) errors.totalCount = "Ingresá una cantidad total válida, mayor a 0.";
  if (values.availableCount.trim() && available === undefined) errors.availableCount = "Ingresá una cantidad disponible válida.";
  if (total != null && available != null && available > total) errors.availableCount = "Las disponibles no pueden superar el total.";
  const from = parseOptionalFloat(values.surfaceFrom);
  const to = parseOptionalFloat(values.surfaceTo);
  if (values.surfaceFrom.trim() && (from === undefined || from <= 0)) errors.surfaceFrom = "Ingresá una superficie inicial válida, mayor a 0.";
  if (values.surfaceTo.trim() && (to === undefined || to <= 0 || (from != null && to < from))) errors.surfaceTo = "La superficie final debe ser mayor o igual a la inicial y mayor a 0.";
  const price = parseOptionalFloat(values.priceFrom);
  if (values.priceFrom.trim() && (price === undefined || price <= 0)) errors.priceFrom = "Ingresá un precio mayor a 0.";
  if (values.priceFrom.trim() && !values.currency) errors.currency = "Seleccioná una moneda para el precio.";
  if (values.currency && !values.priceFrom.trim()) errors.priceFrom = "Indicá un precio si seleccionás una moneda.";
  return errors;
}

function buildOptionalPayload(values: DevelopmentTypologyFormValues) {
  const totalCount = parseOptionalInt(values.totalCount);
  const availableCount = parseOptionalInt(values.availableCount);
  const surfaceFrom = parseOptionalFloat(values.surfaceFrom);
  const surfaceTo = parseOptionalFloat(values.surfaceTo);
  const priceFrom = parseOptionalFloat(values.priceFrom);

  return {
    name: values.name.trim(),
    description: values.description.trim(),
    totalCount,
    availableCount,
    surfaceFrom,
    surfaceTo,
    priceFrom,
    currency: values.currency
      ? (values.currency as PriceCurrency)
      : undefined,
  };
}

export function formValuesToCreatePayload(
  developmentId: string,
  values: DevelopmentTypologyFormValues,
  sortOrder?: number,
): CreateDevelopmentTypologyPayload {
  return {
    developmentId,
    ...buildOptionalPayload(values),
    sortOrder,
  };
}

export function formValuesToUpdatePayload(
  values: DevelopmentTypologyFormValues,
  previous?: AdminDevelopmentTypology,
): UpdateDevelopmentTypologyPayload {
  const payload = buildOptionalPayload(values);
  return {
    name: payload.name,
    description: payload.description,
    totalCount: payload.totalCount ?? (previous?.totalCount != null ? null : undefined),
    availableCount: payload.availableCount ?? (previous?.availableCount != null ? null : undefined),
    surfaceFrom: payload.surfaceFrom ?? (previous?.surfaceFrom != null ? null : undefined),
    surfaceTo: payload.surfaceTo ?? (previous?.surfaceTo != null ? null : undefined),
    priceFrom: payload.priceFrom ?? (previous?.priceFrom != null ? null : undefined),
    currency: payload.currency ?? (previous?.currency != null ? null : undefined),
  };
}
