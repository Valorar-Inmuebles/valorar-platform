import { apiFetch } from "@/lib/api/client";
import type { CatalogLevel, CatalogPage } from "@/lib/api/types/geo-catalog";

export function listGeoCatalog(level: CatalogLevel, query: URLSearchParams): Promise<CatalogPage> {
  return apiFetch<CatalogPage>(`/platform/geo-catalog/${level}?${query}`, { cache: "no-store" });
}

export function listGeoCatalogOptions(level: CatalogLevel, parentId: string, q: string): Promise<Array<{ id: string; name: string; localities?: Array<{ name: string }> }>> {
  return apiFetch(`/platform/geo-catalog/${level}/options?${new URLSearchParams({ parentId, q })}`, { cache: "no-store" });
}

export type CatalogImpact = { dependents: number; properties: number; developments: number; contracts: number };

export function getGeoCatalogImpact(level: CatalogLevel, id: string): Promise<CatalogImpact> {
  return apiFetch(`/platform/geo-catalog/${level}/${encodeURIComponent(id)}/impact`, { cache: "no-store" });
}

export function geoCatalogAvailability(): Promise<{ ready: boolean }> {
  return apiFetch('/platform/geo-catalog/availability', { cache: 'no-store' });
}

export type CreateCatalogPayload = { name: string; provinceId?: string; departmentId?: string; localityId?: string; neighborhoodId?: string; postalCode?: string };
export type UpdateCatalogPayload = { name?: string; postalCode?: string | null; isActive?: boolean };

export function createGeoCatalog(level: CatalogLevel, payload: CreateCatalogPayload) {
  return apiFetch(`/platform/geo-catalog/${level}`, { method: 'POST', body: JSON.stringify(payload) });
}
export function updateGeoCatalog(level: CatalogLevel, id: string, payload: UpdateCatalogPayload) {
  return apiFetch(`/platform/geo-catalog/${level}/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) });
}
