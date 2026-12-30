import { Badge } from "@repo/ui/badge";
import { PropertyLifecycleActions } from "@/components/property/property-row-actions";
import type { AdminProperty } from "@/lib/api/types/property";
import { getPropertyTypeLabel } from "@/lib/format/property-labels";
import { formatPropertyPriceLabel } from "@/lib/format/price";
import type { PropertyExecutiveSnapshot } from "@/lib/property/property-executive";
import { cn } from "@/lib/cn";
import { PropertyPublicationAction } from "./property-publication-control";

type PropertyExecutiveHeaderProps = {
  property: AdminProperty;
  snapshot: PropertyExecutiveSnapshot;
  className?: string;
  canManageDeletion?: boolean;
  canEdit?: boolean;
};

export function PropertyExecutiveHeader({
  property,
  snapshot,
  className,
  canManageDeletion = false,
  canEdit = false,
}: PropertyExecutiveHeaderProps) {
  const updatedLabel = new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(snapshot.updatedAt));

  const locationParts: string[] = [];
  const shortAddress = snapshot.shortAddress.trim();

  if (shortAddress) {
    locationParts.push(shortAddress);
  }

  if (
    snapshot.localityLabel !== "—" &&
    !locationParts.includes(snapshot.localityLabel)
  ) {
    locationParts.push(snapshot.localityLabel);
  }

  if (
    snapshot.provinceLabel !== "—" &&
    !locationParts.includes(snapshot.provinceLabel)
  ) {
    locationParts.push(snapshot.provinceLabel);
  }

  const priceLabel = formatPropertyPriceLabel(
    snapshot.primaryPrice?.amount,
    snapshot.primaryPrice?.currency,
  );
  const hasPrice = snapshot.primaryPrice != null;

  return (
    <section
      className={cn(
        "rounded-xl bg-gradient-to-br from-white via-white to-zinc-50/90 px-4 py-3 ring-1 ring-border/60 sm:px-5 sm:py-3.5",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <Badge variant="neutral">
            {getPropertyTypeLabel(property.propertyType)}
          </Badge>
          <Badge
            variant={
              snapshot.lifecycleLabel === "Activa" ? "success" : "neutral"
            }
          >
            {snapshot.lifecycleLabel}
          </Badge>
          <Badge
            variant={
              snapshot.commercialLabel === "Publicada" ? "info" :
                snapshot.commercialLabel === "Lista para publicar" ? "success" : "warning"
            }
          >
            {snapshot.commercialLabel}
          </Badge>
          {snapshot.isFeatured ? <Badge variant="info">Destacada</Badge> : null}
        </div>
        <time
          dateTime={snapshot.updatedAt}
          className="shrink-0 text-[11px] text-muted"
          title="Última modificación"
        >
          {updatedLabel}
        </time>
      </div>

      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <h1 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">
            {property.title}
          </h1>
          {locationParts.length > 0 ? (
            <p className="text-sm text-muted">{locationParts.join(" · ")}</p>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-col items-end gap-2 text-right">
          <div>
            <p className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              {priceLabel}
            </p>
            {hasPrice ? (
              <p className="text-xs text-muted">
                {snapshot.primaryPrice!.listingTypeLabel} ·{" "}
                {snapshot.primaryPrice!.currency}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <PropertyPublicationAction propertyId={property.id} canEdit={canEdit} published={snapshot.commercialLabel === "Publicada"} />
            <PropertyLifecycleActions
              property={property}
              activeListingsCount={snapshot.activeOperationsCount}
              presentation="menu"
              canManageDeletion={canManageDeletion}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
