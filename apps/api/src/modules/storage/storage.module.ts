import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { StorageController } from './controllers/storage.controller';
import { S3CompatibleStorageService } from './services/s3-compatible-storage.service';
import { PropertyStorageRepository } from './property-storage.repository';
import { PropertyStorageService } from './property-storage.service';

@Module({
  imports: [AuthModule],
  controllers: [StorageController],
  providers: [
    S3CompatibleStorageService,
    PropertyStorageRepository,
    PropertyStorageService,
  ],
  exports: [S3CompatibleStorageService, PropertyStorageService],
})
export class StorageModule {}
