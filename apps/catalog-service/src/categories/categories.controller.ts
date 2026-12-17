import { Public } from '@collector/nest-common';
import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { CategoryResponse } from './category.response.js';
import { Category } from './category.entity.js';

@ApiTags('Catégories')
@Controller('categories')
export class CategoriesController {
  constructor(@InjectRepository(Category) private readonly categories: Repository<Category>) {}

  /** Liste des catégories, pour le formulaire de publication et les centres d'intérêt. */
  @Public()
  @Get()
  @ApiOkResponse({ type: [CategoryResponse] })
  async list(): Promise<CategoryResponse[]> {
    const categories = await this.categories.find({ order: { name: 'ASC' } });
    return categories.map(({ id, name }) => ({ id, name }));
  }
}
