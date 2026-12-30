import { Module } from '@nestjs/common';
import { GeoController } from './controllers/geo.controller';
import { GeoRepository } from './repositories/geo.repository';
import { GeoService } from './services/geo.service';
import { GeoCatalogController } from './controllers/geo-catalog.controller';
import { GeoCatalogService } from './services/geo-catalog.service';
import { GeoCatalogRepository } from './repositories/geo-catalog.repository';
import { GlobalGeoAdminGuard } from './guards/global-geo-admin.guard';
import { GeoCatalogWriteService } from './services/geo-catalog-write.service';

@Module({
  controllers: [GeoController, GeoCatalogController],
  providers: [
    GeoService,
    GeoRepository,
    GeoCatalogService,
    GeoCatalogRepository,
    GlobalGeoAdminGuard,
    GeoCatalogWriteService,
  ],
  exports: [GeoService, GeoRepository],
})
export class GeoModule {}
