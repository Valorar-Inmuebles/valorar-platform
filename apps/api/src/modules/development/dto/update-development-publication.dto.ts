import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class UpdateDevelopmentPublicationDto {
  @ApiProperty({ description: 'Explicit web publication decision' })
  @IsBoolean()
  enabled!: boolean;
}
