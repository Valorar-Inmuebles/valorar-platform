"use client";

import { CopyInput } from "@repo/ui/copy-input";
import { ErrorMessage, FormField, HelperText, Label } from "@repo/ui/form-field";
import { internalCodeError, normalizeInternalCode } from "@repo/shared-types/internal-code";

export function AdminInternalCodeField({ value, onChange, original = "", disabled, error }: {
  value: string; onChange: (value: string) => void; original?: string;
  disabled?: boolean; error?: string;
}) {
  const message = error ?? (value !== original ? internalCodeError(value) : null);
  return <FormField state={message ? "error" : undefined} id="field-internalCode" data-field-error={message ? "internalCode" : undefined} className="scroll-mt-28">
    <Label>Código interno</Label>
    <CopyInput copyLabel="Copiar código interno" value={value} onChange={event => onChange(normalizeInternalCode(event.target.value))}
      aria-invalid={Boolean(message)} disabled={disabled} />
    {original && internalCodeError(original) && value === original && <HelperText>Código histórico conservado; si lo cambiás, usá el formato nuevo.</HelperText>}
    {message && <ErrorMessage>{message}</ErrorMessage>}
  </FormField>;
}
