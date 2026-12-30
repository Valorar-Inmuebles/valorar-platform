"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Button } from "@repo/ui/button";
import { ErrorMessage, FormField, Label } from "@repo/ui/form-field";
import { CurrencyInput } from "@repo/ui/currency-input";
import { Select } from "@repo/ui/select";
import { Input } from "@repo/ui/input";
import { useToast } from "@repo/ui/toast";
import {
  createPriceCommercializationClient,
  updatePriceCommercializationClient,
} from "@/lib/api/commercialization-client";
import type { AdminPropertyPrice } from "@/lib/api/types/property-price";
import { availablePriceCurrencies } from "@/lib/property/price-currencies";
import { AdminValidatedField } from "@/components/shared/admin-validated-field";
import { useFieldValidation } from "@/lib/ui/field-validation";
import {
  emptyPriceFormValues,
  formValuesToCreatePayload,
  formValuesToUpdatePayload,
  priceToFormValues,
  validatePriceFields,
} from "@/lib/property/price-form";
import type { PropertyPriceFormValues } from "@/lib/api/types/property-price";
import type { ListingPublishability } from "@/lib/property/publishability";

type PropertyPriceFormProps = {
  propertyId: string;
  listingId: string;
  propertySlug?: string;
  mode: "create" | "edit";
  price?: AdminPropertyPrice;
  isFirstPrice: boolean;
  availableCurrencies: ReturnType<typeof availablePriceCurrencies>;
  onSuccess: (
    prices: AdminPropertyPrice[],
    publishability: ListingPublishability,
  ) => void;
  onCancel: () => void;
};

export function PropertyPriceForm({
  propertyId,
  listingId,
  propertySlug,
  mode,
  price,
  isFirstPrice,
  availableCurrencies,
  onSuccess,
  onCancel,
}: PropertyPriceFormProps) {
  const { toast } = useToast();
  const [values, setValues] = useState<PropertyPriceFormValues>(() =>
    price ? priceToFormValues(price) : emptyPriceFormValues(),
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const validation = useFieldValidation(() => validatePriceFields(values));
  const resetValidation = validation.reset;

  useEffect(() => {
    setValues(price ? priceToFormValues(price) : emptyPriceFormValues());
    setError(null);
    resetValidation();
  }, [price, mode, resetValidation]);

  const updateField = <K extends keyof PropertyPriceFormValues>(
    key: K,
    value: PropertyPriceFormValues[K],
  ) => {
    setValues((current) => ({ ...current, [key]: value }));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!validation.check(formRef.current)) return;

    startTransition(async () => {
      if (mode === "create") {
        const result = await createPriceCommercializationClient(
          propertyId,
          listingId,
          formValuesToCreatePayload(values),
          propertySlug,
        );

        if (!result.ok) {
          setError(result.error);
          toast.error(result.error);
          return;
        }

        toast.success("Precio agregado correctamente.");
        onSuccess(result.prices, result.publishability);
        return;
      }

      if (!price) return;

      const result = await updatePriceCommercializationClient(
        propertyId,
        listingId,
        price.id,
        formValuesToUpdatePayload(values, price),
        propertySlug,
      );

      if (!result.ok) {
        setError(result.error);
        toast.error(result.error);
        return;
      }

      toast.success("Precio actualizado correctamente.");
      onSuccess(result.prices, result.publishability);
    });
  };

  return (
    <form ref={formRef} id="property-price-form" onSubmit={event => { event.stopPropagation(); handleSubmit(event); }} className="space-y-4" noValidate>
      <AdminValidatedField name="amount" error={validation.errors.amount}>
        <Label required>Monto</Label>
        <CurrencyInput
          value={values.amount}
          onChange={(value) => updateField("amount", value)}
          disabled={isPending}
          placeholder="0"
        />
      </AdminValidatedField>

      <AdminValidatedField name="currency" error={validation.errors.currency}><Label required>Moneda</Label>
        <Select value={values.currency || undefined} onChange={value => updateField("currency", value as PropertyPriceFormValues["currency"])}
          placeholder="Seleccionar moneda" disabled={isPending || mode === "edit"}
          options={mode === "edit" ? [{ value: price!.currency, label: price!.currency }] : availableCurrencies} />
      </AdminValidatedField>
      <FormField><Label>Etiqueta del precio</Label>
        <Input value={values.label} onChange={event => updateField("label", event.target.value)} disabled={isPending} />
      </FormField>

      {mode === "create" && isFirstPrice ? (
        <p className="text-xs text-muted">
          El primer precio de la publicación se marcará como principal
          automáticamente.
        </p>
      ) : null}

      {error ? (
        <FormField state="error">
          <ErrorMessage>{error}</ErrorMessage>
        </FormField>
      ) : null}

      <div className="flex justify-end gap-2 pt-2">
        <Button
          type="button"
          variant="secondary"
          disabled={isPending}
          onClick={onCancel}
        >
          Cancelar
        </Button>
        <Button type="submit" loading={isPending}>
          {mode === "create" ? "Agregar precio" : "Guardar cambios"}
        </Button>
      </div>
    </form>
  );
}
