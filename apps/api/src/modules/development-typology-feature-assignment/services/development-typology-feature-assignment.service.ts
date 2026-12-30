import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DevelopmentTypologyRepository } from '../../development-typology/repositories/development-typology.repository';
import { AssignDevelopmentTypologyFeatureDto } from '../dto/assign-development-typology-feature.dto';
import { DevelopmentTypologyFeatureAssignmentResponseDto } from '../dto/development-typology-feature-assignment-response.dto';
import { ReplaceDevelopmentTypologyFeatureAssignmentsDto } from '../dto/replace-development-typology-feature-assignments.dto';
import {
  DevelopmentTypologyFeatureAssignmentRepository,
  DevelopmentTypologyFeatureAssignmentWithFeature,
} from '../repositories/development-typology-feature-assignment.repository';

@Injectable()
export class DevelopmentTypologyFeatureAssignmentService {
  constructor(
    private readonly assignmentRepository: DevelopmentTypologyFeatureAssignmentRepository,
    private readonly typologyRepository: DevelopmentTypologyRepository,
  ) {}

  async findAll(
    typologyId: string,
    tenantId: string,
  ): Promise<DevelopmentTypologyFeatureAssignmentResponseDto[]> {
    await this.assertTypologyBelongsToTenant(typologyId, tenantId);

    const assignments = await this.assignmentRepository.findManyByTypology(
      typologyId,
      tenantId,
    );

    return assignments.map(this.toResponseDto);
  }

  async replaceAll(
    typologyId: string,
    tenantId: string,
    dto: ReplaceDevelopmentTypologyFeatureAssignmentsDto,
  ): Promise<DevelopmentTypologyFeatureAssignmentResponseDto[]> {
    await this.assertTypologyBelongsToTenant(typologyId, tenantId);

    const assignments = await this.assignmentRepository.replaceAll(
      typologyId,
      tenantId,
      dto.features.map((item) => ({
        featureId: item.featureId,
        value: item.value ?? null,
      })),
    );

    return assignments.map(this.toResponseDto);
  }

  async assign(
    typologyId: string,
    tenantId: string,
    dto: AssignDevelopmentTypologyFeatureDto,
  ): Promise<DevelopmentTypologyFeatureAssignmentResponseDto> {
    await this.assertTypologyBelongsToTenant(typologyId, tenantId);

    const existing = await this.assignmentRepository.findByTypologyAndFeature(
      typologyId,
      dto.featureId,
      tenantId,
    );

    if (existing) {
      throw new ConflictException(
        `Feature "${dto.featureId}" is already assigned to this typology`,
      );
    }

    const assignments = await this.assignmentRepository.replaceAll(
      typologyId,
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
    typologyId: string,
    featureId: string,
    tenantId: string,
  ): Promise<DevelopmentTypologyFeatureAssignmentResponseDto> {
    await this.assertTypologyBelongsToTenant(typologyId, tenantId);

    const removed = await this.assignmentRepository.deleteByTypologyAndFeature(
      typologyId,
      featureId,
      tenantId,
    );

    if (!removed) {
      throw new NotFoundException(
        `Feature assignment for feature "${featureId}" not found on this typology`,
      );
    }

    return this.toResponseDto(removed);
  }

  private async assertTypologyBelongsToTenant(
    typologyId: string,
    tenantId: string,
  ): Promise<void> {
    const typology = await this.typologyRepository.findById(
      typologyId,
      tenantId,
    );

    if (!typology) {
      throw new NotFoundException(
        `Development typology with id "${typologyId}" not found for this tenant`,
      );
    }
  }

  private toResponseDto(
    this: void,
    assignment: DevelopmentTypologyFeatureAssignmentWithFeature,
  ): DevelopmentTypologyFeatureAssignmentResponseDto {
    return {
      featureId: assignment.featureId,
      name: assignment.feature.name,
      slug: assignment.feature.slug,
      category: assignment.feature.category,
      value: assignment.value,
    };
  }
}
