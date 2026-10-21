jest.mock('../../../prisma/prisma.service', () => ({
  PrismaService: class {},
}));
jest.mock('../../../../generated/prisma/client', () =>
  jest.requireActual<typeof import('../../../../generated/prisma/enums')>(
    '../../../../generated/prisma/enums',
  ),
);
import { PropertyImageService } from './property-image.service';
import { PropertyImageRepository } from '../repositories/property-image.repository';
import { PropertyRepository } from '../../property/repositories/property.repository';
import { S3CompatibleStorageService } from '../../storage/services/s3-compatible-storage.service';
import { PropertyStorageService } from '../../storage/property-storage.service';
import { ListingOperationalTrustService } from '../../property-listing/services/listing-operational-trust.service';

describe('individual image removal respects the ownership boundary', () => {
  it('only unlinks metadata and updates publication trust, never calls DeleteObject', async () => {
    const image = {
      id: 'image',
      tenantId: 'tenant',
      propertyId: 'property',
      storageKey: 'legacy/client-supplied.webp',
      url: null,
      altText: null,
      mimeType: null,
      fileSize: null,
      sortOrder: 0,
      isCover: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const remove = jest.fn().mockResolvedValue(image);
    const deleteObject = jest.fn();
    const sync = jest.fn();
    const service = new PropertyImageService(
      {
        findById: jest.fn().mockResolvedValue(image),
        deleteWithPromotion: remove,
      } as unknown as PropertyImageRepository,
      {} as PropertyRepository,
      { deleteObject } as unknown as S3CompatibleStorageService,
      {
        syncActiveListingsAfterDegradation: sync,
      } as unknown as ListingOperationalTrustService,
      {} as PropertyStorageService,
    );
    await service.remove('image', 'tenant');
    expect(remove).toHaveBeenCalledWith('image', 'tenant', 'property', true);
    expect(sync).toHaveBeenCalledWith('property', 'tenant');
    expect(deleteObject).not.toHaveBeenCalled();
  });
});
