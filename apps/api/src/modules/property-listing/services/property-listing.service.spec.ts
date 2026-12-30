import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PUBLICATION_CHECKLIST_INCOMPLETE } from '@repo/property-rules';
import { PropertyListingService } from './property-listing.service';
import { PropertyAccessService } from '../../property/services/property-access.service';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.type';

jest.mock('../../property/services/property-access.service', () => ({
  PropertyAccessService: class PropertyAccessService {},
}));
const user = {
  id: 'admin',
  role: 'TENANT_ADMIN',
  tenantId: 'tenant-1',
} as AuthenticatedUser;

jest.mock('../../../../generated/prisma/client', () => ({
  PropertyListingStatus: {
    DRAFT: 'DRAFT',
    ACTIVE: 'ACTIVE',
    PAUSED: 'PAUSED',
    SUSPENDED: 'SUSPENDED',
    RESERVED: 'RESERVED',
    CLOSED: 'CLOSED',
  },
}));

jest.mock(
  '../../property-image/repositories/property-image.repository',
  () => ({
    PropertyImageRepository: class PropertyImageRepository {},
  }),
);

jest.mock(
  '../../property-price/repositories/property-price.repository',
  () => ({
    PropertyPriceRepository: class PropertyPriceRepository {},
  }),
);

jest.mock('../../property/repositories/property.repository', () => ({
  PropertyRepository: class PropertyRepository {},
}));

jest.mock('../repositories/property-listing.repository', () => ({
  PropertyListingRepository: class PropertyListingRepository {},
}));

import { PropertyImageRepository } from '../../property-image/repositories/property-image.repository';
import { PropertyPriceRepository } from '../../property-price/repositories/property-price.repository';
import { PropertyRepository } from '../../property/repositories/property.repository';
import { PropertyListingRepository } from '../repositories/property-listing.repository';

describe('PropertyListingService', () => {
  let service: PropertyListingService;

  const propertyListingRepository = {
    findById: jest.fn(),
    update: jest.fn(),
    tenantExists: jest.fn(),
  };

  const propertyRepository = {
    findById: jest.fn(),
  };

  const propertyPriceRepository = {
    hasPrimaryPrice: jest.fn(),
  };

  const propertyImageRepository = {
    countByProperty: jest.fn(),
    hasCoverImage: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PropertyListingService,
        {
          provide: PropertyAccessService,
          useValue: { assertCanEditProperty: jest.fn() },
        },
        {
          provide: PropertyListingRepository,
          useValue: propertyListingRepository,
        },
        { provide: PropertyRepository, useValue: propertyRepository },
        { provide: PropertyPriceRepository, useValue: propertyPriceRepository },
        { provide: PropertyImageRepository, useValue: propertyImageRepository },
      ],
    }).compile();

    service = module.get(PropertyListingService);
  });

  describe('update activation gate', () => {
    const listingId = 'listing-1';
    const propertyId = 'property-1';
    const tenantId = 'tenant-1';

    const draftListing = {
      id: listingId,
      tenantId,
      propertyId,
      listingType: 'SALE',
      status: 'DRAFT',
      publishedAt: null,
      closedAt: null,
      publicationEnabled: false,
      publicationDecidedAt: null,
    };

    it('rejects publication when no operation exists for the tenant', async () => {
      propertyListingRepository.findById.mockResolvedValue(null);
      await expect(
        service.update(listingId, tenantId, { status: 'ACTIVE' }, user),
      ).rejects.toMatchObject({ status: 404 });
      expect(propertyListingRepository.update).not.toHaveBeenCalled();
    });

    it('activates listing when publication checklist passes', async () => {
      propertyListingRepository.findById.mockResolvedValue(draftListing);
      propertyRepository.findById.mockResolvedValue({
        id: propertyId,
        isActive: true,
      });
      propertyImageRepository.countByProperty.mockResolvedValue(2);
      propertyImageRepository.hasCoverImage.mockResolvedValue(true);
      propertyPriceRepository.hasPrimaryPrice.mockResolvedValue(true);
      propertyListingRepository.update.mockResolvedValue({
        ...draftListing,
        status: 'ACTIVE',
        publishedAt: new Date(),
      });

      const result = await service.update(
        listingId,
        tenantId,
        {
          status: 'ACTIVE',
        },
        user,
      );

      expect(result.status).toBe('ACTIVE');
      expect(propertyListingRepository.update).toHaveBeenCalled();
    });

    it('fails explicit publication when publication checklist is incomplete', async () => {
      propertyListingRepository.findById.mockResolvedValue(draftListing);
      propertyRepository.findById.mockResolvedValue({
        id: propertyId,
        isActive: true,
      });
      propertyImageRepository.countByProperty.mockResolvedValue(0);
      propertyImageRepository.hasCoverImage.mockResolvedValue(false);
      propertyPriceRepository.hasPrimaryPrice.mockResolvedValue(false);

      await expect(
        service.update(
          listingId,
          tenantId,
          {
            status: 'ACTIVE',
            publicationEnabled: true,
          },
          user,
        ),
      ).rejects.toMatchObject({
        response: {
          code: PUBLICATION_CHECKLIST_INCOMPLETE,
          missing: expect.arrayContaining([
            'has-image',
            'cover-image',
            'primary-price',
          ]) as string[],
        },
      });

      expect(propertyListingRepository.update).not.toHaveBeenCalled();
    });

    it('fails publication when property is archived', async () => {
      propertyListingRepository.findById.mockResolvedValue(draftListing);
      propertyRepository.findById.mockResolvedValue({
        id: propertyId,
        isActive: false,
      });
      propertyImageRepository.countByProperty.mockResolvedValue(1);
      propertyImageRepository.hasCoverImage.mockResolvedValue(true);
      propertyPriceRepository.hasPrimaryPrice.mockResolvedValue(true);

      await expect(
        service.update(
          listingId,
          tenantId,
          {
            status: 'ACTIVE',
            publicationEnabled: true,
          },
          user,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(propertyListingRepository.update).not.toHaveBeenCalled();
    });

    it.each(['ACTIVE', 'RESERVED', 'SUSPENDED', 'CLOSED'] as const)(
      'stores %s directly from draft without checking publication requirements',
      async (status) => {
        propertyListingRepository.findById.mockResolvedValue(draftListing);
        propertyListingRepository.update.mockImplementation(
          (_id: string, _tenant: string, data: object) =>
            Promise.resolve({ ...draftListing, ...data }),
        );
        const result = await service.update(
          listingId,
          tenantId,
          { status },
          user,
        );
        expect(result.status).toBe(status);
        expect(result.publicationEnabled).toBe(false);
        expect(propertyImageRepository.hasCoverImage).not.toHaveBeenCalled();
      },
    );

    it.each(['RESERVED', 'CLOSED'] as const)(
      'publishes %s without a price',
      async (status) => {
        propertyListingRepository.findById.mockResolvedValue({
          ...draftListing,
          status,
        });
        propertyRepository.findById.mockResolvedValue({
          id: propertyId,
          isActive: true,
        });
        propertyImageRepository.countByProperty.mockResolvedValue(1);
        propertyImageRepository.hasCoverImage.mockResolvedValue(true);
        propertyPriceRepository.hasPrimaryPrice.mockResolvedValue(false);
        propertyListingRepository.update.mockImplementation(
          (_id: string, _tenant: string, data: object) =>
            Promise.resolve({ ...draftListing, status, ...data }),
        );
        const result = await service.update(
          listingId,
          tenantId,
          { publicationEnabled: true },
          user,
        );
        expect(result.publicationEnabled).toBe(true);
        expect(result.publishedAt).toBeInstanceOf(Date);
      },
    );

    it('reopens closed operation without replacing its last closure date or publishing', async () => {
      const closedAt = new Date('2025-01-01T00:00:00Z');
      propertyListingRepository.findById.mockResolvedValue({
        ...draftListing,
        status: 'CLOSED',
        closedAt,
      });
      propertyListingRepository.update.mockImplementation(
        (_id: string, _tenant: string, data: object) =>
          Promise.resolve({
            ...draftListing,
            status: 'CLOSED',
            closedAt,
            ...data,
          }),
      );
      const result = await service.update(
        listingId,
        tenantId,
        { status: 'ACTIVE' },
        user,
      );
      expect(result.closedAt).toEqual(closedAt);
      expect(result.publicationEnabled).toBe(false);
    });

    it('withdraws publication without changing commercial status or dates', async () => {
      const publishedAt = new Date('2025-01-01T00:00:00Z');
      propertyListingRepository.findById.mockResolvedValue({
        ...draftListing,
        status: 'ACTIVE',
        publishedAt,
        publicationEnabled: true,
      });
      propertyListingRepository.update.mockImplementation(
        (_id: string, _tenant: string, data: object) =>
          Promise.resolve({
            ...draftListing,
            status: 'ACTIVE',
            publishedAt,
            ...data,
          }),
      );
      const result = await service.update(
        listingId,
        tenantId,
        { publicationEnabled: false },
        user,
      );
      expect(result.status).toBe('ACTIVE');
      expect(result.publishedAt).toEqual(publishedAt);
      expect(result.publicationEnabled).toBe(false);
      expect(propertyImageRepository.hasCoverImage).not.toHaveBeenCalled();
    });
  });
});
