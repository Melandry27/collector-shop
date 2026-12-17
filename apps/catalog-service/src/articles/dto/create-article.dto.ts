import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PHOTO_KEY_PATTERN, PHOTO_RULES } from '../../photos/photo-rules.js';

const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);

/**
 * Soumission d'un article. La validation ne porte que sur la forme de la requête (400) :
 * les règles métier (prix anormal, coordonnées, photos absentes) relèvent du contrôle automatique,
 * qui refuse l'article avec des motifs au lieu de rejeter la requête.
 */
export class CreateArticleDto {
  @ApiProperty({ minLength: 3, maxLength: 120, example: 'Carte Pikachu Illustrator 1998' })
  @Transform(trim)
  @IsString()
  @Length(3, 120)
  title!: string;

  @ApiProperty({ minLength: 10, maxLength: 5000 })
  @Transform(trim)
  @IsString()
  @MinLength(10)
  @MaxLength(5000)
  description!: string;

  @ApiProperty({ example: 'cartes' })
  @IsString()
  @Length(1, 40)
  categoryId!: string;

  @ApiProperty({ description: 'Prix en centimes d’euro (contrôlé : 1 à 1 000 000)', example: 4500 })
  @IsInt()
  @Min(-100_000_000)
  @Max(100_000_000)
  priceCents!: number;

  @ApiProperty({ description: 'Frais de port en centimes d’euro', example: 600 })
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  shippingCents!: number;

  @ApiProperty({
    type: [String],
    maxItems: PHOTO_RULES.maxPhotosPerArticle,
    description: 'Références renvoyées par POST /photos/upload-urls, dans l’ordre d’affichage. Vide : refus MISSING_PHOTO',
  })
  @IsArray()
  @ArrayMaxSize(PHOTO_RULES.maxPhotosPerArticle)
  @ArrayUnique()
  @Matches(PHOTO_KEY_PATTERN, { each: true, message: 'photoKeys : référence de photo invalide' })
  photoKeys!: string[];
}
