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
import { R2PropertyObjectAdapter } from './recovery/r2-property-object.adapter';
import { PropertyRecoveryRepository } from './recovery/property-recovery.repository';
import { PropertyRecoveryService } from './recovery/property-recovery.service';
import { PrismaService } from '../../prisma/prisma.service';
import { PropertyImageCacheAdapter } from './recovery/property-image-cache.adapter';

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
    {
      provide: R2PropertyObjectAdapter,
      inject: [PrismaService],
      // Credential exclusivity is not inspectable through S3; an operator must
      // inventory and restrict every writer before this can be enabled.
      useFactory: (prisma: PrismaService) =>
        new R2PropertyObjectAdapter(prisma),
    },
    PropertyRecoveryRepository,
    {
      provide: PropertyImageCacheAdapter,
      useFactory: () => new PropertyImageCacheAdapter(),
    },
    {
      provide: PropertyRecoveryService,
      inject: [
        PropertyRecoveryRepository,
        R2PropertyObjectAdapter,
        PropertyImageCacheAdapter,
        PropertyWebWorker,
      ],
      useFactory: (
        repository: PropertyRecoveryRepository,
        objects: R2PropertyObjectAdapter,
        caches: PropertyImageCacheAdapter,
        web: PropertyWebWorker,
      ) => new PropertyRecoveryService(repository, objects, caches, web),
    },
    PropertyDeletionEngineRepository,
    PropertyDeletionEngineService,
    PropertyPermanentDeletionRepository,
    PropertyPermanentDeletionService,
  ],
  exports: [PropertyPermanentDeletionService, PropertyDeletionEngineService],
})
export class PropertyPermanentDeletionModule {}
