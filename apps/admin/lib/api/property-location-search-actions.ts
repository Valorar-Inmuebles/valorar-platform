"use server";

import { apiFetch, ApiError } from "@/lib/api/client";
import { mapUnknownError } from "@/lib/api/error-map";
import { validateLocationSearch, type LocationSearchField } from "@/lib/property/location-search-validation";
import type {
  PropertyLocationSearchPayload,
  PropertyLocationSearchResult,
} from "./types/property-location-search";

export type LocationSearchActionResult =
  | { ok: true; result: PropertyLocationSearchResult }
  | { ok: false; error: string; field?: LocationSearchField; retryAfterSeconds?: number };

const optionalAddressFields = [
  "streetNumber",
  "provinceId",
  "localityId",
  "neighborhoodId",
  "province",
  "city",
  "neighborhood",
  "postalCode",
] as const;

export async function searchPropertyLocationAction(
  payload: PropertyLocationSearchPayload,
  propertyId?: string,
  kind: "property" | "development" = "property",
): Promise<LocationSearchActionResult> {
  const localError = validateLocationSearch(payload);
  if (localError) return { ok: false, error: localError.message, field: localError.field };
  try {
    const address = { ...payload };
    for (const field of optionalAddressFields) {
      if (address[field] === "") delete address[field];
    }
    const path = kind === "development" ? "/developments/location-search" : propertyId
      ? `/properties/${encodeURIComponent(propertyId)}/location-search`
      : "/properties/location-search";
    const result = await apiFetch<PropertyLocationSearchResult>(path, {
      method: "POST",
      body: JSON.stringify(address),
      cache: "no-store",
    });
    return { ok: true, result };
  } catch (error) {
    if (error instanceof ApiError && error.status === 429) {
      const body =
        error.body && typeof error.body === "object"
          ? (error.body as Record<string, unknown>)
          : {};
      const seconds =
        typeof body.retryAfterSeconds === "number" &&
        Number.isFinite(body.retryAfterSeconds)
          ? body.retryAfterSeconds
          : undefined;
      return {
        ok: false,
        error: "Demasiadas búsquedas. Intentá más tarde.",
        ...(seconds ? { retryAfterSeconds: seconds } : {}),
      };
    }
    if (error instanceof ApiError && error.status === 400) {
      const messages = error.body && typeof error.body === "object" && "message" in error.body
        ? (error.body as { message: unknown }).message : undefined;
      const raw = Array.isArray(messages) ? messages.join(" ") : String(messages ?? "");
      if (/\bstreet\b|calle/i.test(raw))
        return /streetNumber/i.test(raw)
          ? { ok: false, error: "Revisá el número de la dirección.", field: "streetNumber" }
          : { ok: false, error: "Ingresá una calle válida de al menos 2 caracteres para buscar.", field: "street" };
      if (/postalCode/i.test(raw))
        return { ok: false, error: "Revisá el código postal.", field: "postalCode" };
      if (/provincia|provinceId/i.test(raw))
        return { ok: false, error: "Seleccioná una provincia válida para buscar.", field: "provinceId" };
      if (/localidad|localityId/i.test(raw))
        return { ok: false, error: "Seleccioná una localidad válida para buscar.", field: "localityId" };
    }
    console.error("Property location search failed", { status: error instanceof ApiError ? error.status : "network-or-unexpected" });
    if (error instanceof ApiError && error.status >= 500)
      return { ok: false, error: "La búsqueda no está disponible en este momento. Intentá de nuevo más tarde." };
    if (!(error instanceof ApiError) && error instanceof Error && /fetch failed|network|ECONNREFUSED|failed to fetch/i.test(error.message))
      return { ok: false, error: "No se pudo conectar con el servicio de búsqueda. Revisá la conexión e intentá de nuevo." };
    if (error instanceof ApiError && [401, 403, 404].includes(error.status))
      return { ok: false, error: mapUnknownError(error) };
    return { ok: false, error: "No se pudo buscar la ubicación. Revisá la dirección e intentá de nuevo." };
  }
}
