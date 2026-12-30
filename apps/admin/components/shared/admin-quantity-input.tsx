"use client";

import { useId } from "react";
import { Button } from "@repo/ui/button";
import { NumericInput } from "@repo/ui/numeric-input";
import { ErrorMessage } from "@repo/ui/form-field";

type Props = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  min?: number;
  max?: number;
  error?: string;
  id?: string;
};

/** Domain-specific bounds; an older out-of-range value remains visible until explicitly edited. */
export function AdminQuantityInput({ label, value, onChange, disabled, min = 0, max = 999, error, id: externalId }: Props) {
  const generatedId = useId();
  const id = externalId ?? generatedId;
  const number = value === "" ? null : Number(value);
  return <div className="space-y-2 scroll-mt-28" data-field-error={error ? id : undefined}>
    <label htmlFor={id} className="block text-sm font-medium text-foreground">{label}</label>
    <div className="flex items-center gap-2">
       <Button type="button" variant="secondary" size="md" aria-label={`Restar ${label}`} disabled={disabled || number === null || number <= min || number > max} onClick={() => onChange(String(Math.max(min, (number ?? min) - 1)))}>−</Button>
       <NumericInput id={id} aria-label={label} aria-describedby={error ? `${id}-error` : undefined} state={error ? "error" : "default"} className="min-w-0 flex-1 text-center" value={value} maxLength={String(max).length} min={min} max={max} disabled={disabled} onChange={next => {
         if (next === "" || (next.length <= String(max).length && Number(next) <= max)) onChange(next);
       }} />
        <Button type="button" variant="secondary" size="md" aria-label={`Sumar ${label}`} disabled={disabled || (number !== null && number >= max)} onClick={() => onChange(String((number ?? (min - 1)) + 1))}>+</Button>
    </div>
    {error && <ErrorMessage id={`${id}-error`}>{error}</ErrorMessage>}
  </div>;
}
