import type { AuthenticatedUser } from '@collector/nest-common';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In, type EntityManager } from 'typeorm';
import { Category } from '../categories/category.entity.js';
import { evaluateArticle } from '../control/control-rules.js';
import { ControlMetrics } from '../control/control-metrics.js';
import { articlePublieEvent, articleRefuseEvent, enqueueEvent } from '../outbox/outbox-events.js';
import { isPhotoKeyOwnedBy } from '../photos/photo-rules.js';
import { PhotoStorageService, type StoredPhoto } from '../photos/photo-storage.service.js';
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
  SellerArticleDetail,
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
    private readonly metrics: ControlMetrics,
  ) {}

  /**
   * Soumission d'un article par un vendeur (US-01 à US-03) : contrôle automatique, puis enregistrement
   * de l'article avec la décision et de l'événement à publier, dans une seule transaction.
   */
  async submit(seller: AuthenticatedUser, dto: CreateArticleDto): Promise<SubmitArticleResponse> {
    const photos = await this.readSubmittedPhotos(seller, dto);
    const result = await this.dataSource.transaction(async (manager) => {
      const shop = await this.shops.getOrCreateDefaultShop(manager, seller);
      const article = manager.create(Article, { shopId: shop.id, sellerId: seller.id, currency: 'EUR' });
      return this.applySubmission(manager, article, dto, photos);
    });
    await this.afterCommit(result, dto.photoKeys, []);
    return result;
  }

  /**
   * Nouvelle soumission d'un article refusé, corrigé par son vendeur (« correction et nouvelle soumission »
   * du cycle de vie, docs/backlog/user-stories.md, section 2). Le contrôle automatique est rejoué.
   * 404 si l'article n'est pas celui du vendeur ; 409 s'il n'est pas refusé.
   */
  async resubmit(seller: AuthenticatedUser, id: string, dto: CreateArticleDto): Promise<SubmitArticleResponse> {
    const photos = await this.readSubmittedPhotos(seller, dto);
    const result = await this.dataSource.transaction(async (manager) => {
      // Verrou de la ligne : deux corrections simultanées ne peuvent pas se croiser.
      const article = await manager.findOne(Article, {
        where: { id, sellerId: seller.id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!article) {
        throw new NotFoundException('Article introuvable');
      }
      if (article.status !== ArticleStatus.Refused) {
        throw new ConflictException('Seul un article refusé peut être corrigé et soumis de nouveau');
      }
      const previous = await manager.findBy(ArticlePhoto, { articleId: article.id });
      await manager.delete(ArticlePhoto, { articleId: article.id });
      const response = await this.applySubmission(manager, article, dto, photos);
      return { response, previousKeys: previous.map((photo) => photo.objectKey) };
    });
    const detached = result.previousKeys.filter((key) => !dto.photoKeys.includes(key));
    await this.afterCommit(result.response, dto.photoKeys, detached);
    return result.response;
  }

  /** Après validation de la transaction : étiquettes des photos dans S3 et métriques du contrôle. */
  private async afterCommit(result: SubmitArticleResponse, attached: string[], detached: string[]): Promise<void> {
    await this.storage.updateAttachment(attached, detached);
    this.metrics.record(result.status, result.reasons);
  }

  /** Détail d'un article pour son vendeur, tous statuts confondus (formulaire de correction). */
  async getForSeller(seller: AuthenticatedUser, id: string): Promise<SellerArticleDetail> {
    const article = await this.dataSource.getRepository(Article).findOne({
      where: { id, sellerId: seller.id },
      relations: { photos: true },
    });
    if (!article) {
      throw new NotFoundException('Article introuvable');
    }
    const photoKeys = [...(article.photos ?? [])].sort((a, b) => a.position - b.position).map((photo) => photo.objectKey);
    return {
      id: article.id,
      title: article.title,
      description: article.description,
      categoryId: article.categoryId,
      priceCents: article.priceCents,
      shippingCents: article.shippingCents,
      photoKeys,
      photoUrls: await Promise.all(photoKeys.map((key) => this.storage.createDownloadUrl(key))),
      status: article.status,
      reasons: article.reasons,
      updatedAt: article.updatedAt.toISOString(),
    };
  }

  /** Vérifie que les photos ont été délivrées au vendeur, puis les lit dans S3 (hors transaction). */
  private async readSubmittedPhotos(seller: AuthenticatedUser, dto: CreateArticleDto): Promise<(StoredPhoto | null)[]> {
    if (dto.photoKeys.some((key) => !isPhotoKeyOwnedBy(key, seller.id))) {
      throw new BadRequestException(['photoKeys : photo non délivrée à ce vendeur']);
    }
    // Pas d'appel réseau pendant que la transaction est ouverte.
    return Promise.all(dto.photoKeys.map((key) => this.storage.findPhoto(key)));
  }

  /**
   * Contrôle automatique et enregistrement d'une soumission, dans la transaction de l'appelant :
   * article avec sa décision, photos, historique de prix (si le prix change) et événement de l'outbox.
   */
  private async applySubmission(
    manager: EntityManager,
    article: Article,
    dto: CreateArticleDto,
    photos: (StoredPhoto | null)[],
  ): Promise<SubmitArticleResponse> {
    if (!(await manager.existsBy(Category, { id: dto.categoryId }))) {
      throw new BadRequestException(['categoryId : catégorie inconnue']);
    }
    if (dto.photoKeys.length > 0 && (await manager.existsBy(ArticlePhoto, { objectKey: In(dto.photoKeys) }))) {
      throw new BadRequestException(['photoKeys : photo déjà rattachée à un article']);
    }

    const decision = evaluateArticle({
      priceCents: dto.priceCents,
      description: dto.description,
      photos,
      category: await this.publishedStats(manager, dto.categoryId),
    });
    const now = new Date();
    const previousPriceCents = article.id ? article.priceCents : undefined;

    Object.assign(article, {
      categoryId: dto.categoryId,
      title: dto.title,
      description: dto.description,
      priceCents: dto.priceCents,
      shippingCents: dto.shippingCents,
      status: decision.status,
      reasons: decision.reasons,
      publishedAt: decision.status === ArticleStatus.Published ? now : null,
    });
    const saved = await manager.save(article);
    await manager.insert(
      ArticlePhoto,
      dto.photoKeys.map((objectKey, position) => ({ articleId: saved.id, objectKey, position })),
    );
    if (previousPriceCents !== saved.priceCents) {
      await manager.insert(PriceHistory, { articleId: saved.id, priceCents: saved.priceCents });
    }

    // Revue manuelle : aucun événement (règle du backlog).
    if (decision.status === ArticleStatus.Published) {
      await enqueueEvent(manager, articlePublieEvent(saved, now));
    } else if (decision.status === ArticleStatus.Refused) {
      await enqueueEvent(manager, articleRefuseEvent(saved, now));
    }
    return { id: saved.id, status: saved.status, reasons: saved.reasons };
  }

  /** Nombre et prix médian des articles publiés de la catégorie (règle de revue manuelle). */
  private async publishedStats(
    manager: EntityManager,
    categoryId: string,
  ): Promise<{ publishedCount: number; medianPriceCents: number | null }> {
    const [row] = await manager.query<{ count: number; median: number | null }[]>(
      `SELECT count(*)::int AS count,
              percentile_cont(0.5) WITHIN GROUP (ORDER BY price_cents) AS median
         FROM article
        WHERE category_id = $1 AND status = $2`,
      [categoryId, ArticleStatus.Published],
    );
    return { publishedCount: row?.count ?? 0, medianPriceCents: row?.median ?? null };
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
