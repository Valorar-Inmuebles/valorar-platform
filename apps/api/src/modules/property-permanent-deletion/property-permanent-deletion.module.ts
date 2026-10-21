import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import {
  PropertyPermanentDeletionController,
  PlatformPropertyDeletionController,
} from './property-permanent-deletion.controller';
import { PropertyPermanentDeletionRepository } from './property-permanent-deletion.repository';
import { PropertyPermanentDeletionService } from './property-permanent-deletion.service';
import { PropertyDeletionEngineRepository } from './engine/property-deletion-engine.repository';
import { PropertyDeletionEngineService } from './engine/property-deletion-engine.service';
import { PropertyWebRepository } from './web/property-web.repository';
import { PropertyWebTransport } from './web/property-web.transport';
import { PropertyWebWorker } from './web/property-web.worker';
import { PropertyWebController } from './web/property-web.controller';

@Module({
  imports: [AuthModule],
  controllers: [
    PropertyWebController,
    PropertyPermanentDeletionController,
    PlatformPropertyDeletionController,
  ],
  providers: [
    PropertyWebRepository,
    PropertyWebTransport,
    PropertyWebWorker,
    PropertyDeletionEngineRepository,
    PropertyDeletionEngineService,
    PropertyPermanentDeletionRepository,
    PropertyPermanentDeletionService,
  ],
  exports: [PropertyPermanentDeletionService, PropertyDeletionEngineService],
})
export class PropertyPermanentDeletionModule {}
