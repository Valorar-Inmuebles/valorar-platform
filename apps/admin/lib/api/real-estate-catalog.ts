import { apiFetch } from "@/lib/api/client";
import type { Section, CatalogPage, CatalogImpact, CatalogPayload, CatalogItem } from "./real-estate-catalog-types";
export type { Section, CatalogPage, CatalogImpact, CatalogPayload, CatalogItem } from "./real-estate-catalog-types";

export function listCatalog(section: Section, query: URLSearchParams): Promise<CatalogPage> {
  return apiFetch(`/platform/real-estate-catalog/${section}?${query}`, { cache: "no-store" });
}
export function listTenantCatalog(section: "types" | "subtypes" | "groups" | "features" | "option-sets"): Promise<CatalogPage> {
  return listAllTenantCatalog(section);
}
async function listAllTenantCatalog(section: "types" | "subtypes" | "groups" | "features" | "option-sets"): Promise<CatalogPage> {
  const first = await apiFetch<CatalogPage>(`/real-estate-catalog/${section}?limit=100`, { cache: "no-store" });
  const items = [...first.items];
  for (let page = 2; items.length < first.total; page++) {
    const next = await apiFetch<CatalogPage>(`/real-estate-catalog/${section}?limit=100&page=${page}`, { cache: "no-store" });
    if (!next.items.length) throw new Error("El catálogo no devolvió todas las páginas esperadas");
    items.push(...next.items);
  }
  return { ...first, items };
}
export function catalogImpact(section: Section, id: string): Promise<CatalogImpact> {
  return apiFetch(`/platform/real-estate-catalog/${section}/${encodeURIComponent(id)}/impact`, { cache: "no-store" });
}
export function createCatalog(section: Section, payload: CatalogPayload): Promise<CatalogItem> {
  return apiFetch(`/platform/real-estate-catalog/${section}`, { method: "POST", body: JSON.stringify(payload) });
}
export function updateCatalog(section: Section, id: string, payload: CatalogPayload): Promise<CatalogItem> {
  return apiFetch(`/platform/real-estate-catalog/${section}/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(payload) });
}
