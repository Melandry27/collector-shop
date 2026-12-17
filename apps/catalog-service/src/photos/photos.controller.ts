import { AuthenticatedUser, CurrentUser, Role, Roles } from '@collector/nest-common';
import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBadRequestResponse, ApiBearerAuth, ApiCreatedResponse, ApiTags } from '@nestjs/swagger';
import { CreateUploadUrlDto, UploadUrlResponse } from './dto/upload-url.dto.js';
import { PhotoStorageService } from './photo-storage.service.js';

@ApiTags('Photos')
@ApiBearerAuth()
@Controller('photos')
export class PhotosController {
  constructor(private readonly storage: PhotoStorageService) {}

  /** Délivre une URL pré-signée pour envoyer une photo (une URL par photo). */
  @Roles(Role.Seller)
  @Post('upload-urls')
  @HttpCode(HttpStatus.CREATED)
  @ApiCreatedResponse({ type: UploadUrlResponse })
  @ApiBadRequestResponse({ description: 'Type ou taille hors règles : aucune URL délivrée' })
  createUploadUrl(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateUploadUrlDto): Promise<UploadUrlResponse> {
    return this.storage.createUploadUrl(user.id, dto.contentType, dto.sizeBytes);
  }
}
