import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DevelopmentRepository } from '../../development/repositories/development.repository';
import { AssignDevelopmentFeatureDto } from '../dto/assign-development-feature.dto';
import { DevelopmentFeatureAssignmentResponseDto } from '../dto/development-feature-assignment-response.dto';
import { ReplaceDevelopmentFeatureAssignmentsDto } from '../dto/replace-development-feature-assignments.dto';
import {
  DevelopmentFeatureAssignmentRepository,
  DevelopmentFeatureAssignmentWithFeature,
} from '../repositories/development-feature-assignment.repository';

@Injectable()
export class DevelopmentFeatureAssignmentService {
  constructor(
    private readonly assignmentRepository: DevelopmentFeatureAssignmentRepository,
    private readonly developmentRepository: DevelopmentRepository,
  ) {}

  async findAll(
    developmentId: string,
    tenantId: string,
  ): Promise<DevelopmentFeatureAssignmentResponseDto[]> {
    await this.assertDevelopmentBelongsToTenant(developmentId, tenantId);

    const assignments = await this.assignmentRepository.findManyByDevelopment(
      developmentId,
      tenantId,
    );

    return assignments.map(this.toResponseDto);
  }

  async replaceAll(
    developmentId: string,
    tenantId: string,
    dto: ReplaceDevelopmentFeatureAssignmentsDto,
  ): Promise<DevelopmentFeatureAssignmentResponseDto[]> {
    await this.assertDevelopmentBelongsToTenant(developmentId, tenantId);

    const assignments = await this.assignmentRepository.replaceAll(
      developmentId,
      tenantId,
      dto.features.map((item) => ({
        featureId: item.featureId,
        value: item.value ?? null,
      })),
    );

    return assignments.map(this.toResponseDto);
  }

  async assign(
    developmentId: string,
    tenantId: string,
    dto: AssignDevelopmentFeatureDto,
  ): Promise<DevelopmentFeatureAssignmentResponseDto> {
    await this.assertDevelopmentBelongsToTenant(developmentId, tenantId);

    const existing =
      await this.assignmentRepository.findByDevelopmentAndFeature(
        developmentId,
        dto.featureId,
        tenantId,
      );

    if (existing) {
      throw new ConflictException(
        `Feature "${dto.featureId}" is already assigned to this development`,
      );
    }

    const assignments = await this.assignmentRepository.replaceAll(
      developmentId,
      tenantId,
      [{ featureId: dto.featureId, value: dto.value ?? null }],
      true,
    );
    const assignment = assignments.find(
      (row) => row.featureId === dto.featureId,
    )!;

    return this.toResponseDto(assignment);
  }

  async unassign(
    developmentId: string,
    featureId: string,
    tenantId: string,
  ): Promise<DevelopmentFeatureAssignmentResponseDto> {
    await this.assertDevelopmentBelongsToTenant(developmentId, tenantId);

    const removed =
      await this.assignmentRepository.deleteByDevelopmentAndFeature(
        developmentId,
        featureId,
        tenantId,
      );

    if (!removed) {
      throw new NotFoundException(
        `Feature assignment for feature "${featureId}" not found on this development`,
      );
    }

    return this.toResponseDto(removed);
  }

  private async assertDevelopmentBelongsToTenant(
    developmentId: string,
    tenantId: string,
  ): Promise<void> {
    const development = await this.developmentRepository.findById(
      developmentId,
      tenantId,
    );

    if (!development) {
      throw new NotFoundException(
        `Development with id "${developmentId}" not found for this tenant`,
      );
    }
  }

  private toResponseDto(
    this: void,
    assignment: DevelopmentFeatureAssignmentWithFeature,
  ): DevelopmentFeatureAssignmentResponseDto {
    return {
      featureId: assignment.featureId,
      name: assignment.feature.name,
      slug: assignment.feature.slug,
      category: assignment.feature.category,
      value: assignment.value,
    };
  }
}
