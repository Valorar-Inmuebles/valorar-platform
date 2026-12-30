import {
  evaluateActivationChecklist,
  type PublicationCheckInput,
} from "@repo/property-rules";
import type { AdminPropertyPrice } from "@/lib/api/types/property-price";

export type ListingActivationFacts = Pick<
  PublicationCheckInput,
  "propertyIsActive" | "imageCount" | "hasCoverImage"
>;

export function listingActivationChecklist(
  facts: ListingActivationFacts,
  prices: AdminPropertyPrice[],
  selectedPrimaryId?: string | null,
) {
  return evaluateActivationChecklist({
    ...facts,
    listingStatus: "ACTIVE",
    hasPrimaryPrice:
      selectedPrimaryId === undefined
        ? prices.some((price) => price.isPrimary)
        : prices.some((price) => price.id === selectedPrimaryId),
  });
}
