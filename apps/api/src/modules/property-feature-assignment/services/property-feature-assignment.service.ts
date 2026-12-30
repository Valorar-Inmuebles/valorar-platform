import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PropertyRepository } from '../../property/repositories/property.repository';
import { PropertyAccessService } from '../../property/services/property-access.service';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.type';
import { AssignPropertyFeatureDto } from '../dto/assign-property-feature.dto';
import { PropertyFeatureAssignmentResponseDto } from '../dto/property-feature-assignment-response.dto';
import { ReplacePropertyFeatureAssignmentsDto } from '../dto/replace-property-feature-assignments.dto';
import {
  PropertyFeatureAssignmentRepository,
  PropertyFeatureAssignmentWithFeature,
} from '../repositories/property-feature-assignment.repository';

@Injectable()
export class PropertyFeatureAssignmentService {
  constructor(
    private readonly assignmentRepository: PropertyFeatureAssignmentRepository,
    private readonly propertyRepository: PropertyRepository,
    private readonly propertyAccessService: PropertyAccessService,
  ) {}

  async findAll(
    propertyId: string,
    tenantId: string,
    user: AuthenticatedUser,
  ): Promise<PropertyFeatureAssignmentResponseDto[]> {
    const property = await this.assertPropertyBelongsToTenant(
      propertyId,
      tenantId,
    );
    await this.propertyAccessService.assertCanViewProperty(property, user);

    const assignments = await this.assignmentRepository.findManyByProperty(
      propertyId,
      tenantId,
    );

    return assignments.map((item) => this.toResponseDto(item));
  }

  async replaceAll(
    propertyId: string,
    tenantId: string,
    dto: ReplacePropertyFeatureAssignmentsDto,
    user: AuthenticatedUser,
  ): Promise<PropertyFeatureAssignmentResponseDto[]> {
    const property = await this.assertPropertyBelongsToTenant(
      propertyId,
      tenantId,
    );
    await this.propertyAccessService.assertCanEditProperty(property, user);

    const assignments = await this.assignmentRepository.replaceAll(
      propertyId,
      tenantId,
      dto.features.map((item) => ({
        featureId: item.featureId,
        value: item.value,
      })),
    );

    return assignments.map((item) => this.toResponseDto(item));
  }

  async assign(
    propertyId: string,
    tenantId: string,
    dto: AssignPropertyFeatureDto,
    user: AuthenticatedUser,
  ): Promise<PropertyFeatureAssignmentResponseDto> {
    const property = await this.assertPropertyBelongsToTenant(
      propertyId,
      tenantId,
    );
    await this.propertyAccessService.assertCanEditProperty(property, user);

    const existing = await this.assignmentRepository.findByPropertyAndFeature(
      propertyId,
      dto.featureId,
      tenantId,
    );

    if (existing) {
      throw new ConflictException(
        `Feature "${dto.featureId}" is already assigned to this property`,
      );
    }

    const all = await this.assignmentRepository.replaceAll(
      propertyId,
      tenantId,
      [{ featureId: dto.featureId, value: dto.value ?? null }],
      true,
    );
    const assignment = all.find((item) => item.featureId === dto.featureId)!;

    return this.toResponseDto(assignment);
  }

  async unassign(
    propertyId: string,
    featureId: string,
    tenantId: string,
    user: AuthenticatedUser,
  ): Promise<PropertyFeatureAssignmentResponseDto> {
    const property = await this.assertPropertyBelongsToTenant(
      propertyId,
      tenantId,
    );
    await this.propertyAccessService.assertCanEditProperty(property, user);

    const removed = await this.assignmentRepository.deleteByPropertyAndFeature(
      propertyId,
      featureId,
      tenantId,
    );

    if (!removed) {
      throw new NotFoundException(
        `Feature assignment for feature "${featureId}" not found on this property`,
      );
    }

    return this.toResponseDto(removed);
  }

  private async assertPropertyBelongsToTenant(
    propertyId: string,
    tenantId: string,
  ) {
    const property = await this.propertyRepository.findById(
      propertyId,
      tenantId,
    );

    if (!property) {
      throw new NotFoundException(
        `Property with id "${propertyId}" not found for this tenant`,
      );
    }
    return property;
  }

  private toResponseDto(
    assignment: PropertyFeatureAssignmentWithFeature,
  ): PropertyFeatureAssignmentResponseDto {
    return {
      featureId: assignment.featureId,
      name: assignment.feature.name,
      slug: assignment.feature.slug,
      category: assignment.feature.category,
      value: assignment.value,
    };
  }
}
