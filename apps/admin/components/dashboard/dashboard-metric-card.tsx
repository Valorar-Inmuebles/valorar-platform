import type { ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/cn";

type DashboardMetricCardProps = {
  label: string;
  value: number;
  hint?: string;
  href?: string;
  icon?: ReactNode;
  tone?: "default" | "success" | "warning" | "info" | "danger" | "muted";
  className?: string;
};

export function DashboardMetricCard({
  label,
  value,
  hint,
  href,
  icon,
  tone = "default",
  className,
}: DashboardMetricCardProps) {
  const content = (
    <div
      className={cn(
        "admin-v2-metric flex min-h-28 flex-col justify-between gap-2 p-4 text-xs/relaxed transition-shadow",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-muted">{label}</p>
        {icon ? (
          <span
            aria-hidden
            className={cn(
              "flex size-6 shrink-0 items-center justify-center rounded-md bg-surface-alt text-muted",
              tone === "success" && "text-emerald-700",
              tone === "warning" && "text-amber-700",
              tone === "info" && "text-blue-700",
              tone === "danger" && "text-red-700",
            )}
          >
            {icon}
          </span>
        ) : null}
      </div>
      <div>
        <p className="text-3xl font-semibold tabular-nums tracking-tight text-foreground">
          {value.toLocaleString("es-AR")}
        </p>
        {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
      </div>
    </div>
  );

  if (!href) {
    return content;
  }

  return (
    <Link href={href} className="block rounded-lg">
      {content}
    </Link>
  );
}
