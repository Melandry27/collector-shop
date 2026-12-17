import { ApiProperty } from '@nestjs/swagger';

export class CategoryResponse {
  @ApiProperty({ example: 'cartes' })
  id!: string;

  @ApiProperty({ example: 'Cartes à collectionner' })
  name!: string;
}
