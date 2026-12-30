import Link from "next/link";
import type { ReactNode } from "react";
import { Tooltip } from "@repo/ui/tooltip";

type AdminIconLinkProps = {
  href: string;
  label: string;
  icon: ReactNode;
  external?: boolean;
};

/** Compact, labelled table action. Explicit navigation never prefetches property details. */
export function AdminIconLink({
  href,
  label,
  icon,
  external = false,
}: AdminIconLinkProps) {
  return (
    <Tooltip content={label}><Link
      href={href}
      prefetch={false}
      target={external ? "_blank" : undefined}
      rel={external ? "noopener noreferrer" : undefined}
      aria-label={label}
      className="admin-ui-icon-button"
    >
      <span aria-hidden="true">{icon}</span>
      <span className="sr-only">{label}</span>
    </Link></Tooltip>
  );
}
