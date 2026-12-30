"use client";

import { useRouter } from "next/navigation";
import { Tabs } from "@repo/ui/tabs";
import { catalogHref, CATALOG_PATH, CATALOG_PREVIEW_PATH, type Section } from "@/lib/api/real-estate-catalog-types";

const primary = [
  { value: "types", label: "Tipos y subtipos de inmueble" },
  { value: "features", label: "Características" },
  { value: "preview", label: "Vista previa" },
  { value: "history", label: "Historial" },
];
const secondary = {
  types: [{ value: "types", label: "Tipos" }, { value: "subtypes", label: "Subtipos" }],
  features: [{ value: "features", label: "Características" }, { value: "groups", label: "Grupos" }, { value: "option-sets", label: "Conjuntos de opciones" }],
};

export function CatalogNavigation({ section }: { section: Section | "preview" }) {
  const router = useRouter();
  const area = section === "subtypes" ? "types" : section === "groups" || section === "option-sets" ? "features" : section;
  const navigate = (value: string) => router.push(value === "preview" ? `${CATALOG_PATH}/${CATALOG_PREVIEW_PATH}` : catalogHref(value as Section));
  return <div className="space-y-3">
    <Tabs ariaLabel="Áreas del catálogo inmobiliario" items={primary} value={area} onChange={navigate} />
    {(area === "types" || area === "features") && <Tabs ariaLabel={`Secciones de ${area === "types" ? "tipos" : "características"}`} items={secondary[area]} value={section} onChange={navigate} />}
  </div>;
}
