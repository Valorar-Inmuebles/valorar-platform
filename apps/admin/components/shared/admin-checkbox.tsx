"use client";

import { useEffect, useRef, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

type AdminCheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  indeterminate?: boolean;
};

/** Native input semantics and form participation, with Admin V2 visual states. */
export function AdminCheckbox({ indeterminate = false, className, ...props }: AdminCheckboxProps) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);

  return <input ref={ref} type="checkbox" className={cn("admin-checkbox", className)} {...props} />;
}
