import type { ReactNode } from "react";
import { PublishBreadcrumbs, type BreadcrumbItem } from "@/components/layout/header-breadcrumbs";

export type { BreadcrumbItem } from "@/components/layout/header-breadcrumbs";

type PageHeaderProps = {
  title: string;
  description?: string;
  breadcrumbs?: BreadcrumbItem[];
  children?: ReactNode;
};

export function PageHeader({
  title,
  description,
  breadcrumbs,
  children,
}: PageHeaderProps) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        {breadcrumbs && breadcrumbs.length > 0 && <PublishBreadcrumbs items={breadcrumbs} />}

        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-sm text-muted">{description}</p>
        )}
      </div>

      {children ? <div className="shrink-0">{children}</div> : null}
    </div>
  );
}
