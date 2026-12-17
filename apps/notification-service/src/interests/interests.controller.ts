import { AuthenticatedUser, CurrentUser, Role, Roles } from '@collector/nest-common';
import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import { InterestsDto } from './dto/interests.dto.js';
import { Interest } from './interest.entity.js';

/**
 * Centres d'intérêt de l'acheteur connecté (US-06) : les catégories dont il veut être notifié.
 * Les identifiants sont ceux de GET /api/catalog/categories ; le service ne les revalide pas
 * auprès du catalogue (couplage évité) : une catégorie inconnue ne produit simplement aucune notification.
 */
@ApiTags('Centres d’intérêt')
@ApiBearerAuth()
@Roles(Role.Buyer)
@Controller('me/interests')
export class InterestsController {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  @Get()
  @ApiOkResponse({ type: InterestsDto })
  async get(@CurrentUser() user: AuthenticatedUser): Promise<InterestsDto> {
    const interests = await this.dataSource
      .getRepository(Interest)
      .find({ where: { userId: user.id }, order: { categoryId: 'ASC' } });
    return { categoryIds: interests.map((interest) => interest.categoryId) };
  }

  /** Remplace l'ensemble des centres d'intérêt (liste vide : plus aucune notification). */
  @Put()
  @ApiOkResponse({ type: InterestsDto })
  async replace(@CurrentUser() user: AuthenticatedUser, @Body() dto: InterestsDto): Promise<InterestsDto> {
    await this.dataSource.transaction(async (manager) => {
      await manager.delete(Interest, { userId: user.id });
      if (dto.categoryIds.length > 0) {
        await manager.insert(
          Interest,
          dto.categoryIds.map((categoryId) => ({ userId: user.id, categoryId })),
        );
      }
    });
    return { categoryIds: [...dto.categoryIds].sort((a, b) => a.localeCompare(b)) };
  }
}
