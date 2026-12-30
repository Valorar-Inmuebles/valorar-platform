import type {
  GeoLocality,
  GeoNeighborhood,
  GeoProvince,
} from "@repo/shared-types";

async function publicGeoFetch<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api${path}`, {
    headers: { Accept: "application/json" },
    signal,
  });

  if (!response.ok) {
    throw new Error(`Geo API request failed: ${response.status}`);
  }

  return response.json() as Promise<T>;
}

export async function getProvinces(): Promise<GeoProvince[]> {
  return publicGeoFetch<GeoProvince[]>("/geo/provinces");
}

export async function getLocalitiesByProvince(
  provinceId: string,
  q?: string,
): Promise<GeoLocality[]> {
  const params = new URLSearchParams();
  if (q?.trim()) {
    params.set("q", q.trim());
  }

  const query = params.toString();
  const path = query
    ? `/geo/provinces/${provinceId}/localities?${query}`
    : `/geo/provinces/${provinceId}/localities`;

  return publicGeoFetch<GeoLocality[]>(path);
}

export async function getNeighborhoodsByLocality(
  localityId: string,
  q?: string,
): Promise<GeoNeighborhood[]> {
  const params = new URLSearchParams();
  if (q?.trim()) {
    params.set("q", q.trim());
  }

  const query = params.toString();
  const path = query
    ? `/geo/localities/${localityId}/neighborhoods?${query}`
    : `/geo/localities/${localityId}/neighborhoods`;

  return publicGeoFetch<GeoNeighborhood[]>(path);
}

export type V2Country = { id: string; name: string; iso2: string };
export type V2Department = {
  id: string;
  provinceId: string;
  name: string;
  kind: string;
};
export type V2Locality = GeoLocality & { departmentId: string };

export const getV2Countries = () =>
  publicGeoFetch<V2Country[]>("/geo/v2/countries");
export const getV2Departments = (provinceId: string) =>
  publicGeoFetch<V2Department[]>(
    `/geo/v2/provinces/${encodeURIComponent(provinceId)}/departments`,
  );
export const getV2CabaNeighborhoods = (provinceId: string) =>
  publicGeoFetch<V2Locality[]>(
    `/geo/v2/provinces/${encodeURIComponent(provinceId)}/caba-neighborhoods`,
  );
export const getV2Locality = (id: string) =>
  publicGeoFetch<V2Locality>(`/geo/v2/localities/${encodeURIComponent(id)}`);
export const getV2Localities = (departmentId: string, q = "", limit = 50, signal?: AbortSignal) => {
  const params = new URLSearchParams({ limit: String(limit) });
  if (q.trim()) params.set("q", q.trim());
  return publicGeoFetch<V2Locality[]>(
    `/geo/v2/departments/${encodeURIComponent(departmentId)}/localities?${params}`,
    signal,
  );
};
export const getV2Neighborhoods = (localityId: string, q = "", limit = 50, signal?: AbortSignal) => {
  const params = new URLSearchParams({ limit: String(limit) });
  if (q.trim()) params.set("q", q.trim());
  return publicGeoFetch<GeoNeighborhood[]>(
    `/geo/v2/localities/${encodeURIComponent(localityId)}/neighborhoods?${params}`,
    signal,
  );
};
export type V2SubNeighborhood = { id: string; neighborhoodId: string; name: string; slug?: string };
export const getV2SubNeighborhood = (id: string) => publicGeoFetch<V2SubNeighborhood>(`/geo/v2/subneighborhoods/${encodeURIComponent(id)}`);
export const getV2SubNeighborhoods = (neighborhoodId: string, q = "", limit = 50, signal?: AbortSignal) => {
  const params = new URLSearchParams({ limit: String(limit) });
  if (q.trim()) params.set("q", q.trim());
  return publicGeoFetch<V2SubNeighborhood[]>(`/geo/v2/neighborhoods/${encodeURIComponent(neighborhoodId)}/subneighborhoods?${params}`, signal);
};
