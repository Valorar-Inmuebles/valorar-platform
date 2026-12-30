import { Module } from '@nestjs/common';
import { GlobalGeoAdminGuard } from '../geo/guards/global-geo-admin.guard';
import {
  CatalogAdminController,
  CatalogReadController,
} from './controllers/catalog.controller';
import { CatalogRepository } from './repositories/catalog.repository';
import { CatalogService } from './services/catalog.service';

@Module({
  controllers: [CatalogReadController, CatalogAdminController],
  providers: [CatalogRepository, CatalogService, GlobalGeoAdminGuard],
})
export class CatalogModule {}
