import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function PropertyInfoState({ children, className, status = false }: {
  children: ReactNode; className?: string; status?: boolean;
}) {
  return <p role={status ? "status" : undefined}
    className={cn("col-span-full w-full py-4 text-center text-sm text-muted", className)}>{children}</p>;
}
