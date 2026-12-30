"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import { CurrencyInput } from "@repo/ui/currency-input";
import { FormField, HelperText, Label } from "@repo/ui/form-field";
import { Select } from "@repo/ui/select";
import { Textarea } from "@repo/ui/textarea";
import type { DevelopmentCommercializationFormValues } from "@/lib/api/types/development";
import { CURRENCY_OPTIONS } from "@/lib/format/listing-labels";

export function DevelopmentCommercialFields({ values, onChange, disabled }: {
  values: DevelopmentCommercializationFormValues;
  onChange: <K extends keyof DevelopmentCommercializationFormValues>(key: K, value: DevelopmentCommercializationFormValues[K]) => void;
  disabled?: boolean;
}) {
  return <>
    <Card><CardHeader><CardTitle>Precio</CardTitle></CardHeader><CardContent className="grid gap-4 md:grid-cols-2">
      <FormField><Label>Precio desde</Label><CurrencyInput value={values.priceFrom} onChange={value => onChange("priceFrom", value)} disabled={disabled} placeholder="0" />
        <HelperText>Opcional. Precio mínimo de publicación del emprendimiento.</HelperText></FormField>
      <FormField><Label>Moneda</Label><Select value={values.currency || undefined} onChange={value => onChange("currency", (value ?? "") as DevelopmentCommercializationFormValues["currency"])}
        placeholder="Seleccionar moneda" disabled={disabled} options={CURRENCY_OPTIONS.map(option => ({ value: option.value, label: option.label }))} /></FormField>
    </CardContent></Card>
    <Card><CardHeader><CardTitle>Financiación</CardTitle></CardHeader><CardContent className="space-y-4">
      <FormField><Label>¿Ofrece financiación?</Label><div className="flex flex-wrap gap-4">
        {(["yes", "no"] as const).map(choice => <label key={choice} className="flex items-center gap-2 text-sm text-foreground">
          <input type="radio" name="hasFinancing" className="size-4 accent-primary" checked={values.hasFinancing === choice} disabled={disabled} onChange={() => onChange("hasFinancing", choice)} />{choice === "yes" ? "Sí" : "No"}
        </label>)}
      </div></FormField>
      {values.hasFinancing === "yes" && <FormField><Label required>Descripción de financiación</Label>
        <Textarea value={values.financingDescription} onChange={event => onChange("financingDescription", event.target.value)} disabled={disabled} rows={4} placeholder="Detalle de planes, cuotas u opciones de financiación" />
      </FormField>}
    </CardContent></Card>
  </>;
}
