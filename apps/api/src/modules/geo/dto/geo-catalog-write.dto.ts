import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateGeoCatalogDto {
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @IsOptional() @IsString() @MaxLength(100) provinceId?: string;
  @IsOptional() @IsString() @MaxLength(100) departmentId?: string;
  @IsOptional() @IsString() @MaxLength(100) localityId?: string;
  @IsOptional() @IsString() @MaxLength(100) neighborhoodId?: string;
  @IsOptional() @IsString() @MaxLength(20) postalCode?: string;
}

export class UpdateGeoCatalogDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(120) name?: string;
  @IsOptional() @IsString() @MaxLength(20) postalCode?: string | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
