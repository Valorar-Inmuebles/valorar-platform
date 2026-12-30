"use client";

import { usePathname, useRouter } from "next/navigation";
import { Tabs } from "@repo/ui/tabs";
import {
  developmentSubNavHref,
  resolveDevelopmentSubNavTab,
  type DevelopmentSubNavTab,
} from "@/lib/development/navigation";

const TABS: Array<{ id: DevelopmentSubNavTab; label: string }> = [
  { id: "general", label: "Datos generales" },
  { id: "tipologias", label: "Unidades" },
  { id: "imagenes", label: "Imágenes" },
];

type DevelopmentSubNavProps = {
  developmentId: string;
};

export function DevelopmentSubNav({ developmentId }: DevelopmentSubNavProps) {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  // On Datos generales, the form owns navigation so it can save before leaving.
  if (pathname === `/emprendimientos/${developmentId}`) return null;
  const activeTab = resolveDevelopmentSubNavTab(pathname, developmentId);

  return <Tabs id="development-detail-tabs" ariaLabel="Secciones del emprendimiento"
    items={TABS.map(tab => ({ value: tab.id, label: tab.label }))} value={activeTab}
    onChange={value => router.push(developmentSubNavHref(developmentId, value as DevelopmentSubNavTab))} />;
}
