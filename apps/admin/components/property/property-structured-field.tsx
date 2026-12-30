import { HelperText, Label } from "@repo/ui/form-field";
import { AdminValidatedField } from "@/components/shared/admin-validated-field";
import { NumericInput } from "@repo/ui/numeric-input";
import { AdminQuantityInput } from "@/components/shared/admin-quantity-input";
import { Select } from "@repo/ui/select";
import type { PropertyFormValues } from "@/lib/api/types/property";
import {
  ORIENTATION_OPTIONS,
  PROPERTY_BRIGHTNESS_OPTIONS,
  PROPERTY_CONDITION_OPTIONS,
  PROPERTY_LAYOUT_OPTIONS,
} from "@/lib/format/property-labels";
import { FIELD_LABELS, type StructuredField } from "@/lib/property/field-applicability";

type Props = {
  field: StructuredField;
  value: PropertyFormValues[StructuredField];
  onChange: (value: PropertyFormValues[StructuredField]) => void;
  disabled: boolean;
  label?: string;
  decimalScale?: number;
  error?: string;
};

const selection = {
  condition: { placeholder: "Seleccionar condición", options: PROPERTY_CONDITION_OPTIONS },
  orientation: { placeholder: "Seleccionar orientación", options: ORIENTATION_OPTIONS },
  layout: { placeholder: "Seleccionar disposición", options: PROPERTY_LAYOUT_OPTIONS },
  brightness: { placeholder: "Seleccionar luminosidad", options: PROPERTY_BRIGHTNESS_OPTIONS },
};

export function PropertyStructuredField({ field, value, onChange, disabled, label, decimalScale, error }: Props) {
  if (["rooms", "bedrooms", "bathrooms", "halfBathrooms", "parkingSpaces", "propertyPlantCount"].includes(field)) {
    return <AdminQuantityInput label={label ?? FIELD_LABELS[field]} value={value} onChange={onChange} disabled={disabled} min={field === "propertyPlantCount" ? 1 : 0} error={error} id={`field-${field}`} />;
  }
  const isSurface = ["totalArea", "coveredArea", "semiCoveredArea", "uncoveredArea", "lotFront", "lotDepth"].includes(field);
  return (
    <AdminValidatedField name={field} error={error}>
      <Label>{label ?? FIELD_LABELS[field]}</Label>
      {field in selection ? (
        <Select
          value={value || undefined}
          onChange={(next) => onChange(next ?? "")}
          placeholder={selection[field as keyof typeof selection].placeholder}
          options={selection[field as keyof typeof selection].options}
          disabled={disabled}
        />
      ) : (
        <NumericInput
          value={value}
          onChange={onChange}
          min={field === "yearBuilt" ? 1800 : 0}
          max={field === "yearBuilt" ? 2100 : undefined}
          maxLength={field === "yearBuilt" ? 4 : undefined}
          decimalScale={decimalScale ?? (isSurface ? 2 : undefined)}
          step={isSurface ? (decimalScale === 6 ? "0.000001" : "0.01") : undefined}
          disabled={disabled}
        />
      )}
      {field === "yearBuilt" ? <HelperText>Cuatro dígitos, entre 1800 y 2100.</HelperText> : null}
    </AdminValidatedField>
  );
}
