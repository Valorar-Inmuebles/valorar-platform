"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";
import { Button } from "@repo/ui/button";
import {
  ErrorMessage,
  FormField,
  HelperText,
  Label,
} from "@repo/ui/form-field";
import { CurrencyInput } from "@repo/ui/currency-input";
import { Input } from "@repo/ui/input";
import { Textarea } from "@repo/ui/textarea";
import { AdminQuantityInput } from "@/components/shared/admin-quantity-input";
import { Select } from "@repo/ui/select";
import { useToast } from "@repo/ui/toast";
import {
  createDevelopmentTypologyAction,
  updateDevelopmentTypologyAction,
} from "@/lib/api/development-typology-actions";
import type { AdminDevelopmentTypology } from "@/lib/api/types/development-typology";
import type { DevelopmentTypologyFormValues } from "@/lib/api/types/development-typology";
import type { AdminPropertyFeature } from "@/lib/api/types/property-feature";
import type { CatalogItem } from "@/lib/api/real-estate-catalog-types";
import type { AdminDevelopmentTypologyFeatureAssignment } from "@/lib/api/types/development-typology-feature";
import { DevelopmentTypologyFeatureManager } from "@/components/development/development-typology-feature-manager";
import { CURRENCY_OPTIONS } from "@/lib/format/listing-labels";
import {
  emptyTypologyFormValues,
  formValuesToCreatePayload,
  formValuesToUpdatePayload,
  typologyToFormValues,
  validateTypologyFormFields,
} from "@/lib/development/typology-form";

type DevelopmentTypologyFormProps = {
  developmentId: string;
  mode: "create" | "edit";
  typology?: AdminDevelopmentTypology;
  sortOrder?: number;
  featureCatalog?: AdminPropertyFeature[];
  featureAssignments?: AdminDevelopmentTypologyFeatureAssignment[];
  groups: CatalogItem[]; features: CatalogItem[]; sets: CatalogItem[];
  onSuccess: () => void;
  onCancel: () => void;
};

export function DevelopmentTypologyForm({
  developmentId,
  mode,
  typology,
  sortOrder,
  featureCatalog = [],
  featureAssignments = [],
  groups, features, sets,
  onSuccess,
  onCancel,
}: DevelopmentTypologyFormProps) {
  const { toast } = useToast();
  const [values, setValues] = useState<DevelopmentTypologyFormValues>(() =>
    typology ? typologyToFormValues(typology) : emptyTypologyFormValues(),
  );
  const [error, setError] = useState<string | null>(null);
  const [attempted, setAttempted] = useState(false);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setValues(
      typology ? typologyToFormValues(typology) : emptyTypologyFormValues(),
    );
    setError(null);
    setAttempted(false);
  }, [typology, mode]);

  const updateField = <K extends keyof DevelopmentTypologyFormValues>(
    key: K,
    value: DevelopmentTypologyFormValues[K],
  ) => {
    setValues((current) => ({ ...current, [key]: value }));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (event.target !== event.currentTarget) return;
    event.preventDefault();
    setError(null);
    setAttempted(true);

    const fieldErrors = validateTypologyFormFields(values);
    if (Object.keys(fieldErrors).length) {
      const form = event.currentTarget;
      requestAnimationFrame(() => {
        const first = form.querySelector<HTMLElement>("[aria-invalid='true']");
        first?.scrollIntoView({ block: "center", behavior: "smooth" });
        first?.focus({ preventScroll: true });
      });
      return;
    }

    startTransition(async () => {
      if (mode === "create") {
        const result = await createDevelopmentTypologyAction(
          formValuesToCreatePayload(developmentId, values, sortOrder),
        );

        if (!result.ok) {
          setError(result.error);
          toast.error(result.error);
          return;
        }

        toast.success("Tipología creada correctamente.");
        onSuccess();
        return;
      }

      if (!typology) return;

      const result = await updateDevelopmentTypologyAction(
        developmentId,
        typology.id,
        formValuesToUpdatePayload(values, typology),
      );

      if (!result.ok) {
        setError(result.error);
        toast.error(result.error);
        return;
      }

      toast.success("Tipología actualizada correctamente.");
      onSuccess();
    });
  };
  const fieldErrors = attempted ? validateTypologyFormFields(values) : {};
  const errorFor = (field: keyof DevelopmentTypologyFormValues) => fieldErrors[field];
  const historicalRange = mode === "edit" && typology?.surfaceFrom != null && typology?.surfaceTo != null && typology.surfaceFrom !== typology.surfaceTo;

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="space-y-4">
        <FormField state={errorFor("name") ? "error" : undefined}>
          <Label required>Nombre</Label>
          <Input
            aria-invalid={Boolean(errorFor("name"))}
            value={values.name}
            onChange={(event) => updateField("name", event.target.value)}
            disabled={isPending}
            placeholder="2 ambientes"
          />
          {errorFor("name") && <ErrorMessage>{errorFor("name")}</ErrorMessage>}
        </FormField>

        <FormField state={errorFor("description") ? "error" : undefined}>
          <Label required>Descripción</Label>
          <Textarea
            aria-invalid={Boolean(errorFor("description"))}
            value={values.description}
            onChange={(event) => updateField("description", event.target.value)}
            disabled={isPending}
            rows={4}
             placeholder="Descripción de la tipología"
          />
          {errorFor("description") && <ErrorMessage>{errorFor("description")}</ErrorMessage>}
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <AdminQuantityInput label="Cantidad total" value={values.totalCount} onChange={value => updateField("totalCount", value)} min={1} max={2147483647} disabled={isPending} error={errorFor("totalCount")} />
          <AdminQuantityInput label="Cantidad disponibles" value={values.availableCount} onChange={value => updateField("availableCount", value)} min={0} max={2147483647} disabled={isPending} error={errorFor("availableCount")} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField state={errorFor("surfaceFrom") ? "error" : undefined}>
            <Label>{historicalRange ? "Superficie desde (m²) · rango histórico" : "Superficie total (m²)"}</Label>
            <Input
              aria-invalid={Boolean(errorFor("surfaceFrom"))}
              type="text"
              inputMode="decimal"
              value={values.surfaceFrom}
              onChange={(event) => setValues(current => ({ ...current, surfaceFrom: event.target.value,
                surfaceTo: historicalRange ? current.surfaceTo : event.target.value }))}
              disabled={isPending}
            />
            <HelperText>Opcional.</HelperText>
            {errorFor("surfaceFrom") && <ErrorMessage>{errorFor("surfaceFrom")}</ErrorMessage>}
          </FormField>

          {historicalRange && <FormField state={errorFor("surfaceTo") ? "error" : undefined}>
            <Label>Superficie hasta (m²)</Label>
            <Input
              aria-invalid={Boolean(errorFor("surfaceTo"))}
              type="text"
              inputMode="decimal"
              value={values.surfaceTo}
              onChange={(event) => updateField("surfaceTo", event.target.value)}
              disabled={isPending}
            />
            <HelperText>Rango histórico conservado; no se reescribe automáticamente.</HelperText>
            {errorFor("surfaceTo") && <ErrorMessage>{errorFor("surfaceTo")}</ErrorMessage>}
          </FormField>}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField state={errorFor("priceFrom") ? "error" : undefined}>
            <Label>Precio desde</Label>
            <CurrencyInput
              aria-invalid={Boolean(errorFor("priceFrom"))}
              value={values.priceFrom}
              onChange={(value) => updateField("priceFrom", value)}
              disabled={isPending}
              placeholder="0"
            />
            <HelperText>Opcional.</HelperText>
            {errorFor("priceFrom") && <ErrorMessage>{errorFor("priceFrom")}</ErrorMessage>}
          </FormField>

          <FormField state={errorFor("currency") ? "error" : undefined}>
            <Label>Moneda</Label>
            <Select
              aria-invalid={Boolean(errorFor("currency"))}
              value={values.currency || undefined}
              onChange={(value) =>
                updateField(
                  "currency",
                  (value ?? "") as DevelopmentTypologyFormValues["currency"],
                )
              }
              placeholder="Seleccionar moneda"
              disabled={isPending}
              options={CURRENCY_OPTIONS.map((option) => ({
                value: option.value,
                label: option.label,
              }))}
            />
            <HelperText>Opcional.</HelperText>
            {errorFor("currency") && <ErrorMessage>{errorFor("currency")}</ErrorMessage>}
          </FormField>
        </div>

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
             {mode === "create" ? "Crear tipología" : "Guardar cambios"}
          </Button>
        </div>
      </form>

      {mode === "edit" && typology ? (
        <DevelopmentTypologyFeatureManager
          typologyId={typology.id}
          developmentId={developmentId}
          catalog={featureCatalog}
          assignments={featureAssignments}
          groups={groups}
          features={features}
          sets={sets}
        />
      ) : null}
    </div>
  );
}
