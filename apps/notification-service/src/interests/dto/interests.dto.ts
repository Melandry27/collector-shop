import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayUnique, IsArray, Matches } from 'class-validator';

export class InterestsDto {
  @ApiProperty({ type: [String], maxItems: 20, example: ['cartes', 'vinyles'] })
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @Matches(/^[a-z0-9-]{1,40}$/, { each: true, message: 'categoryIds : identifiant de catégorie invalide' })
  categoryIds!: string[];
}
