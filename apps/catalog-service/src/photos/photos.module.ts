import { Module } from '@nestjs/common';
import { PhotoStorageService } from './photo-storage.service.js';
import { PhotosController } from './photos.controller.js';

@Module({
  controllers: [PhotosController],
  providers: [PhotoStorageService],
  exports: [PhotoStorageService],
})
export class PhotosModule {}
