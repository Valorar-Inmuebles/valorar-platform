import { Injectable } from '@nestjs/common';
import { evaluateListingPublishability } from '@repo/property-rules';
import { PropertyImageRepository } from '../../property-image/repositories/property-image.repository';
import { PropertyPriceRepository } from '../../property-price/repositories/property-price.repository';
import { PropertyRepository } from '../../property/repositories/property.repository';
import { PropertyListingRepository } from '../repositories/property-listing.repository';

/**
 * Withdraws explicit publication on degradation; commercial status is independent.
 */
@Injectable()
export class ListingOperationalTrustService {
  constructor(
    private readonly propertyListingRepository: PropertyListingRepository,
    private readonly propertyRepository: PropertyRepository,
    private readonly propertyImageRepository: PropertyImageRepository,
    private readonly propertyPriceRepository: PropertyPriceRepository,
  ) {}

  async syncActiveListingsAfterDegradation(
    propertyId: string,
    tenantId: string,
  ): Promise<string[]> {
    const property = await this.propertyRepository.findById(
      propertyId,
      tenantId,
    );

    if (!property) {
      return [];
    }

    const listings = (
      await this.propertyListingRepository.findMany(tenantId, {
        propertyId,
      })
    ).filter((listing) => listing.publicationEnabled);

    if (listings.length === 0) {
      return [];
    }

    const [imageCount, hasCoverImage] = await Promise.all([
      this.propertyImageRepository.countByProperty(propertyId, tenantId),
      this.propertyImageRepository.hasCoverImage(propertyId, tenantId),
    ]);

    const withdrawnListingIds: string[] = [];

    for (const listing of listings) {
      const hasPrimaryPrice =
        await this.propertyPriceRepository.hasPrimaryPrice(
          listing.id,
          tenantId,
        );

      const result = evaluateListingPublishability({
        propertyIsActive: property.isActive,
        imageCount,
        hasCoverImage,
        listingStatus: listing.status,
        hasPrimaryPrice,
        publicationEnabled: true,
      });

      if (!result.isPublishable) {
        await this.propertyListingRepository.update(listing.id, tenantId, {
          publicationEnabled: false,
        });
        withdrawnListingIds.push(listing.id);
      }
    }

    return withdrawnListingIds;
  }

  async syncActiveListingsForListing(
    listingId: string,
    tenantId: string,
  ): Promise<string[]> {
    const listing = await this.propertyListingRepository.findById(
      listingId,
      tenantId,
    );

    if (!listing) {
      return [];
    }

    return this.syncActiveListingsAfterDegradation(
      listing.propertyId,
      tenantId,
    );
  }
}
