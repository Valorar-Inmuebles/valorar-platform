"use client";

import type { ReactNode } from "react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import { DropdownMenu, type DropdownMenuItem } from "@repo/ui/dropdown-menu";
import { SystemIcon } from "@repo/icons";
import { AdminIconButton } from "@/components/shared/admin-icon-button";
import { PropertyListingStatusBadge } from "./property-listing-status-badge";
import { getListingTypeLabel } from "@/lib/format/listing-labels";
import type { PropertyListingStatus } from "@/lib/api/types/property-listing";
import type { PropertyListingType } from "@repo/shared-types";

export function PropertyCommercialSection({ children, onAdd, disabled }: { children: ReactNode; onAdd?: () => void; disabled?: boolean }) {
  return <Card id="comercializacion" className="scroll-mt-28">
    <CardHeader className="flex-row flex-wrap">
      <CardTitle>Comercialización</CardTitle>
      {onAdd && <Button type="button" variant="outline-secondary" size="md" disabled={disabled} onClick={onAdd}>Agregar comercialización</Button>}
    </CardHeader>
    <CardContent>{children}</CardContent>
  </Card>;
}

export function PropertyCommercialCard({ listingType, status, primaryPrice, count, otherPrices, isFeatured, publicationEnabled, visible, publicWebUrl, requirements, onEdit, onRemove, items, disabled }: {
  listingType: PropertyListingType; status: PropertyListingStatus;
  primaryPrice: string; count: number; otherPrices?: string;
  isFeatured: boolean; publicationEnabled: boolean; visible: boolean;
  publicWebUrl?: string; requirements?: ReactNode;
  onEdit?: () => void; onRemove?: () => void;
  items?: DropdownMenuItem[]; disabled?: boolean;
}) {
  return <Card><CardContent className="space-y-3 py-4">
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="font-medium">{getListingTypeLabel(listingType)}</h4>
          <PropertyListingStatusBadge status={status} listingType={listingType} className="admin-badge-sm" />
          {isFeatured && <Badge variant="neutral" className="admin-badge-sm">Destacada</Badge>}
        </div>
        <p className="text-sm">{primaryPrice} <span className="text-muted">· {count} {count === 1 ? "precio" : "precios"}</span></p>
        {otherPrices && <p className="text-xs text-muted">Otros precios: {otherPrices}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={visible ? "success" : publicationEnabled ? "warning" : "neutral"} className="admin-badge-sm">
            {visible ? "Visible en web" : publicationEnabled ? "Publicación bloqueada · revisar requisitos" : "No publicada"}
          </Badge>
          {visible && publicWebUrl && <a href={publicWebUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-primary underline">Ver en web</a>}
        </div>
      </div>
      {(onEdit || onRemove || (items && items.length > 0)) && <div className="flex shrink-0 items-center gap-2">
        {onEdit && <AdminIconButton label={`Editar comercialización de ${getListingTypeLabel(listingType)}`}
          disabled={disabled} onClick={onEdit} icon={<SystemIcon name="squarePen" className="size-4" />} />}
        {onRemove && <AdminIconButton label={`Quitar borrador de ${getListingTypeLabel(listingType)}`}
          disabled={disabled} onClick={onRemove} icon={<SystemIcon name="trash2" className="size-4" />} />}
        {items && items.length > 0 && <DropdownMenu asChild ariaLabel={`Más opciones de ${getListingTypeLabel(listingType)}`}
          disabled={disabled} trigger={<AdminIconButton label={`Más opciones de ${getListingTypeLabel(listingType)}`}
            icon={<SystemIcon name="ellipsis" className="size-4" />} />}
          items={items} />}
      </div>}
    </div>
    {requirements}
  </CardContent></Card>;
}
