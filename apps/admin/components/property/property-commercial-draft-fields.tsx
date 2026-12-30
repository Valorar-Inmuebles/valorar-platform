"use client";

import { useRef } from "react";
import { PropertyCommercialFields, PropertyCommercialPriceRow } from "./property-commercial-fields";
import { getListingStatusOptions } from "@/lib/format/listing-labels";
import { availablePriceCurrencies } from "@/lib/property/price-currencies";
import { emptyPriceFormValues } from "@/lib/property/price-form";
import { validateCommercialDraftFields, type CommercialDraft } from "@/lib/property/commercial-drafts";
import { useFieldValidation } from "@/lib/ui/field-validation";

type Props = { draft: CommercialDraft; onChange: (draft: CommercialDraft) => void; onSubmit: () => void; disabled?: boolean; typeError?: string };

export function PropertyCommercialDraftFields({ draft, onChange, onSubmit, disabled, typeError }: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const validation = useFieldValidation(() => validateCommercialDraftFields(draft));
  const updateValues = (values: Partial<CommercialDraft["values"]>) => onChange({ ...draft, values: { ...draft.values, ...values } });
  const updatePrice = (index: number, values: Partial<CommercialDraft["prices"][number]>) => onChange({
    ...draft, prices: draft.prices.map((price, position) => position === index ? { ...price, ...values } : price),
  });
  const statuses = getListingStatusOptions("DRAFT", draft.values.listingType || "SALE");

  return <PropertyCommercialFields formRef={formRef} errors={{ ...validation.errors, listingType: typeError ?? validation.errors.listingType }} formId="commercial-draft-form" onSubmit={event => { event.preventDefault(); if (validation.check(formRef.current)) onSubmit(); }}
    values={draft.values} onChange={updateValues} disabled={disabled}
    statusOptions={statuses} canAddPrice={availablePriceCurrencies(draft.prices).length > 0 && draft.prices.length < 2}
    onAddPrice={() => onChange({ ...draft, prices: [...draft.prices, emptyPriceFormValues()] })}
    prices={draft.prices.length === 0 ? <p className="text-sm text-muted">Podés agregar precios ahora o más tarde desde Comercialización.</p> :
      <div className="space-y-3">{draft.prices.map((price, index) =>
         <PropertyCommercialPriceRow key={index} price={price} index={index} currencyOptions={availablePriceCurrencies(draft.prices, index)}
           errors={{ amount: validation.errors[`price-${index}-amount`], currency: validation.errors[`price-${index}-currency`] }}
          isPrimary={draft.primaryIndex === index} disabled={disabled}
          onSelectPrimary={() => onChange({ ...draft, primaryIndex: index })}
          onChange={values => updatePrice(index, values)}
          onRemove={() => onChange({ ...draft, prices: draft.prices.filter((_, position) => position !== index),
            primaryIndex: index === draft.primaryIndex ? 0 : Math.max(0, draft.primaryIndex - (index < draft.primaryIndex ? 1 : 0)) })} />)}
      </div>} />;
}
