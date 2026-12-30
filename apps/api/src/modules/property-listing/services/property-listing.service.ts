import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  evaluateActivationChecklist,
  evaluateListingPublishability,
  PUBLICATION_CHECKLIST_INCOMPLETE,
} from '@repo/property-rules';
import { PropertyListingStatus } from '../../../../generated/prisma/client';
import { PropertyImageRepository } from '../../property-image/repositories/property-image.repository';
import { PropertyPriceRepository } from '../../property-price/repositories/property-price.repository';
import { PropertyRepository } from '../../property/repositories/property.repository';
import { PropertyAccessService } from '../../property/services/property-access.service';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.type';
import { CreatePropertyListingDto } from '../dto/create-property-listing.dto';
import { PropertyListingResponseDto } from '../dto/property-listing-response.dto';
import { UpdatePropertyListingDto } from '../dto/update-property-listing.dto';
import { PropertyListingRepository } from '../repositories/property-listing.repository';

const ALLOWED_STATUS_TRANSITIONS: Record<
  PropertyListingStatus,
  PropertyListingStatus[]
> = {
  DRAFT: ['ACTIVE', 'RESERVED', 'SUSPENDED', 'CLOSED'],
  ACTIVE: ['SUSPENDED', 'RESERVED', 'CLOSED', 'DRAFT'],
  PAUSED: ['DRAFT', 'ACTIVE', 'RESERVED', 'SUSPENDED', 'CLOSED'],
  SUSPENDED: ['DRAFT', 'ACTIVE', 'RESERVED', 'CLOSED'],
  RESERVED: ['DRAFT', 'ACTIVE', 'SUSPENDED', 'CLOSED'],
  CLOSED: ['DRAFT', 'ACTIVE', 'RESERVED', 'SUSPENDED'],
};

@Injectable()
export class PropertyListingService {
  constructor(
    private readonly propertyListingRepository: PropertyListingRepository,
    private readonly propertyRepository: PropertyRepository,
    private readonly propertyPriceRepository: PropertyPriceRepository,
    private readonly propertyImageRepository: PropertyImageRepository,
    private readonly propertyAccessService: PropertyAccessService,
  ) {}

  async create(
    dto: CreatePropertyListingDto,
    tenantId: string,
    user: AuthenticatedUser,
  ): Promise<PropertyListingResponseDto> {
    await this.assertCanEditParent(dto.propertyId, tenantId, user);
    await this.assertTenantExists(tenantId);
    await this.assertPropertyIsActiveForListing(
      dto.propertyId,
      tenantId,
      'create',
    );
    await this.assertListingTypeIsUnique(dto.propertyId, dto.listingType);

    const listing = await this.propertyListingRepository.create({
      tenantId,
      propertyId: dto.propertyId,
      listingType: dto.listingType,
      status: PropertyListingStatus.DRAFT,
      expensesAmount: dto.expensesAmount,
      expensesCurrency: dto.expensesCurrency,
      isFeatured: dto.isFeatured ?? false,
    });

    return PropertyListingResponseDto.fromEntity(listing);
  }

  async findAll(
    tenantId: string,
    filters: {
      propertyId?: string;
      listingType?: CreatePropertyListingDto['listingType'];
      status?: PropertyListingStatus;
    } = {},
  ): Promise<PropertyListingResponseDto[]> {
    if (filters.propertyId) {
      await this.assertPropertyBelongsToTenant(filters.propertyId, tenantId);
    }

    const listings = await this.propertyListingRepository.findMany(tenantId, {
      propertyId: filters.propertyId,
      listingType: filters.listingType,
      status: filters.status,
    });

    return listings.map((listing) =>
      PropertyListingResponseDto.fromEntity(listing),
    );
  }

  async findOne(
    id: string,
    tenantId: string,
  ): Promise<PropertyListingResponseDto> {
    const listing = await this.propertyListingRepository.findById(id, tenantId);

    if (!listing) {
      throw new NotFoundException(`Property listing with id "${id}" not found`);
    }

    return PropertyListingResponseDto.fromEntity(listing);
  }

  async update(
    id: string,
    tenantId: string,
    dto: UpdatePropertyListingDto,
    user: AuthenticatedUser,
  ): Promise<PropertyListingResponseDto> {
    const existing = await this.propertyListingRepository.findById(
      id,
      tenantId,
    );

    if (!existing) {
      throw new NotFoundException(`Property listing with id "${id}" not found`);
    }

    await this.assertCanEditParent(existing.propertyId, tenantId, user);

    const targetStatus = dto.status ?? existing.status;
    if (
      dto.publicationEnabled === true &&
      targetStatus !== PropertyListingStatus.ACTIVE &&
      targetStatus !== PropertyListingStatus.RESERVED &&
      targetStatus !== PropertyListingStatus.CLOSED
    ) {
      throw new BadRequestException(
        'Only available, reserved or closed operations can be published.',
      );
    }
    if (
      dto.publicationEnabled === true &&
      (!existing.publicationEnabled || targetStatus !== existing.status)
    ) {
      await this.assertPublicationChecklistForActivation(
        existing.propertyId,
        id,
        tenantId,
        targetStatus,
      );
    }

    const updateData = this.toUpdateData(existing, dto);
    if (
      existing.publicationEnabled &&
      dto.publicationEnabled !== false &&
      targetStatus === PropertyListingStatus.ACTIVE &&
      existing.status !== targetStatus &&
      !(await this.propertyPriceRepository.hasPrimaryPrice(id, tenantId))
    ) {
      updateData.publicationEnabled = false;
    }

    if (Object.keys(updateData).length === 0) {
      return PropertyListingResponseDto.fromEntity(existing);
    }

    const listing = await this.propertyListingRepository.update(
      id,
      tenantId,
      updateData,
    );

    if (!listing) {
      throw new NotFoundException(`Property listing with id "${id}" not found`);
    }

    return PropertyListingResponseDto.fromEntity(listing);
  }

  async remove(
    id: string,
    tenantId: string,
    user: AuthenticatedUser,
  ): Promise<PropertyListingResponseDto> {
    const existing = await this.propertyListingRepository.findById(
      id,
      tenantId,
    );

    if (!existing) {
      throw new NotFoundException(`Property listing with id "${id}" not found`);
    }

    await this.assertCanEditParent(existing.propertyId, tenantId, user);

    if (existing.status === PropertyListingStatus.CLOSED) {
      return PropertyListingResponseDto.fromEntity(existing);
    }

    const listing = await this.propertyListingRepository.softClose(
      id,
      tenantId,
    );

    if (!listing) {
      throw new NotFoundException(`Property listing with id "${id}" not found`);
    }

    return PropertyListingResponseDto.fromEntity(listing);
  }

  private async assertCanEditParent(
    propertyId: string,
    tenantId: string,
    user: AuthenticatedUser,
  ): Promise<void> {
    const property = await this.propertyRepository.findById(
      propertyId,
      tenantId,
    );
    if (!property) {
      throw new NotFoundException(`Property with id "${propertyId}" not found`);
    }
    await this.propertyAccessService.assertCanEditProperty(property, user);
  }

  private async assertTenantExists(tenantId: string): Promise<void> {
    const exists = await this.propertyListingRepository.tenantExists(tenantId);

    if (!exists) {
      throw new BadRequestException(`Tenant with id "${tenantId}" not found`);
    }
  }

  private async assertPropertyBelongsToTenant(
    propertyId: string,
    tenantId: string,
  ): Promise<void> {
    const property = await this.propertyRepository.findById(
      propertyId,
      tenantId,
    );

    if (!property) {
      throw new BadRequestException(
        `Property with id "${propertyId}" not found for this tenant`,
      );
    }
  }

  private async assertListingTypeIsUnique(
    propertyId: string,
    listingType: CreatePropertyListingDto['listingType'],
    excludeId?: string,
  ): Promise<void> {
    const existing =
      await this.propertyListingRepository.findByPropertyAndListingType(
        propertyId,
        listingType,
        excludeId,
      );

    if (existing) {
      if (existing.status === PropertyListingStatus.CLOSED) {
        throw new ConflictException(
          `A closed listing with type "${listingType}" already exists for this property. Reactivate it (CLOSED → ACTIVE) instead of creating a new one.`,
        );
      }

      throw new ConflictException(
        `A listing with type "${listingType}" already exists for this property`,
      );
    }
  }

  private async assertPublicationChecklistForActivation(
    propertyId: string,
    listingId: string,
    tenantId: string,
    status: PropertyListingStatus,
  ): Promise<void> {
    const property = await this.propertyRepository.findById(
      propertyId,
      tenantId,
    );

    if (!property) {
      throw new BadRequestException(
        `Property with id "${propertyId}" not found for this tenant`,
      );
    }

    const [imageCount, hasCoverImage, hasPrimaryPrice] = await Promise.all([
      this.propertyImageRepository.countByProperty(propertyId, tenantId),
      this.propertyImageRepository.hasCoverImage(propertyId, tenantId),
      this.propertyPriceRepository.hasPrimaryPrice(listingId, tenantId),
    ]);

    const facts = {
      propertyIsActive: property.isActive,
      imageCount,
      hasCoverImage,
      listingStatus: status,
      hasPrimaryPrice,
      publicationEnabled: true,
    };
    const result =
      status === PropertyListingStatus.ACTIVE
        ? evaluateActivationChecklist(facts)
        : evaluateListingPublishability(facts);
    const missing = result.missing;

    if (missing.length) {
      throw new BadRequestException({
        message: 'Cannot activate listing: publication checklist incomplete.',
        code: PUBLICATION_CHECKLIST_INCOMPLETE,
        missing,
      });
    }
  }

  private async assertPropertyIsActiveForListing(
    propertyId: string,
    tenantId: string,
    action: 'create' | 'activate',
  ): Promise<void> {
    const property = await this.propertyRepository.findById(
      propertyId,
      tenantId,
    );

    if (!property) {
      throw new BadRequestException(
        `Property with id "${propertyId}" not found for this tenant`,
      );
    }

    if (!property.isActive) {
      const message =
        action === 'create'
          ? 'Cannot create a property listing for an archived property (isActive = false). Restore the property before creating listings.'
          : 'Cannot activate a property listing while the property is archived (isActive = false). Restore the property before activating listings.';

      throw new BadRequestException(message);
    }
  }

  private toUpdateData(
    existing: {
      status: PropertyListingStatus;
      publishedAt: Date | null;
      publicationEnabled: boolean;
    },
    dto: UpdatePropertyListingDto,
  ) {
    const data: Record<string, unknown> = {};

    if (dto.status !== undefined) {
      this.assertStatusTransition(existing.status, dto.status);
      data.status = dto.status;

      if (
        dto.status === PropertyListingStatus.CLOSED &&
        existing.status !== PropertyListingStatus.CLOSED
      ) {
        data.closedAt = new Date();
      }
      if (
        !['ACTIVE', 'RESERVED', 'CLOSED'].includes(dto.status) &&
        existing.publicationEnabled
      ) {
        data.publicationEnabled = false;
      }
    }

    if (
      dto.publicationEnabled !== undefined &&
      dto.publicationEnabled !== existing.publicationEnabled
    ) {
      data.publicationEnabled = dto.publicationEnabled;
      data.publicationDecidedAt = new Date();
      if (dto.publicationEnabled && existing.publishedAt == null)
        data.publishedAt = new Date();
    }

    if (dto.expensesAmount !== undefined) {
      data.expensesAmount = dto.expensesAmount;
    }

    if (dto.expensesCurrency !== undefined) {
      data.expensesCurrency = dto.expensesCurrency;
    }

    if (dto.isFeatured !== undefined) {
      data.isFeatured = dto.isFeatured;
    }

    return data;
  }

  private assertStatusTransition(
    current: PropertyListingStatus,
    next: PropertyListingStatus,
  ): void {
    if (current === next) {
      return;
    }

    const allowed = ALLOWED_STATUS_TRANSITIONS[current];

    if (!allowed.includes(next)) {
      throw new BadRequestException(
        `Cannot transition listing status from "${current}" to "${next}"`,
      );
    }
  }
}
