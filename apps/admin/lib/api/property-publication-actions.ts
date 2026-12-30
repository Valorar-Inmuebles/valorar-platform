"use server";

import { getPropertyDetailContext } from "@/lib/api/property-detail-context";
import { mapUnknownError } from "@/lib/api/error-map";

/** Fresh tenant- and access-scoped snapshot before each publication decision. */
export async function readPropertyPublicationAction(propertyId: string) {
  try {
    const { property, operations, imageCount, hasCoverImage, canEdit } = await getPropertyDetailContext(propertyId);
    return {
      ok: true as const,
      data: {
        propertyId: property.id,
        slug: property.slug,
        propertyIsActive: property.isActive,
        imageCount,
        hasCoverImage,
        canEdit,
        operations: operations.map(({ listing, prices }) => ({ listing, prices })),
      },
    };
  } catch (error) {
    return { ok: false as const, error: mapUnknownError(error) };
  }
}
