"use client";

import type { FormEventHandler, ReactNode, Ref } from "react";
import { Button } from "@repo/ui/button";
import { Card, CardContent } from "@repo/ui/card";
import { CurrencyInput } from "@repo/ui/currency-input";
import { FormField, HelperText, Label } from "@repo/ui/form-field";
import { AdminValidatedField } from "@/components/shared/admin-validated-field";
import type { FieldErrors } from "@/lib/ui/field-validation";
import { Input } from "@repo/ui/input";
import { Select } from "@repo/ui/select";
import { AdminCheckbox } from "@/components/shared/admin-checkbox";
import type { PropertyListingFormValues } from "@/lib/api/types/property-listing";
import type { PropertyPriceFormValues } from "@/lib/api/types/property-price";
import { CURRENCY_OPTIONS, LISTING_TYPE_OPTIONS } from "@/lib/format/listing-labels";
import { availablePriceCurrencies } from "@/lib/property/price-currencies";

type StatusOption = { value: string; label: string; disabled?: boolean };

export function PropertyCommercialFields({ formId, onSubmit, values, onChange, disabled, typeLocked = false, statusOptions, statusExtra, publicationControls, prices, onAddPrice, canAddPrice, errors = {}, formRef }: {
  formId: string;
  onSubmit: FormEventHandler<HTMLFormElement>;
  values: PropertyListingFormValues;
  onChange: (values: Partial<PropertyListingFormValues>) => void;
  disabled?: boolean;
  typeLocked?: boolean;
  statusOptions: StatusOption[];
  statusExtra?: ReactNode;
  publicationControls?: ReactNode;
  prices: ReactNode;
  onAddPrice: () => void;
  canAddPrice: boolean;
  errors?: FieldErrors<string>;
  formRef?: Ref<HTMLFormElement>;
}) {
  return <form ref={formRef} id={formId} onSubmit={event => { event.stopPropagation(); onSubmit(event); }} className="space-y-6" noValidate>
    <div className="grid gap-4 sm:grid-cols-2">
      <AdminValidatedField name="listingType" error={errors.listingType}><Label required>Tipo de operación</Label>
        <Select value={values.listingType || undefined} onChange={value => onChange({ listingType: value as PropertyListingFormValues["listingType"] })}
          placeholder="Seleccionar operación" options={LISTING_TYPE_OPTIONS} disabled={disabled || typeLocked} />
      </AdminValidatedField>
      <AdminValidatedField name="status" error={errors.status}><Label required>Estado comercial</Label>
        <Select value={values.status || undefined} onChange={value => onChange({ status: value as PropertyListingFormValues["status"] })}
          placeholder="Seleccionar estado" options={statusOptions} disabled={disabled || !values.listingType} />
        <HelperText>La situación comercial se guarda sin publicar en la web.</HelperText>
        {statusExtra}
      </AdminValidatedField>
      <FormField><Label>Expensas</Label>
        <CurrencyInput value={values.expensesAmount} onChange={value => onChange({ expensesAmount: value })} disabled={disabled} />
      </FormField>
      <AdminValidatedField name="expensesCurrency" error={errors.expensesCurrency}><Label>Moneda de expensas</Label>
        <Select value={values.expensesCurrency || undefined} onChange={value => onChange({ expensesCurrency: value as PropertyListingFormValues["expensesCurrency"] })}
          placeholder="Seleccionar moneda" options={[...CURRENCY_OPTIONS]} disabled={disabled} />
      </AdminValidatedField>
    </div>
    <div className="border-t border-border pt-5">{publicationControls ?? <FormField><Label>Publicación web</Label><HelperText>Sin publicar. Podrás decidir publicar desde la ficha después de guardar la propiedad y sus imágenes.</HelperText></FormField>}</div>
    <FormField><label className="flex items-center gap-2 text-sm text-foreground">
      <AdminCheckbox checked={values.isFeatured} onChange={event => onChange({ isFeatured: event.target.checked })} disabled={disabled} />
      Publicación destacada
    </label></FormField>
    <div className="space-y-4 border-t border-border pt-6">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted">Precios</h3>
        {canAddPrice && <Button type="button" variant="secondary" size="sm" disabled={disabled} onClick={onAddPrice}>Agregar precio</Button>}
      </div>
      {prices}
    </div>
  </form>;
}

export function PropertyCommercialPriceRow({ price, index, currencyOptions, isPrimary, onSelectPrimary, onChange, onEdit, onRemove, disabled, persisted, errors = {} }: {
  price: PropertyPriceFormValues;
  index: number;
  currencyOptions: ReturnType<typeof availablePriceCurrencies>;
  isPrimary: boolean;
  onSelectPrimary: () => void;
  onChange: (values: Partial<PropertyPriceFormValues>) => void;
  onEdit?: () => void;
  onRemove: () => void;
  disabled?: boolean;
  persisted?: boolean;
  errors?: FieldErrors<string>;
}) {
  return <Card><CardContent className="space-y-3 py-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="radio" name={persisted ? "persisted-primary-price" : "draft-primary-price"} checked={isPrimary} onChange={onSelectPrimary} disabled={disabled} className="size-4 accent-primary" />
        Precio {index + 1}{isPrimary ? " · Principal" : ""}
      </label>
      <div className="flex gap-2">
        {onEdit && <Button type="button" size="sm" variant="secondary" disabled={disabled} onClick={onEdit}>Editar</Button>}
        <Button type="button" size="sm" variant="outline-secondary" disabled={disabled} onClick={onRemove}>{persisted ? "Eliminar" : "Quitar"}</Button>
      </div>
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
       <AdminValidatedField name={`price-${index}-amount`} error={errors.amount}><Label required>Monto</Label><CurrencyInput value={price.amount} onChange={value => onChange({ amount: value })} disabled={disabled || persisted} /></AdminValidatedField>
       <AdminValidatedField name={`price-${index}-currency`} error={errors.currency}><Label required>Moneda</Label><Select value={price.currency || undefined} onChange={value => onChange({ currency: value as PropertyPriceFormValues["currency"] })}
         placeholder="Seleccionar moneda" options={persisted ? CURRENCY_OPTIONS.map(option => ({ ...option })) : currencyOptions} disabled={disabled || persisted} /></AdminValidatedField>
    </div>
    <FormField><Label>Etiqueta del precio</Label><Input value={price.label} onChange={event => onChange({ label: event.target.value })} disabled={disabled || persisted} /></FormField>
  </CardContent></Card>;
}
