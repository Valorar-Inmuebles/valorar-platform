"use client";

import { useCallback, useState } from "react";

export type FieldErrors<T extends string> = Partial<Record<T, string>>;

/** Errors appear only after the first submission and track subsequent corrections. */
export function useFieldValidation<T extends string>(validate: () => FieldErrors<T>) {
  const [attempted, setAttempted] = useState(false);
  const errors = attempted ? validate() : {} as FieldErrors<T>;
  const check = (container?: HTMLElement | null) => {
    setAttempted(true);
    const next = validate();
    if (Object.keys(next).length && container)
      requestAnimationFrame(() => {
        const first = container.querySelector<HTMLElement>("[data-field-error] [aria-invalid='true']:not(:disabled)");
        if (first) focusInvalidField(first);
      });
    return Object.keys(next).length === 0;
  };
  const reset = useCallback(() => setAttempted(false), []);
  return { errors, check, reset };
}

export function focusInvalidField(control: HTMLElement) {
  const details = control.closest<HTMLDetailsElement>("details:not([open])");
  if (details) details.open = true;
  const target = control.closest("[data-field-error]") ?? control;
  if (typeof target.scrollIntoView === "function")
    target.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
  control.focus({ preventScroll: true });
}
