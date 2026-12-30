import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ArrayUnique,
  ValidateNested,
} from 'class-validator';
import {
  PropertyFeatureCategory,
  PropertyFeatureContext,
  PropertyFeatureSelectionMode,
  PropertyType,
} from '../../../../generated/prisma/client';

export const CATALOG_LEVELS = [
  'types',
  'subtypes',
  'groups',
  'features',
  'option-sets',
] as const;
export type CatalogLevel = (typeof CATALOG_LEVELS)[number];

export class CatalogQueryDto {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsString() @MaxLength(100) groupId?: string;
  @IsOptional() @IsString() @MaxLength(100) optionSetId?: string;
  @IsOptional()
  @IsEnum(PropertyFeatureCategory)
  category?: PropertyFeatureCategory;
  @IsOptional() @IsEnum(PropertyType) propertyType?: PropertyType;
  @IsOptional()
  @IsEnum(PropertyFeatureContext)
  context?: PropertyFeatureContext;
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  isActive?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 20;
}

export class CatalogWriteDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(120) name?: string;
  @IsOptional() @IsInt() @Min(0) @Max(100000) sortOrder?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsBoolean() isFilterable?: boolean;
  @IsOptional()
  @IsEnum(PropertyFeatureCategory)
  category?: PropertyFeatureCategory;
  @IsOptional() @IsString() groupId?: string | null;
  @IsOptional() @IsString() optionSetId?: string | null;
  @IsOptional()
  @IsEnum(PropertyFeatureSelectionMode)
  selectionMode?: PropertyFeatureSelectionMode;
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsEnum(PropertyType, { each: true })
  propertyTypes?: PropertyType[];
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  synonyms?: string[];
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ApplicabilityDto)
  applicability?: ApplicabilityDto[];
  // Required for updates to detect a stale impact assessment.
  @IsOptional() @IsString() impactToken?: string;
  // Stable identifiers are only accepted when creating a catalog item.
  @IsOptional() @IsString() @MaxLength(100) code?: string;
  @IsOptional() @IsString() @MaxLength(100) slug?: string;
}

export class ApplicabilityDto {
  @IsEnum(PropertyFeatureContext) context!: PropertyFeatureContext;
  @IsOptional() @IsEnum(PropertyType) propertyType?: PropertyType | null;
  @IsBoolean() isActive!: boolean;
}

export class HistoryQueryDto {
  @IsOptional() @IsIn(CATALOG_LEVELS) level?: CatalogLevel;
  @IsOptional() @IsString() entityId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 20;
}
