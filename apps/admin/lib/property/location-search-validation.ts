import type { PropertyLocationSearchPayload } from "@/lib/api/types/property-location-search";

export type LocationSearchField = "street" | "streetNumber" | "provinceId" | "localityId" | "postalCode";

/** Mirrors existing GEO search prerequisites; never changes the confirmed location. */
export function validateLocationSearch(address: PropertyLocationSearchPayload): {
  field: LocationSearchField; message: string;
} | null {
  const street = address.street.trim();
  if (street.length < 2 || street.length > 120 || !/[\p{L}]/u.test(street))
    return { field: "street", message: "Ingresá una calle válida de al menos 2 caracteres para buscar." };
  if ((address.streetNumber?.trim().length ?? 0) > 24)
    return { field: "streetNumber", message: "El número no puede superar los 24 caracteres." };
  if ((address.postalCode?.trim().length ?? 0) > 16)
    return { field: "postalCode", message: "El código postal no puede superar los 16 caracteres." };
  if (!address.provinceId && !address.province?.trim())
    return { field: "provinceId", message: "Seleccioná una provincia para buscar la dirección." };
  if (!address.localityId && !address.city?.trim())
    return { field: "localityId", message: "Seleccioná una localidad para buscar la dirección." };
  if (Boolean(address.provinceId) !== Boolean(address.localityId))
    return { field: address.provinceId ? "localityId" : "provinceId", message: "Seleccioná provincia y localidad para buscar." };
  return null;
}
