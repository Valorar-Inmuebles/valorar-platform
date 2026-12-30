import type { PropertyType } from "@repo/shared-types";
import { propertySlugFromTitle } from "@repo/property-rules";
import { internalCodeError } from "@repo/shared-types/internal-code";
import type {
  AdminProperty,
  CreatePropertyPayload,
  PropertyFormValues,
  UpdatePropertyPayload,
} from "@/lib/api/types/property";
import { hectaresToSquareMetres, squareMetresToHectares } from "./area-units";
import type { FieldErrors } from "@/lib/ui/field-validation";

export function slugifyTitle(value: string): string {
  return value.trim() ? propertySlugFromTitle(value) : "";
}

export function emptyPropertyFormValues(): PropertyFormValues {
  return {
    title: "",
    slug: "",
    propertyType: "",
    subtypeId: "",
    city: "",
    description: "",
    internalCode: "",
    condition: "",
    street: "",
    streetNumber: "",
    floor: "",
    apartment: "",
    neighborhood: "",
    province: "",
    countryId: "",
    provinceId: "",
    departmentId: "",
    departmentName: "",
    localityId: "",
    neighborhoodId: "",
    subNeighborhoodId: "",
    provinceName: "",
    localityName: "",
    neighborhoodName: "",
    postalCode: "",
    latitude: "",
    longitude: "",
    rooms: "",
    bedrooms: "",
    bathrooms: "",
    halfBathrooms: "",
    parkingSpaces: "",
    propertyPlantCount: "",
    totalArea: "",
    totalAreaHa: "",
    totalAreaUnit: "",
    coveredArea: "",
    semiCoveredArea: "",
    uncoveredArea: "",
    lotFront: "",
    lotDepth: "",
    yearBuilt: "",
    orientation: "",
    layout: "",
    brightness: "",
    assignedToId: "",
  };
}

export function propertyToFormValues(
  property: AdminProperty,
): PropertyFormValues {
  return {
    title: property.title,
    slug: property.slug,
    propertyType: property.propertyType,
    subtypeId: property.subtypeId ?? "",
    city: property.localityName ?? property.city,
    description: property.description ?? "",
    internalCode: property.internalCode ?? "",
    condition: property.condition ?? "",
    street: property.street ?? "",
    streetNumber: property.streetNumber ?? "",
    floor: property.floor ?? "",
    apartment: property.apartment ?? "",
    neighborhood: property.neighborhoodName ?? property.neighborhood ?? "",
    province: property.provinceName ?? property.province ?? "",
    countryId: property.countryId ?? "",
    provinceId: property.provinceId ?? "",
    departmentId: "",
    departmentName: "",
    localityId: property.localityId ?? "",
    neighborhoodId: property.neighborhoodId ?? "",
    subNeighborhoodId: property.subNeighborhoodId ?? "",
    provinceName: property.provinceName ?? property.province ?? "",
    localityName: property.localityName ?? property.city,
    neighborhoodName: property.neighborhoodName ?? property.neighborhood ?? "",
    postalCode: property.postalCode ?? "",
    latitude: property.latitude?.toString() ?? "",
    longitude: property.longitude?.toString() ?? "",
    rooms: property.rooms?.toString() ?? "",
    bedrooms: property.bedrooms?.toString() ?? "",
    bathrooms: property.bathrooms?.toString() ?? "",
    halfBathrooms: property.halfBathrooms?.toString() ?? "",
    parkingSpaces: property.parkingSpaces?.toString() ?? "",
    propertyPlantCount: property.propertyPlantCount?.toString() ?? "",
    totalArea: property.totalArea?.toString() ?? "",
    totalAreaHa: property.totalAreaUnit === "HA" ? property.totalAreaHa ?? squareMetresToHectares(property.totalArea?.toString() ?? "") : "",
    totalAreaUnit: property.totalAreaUnit ?? "",
    coveredArea: property.coveredArea?.toString() ?? "",
    semiCoveredArea: property.semiCoveredArea?.toString() ?? "",
    uncoveredArea: property.uncoveredArea?.toString() ?? "",
    lotFront: property.lotFront?.toString() ?? "",
    lotDepth: property.lotDepth?.toString() ?? "",
    yearBuilt: property.yearBuilt?.toString() ?? "",
    orientation: property.orientation ?? "",
    layout: property.layout ?? "",
    brightness: property.brightness ?? "",
    assignedToId: property.assignedToId ?? "",
  };
}

function parseOptionalInt(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return /^\d+$/.test(trimmed) ? Number(trimmed) : undefined;
}

function parseOptionalFloat(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const parsed = Number(trimmed.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : undefined;
}

function trimOrUndefined(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function validateOptionalNonNegativeInt(
  value: string,
  label: string,
): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const parsed = Number(trimmed);
  if (
    !/^\d+$/.test(trimmed) ||
    !Number.isInteger(parsed) ||
    parsed > 2147483647
  ) {
    return `${label} debe ser un número entero entre 0 y 2147483647.`;
  }

  return null;
}

function validateOptionalNonNegativeFloat(
  value: string,
  label: string,
): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const parsed = Number(trimmed.replace(",", "."));
  if (
    !/^(?:\d+(?:[.,]\d{0,2})?|[.,]\d{1,2})$/.test(trimmed) ||
    !Number.isFinite(parsed) ||
    parsed > 99999999.99
  ) {
    return `${label} debe estar entre 0 y 99999999,99 y tener hasta 2 decimales, sin separadores de miles.`;
  }

  return null;
}

export function validatePropertyFormValues(
  values: PropertyFormValues,
  preserveLegacy = false,
): string | null {
  return Object.values(validatePropertyFormFields(values, preserveLegacy))[0] ?? null;
}

export function validatePropertyFormFields(
  values: PropertyFormValues,
  preserveLegacy = false,
  originalInternalCode = "",
): FieldErrors<keyof PropertyFormValues> {
  const errors: FieldErrors<keyof PropertyFormValues> = {};
  if (values.internalCode !== originalInternalCode) {
    const error = internalCodeError(values.internalCode);
    if (error) errors.internalCode = error;
  }
  if (!values.title.trim()) errors.title = "El título es obligatorio.";
  if (!values.slug.trim()) errors.slug = "El slug es obligatorio.";
  else if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(values.slug))
    errors.slug = "El slug solo puede contener minúsculas, números y guiones.";
  else if (values.slug.length < 3)
    errors.slug = "El slug debe tener al menos 3 caracteres.";
  if (!values.propertyType) errors.propertyType = "Seleccioná un tipo de propiedad.";
  if (!preserveLegacy) {
    if (!values.countryId.trim()) errors.countryId = "Seleccioná un país.";
    if (!values.provinceId.trim()) errors.provinceId = "Seleccioná una provincia.";
    if (!values.departmentId.trim())
      errors.departmentId = "Seleccioná un partido, departamento o comuna.";
    if (!values.localityId.trim()) errors.localityId = "Seleccioná una localidad.";
  }

  const intFields: Array<[keyof PropertyFormValues, string]> = [
    ["rooms", "Ambientes"], ["bedrooms", "Dormitorios"],
    ["bathrooms", "Baños"], ["halfBathrooms", "Toilettes"],
    ["parkingSpaces", "Cocheras"], ["propertyPlantCount", "Cantidad de plantas"],
  ];

  for (const [key, label] of intFields) {
    const value = values[key] as string;
    if (label === "Cantidad de plantas") {
      if (value.trim() && (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 999))
        errors[key] = "Cantidad de plantas debe estar entre 1 y 999.";
      continue;
    }
    const error = validateOptionalNonNegativeInt(value, label);
    if (error) errors[key] = error;
  }

  const floatFields: Array<[keyof PropertyFormValues, string]> = [
    ["coveredArea", "Superficie cubierta"],
    ["semiCoveredArea", "Superficie semicubierta"],
    ["uncoveredArea", "Superficie descubierta"],
    ["lotFront", "Frente del terreno"], ["lotDepth", "Fondo del terreno"],
  ];

  for (const [key, label] of floatFields) {
    const value = values[key] as string;
    const error = validateOptionalNonNegativeFloat(value, label);
    if (error) errors[key] = error;
  }
  if (values.totalAreaUnit !== "HA" || values.propertyType !== "FIELD") {
    const total = values.totalArea.trim();
    if (total && (!/^(?:\d+(?:[.,]\d{0,2})?|[.,]\d{1,2})$/.test(total) ||
      Number(total.replace(",", ".")) > 999999999999.99))
      errors.totalArea = "La superficie total debe tener hasta 2 decimales y no exceder 999999999999,99 m².";
  }
  if (values.totalAreaUnit === "HA" && values.propertyType === "FIELD") {
    if (values.totalAreaHa.trim() && (!/^\d{1,8}(?:[.,]\d{1,6})?$/.test(values.totalAreaHa.trim()) ||
        hectaresToSquareMetres(values.totalAreaHa) === null))
      errors.totalAreaHa = "La superficie del terreno debe tener hasta 8 enteros y 6 decimales en hectáreas.";
  }

  const yearBuiltTrimmed = values.yearBuilt.trim();
  if (yearBuiltTrimmed) {
    const yearBuilt = Number(yearBuiltTrimmed);
    if (
      !/^\d{4}$/.test(yearBuiltTrimmed) ||
      yearBuilt < 1800 ||
      yearBuilt > 2100
    ) {
      errors.yearBuilt = "El año de construcción debe estar entre 1800 y 2100.";
    }
  }

  const latitudeTrimmed = values.latitude.trim();
  if (latitudeTrimmed) {
    const latitude = Number(latitudeTrimmed);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
      errors.latitude = "La latitud debe estar entre -90 y 90.";
    }
  }

  const longitudeTrimmed = values.longitude.trim();
  if (longitudeTrimmed) {
    const longitude = Number(longitudeTrimmed);
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      errors.longitude = "La longitud debe estar entre -180 y 180.";
    }
  }

  return errors;
}

function formValuesToPayload(
  values: PropertyFormValues,
): CreatePropertyPayload {
  return {
    slug: values.slug.trim(),
    title: values.title.trim(),
    propertyType: values.propertyType as PropertyType,
    subtypeId: values.subtypeId || undefined,
    city: values.localityName.trim(),
    ...(values.departmentId
      ? {
          countryId: values.countryId.trim(),
          departmentId: values.departmentId.trim(),
          provinceId: values.provinceId.trim(),
          localityId: values.localityId.trim(),
          neighborhoodId: values.neighborhoodId.trim() || null,
          subNeighborhoodId: values.subNeighborhoodId.trim() || null,
        }
      : {}),
    province: values.provinceName.trim() || undefined,
    description: trimOrUndefined(values.description),
    internalCode: trimOrUndefined(values.internalCode),
    condition: values.condition || undefined,
    street: trimOrUndefined(values.street),
    streetNumber: trimOrUndefined(values.streetNumber),
    floor: trimOrUndefined(values.floor),
    apartment: trimOrUndefined(values.apartment),
    neighborhood: trimOrUndefined(values.neighborhoodName),
    postalCode: trimOrUndefined(values.postalCode),
    latitude: parseOptionalFloat(values.latitude),
    longitude: parseOptionalFloat(values.longitude),
    rooms: parseOptionalInt(values.rooms),
    bedrooms: parseOptionalInt(values.bedrooms),
    bathrooms: parseOptionalInt(values.bathrooms),
    halfBathrooms: parseOptionalInt(values.halfBathrooms),
    parkingSpaces: parseOptionalInt(values.parkingSpaces),
    propertyPlantCount: parseOptionalInt(values.propertyPlantCount),
    ...(values.totalAreaUnit === "HA" && values.propertyType === "FIELD"
      ? { totalAreaHa: values.totalAreaHa.trim().replace(",", ".") || undefined }
      : { totalArea: parseOptionalFloat(values.totalArea) }),
    coveredArea: parseOptionalFloat(values.coveredArea),
    semiCoveredArea: parseOptionalFloat(values.semiCoveredArea),
    uncoveredArea: parseOptionalFloat(values.uncoveredArea),
    lotFront: parseOptionalFloat(values.lotFront),
    lotDepth: parseOptionalFloat(values.lotDepth),
    yearBuilt: parseOptionalInt(values.yearBuilt),
    orientation: values.orientation || undefined,
    layout: values.layout || undefined,
    brightness: values.brightness || undefined,
    assignedToId: values.assignedToId.trim() || null,
  };
}

export function formValuesToCreatePayload(
  values: PropertyFormValues,
): CreatePropertyPayload {
  const payload = formValuesToPayload(values);
  // The visible slug is only a preview. The API chooses/reserves the final URL.
  delete payload.slug;
  return payload;
}

export function formValuesToUpdatePayload(
  values: PropertyFormValues,
  initialValues: PropertyFormValues,
): UpdatePropertyPayload {
  const current = formValuesToPayload(values);
  const initial = formValuesToPayload(initialValues);
  const patch = Object.fromEntries(
    Object.entries(current)
      .filter(([key]) => key !== "totalArea" && key !== "totalAreaHa")
      .filter(([key, value]) => value !== initial[key as keyof typeof initial])
      // Empty optional inputs represent an intentional clear only if changed.
      .map(([key, value]) => [key, value === undefined ? null : value]),
  ) as UpdatePropertyPayload;

  if (current.totalArea !== initial.totalArea || current.totalAreaHa !== initial.totalAreaHa ||
      (values.propertyType === "FIELD" && values.totalAreaUnit !== initialValues.totalAreaUnit)) {
    if (values.propertyType === "FIELD" && values.totalAreaUnit === "HA")
      patch.totalAreaHa = current.totalAreaHa ?? null;
    else patch.totalArea = current.totalArea ?? null;
  }

  if (
    current.provinceId !== initial.provinceId ||
    current.departmentId !== initial.departmentId ||
    current.localityId !== initial.localityId ||
    current.neighborhoodId !== initial.neighborhoodId
    || current.subNeighborhoodId !== initial.subNeighborhoodId
  ) {
    // GEO is a hierarchical write unit. Include the unchanged parent and postal
    // override too: the existing resolver otherwise applies the locality default.
    Object.assign(patch, {
      provinceId: current.provinceId,
      departmentId: current.departmentId,
      countryId: current.countryId,
      localityId: current.localityId,
      neighborhoodId: current.neighborhoodId,
      subNeighborhoodId: current.subNeighborhoodId,
      ...(current.postalCode !== undefined
        ? { postalCode: current.postalCode }
        : {}),
    });
  }
  return patch;
}
