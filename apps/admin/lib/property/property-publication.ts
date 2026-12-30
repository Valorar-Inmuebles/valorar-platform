import { evaluateListingPublishability } from "@repo/property-rules";
import type { AdminPropertyListing } from "@/lib/api/types/property-listing";
import type { AdminPropertyPrice } from "@/lib/api/types/property-price";

export type PublicationFacts = {
  propertyIsActive: boolean;
  imageCount: number;
  hasCoverImage: boolean;
  operations: Array<{ listing: AdminPropertyListing; prices: AdminPropertyPrice[] }>;
};

export function publicationRows(facts: PublicationFacts, initialListingIds: ReadonlySet<string> = new Set()) {
  return facts.operations.map(({ listing, prices }) => {
    // The API checklist describes effective visibility. Evaluate the same shared
    // rules with a hypothetical explicit decision to distinguish readiness.
    const checklist = evaluateListingPublishability({
      propertyIsActive: facts.propertyIsActive,
      imageCount: facts.imageCount,
      hasCoverImage: facts.hasCoverImage,
      listingStatus: listing.status,
      hasPrimaryPrice: prices.some(price => price.isPrimary),
      publicationEnabled: true,
    });
    return {
      listing,
      prices,
      eligible: checklist.isPublishable,
      visible: listing.publicationEnabled && checklist.isPublishable,
      missing: checklist.checks.filter(check => !check.passed),
      preselected: checklist.isPublishable && !listing.publicationEnabled && listing.publicationDecidedAt == null &&
        listing.publishedAt == null && initialListingIds.has(listing.id),
    };
  });
}

export type PublicationRow = ReturnType<typeof publicationRows>[number];

export function propertyPublicationLabel(facts: PublicationFacts): "Publicada" | "Lista para publicar" | "Borrador" | "No publicada" {
  const rows = publicationRows(facts);
  if (rows.some(row => row.visible)) return "Publicada";
  if (rows.some(row => row.eligible && !row.listing.publicationEnabled && row.listing.publicationDecidedAt == null && row.listing.publishedAt == null))
    return "Lista para publicar";
  if (rows.length === 0 || rows.every(row => row.listing.status === "DRAFT")) return "Borrador";
  return "No publicada";
}
