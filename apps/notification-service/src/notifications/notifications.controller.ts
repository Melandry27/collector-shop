import { AuthenticatedUser, CurrentUser, Role, Roles } from '@collector/nest-common';
import { Controller, Get, HttpCode, HttpStatus, NotFoundException, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiNotFoundResponse, ApiOkResponse, ApiProperty, ApiTags } from '@nestjs/swagger';
import { InjectDataSource } from '@nestjs/typeorm';
import { IsNull, type DataSource } from 'typeorm';
import { Notification } from './notification.entity.js';

export class NotificationResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  articleId!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  priceCents!: number;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiProperty()
  read!: boolean;
}

/** Nombre de notifications renvoyées : les plus récentes. */
const LATEST = 50;

@ApiTags('Notifications')
@ApiBearerAuth()
@Roles(Role.Buyer)
@Controller('me/notifications')
export class NotificationsController {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  @Get()
  @ApiOkResponse({ type: [NotificationResponse] })
  async list(@CurrentUser() user: AuthenticatedUser): Promise<NotificationResponse[]> {
    const notifications = await this.dataSource.getRepository(Notification).find({
      where: { userId: user.id },
      order: { createdAt: 'DESC', id: 'ASC' },
      take: LATEST,
    });
    return notifications.map((notification) => ({
      id: notification.id,
      articleId: notification.articleId,
      title: notification.title,
      priceCents: notification.priceCents,
      createdAt: notification.createdAt.toISOString(),
      read: notification.readAt !== null,
    }));
  }

  /** Marque une notification comme lue ; 404 si elle n'appartient pas à l'utilisateur. */
  @Post(':id/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  async markRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND })) id: string,
  ): Promise<void> {
    const repository = this.dataSource.getRepository(Notification);
    if (!(await repository.existsBy({ id, userId: user.id }))) {
      throw new NotFoundException('Notification introuvable');
    }
    await repository.update({ id, userId: user.id, readAt: IsNull() }, { readAt: new Date() });
  }
}
