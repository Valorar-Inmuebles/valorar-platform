import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsInt, Max, Min } from 'class-validator';
import type {
  PropertyDeletionConfiguration,
  UpdatePropertyDeletionCapability,
  PropertyDeletionCapability,
  PropertyDeletionEligibility,
} from '@repo/shared-types';

export class UpdatePropertyDeletionCapabilityDto implements UpdatePropertyDeletionCapability {
  @ApiProperty()
  @IsBoolean()
  enabled!: boolean;

  @ApiProperty({ minimum: 0, maximum: 2147483646 })
  @IsInt()
  @Min(0)
  @Max(2147483646)
  expectedVersion!: number;
}

export class PropertyDeletionConfigurationDto implements PropertyDeletionConfiguration {
  @ApiProperty()
  tenantId!: string;

  @ApiProperty({ enum: ['property.permanent_delete'] })
  capability = 'property.permanent_delete' as const;

  @ApiProperty()
  enabled!: boolean;

  @ApiProperty()
  version!: number;
}

export class PropertyDeletionCapabilityDto
  extends PropertyDeletionConfigurationDto
  implements PropertyDeletionCapability
{
  @ApiProperty()
  roleAllowed!: boolean;

  @ApiProperty()
  effective!: boolean;

  @ApiProperty({
    enum: [false],
    description: 'E1 does not implement execution.',
  })
  executionAvailable = false as const;
}

export const PROPERTY_DELETION_REASONS = [
  'CAPABILITY_DISABLED',
  'PROPERTY_ACTIVE',
  'HAS_LINKED_CONTRACTS',
] as const;
export type PropertyDeletionReason = (typeof PROPERTY_DELETION_REASONS)[number];

export class PropertyDeletionEligibilityDto implements PropertyDeletionEligibility {
  @ApiProperty()
  propertyId!: string;

  @ApiProperty()
  tenantId!: string;

  @ApiProperty({
    description: 'Informative E1 rules only; not an execution grant.',
  })
  eligible!: boolean;

  @ApiProperty({ enum: PROPERTY_DELETION_REASONS, isArray: true })
  reasons!: PropertyDeletionReason[];

  @ApiProperty()
  capabilityVersion!: number;

  @ApiProperty({ enum: [false] })
  executionAvailable = false as const;

  @ApiProperty({ type: [String] })
  pendingChecks = [
    'STORAGE_OWNERSHIP',
    'HISTORICAL_RETENTION',
    'PURGE_PROTOCOL',
  ];
}
