import { Controller, Get, Header, Param, Query } from '@nestjs/common';
import { PublicPropertySlugQueryDto } from '../dto/public-property-query.dto';
import { PropertyPublicationService } from '../services/property-publication.service';

@Controller('public/property-publication')
export class PropertyPublicationController {
  constructor(private readonly service: PropertyPublicationService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  revision(@Query() query: PublicPropertySlugQueryDto) {
    return this.service.read(query.tenantId);
  }
  @Get(':slug')
  @Header('Cache-Control', 'no-store')
  slug(
    @Query() query: PublicPropertySlugQueryDto,
    @Param('slug') slug: string,
  ) {
    return this.service.read(query.tenantId, slug);
  }
}
