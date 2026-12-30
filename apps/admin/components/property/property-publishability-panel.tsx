import Link from "next/link";
import { Button } from "@repo/ui/button";
import { IconCheck, IconCircle } from "@/components/layout/icons";
import type { ListingPublishability, PublishabilityCheckItem } from "@/lib/property/publishability";
import { getPublicationCtaGroupsForMissing } from "@/lib/property/publication-check-keys";

function Requirement({ item }: { item: PublishabilityCheckItem }) {
  const content = <>
    <span aria-hidden className={`mr-2 inline-flex size-[18px] align-middle ${item.passed ? "text-emerald-600" : "text-muted"}`}>
      {item.passed ? <IconCheck className="size-[1.05rem]" /> : <IconCircle className="size-[1.05rem]" />}
    </span>
    {item.label}
    {!item.passed && item.message && <span className="ml-1 text-xs text-muted">— {item.message}</span>}
  </>;
  return <li className="text-sm text-foreground">
    {!item.passed && item.href ? <Link href={item.href} prefetch={false} className="underline-offset-2 hover:underline">{content}</Link> : content}
  </li>;
}

/** Inline checklist for the corresponding commercial operation, never a property-wide panel. */
export function PropertyListingRequirements({ listing, propertyId }: { listing: ListingPublishability; propertyId: string }) {
  if (listing.missing.length === 0) return null;
  return <details className="rounded-lg border border-border bg-surface-alt/40">
    <summary className="cursor-pointer px-3 py-2 text-sm font-medium text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">Ver requisitos</summary>
    <div className="space-y-3 border-t border-border px-3 py-3">
      <ul className="space-y-1.5">{listing.items.map(item => <Requirement key={item.key} item={item} />)}</ul>
      <div className="flex flex-wrap gap-2">
        {getPublicationCtaGroupsForMissing(listing.missing, propertyId, listing.listingId).map(group =>
          <Link key={group.id} href={group.href} prefetch={false}><Button type="button" variant="secondary" size="sm">{group.label}</Button></Link>)}
      </div>
    </div>
  </details>;
}
