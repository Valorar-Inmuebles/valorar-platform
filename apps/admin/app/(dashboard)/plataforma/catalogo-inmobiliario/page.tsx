import { redirect } from "next/navigation";
import { catalogHref, CATALOG_SECTIONS, type Section } from "@/lib/api/real-estate-catalog-types";

export default async function CatalogIndex({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const legacy = typeof raw.section === "string" ? raw.section : "types";
  const section = (CATALOG_SECTIONS.some(item => item.value === legacy) ? legacy : "types") as Section;
  const params: Record<string, string> = {};
  for (const key of ["q", "page", "groupId", "category", "propertyType", "context", "optionSetId", "isActive"]) {
    if (typeof raw[key] === "string") params[key] = raw[key];
  }
  redirect(catalogHref(section, params));
}
