"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";
import { Button } from "@repo/ui/button";
import { ErrorMessage } from "@repo/ui/form-field";
import { ConfirmModal } from "@repo/ui/modal";
import { SidePanel, SidePanelContent, SidePanelDescription, SidePanelFooter, SidePanelHeader, SidePanelTitle } from "@repo/ui/side-panel";
import { useToast } from "@repo/ui/toast";
import { PropertyCommercialDraftFields } from "./property-commercial-draft-fields";
import { PropertyCommercialCard, PropertyCommercialSection } from "./property-commercial-card";
import { PropertyInfoState } from "./property-info-state";
import { PropertyListingCommercialPanel } from "./property-listing-commercial-panel";
import { PropertyListingRequirements } from "./property-publishability-panel";
import { closeListingCommercializationClient } from "@/lib/api/commercialization-client";
import { createPropertyListingAction, updatePropertyListingAction } from "@/lib/api/property-listing-actions";
import { createPropertyPriceAction } from "@/lib/api/property-price-actions";
import type { AdminPropertyListing } from "@/lib/api/types/property-listing";
import type { AdminPropertyPrice } from "@/lib/api/types/property-price";
import { emptyCommercialDraft, initialListingStatusTransitions, validateCommercialDraft, type CommercialDraft } from "@/lib/property/commercial-drafts";
import { formValuesToCreatePayload as listingCreatePayload } from "@/lib/property/listing-form";
import { formValuesToCreatePayload as priceCreatePayload } from "@/lib/property/price-form";
import { type ListingActivationFacts } from "@/lib/property/listing-activation";
import { formatOtherPrices, summarizeListingPrices } from "@/lib/property/commercialization";
import { applyListingMutation, applyListingPricesMutation } from "@/lib/property/commercialization-state";
import type { ListingPublishability } from "@/lib/property/publishability";
import { getListingStatusLabel, getListingTypeLabel } from "@/lib/format/listing-labels";
import { formatPrice } from "@/lib/format/price";
import { focusInvalidField } from "@/lib/ui/field-validation";

type Props = {
  canEdit: boolean;
  activationFacts: ListingActivationFacts;
  propertyId: string;
  propertySlug: string;
  listings: AdminPropertyListing[];
  pricesByListingId: Record<string, AdminPropertyPrice[]>;
  publishabilityByListingId: Record<string, ListingPublishability>;
};

export function PropertyCommercializationView({ canEdit, activationFacts, propertyId, propertySlug, listings: initialListings, pricesByListingId: initialPrices, publishabilityByListingId: initialPublishability }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const [listings, setListings] = useState(initialListings);
  const [pricesByListingId, setPricesByListingId] = useState(initialPrices);
  const [publishabilityByListingId, setPublishabilityByListingId] = useState(initialPublishability);
  const [closeTarget, setCloseTarget] = useState<AdminPropertyListing | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [draft, setDraft] = useState(() => emptyCommercialDraft("new"));
  const [createError, setCreateError] = useState("");
  const [pending, startTransition] = useTransition();

  useEffect(() => { setListings(initialListings); setPricesByListingId(initialPrices); setPublishabilityByListingId(initialPublishability); }, [initialListings, initialPrices, initialPublishability]);
  useEffect(() => {
    if (searchParams.get("addCommercialization") === "1" && canEdit && listings.length < 3) setCreateOpen(true);
  }, [searchParams, canEdit, listings.length]);
  const closeCreate = () => {
    setCreateOpen(false);
    if (searchParams.get("addCommercialization") === "1") {
      const params = new URLSearchParams(searchParams.toString());
      params.delete("addCommercialization");
      window.history.replaceState(null, "", `${pathname}${params.size ? `?${params}` : ""}${window.location.hash}`);
    }
  };
  const editingListing = listings.find(listing => listing.id === searchParams.get("edit"));
  const editHref = useCallback((id: string | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (id) params.set("edit", id); else params.delete("edit");
    return `${pathname}${params.size ? `?${params}` : ""}`;
  }, [pathname, searchParams]);
  const openEdit = (listing: AdminPropertyListing) => {
    window.history.replaceState(null, "", editHref(listing.id));
  };
  const closeEdit = () => { window.history.replaceState(null, "", editHref(null)); };
  const listingSaved = (listing: AdminPropertyListing, publishability: ListingPublishability) => {
    const next = applyListingMutation(listings, publishabilityByListingId, listing, publishability);
    setListings(next.listings);
    setPublishabilityByListingId(next.publishabilityByListingId);
    router.refresh();
  };
  const pricesSaved = (listingId: string, prices: AdminPropertyPrice[], publishability: ListingPublishability, refresh = false) => {
    const next = applyListingPricesMutation(pricesByListingId, publishabilityByListingId, listingId, prices, publishability);
    setPricesByListingId(next.pricesByListingId);
    setPublishabilityByListingId(next.publishabilityByListingId);
    if (refresh) router.refresh();
  };
  const confirmCreate = (selectedDraft: CommercialDraft) => {
    const message = validateCommercialDraft(selectedDraft, activationFacts);
    if (message) { setCreateError(message); return; }
    if (listings.some(listing => listing.listingType === selectedDraft.values.listingType)) {
      setCreateError("Ya existe una operación de este tipo. Editala desde su card.");
      requestAnimationFrame(() => {
        const control = document.getElementById("field-listingType");
        if (control) focusInvalidField(control);
      });
      return;
    }
    setCreateError("");
    startTransition(async () => {
      const result = await createPropertyListingAction(propertyId, listingCreatePayload(selectedDraft.values), propertySlug);
      if (!result.ok || !result.id) {
        const error = result.ok ? "La operación se creó pero no se recibió su identificador. Recargá antes de volver a intentar." : result.error;
        if (result.ok) { toast.error(error); closeCreate(); router.refresh(); } else setCreateError(error);
        return;
      }
      for (const price of selectedDraft.prices) {
        const priceResult = await createPropertyPriceAction(propertyId, result.id, priceCreatePayload(price), propertySlug);
        if (!priceResult.ok) {
          toast.error(`La operación se creó, pero no se guardaron todos los precios: ${priceResult.error}`);
          closeCreate();
          router.refresh();
          return;
        }
      }
      for (const status of initialListingStatusTransitions(selectedDraft.values.status)) {
        const statusResult = await updatePropertyListingAction(propertyId, result.id, { status }, propertySlug);
        if (!statusResult.ok) {
          toast.error(`La operación se creó, pero no se pudo guardar el estado: ${statusResult.error}`);
          closeCreate();
          router.refresh();
          return;
        }
      }
      closeCreate();
      setDraft(emptyCommercialDraft("new"));
      toast.success("Comercialización agregada como borrador.");
      router.refresh();
    });
  };
  const confirmClose = () => {
    if (!closeTarget) return;
    const target = closeTarget;
    startTransition(async () => {
      const result = await closeListingCommercializationClient(propertyId, target.id, propertySlug);
      setCloseTarget(null);
      if (!result.ok) { toast.error(result.error); return; }
      listingSaved(result.listing, result.publishability);
      toast.success("Operación cerrada correctamente.");
    });
  };

  const orderedListings = [...listings].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  return <>
    <PropertyCommercialSection disabled={pending || listings.length >= 3}
      onAdd={canEdit ? () => { setDraft(emptyCommercialDraft("new")); setCreateError(""); setCreateOpen(true); } : undefined}>
      {orderedListings.length === 0
        ? <PropertyInfoState>Sin comercializaciones.</PropertyInfoState>
        : <div className="space-y-3">{orderedListings.map(listing => {
            const prices = pricesByListingId[listing.id] ?? [];
            const summary = summarizeListingPrices(prices);
            const publishability = publishabilityByListingId[listing.id];
            return <PropertyCommercialCard key={listing.id}
              listingType={listing.listingType} status={listing.status}
              primaryPrice={summary.primary ? formatPrice(summary.primary.amount, summary.primary.currency) : "Consultar precio"}
              count={summary.count} otherPrices={summary.count > 1 ? formatOtherPrices(prices) : undefined}
              isFeatured={listing.isFeatured} publicationEnabled={listing.publicationEnabled}
              visible={publishability?.isPublishable === true} publicWebUrl={publishability?.publicWebUrl ?? undefined}
              requirements={listing.publicationEnabled && publishability && <PropertyListingRequirements listing={publishability} propertyId={propertyId} />}
              disabled={pending}
              onEdit={canEdit ? () => openEdit(listing) : undefined}
              items={canEdit ? [
                { id: "publication", label: listing.publicationEnabled ? "Retirar publicación" : "Publicar",
                  disabled: !listing.publicationEnabled && !["ACTIVE", "RESERVED", "CLOSED"].includes(listing.status),
                  onSelect: () => openEdit(listing) },
                ...listing.status === "CLOSED" ? [] : [{ id: "close", label: "Cerrar operación", destructive: true, onSelect: () => setCloseTarget(listing) }],
              ] : undefined} />;
          })}</div>}
    </PropertyCommercialSection>

    {canEdit && editingListing && <PropertyListingCommercialPanel open onClose={closeEdit} propertyId={propertyId} propertySlug={propertySlug} listing={editingListing} activationFacts={activationFacts} prices={pricesByListingId[editingListing.id] ?? []} onListingSaved={(listing, publishability) => { listingSaved(listing, publishability); closeEdit(); }} onPricesUpdated={pricesSaved} onPricesSaved={(id, prices, publishability) => { pricesSaved(id, prices, publishability, true); closeEdit(); }} />}

    <SidePanel open={createOpen} onClose={() => !pending && closeCreate()} width="lg"><SidePanelHeader><SidePanelTitle>Agregar comercialización</SidePanelTitle><SidePanelDescription>Se crea como borrador. Podés configurar precios ahora o después.</SidePanelDescription></SidePanelHeader>
      <SidePanelContent><PropertyCommercialDraftFields draft={draft} onChange={next => { setCreateError(""); setDraft(next); }} onSubmit={() => confirmCreate(draft)} disabled={pending}
        typeError={createError.includes("Ya existe una operación") ? createError : undefined} />
        {createError && !createError.includes("Ya existe una operación") && <ErrorMessage>{createError}</ErrorMessage>}</SidePanelContent>
      <SidePanelFooter><Button type="button" variant="secondary" onClick={closeCreate} disabled={pending}>Cancelar</Button><Button type="submit" form="commercial-draft-form" loading={pending}>Confirmar</Button></SidePanelFooter>
    </SidePanel>
    <ConfirmModal open={closeTarget != null} onClose={() => setCloseTarget(null)} onConfirm={confirmClose} title="Cerrar operación" description={closeTarget ? <>¿Cerrar la operación de <strong>{getListingTypeLabel(closeTarget.listingType)}</strong>? Pasará a estado {getListingStatusLabel("CLOSED", closeTarget.listingType).toLowerCase()}.</> : null} confirmLabel="Cerrar" cancelLabel="Cancelar" loading={pending} />
  </>;
}
