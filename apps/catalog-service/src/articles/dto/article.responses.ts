import { ApiProperty } from '@nestjs/swagger';
import { ArticleStatus, ControlReason } from '../article-status.js';

const STATUSES = Object.values(ArticleStatus);
const REASONS = Object.values(ControlReason);

/** Résultat de la soumission : statut issu du contrôle automatique. */
export class SubmitArticleResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: STATUSES })
  status!: ArticleStatus;

  @ApiProperty({ enum: REASONS, isArray: true })
  reasons!: ControlReason[];
}

/** Article du catalogue public : aucune donnée personnelle du vendeur (US-05). */
export class PublicArticleSummary {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  categoryId!: string;

  @ApiProperty()
  priceCents!: number;

  @ApiProperty()
  shippingCents!: number;

  @ApiProperty({ enum: ['EUR'] })
  currency!: 'EUR';

  @ApiProperty({ type: [String], description: 'URL de lecture temporaires (bucket privé)' })
  photoUrls!: string[];

  @ApiProperty({ format: 'date-time' })
  publishedAt!: string;
}

export class PublicArticleDetail extends PublicArticleSummary {
  @ApiProperty()
  description!: string;
}

export class PublicArticlePage {
  @ApiProperty({ type: [PublicArticleSummary] })
  items!: PublicArticleSummary[];

  @ApiProperty()
  total!: number;
}

/** Article vu par son vendeur, avec le statut et les motifs du contrôle. */
export class SellerArticle {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ enum: STATUSES })
  status!: ArticleStatus;

  @ApiProperty({ enum: REASONS, isArray: true })
  reasons!: ControlReason[];

  @ApiProperty()
  priceCents!: number;

  @ApiProperty({ format: 'date-time' })
  updatedAt!: string;
}

/** Article complet pour son vendeur : de quoi préremplir le formulaire de correction. */
export class SellerArticleDetail extends SellerArticle {
  @ApiProperty()
  description!: string;

  @ApiProperty()
  categoryId!: string;

  @ApiProperty()
  shippingCents!: number;

  @ApiProperty({ type: [String], description: 'Références des photos, dans l’ordre d’affichage' })
  photoKeys!: string[];

  @ApiProperty({ type: [String], description: 'URL de lecture temporaires, dans le même ordre que photoKeys' })
  photoUrls!: string[];
}
