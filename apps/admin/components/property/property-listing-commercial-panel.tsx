"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";

import { Button } from "@repo/ui/button";

import {
  ErrorMessage,
  FormField,
  HelperText,
} from "@repo/ui/form-field";



import {
  SidePanel,
  SidePanelContent,
  SidePanelDescription,
  SidePanelFooter,
  SidePanelHeader,
  SidePanelTitle,
} from "@repo/ui/side-panel";

import { ConfirmModal } from "@repo/ui/modal";

import { useToast } from "@repo/ui/toast";


import { PropertyPriceForm } from "@/components/property/property-price-form";

import { PublicationChecklistError } from "@/components/property/publication-checklist-error";

import type { PublicationCheckKey } from "@repo/property-rules";
import { type ListingActivationFacts } from "@/lib/property/listing-activation";
import { evaluateListingPublishability } from "@repo/property-rules";
import { formatPublicationChecklistMessage } from "@/lib/property/publication-checklist-error";
import {
  deletePriceCommercializationClient,
  markPricePrimaryCommercializationClient,
  updateListingCommercializationClient,
} from "@/lib/api/commercialization-client";

import type { AdminPropertyListing } from "@/lib/api/types/property-listing";

import type { AdminPropertyPrice } from "@/lib/api/types/property-price";

import {
  getListingStatusOptions,
  getListingTypeLabel,
} from "@/lib/format/listing-labels";

import { formatPrice } from "@/lib/format/price";
import { priceToFormValues } from "@/lib/property/price-form";
import { PropertyCommercialFields, PropertyCommercialPriceRow } from "./property-commercial-fields";
import { availablePriceCurrencies } from "@/lib/property/price-currencies";
import { useFieldValidation } from "@/lib/ui/field-validation";

import {
  canDeletePrice,
  getDeleteBlockedReason,
} from "@/lib/property/price-form";

import {
  formValuesToUpdatePayload,
  listingToFormValues,
  validateListingFields,
} from "@/lib/property/listing-form";

import type { PropertyListingFormValues } from "@/lib/api/types/property-listing";

import type { ListingPublishability } from "@/lib/property/publishability";

type PricePanelMode = "create" | "edit" | null;

type DeleteTarget = {
  price: AdminPropertyPrice;

  willPromoteOther: boolean;
};

export type PropertyListingCommercialPanelProps = {
  activationFacts: ListingActivationFacts;
  open: boolean;

  onClose: () => void;

  propertyId: string;

  propertySlug: string;

  listing: AdminPropertyListing;

  prices: AdminPropertyPrice[];

  onListingSaved: (
    listing: AdminPropertyListing,

    publishability: ListingPublishability,
  ) => void;

  onPricesUpdated: (
    listingId: string,

    prices: AdminPropertyPrice[],

    publishability: ListingPublishability,
    refresh?: boolean,
  ) => void;

  onPricesSaved: (
    listingId: string,

    prices: AdminPropertyPrice[],

    publishability: ListingPublishability,
  ) => void;
};

export function PropertyListingCommercialPanel({
  open,

  onClose,

  propertyId,

  propertySlug,

  listing,

  prices,
  activationFacts,
  onListingSaved,

  onPricesUpdated,

  onPricesSaved,
}: PropertyListingCommercialPanelProps) {
  const { toast } = useToast();

  const [values, setValues] = useState<PropertyListingFormValues>(() => ({
    ...listingToFormValues(listing),
    status: listing.status,
  }));

  const [selectedPrimaryId, setSelectedPrimaryId] = useState<string | null>(
    () => prices.find((price) => price.isPrimary)?.id ?? null,
  );

  const [pricePanelMode, setPricePanelMode] = useState<PricePanelMode>(null);

  const [editingPrice, setEditingPrice] = useState<AdminPropertyPrice | null>(
    null,
  );

  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);

  const [error, setError] = useState<string | null>(null);

  const [checklistError, setChecklistError] = useState<{
    message: string;

    missing: PublicationCheckKey[];
  } | null>(null);


  const [isPending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const validation = useFieldValidation(() => validateListingFields(values, false));
  const resetValidation = validation.reset;

  useEffect(() => {
    if (!open) return;

    setValues({
      ...listingToFormValues(listing),
      status: listing.status,
    });
    setSelectedPrimaryId(prices.find((price) => price.isPrimary)?.id ?? null);

    setError(null);
    resetValidation();

    setChecklistError(null);

    setPricePanelMode(null);

    setEditingPrice(null);
  }, [open, listing, prices, resetValidation]);

  const activationChecklist = evaluateListingPublishability({
    ...activationFacts,
    listingStatus: listing.status,
    publicationEnabled: true,
    hasPrimaryPrice: selectedPrimaryId != null && prices.some(price => price.id === selectedPrimaryId),
  });
  const publicationBlocked = !activationChecklist.isPublishable;
  const canPublishStatus = ["ACTIVE", "RESERVED", "CLOSED"].includes(listing.status);
  const statusUnsubmitted = values.status !== listing.status;

  const handlePublication = () => {
    setError(null);
    setChecklistError(null);
    startTransition(async () => {
      const result = await updateListingCommercializationClient(propertyId, listing.id,
        { publicationEnabled: !listing.publicationEnabled }, propertySlug);
      if (!result.ok) {
        if (result.code === "PUBLICATION_CHECKLIST_INCOMPLETE" && result.missing) {
          setChecklistError({ message: result.error, missing: result.missing });
        } else setError(result.error);
        toast.error(result.error);
        return;
      }
      toast.success(result.listing.publicationEnabled ? "Operación publicada." : "Publicación retirada.");
      onListingSaved(result.listing, result.publishability);
    });
  };

  const closePricePanel = () => {
    setPricePanelMode(null);

    setEditingPrice(null);
  };

  const handlePriceFormSuccess = (
    updatedPrices: AdminPropertyPrice[],

    publishability: ListingPublishability,
  ) => {
    closePricePanel();

    onPricesSaved(listing.id, updatedPrices, publishability);
  };

  const handleDeletePrice = () => {
    if (!deleteTarget) return;


    startTransition(async () => {
      const result = await deletePriceCommercializationClient(
        propertyId,

        listing.id,

        deleteTarget.price.id,

        propertySlug,
      );


      setDeleteTarget(null);

      if (!result.ok) {
        toast.error(result.error);

        return;
      }

      toast.success("Precio eliminado correctamente.");

      onPricesUpdated(listing.id, result.prices, result.publishability, true);
    });
  };

  const openDeleteModal = (price: AdminPropertyPrice) => {
    const blockedReason = getDeleteBlockedReason(prices.length, listing.status);

    if (!canDeletePrice(prices.length, listing.status)) {
      toast.error(blockedReason ?? "No se puede eliminar este precio.");

      return;
    }

    setDeleteTarget({
      price,

      willPromoteOther: price.isPrimary && prices.length > 1,
    });
  };

  const handleSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setError(null);

    setChecklistError(null);

    if (!validation.check(formRef.current)) return;

    startTransition(async () => {
      const currentPrimaryId =
        prices.find((price) => price.isPrimary)?.id ?? null;

      if (
        selectedPrimaryId &&
        selectedPrimaryId !== currentPrimaryId &&
        prices.some((price) => price.id === selectedPrimaryId)
      ) {
        const primaryResult = await markPricePrimaryCommercializationClient(
          propertyId,

          listing.id,

          selectedPrimaryId,

          propertySlug,
        );

        if (!primaryResult.ok) {
          toast.error(primaryResult.error);

          return;
        }

        onPricesUpdated(
          listing.id,

          primaryResult.prices,

          primaryResult.publishability,
        );
      }

      const result = await updateListingCommercializationClient(
        propertyId,

        listing.id,

        formValuesToUpdatePayload(values, listing.status),

        propertySlug,
      );

      if (!result.ok) {
        if (
          result.code === "PUBLICATION_CHECKLIST_INCOMPLETE" &&
          result.missing
        ) {
          setChecklistError({
            message: result.error,

            missing: result.missing,
          });
        } else {
          setError(result.error);
        }

        toast.error(result.error);

        return;
      }

      toast.success("Comercialización guardada correctamente.");

      onListingSaved(result.listing, result.publishability);
    });
  };

  const statusOptions = getListingStatusOptions(
    listing.status,
    listing.listingType,
  );

  return (
    <>
      <SidePanel open={open} onClose={onClose} width="lg">
        <SidePanelHeader>
          <SidePanelTitle>
            {getListingTypeLabel(listing.listingType)}
          </SidePanelTitle>

          <SidePanelDescription>
            Operación comercial, estado y precios de publicación.
          </SidePanelDescription>
        </SidePanelHeader>

        <SidePanelContent>
            <PropertyCommercialFields formRef={formRef} errors={validation.errors} formId="listing-commercial-form" onSubmit={handleSave}
              values={values} onChange={changes => setValues(current => ({ ...current, ...changes }))}
              typeLocked disabled={isPending} statusOptions={statusOptions}
              statusExtra={listing.status === "PAUSED" ? <HelperText>Estado histórico de origen ambiguo. Seleccioná expresamente la situación comercial actual.</HelperText> : null}
              publicationControls={<FormField><p className="text-sm font-medium">Publicación web</p>
                <p className="mt-1 text-sm text-muted">{listing.publicationEnabled ? "Publicación habilitada" : "Sin publicar"} · {activationFacts.propertyIsActive && listing.publicationEnabled && !publicationBlocked ? "Visible en web" : "No visible en web"}</p>
                <Button type="button" size="sm" variant="secondary" className="mt-3" disabled={isPending || statusUnsubmitted || (!listing.publicationEnabled && (!canPublishStatus || publicationBlocked))} onClick={handlePublication}>
                  {listing.publicationEnabled ? "Retirar publicación" : "Publicar"}
                </Button>
                {statusUnsubmitted && <HelperText>Guardá el nuevo estado comercial antes de decidir la publicación.</HelperText>}
                {!listing.publicationEnabled && !canPublishStatus && <HelperText>Elegí Disponible, Reservado o Cerrado y guardá antes de publicar.</HelperText>}
                {!listing.publicationEnabled && publicationBlocked && canPublishStatus && <PublicationChecklistError message={formatPublicationChecklistMessage(activationChecklist.missing)} missing={activationChecklist.missing} propertyId={propertyId} listingId={listing.id} />}
              </FormField>}
              canAddPrice={availablePriceCurrencies(prices).length > 0}
              onAddPrice={() => { setEditingPrice(null); setPricePanelMode("create"); }}
              prices={prices.length === 0 ? <p className="rounded-lg border border-dashed border-border px-4 py-3 text-sm text-muted">
                Si está Disponible, agregá un precio principal antes de publicarla. Reservada o Cerrada pueden publicarse sin precio.
              </p> : <div className="space-y-3">{prices.map((price, index) => (
                <PropertyCommercialPriceRow key={price.id} index={index} price={priceToFormValues(price)} persisted
                  isPrimary={selectedPrimaryId === price.id} currencyOptions={availablePriceCurrencies(prices)}
                  disabled={isPending} onSelectPrimary={() => setSelectedPrimaryId(price.id)} onChange={() => {}}
                  onEdit={() => { setEditingPrice(price); setPricePanelMode("edit"); }}
                  onRemove={() => openDeleteModal(price)} />
              ))}</div>} />

            {checklistError ? (
              <FormField state="error">
                <PublicationChecklistError
                  message={checklistError.message}
                  missing={checklistError.missing}
                  propertyId={propertyId}
                  listingId={listing.id}
                />
              </FormField>
            ) : error ? (
              <FormField state="error">
                <ErrorMessage>{error}</ErrorMessage>
              </FormField>
            ) : null}
        </SidePanelContent>

        <SidePanelFooter>
          <Button
            type="button"
            variant="secondary"
            disabled={isPending}
            onClick={onClose}
          >
            Cancelar
          </Button>

          <Button
            type="submit"
            form="listing-commercial-form"
            loading={isPending}
          >
            Guardar
          </Button>
        </SidePanelFooter>
      </SidePanel>

      <SidePanel
        open={pricePanelMode != null}
        onClose={closePricePanel}
        width="sm"
      >
        <SidePanelHeader>
          <SidePanelTitle>
            {pricePanelMode === "create" ? "Agregar precio" : "Editar precio"}
          </SidePanelTitle>

          <SidePanelDescription>
            {pricePanelMode === "create"
              ? "Completá el monto y la moneda."
              : "Modificá los datos del precio seleccionado."}
          </SidePanelDescription>
        </SidePanelHeader>

        <SidePanelContent>
          {pricePanelMode ? (
            <PropertyPriceForm
              propertyId={propertyId}
              listingId={listing.id}
              propertySlug={propertySlug}
              mode={pricePanelMode}
              price={editingPrice ?? undefined}
               isFirstPrice={prices.length === 0}
               availableCurrencies={availablePriceCurrencies(prices)}
              onSuccess={handlePriceFormSuccess}
              onCancel={closePricePanel}
            />
          ) : null}
        </SidePanelContent>
      </SidePanel>

      <ConfirmModal
        open={deleteTarget != null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeletePrice}
        title="Eliminar precio"
        description={
          deleteTarget ? (
            <>
              ¿Eliminar el precio{" "}
              <strong>
                {formatPrice(
                  deleteTarget.price.amount,

                  deleteTarget.price.currency,
                )}
              </strong>
              ?
              {deleteTarget.willPromoteOther ? (
                <> Se promoverá automáticamente otro precio como principal.</>
              ) : null}
            </>
          ) : null
        }
        confirmLabel="Eliminar"
        cancelLabel="Cancelar"
        loading={isPending}
      />
    </>
  );
}
