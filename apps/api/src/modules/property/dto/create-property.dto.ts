import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  INTERNAL_CODE_PATTERN,
  normalizeInternalCode,
} from '@repo/shared-types/internal-code';
import { Transform } from 'class-transformer';
import {
  PropertyBrightness,
  PropertyCondition,
  PropertyLayout,
  PropertyType,
  PropertyAreaUnit,
  Orientation,
  GeocodeSource,
  GeocodeAccuracy,
} from '../../../../generated/prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export class CreatePropertyDto {
  @ApiPropertyOptional({
    description:
      'URL-friendly slug unique within the tenant. Omit on create to generate from title.',
    example: 'casa-centro-belgrano',
  })
  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @IsString()
  @Length(3, 120)
  @Matches(SLUG_PATTERN, {
    message: 'slug must contain only lowercase letters, numbers, and hyphens',
  })
  slug?: string;

  @ApiProperty({ example: 'Casa en Belgrano' })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: 'Internal CRM code' })
  @IsOptional()
  @ValidateIf((_dto, value: unknown) => value !== '')
  @IsString()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeInternalCode(value) : value,
  )
  @Matches(INTERNAL_CODE_PATTERN, {
    message:
      'internalCode only accepts A-Z, 0-9, hyphen, period and underscore; no spaces or accents',
  })
  internalCode?: string;

  @ApiProperty({ enum: PropertyType })
  @IsEnum(PropertyType)
  propertyType: PropertyType;

  @ApiPropertyOptional({
    description: 'Optional subtype compatible with the property type',
  })
  @IsOptional()
  @IsString()
  subtypeId?: string | null;

  @ApiPropertyOptional({ enum: PropertyCondition })
  @IsOptional()
  @IsEnum(PropertyCondition)
  condition?: PropertyCondition;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  street?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  streetNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  floor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  apartment?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  neighborhood?: string;

  @ApiPropertyOptional({
    example: 'Buenos Aires',
    description:
      'Legacy city/locality text. Required when localityId is not set.',
  })
  @ValidateIf((dto: CreatePropertyDto) => !dto.localityId)
  @IsString()
  @IsNotEmpty()
  city?: string;

  @ApiPropertyOptional({ description: 'Geo catalog country ID' })
  @IsOptional()
  @IsString()
  countryId?: string;

  @ApiPropertyOptional({ description: 'Geo catalog province ID' })
  @IsOptional()
  @IsString()
  provinceId?: string;

  @ApiPropertyOptional({ description: 'Accredited V2 department ID' })
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiPropertyOptional({ description: 'Geo catalog locality ID' })
  @IsOptional()
  @IsString()
  localityId?: string;

  @ApiPropertyOptional({
    description: 'Geo catalog neighborhood ID (optional)',
  })
  @IsOptional()
  @IsString()
  neighborhoodId?: string;

  @ApiPropertyOptional({ description: 'Optional V2 subneighborhood ID' })
  @IsOptional()
  @IsString()
  subNeighborhoodId?: string;

  @ApiPropertyOptional({ description: 'Province or state name' })
  @IsOptional()
  @IsString()
  province?: string;

  /** @deprecated Use province instead. Accepted for backward compatibility. */
  @ApiPropertyOptional({
    deprecated: true,
    description: 'Deprecated. Use province instead.',
  })
  @IsOptional()
  @IsString()
  state?: string;

  @ApiPropertyOptional({ default: 'AR' })
  @IsOptional()
  @IsString()
  country?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  postalCode?: string;

  @ApiPropertyOptional({ minimum: -90, maximum: 90 })
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ minimum: -180, maximum: 180 })
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @ApiPropertyOptional({
    description: 'Google Places ID. Optional enrichment field.',
  })
  @IsOptional()
  @IsString()
  googlePlaceId?: string;

  @ApiPropertyOptional({
    description: 'Formatted address snapshot. Optional enrichment field.',
  })
  @IsOptional()
  @IsString()
  formattedAddress?: string;

  @ApiPropertyOptional({
    enum: GeocodeSource,
    description: 'Source of geocoding data. Optional enrichment field.',
  })
  @IsOptional()
  @IsEnum(GeocodeSource)
  geocodeSource?: GeocodeSource;

  @ApiPropertyOptional({
    enum: GeocodeAccuracy,
    description: 'Accuracy of coordinates. Optional enrichment field.',
  })
  @IsOptional()
  @IsEnum(GeocodeAccuracy)
  geocodeAccuracy?: GeocodeAccuracy;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  totalArea?: number | null;

  @ApiPropertyOptional({
    enum: PropertyAreaUnit,
    nullable: true,
    description:
      'Unit used when explicitly capturing totalArea; null on unclassified historical records.',
  })
  @IsOptional()
  @IsEnum(PropertyAreaUnit)
  totalAreaUnit?: PropertyAreaUnit | null;

  @ApiPropertyOptional({
    type: String,
    description:
      'FIELD only. Exact hectares (up to six decimals); alternative to totalArea in m². 1 ha = 10,000 m².',
  })
  @IsOptional()
  @IsString()
  @Matches(/^(?:\d{1,8})(?:\.\d{1,6})?$/)
  totalAreaHa?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  coveredArea?: number;

  @ApiPropertyOptional({ nullable: true, minimum: 0, maximum: 99999999.99 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(99999999.99)
  semiCoveredArea?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  uncoveredArea?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  lotFront?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  lotDepth?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  rooms?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  bedrooms?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  bathrooms?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  halfBathrooms?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  parkingSpaces?: number;

  @ApiPropertyOptional({
    nullable: true,
    minimum: 1,
    maximum: 999,
    description:
      'Levels of this property, not the postal floor or building floors.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(999)
  propertyPlantCount?: number | null;

  @ApiPropertyOptional({ minimum: 1800, maximum: 2100 })
  @IsOptional()
  @IsInt()
  @Min(1800)
  @Max(2100)
  yearBuilt?: number;

  @ApiPropertyOptional({ enum: Orientation })
  @IsOptional()
  @IsEnum(Orientation)
  orientation?: Orientation;

  @ApiPropertyOptional({ enum: PropertyLayout })
  @IsOptional()
  @IsEnum(PropertyLayout)
  layout?: PropertyLayout;

  @ApiPropertyOptional({ enum: PropertyBrightness })
  @IsOptional()
  @IsEnum(PropertyBrightness)
  brightness?: PropertyBrightness;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Commercial assignee (must belong to tenant)',
  })
  @IsOptional()
  @IsString()
  assignedToId?: string | null;
}
