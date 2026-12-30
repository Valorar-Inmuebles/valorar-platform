"use client";

import { usePathname, useRouter } from "next/navigation";
import { Tabs } from "@repo/ui/tabs";
import {
  propertySubNavHref,
  resolvePropertySubNavTab,
  type PropertySubNavTab,
} from "@/lib/property/navigation";

const TABS: Array<{ id: PropertySubNavTab; label: string }> = [
  { id: "general", label: "Datos generales" },
  { id: "imagenes", label: "Imágenes" },
];

type PropertySubNavProps = {
  propertyId: string;
};

export function PropertySubNav({ propertyId }: PropertySubNavProps) {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  // The form owns the navigation while it has unsaved changes.
  if (pathname === `/propiedades/${propertyId}`) return null;
  const activeTab = resolvePropertySubNavTab(pathname, propertyId);

  return <Tabs id="property-detail-tabs" ariaLabel="Secciones de la propiedad"
    items={TABS.map(tab => ({ value: tab.id, label: tab.label }))}
    value={activeTab} onChange={value => {
      const href = propertySubNavHref(propertyId, value as PropertySubNavTab);
      if (pathname !== href) router.push(href);
    }} />;
}
