import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt, Max, Min } from 'class-validator';
import { PHOTO_CONTENT_TYPES, PHOTO_RULES, type PhotoContentType } from '../photo-rules.js';

export class CreateUploadUrlDto {
  @ApiProperty({ enum: PHOTO_CONTENT_TYPES, example: 'image/jpeg' })
  @IsIn(PHOTO_CONTENT_TYPES, { message: 'contentType doit être image/jpeg, image/png ou image/webp' })
  contentType!: PhotoContentType;

  @ApiProperty({ minimum: 1, maximum: PHOTO_RULES.maxSizeBytes, example: 845_000 })
  @IsInt()
  @Min(1)
  @Max(PHOTO_RULES.maxSizeBytes, { message: 'sizeBytes ne doit pas dépasser 5 Mo (5242880 octets)' })
  sizeBytes!: number;
}

export class UploadUrlResponse {
  @ApiProperty({ example: 'photos/2b6f…/0f3c5c1e-…-.jpg', description: 'Référence à renvoyer dans photoKeys' })
  photoKey!: string;

  @ApiProperty({ description: 'URL pré-signée, valable quelques minutes' })
  uploadUrl!: string;

  @ApiProperty({ enum: ['PUT'] })
  method!: 'PUT';

  @ApiProperty({
    description: 'En-têtes à envoyer tels quels avec le PUT (ils font partie de la signature)',
    example: { 'Content-Type': 'image/jpeg' },
  })
  headers!: Record<string, string>;

  @ApiProperty({ format: 'date-time' })
  expiresAt!: string;
}
