import { Module } from '@nestjs/common';
import { PhotosModule } from '../photos/photos.module.js';
import { ShopsService } from '../shops/shops.service.js';
import { ArticlesController, MyArticlesController } from './articles.controller.js';
import { ArticlesService } from './articles.service.js';

@Module({
  imports: [PhotosModule],
  controllers: [ArticlesController, MyArticlesController],
  providers: [ArticlesService, ShopsService],
})
export class ArticlesModule {}
