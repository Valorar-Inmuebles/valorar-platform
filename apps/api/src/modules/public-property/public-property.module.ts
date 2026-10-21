import { Module } from '@nestjs/common';
import { PublicPropertyController } from './controllers/public-property.controller';
import { PublicPropertyRepository } from './repositories/public-property.repository';
import { PublicPropertyService } from './services/public-property.service';
import { PropertyPublicationController } from './controllers/property-publication.controller';
import { PropertyPublicationService } from './services/property-publication.service';

@Module({
  controllers: [PublicPropertyController, PropertyPublicationController],
  providers: [
    PublicPropertyService,
    PublicPropertyRepository,
    PropertyPublicationService,
  ],
  exports: [PublicPropertyService, PublicPropertyRepository],
})
export class PublicPropertyModule {}
