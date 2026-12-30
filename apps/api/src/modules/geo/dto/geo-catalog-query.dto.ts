import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const GEO_CATALOG_LEVELS = [
  'countries',
  'provinces',
  'departments',
  'localities',
  'neighborhoods',
  'subneighborhoods',
] as const;
export type GeoCatalogLevel = (typeof GEO_CATALOG_LEVELS)[number];

export class GeoCatalogQueryDto {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsString() @MaxLength(100) parentId?: string;
  @IsOptional() @IsString() @MaxLength(100) countryId?: string;
  @IsOptional() @IsString() @MaxLength(100) provinceId?: string;
  @IsOptional() @IsIn(['V2', 'V1']) catalog?: 'V2' | 'V1';
  @IsOptional() @IsIn(['name', 'createdAt']) sort?: 'name' | 'createdAt';
  @IsOptional() @IsIn(['asc', 'desc']) direction?: 'asc' | 'desc';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) limit?: number;
}
