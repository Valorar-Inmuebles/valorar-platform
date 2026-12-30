import { PageShell } from "@/components/shared/page-shell";
import { ApiErrorPanel } from "@/components/shared/api-error-panel";
import { GeoCatalogManager } from "@/components/platform/geo-catalog-manager";
import { listGeoCatalog, geoCatalogAvailability } from "@/lib/api/geo-catalog";
import { CATALOG_TABS, type CatalogLevel } from "@/lib/api/types/geo-catalog";
import { mapUnknownError } from "@/lib/api/error-map";
import { requireSuperAdminSession } from "@/lib/auth/require-super-admin";
import { redirect } from "next/navigation";

export default async function GeoCatalogPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireSuperAdminSession();
  if (session.user.tenantId !== null) redirect("/");
  const raw = await searchParams;
  const get = (key: string) => typeof raw[key] === "string" ? raw[key] as string : "";
  const level = (CATALOG_TABS.some((tab) => tab.value === get("level")) ? get("level") : "countries") as CatalogLevel;
  const query = new URLSearchParams();
  for (const key of ["q", "parentId", "countryId", "provinceId", "catalog", "sort", "direction", "page"] as const) {
    if (get(key)) query.set(key, get(key));
  }
  query.set("limit", "20");
  const shell = (content: React.ReactNode) => <PageShell
    title="Catálogo geográfico" description="Consulta del catálogo global compartido por todas las inmobiliarias."
    breadcrumbs={[{ label: "Inicio", href: "/" }, { label: "Plataforma", href: "/plataforma/tenants" }, { label: "Catálogo geográfico" }]}
  >{content}</PageShell>;
  try {
    const [data, availability] = await Promise.all([listGeoCatalog(level, query), geoCatalogAvailability()]);
    const filters: Record<string, string> = { ...Object.fromEntries(query), level };
    for (const key of ["countryId", "countryIdName", "provinceIdName", "departmentId", "departmentIdName", "localityId", "localityIdName", "neighborhoodId", "neighborhoodIdName"] as const) {
      if (get(key)) filters[key] = get(key).slice(0, key === "departmentIdName" ? 500 : 100);
    }
    return shell(<GeoCatalogManager level={level} data={data} filters={filters} ready={availability.ready} />);
  } catch (error) {
    return shell(<ApiErrorPanel message={mapUnknownError(error)} />);
  }
}
