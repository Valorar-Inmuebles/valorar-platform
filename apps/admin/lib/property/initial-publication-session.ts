/** One-time UI provenance for listings saved by the current create flow. */
const key = (propertyId: string) => `valorar:initial-publication:${propertyId}`;

export function rememberInitialPublication(propertyId: string, listingIds: string[]) {
  if (typeof window === "undefined" || listingIds.length === 0) return;
  try { window.sessionStorage.setItem(key(propertyId), JSON.stringify(listingIds)); } catch { /* Manual selection remains available. */ }
}

export function initialPublicationListingIds(propertyId: string): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const stored: unknown = JSON.parse(window.sessionStorage.getItem(key(propertyId)) ?? "[]");
    return new Set(Array.isArray(stored) ? stored.filter((id): id is string => typeof id === "string") : []);
  } catch { return new Set(); }
}

export function clearInitialPublication(propertyId: string) {
  if (typeof window === "undefined") return;
  try { window.sessionStorage.removeItem(key(propertyId)); } catch { /* No persistent publication decision is affected. */ }
}
