"use client";

import type { ReactNode } from "react";
import { ErrorMessage, FormField } from "@repo/ui/form-field";

export function AdminValidatedField({ name, error, children, className }: {
  name: string; error?: string; children: ReactNode; className?: string;
}) {
  return <FormField id={`field-${name}`} state={error ? "error" : "default"}
    data-field-error={error ? name : undefined} className={`scroll-mt-28 ${className ?? ""}`}>
    {children}
    {error && <ErrorMessage>{error}</ErrorMessage>}
  </FormField>;
}
