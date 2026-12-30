import { ConflictException } from '@nestjs/common';
import type { PropertyListingRepository } from '../../property-listing/repositories/property-listing.repository';
import type { ListingOperationalTrustService } from '../../property-listing/services/listing-operational-trust.service';
import type { PropertyPriceRepository } from '../repositories/property-price.repository';
import { PropertyPriceService } from './property-price.service';

jest.mock('../../../prisma/prisma.service', () => ({
  PrismaService: class {},
}));
jest.mock('../../../../generated/prisma/client', () => ({
  PropertyListingStatus: {
    ACTIVE: 'ACTIVE',
    PAUSED: 'PAUSED',
    RESERVED: 'RESERVED',
  },
}));

describe('PropertyPriceService.update', () => {
  it('rejects changing the currency before writing, even if the other currency is available', async () => {
    const repository = {
      findById: jest.fn().mockResolvedValue({
        id: 'price',
        listingId: 'listing',
        currency: 'USD',
        tenantId: 'tenant',
      }),
      updateWithPrimaryHandling: jest.fn(),
    };
    const service = new PropertyPriceService(
      repository as unknown as PropertyPriceRepository,
      {} as PropertyListingRepository,
      {} as ListingOperationalTrustService,
    );
    await expect(
      service.update('price', 'tenant', { currency: 'ARS' }),
    ).rejects.toThrow(ConflictException);
    expect(repository.updateWithPrimaryHandling).not.toHaveBeenCalled();
  });
});
