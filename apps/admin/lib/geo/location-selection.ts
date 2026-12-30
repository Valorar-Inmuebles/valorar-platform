import type { PropertyLocationValue } from "@/components/property/property-location-fields";

export function selectLocationLevel(
  current: PropertyLocationValue,
  level: "country" | "province" | "department" | "locality" | "neighborhood" | "subneighborhood",
  id: string,
  name = "",
): PropertyLocationValue {
  const next = { ...current };
  if (level === "country") {
    next.countryId = id;
    next.provinceId = "";
    next.provinceName = "";
  }
  if (level === "country" || level === "province") {
    if (level === "province") {
      next.provinceId = id;
      next.provinceName = name;
    }
    next.departmentId = "";
    next.departmentName = "";
  }
  if (level === "country" || level === "province" || level === "department") {
    if (level === "department") {
      next.departmentId = id;
      next.departmentName = name;
    }
    next.localityId = "";
    next.localityName = "";
  }
  if (level !== "neighborhood" && level !== "subneighborhood") {
    if (level === "locality") {
      next.localityId = id;
      next.localityName = name;
    }
    next.neighborhoodId = "";
    next.neighborhoodName = "";
  } else if (level === "neighborhood") {
    next.neighborhoodId = id;
    next.neighborhoodName = name;
  }
  if (level === "subneighborhood") { next.subNeighborhoodId = id; next.subNeighborhoodName = name; }
  else if (current.subNeighborhoodId || current.subNeighborhoodName) { next.subNeighborhoodId = ""; next.subNeighborhoodName = ""; }
  return next;
}

export function selectCabaNeighborhood(
  current: PropertyLocationValue,
  locality: { id: string; name: string; provinceId: string; departmentId: string } | null,
): PropertyLocationValue {
  if (!locality) return selectLocationLevel(current, "department", "");
  if (locality.provinceId !== current.provinceId || !locality.departmentId)
    throw new Error("El barrio no pertenece a la provincia seleccionada.");
  return selectLocationLevel(
    { ...current, departmentId: locality.departmentId, departmentName: "" },
    "locality",
    locality.id,
    locality.name,
  );
}
