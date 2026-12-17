import type { AuthenticatedUser } from '@collector/nest-common';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In } from 'typeorm';
import { Category } from '../categories/category.entity.js';
import { isPhotoKeyOwnedBy } from '../photos/photo-rules.js';
import { PhotoStorageService } from '../photos/photo-storage.service.js';
import { ShopsService } from '../shops/shops.service.js';
import { ArticlePhoto } from './article-photo.entity.js';
import { ArticleStatus } from './article-status.js';
import { Article } from './article.entity.js';
import type { CreateArticleDto } from './dto/create-article.dto.js';
import type {
  PublicArticleDetail,
  PublicArticlePage,
  PublicArticleSummary,
  SellerArticle,
  SubmitArticleResponse,
} from './dto/article.responses.js';
import type { ListArticlesQuery } from './dto/list-articles.query.js';
import { PriceHistory } from './price-history.entity.js';

@Injectable()
export class ArticlesService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly shops: ShopsService,
    private readonly storage: PhotoStorageService,
  ) {}

  /** Enregistre la soumission d'un vendeur (US-01, US-02). */
  async submit(seller: AuthenticatedUser, dto: CreateArticleDto): Promise<SubmitArticleResponse> {
    const foreignKeys = dto.photoKeys.filter((key) => !isPhotoKeyOwnedBy(key, seller.id));
    if (foreignKeys.length > 0) {
      throw new BadRequestException(['photoKeys : photo non délivrée à ce vendeur']);
    }

    return this.dataSource.transaction(async (manager) => {
      if (!(await manager.existsBy(Category, { id: dto.categoryId }))) {
        throw new BadRequestException(['categoryId : catégorie inconnue']);
      }
      if (dto.photoKeys.length > 0 && (await manager.existsBy(ArticlePhoto, { objectKey: In(dto.photoKeys) }))) {
        throw new BadRequestException(['photoKeys : photo déjà rattachée à un article']);
      }

      const shop = await this.shops.getOrCreateDefaultShop(manager, seller);
      const article = await manager.save(
        manager.create(Article, {
          shopId: shop.id,
          sellerId: seller.id,
          categoryId: dto.categoryId,
          title: dto.title,
          description: dto.description,
          priceCents: dto.priceCents,
          shippingCents: dto.shippingCents,
          currency: 'EUR',
          status: ArticleStatus.PendingReview,
          reasons: [],
          publishedAt: null,
          photos: dto.photoKeys.map((objectKey, position) => manager.create(ArticlePhoto, { objectKey, position })),
        }),
      );
      await manager.insert(PriceHistory, { articleId: article.id, priceCents: article.priceCents });

      return { id: article.id, status: article.status, reasons: article.reasons };
    });
  }

  /** Catalogue public : articles publiés uniquement, les plus récents d'abord (US-05). */
  async listPublished(query: ListArticlesQuery): Promise<PublicArticlePage> {
    const [articles, total] = await this.dataSource.getRepository(Article).findAndCount({
      where: { status: ArticleStatus.Published, ...(query.categoryId ? { categoryId: query.categoryId } : {}) },
      relations: { photos: true },
      // Pas de tri sur la relation photos ici : avec skip/take, TypeORM paginerait de travers.
      order: { publishedAt: 'DESC', id: 'ASC' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    });
    return { items: await Promise.all(articles.map((article) => this.toPublicSummary(article))), total };
  }

  /** Détail public ; 404 si l'article n'existe pas ou n'est pas publié. */
  async getPublished(id: string): Promise<PublicArticleDetail> {
    const article = await this.dataSource.getRepository(Article).findOne({
      where: { id, status: ArticleStatus.Published },
      relations: { photos: true },
    });
    if (!article) {
      throw new NotFoundException('Article introuvable');
    }
    return { ...(await this.toPublicSummary(article)), description: article.description };
  }

  /** Articles du vendeur connecté, tous statuts confondus. */
  async listForSeller(seller: AuthenticatedUser): Promise<SellerArticle[]> {
    const articles = await this.dataSource.getRepository(Article).find({
      where: { sellerId: seller.id },
      order: { updatedAt: 'DESC' },
    });
    return articles.map((article) => ({
      id: article.id,
      title: article.title,
      status: article.status,
      reasons: article.reasons,
      priceCents: article.priceCents,
      updatedAt: article.updatedAt.toISOString(),
    }));
  }

  private async toPublicSummary(article: Article): Promise<PublicArticleSummary> {
    const photos = [...(article.photos ?? [])].sort((a, b) => a.position - b.position);
    return {
      id: article.id,
      title: article.title,
      categoryId: article.categoryId,
      priceCents: article.priceCents,
      shippingCents: article.shippingCents,
      currency: article.currency,
      photoUrls: await Promise.all(photos.map((photo) => this.storage.createDownloadUrl(photo.objectKey))),
      publishedAt: (article.publishedAt ?? article.updatedAt).toISOString(),
    };
  }
}
