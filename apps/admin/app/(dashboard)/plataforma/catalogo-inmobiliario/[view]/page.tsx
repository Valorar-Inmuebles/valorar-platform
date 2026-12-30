import { notFound, redirect } from "next/navigation";
import { PageShell } from "@/components/shared/page-shell";
import { ApiErrorPanel } from "@/components/shared/api-error-panel";
import { RealEstateCatalogManager } from "@/components/platform/real-estate-catalog-manager";
import { CatalogPreview } from "@/components/platform/catalog-preview";
import { listCatalog } from "@/lib/api/real-estate-catalog";
import { CATALOG_SECTIONS, CATALOG_PATH, CATALOG_PREVIEW_PATH, type Section } from "@/lib/api/real-estate-catalog-types";
import { requireSuperAdminSession } from "@/lib/auth/require-super-admin";
import { mapUnknownError } from "@/lib/api/error-map";

export default async function CatalogView({ params, searchParams }: { params: Promise<{ view: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireSuperAdminSession();
  if (session.user.tenantId !== null) redirect("/");
  const { view } = await params;
  const section = CATALOG_SECTIONS.find(item => item.path === view);
  if (!section && view !== CATALOG_PREVIEW_PATH) notFound();
  const raw = await searchParams;
  const get = (key: string) => typeof raw[key] === "string" ? (raw[key] as string) : "";
  const query = new URLSearchParams();
  const allowed = view === CATALOG_PREVIEW_PATH ? [] : section?.value === "history" ? ["page"] : section?.value === "features" ? ["q", "page", "groupId", "category", "propertyType", "context", "optionSetId", "isActive"] : section?.value === "subtypes" ? ["q", "page", "propertyType", "isActive"] : ["q", "page", "groupId", "isActive"];
  for (const key of allowed) if (get(key)) query.set(key, get(key).slice(0, 100));
  query.set("limit", section?.value === "features" ? "100" : "20");
  const shell = (content: React.ReactNode) => <PageShell title={view === CATALOG_PREVIEW_PATH ? "Vista previa del catálogo" : section!.label} description={view === CATALOG_PREVIEW_PATH ? "Explorá la configuración real por tipo y contexto. Las reglas aún conservan el comportamiento histórico." : section!.description} breadcrumbs={[{ label: "Inicio", href: "/" }, { label: "Plataforma", href: "/plataforma/tenants" }, { label: "Catálogo inmobiliario", href: CATALOG_PATH }, { label: view === CATALOG_PREVIEW_PATH ? "Vista previa" : section!.label }]}>{content}</PageShell>;
  try {
    const full = new URLSearchParams({ limit: "100" });
    const current = section?.value;
    const needs = new Set<Section>(view === CATALOG_PREVIEW_PATH ? ["groups", "option-sets", "types", "subtypes", "features"] : current === "history" ? [] : current === "subtypes" ? ["types"] : current === "features" ? ["groups", "option-sets", "types", ...(query.size === 1 ? ["features" as const] : [])] : current === "option-sets" ? ["groups", "features"] : current === "groups" ? ["features", "option-sets"] : ["types", "subtypes", "features"]);
    const entries = await Promise.all([...needs].map(async key => [key, (await listCatalog(key, full)).items] as const));
    const related = Object.fromEntries(entries) as Partial<Record<Section, Awaited<ReturnType<typeof listCatalog>>["items"]>>;
    const groups = related.groups ?? [], sets = related["option-sets"] ?? [], types = related.types ?? [], subtypes = related.subtypes ?? [], features = related.features ?? [];
    if (view === CATALOG_PREVIEW_PATH) return shell(<CatalogPreview groups={groups} sets={sets} types={types} subtypes={subtypes} features={features} initialType={get("propertyType")} initialContext={get("context")} />);
    const data = current === "features" && query.size === 1 ? { items: features, total: features.length, page: 1, limit: 100 } : await listCatalog(current!, query);
    return shell(<RealEstateCatalogManager key={current} section={current!} data={data} filters={Object.fromEntries(query)} groups={groups} sets={sets} types={types} subtypes={subtypes} features={features} />);
  } catch (error) { return shell(<ApiErrorPanel message={mapUnknownError(error)} />); }
}
