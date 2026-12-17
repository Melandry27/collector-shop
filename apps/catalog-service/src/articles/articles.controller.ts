import { AuthenticatedUser, CurrentUser, Public, Role, Roles } from '@collector/nest-common';
import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ArticlesService } from './articles.service.js';
import {
  PublicArticleDetail,
  PublicArticlePage,
  SellerArticle,
  SellerArticleDetail,
  SubmitArticleResponse,
} from './dto/article.responses.js';
import { CreateArticleDto } from './dto/create-article.dto.js';
import { ListArticlesQuery } from './dto/list-articles.query.js';

/** Identifiant d'article : un identifiant mal formé est traité comme un article introuvable (404). */
const ARTICLE_ID = new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND });

@ApiTags('Articles')
@Controller('articles')
export class ArticlesController {
  constructor(private readonly articles: ArticlesService) {}

  @Public()
  @Get()
  @ApiOkResponse({ type: PublicArticlePage })
  list(@Query() query: ListArticlesQuery): Promise<PublicArticlePage> {
    return this.articles.listPublished(query);
  }

  @Public()
  @Get(':id')
  @ApiOkResponse({ type: PublicArticleDetail })
  @ApiNotFoundResponse({ description: 'Article inexistant ou non publié' })
  get(@Param('id', ARTICLE_ID) id: string) {
    return this.articles.getPublished(id);
  }

  @Roles(Role.Seller)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiCreatedResponse({ type: SubmitArticleResponse, description: 'Article enregistré et contrôlé' })
  @ApiBadRequestResponse({ description: 'Requête mal formée, catégorie inconnue ou photo d’un autre vendeur' })
  submit(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateArticleDto): Promise<SubmitArticleResponse> {
    return this.articles.submit(user, dto);
  }
}

@ApiTags('Articles')
@ApiBearerAuth()
@Controller('me/articles')
export class MyArticlesController {
  constructor(private readonly articles: ArticlesService) {}

  @Roles(Role.Seller)
  @Get()
  @ApiOkResponse({ type: [SellerArticle] })
  list(@CurrentUser() user: AuthenticatedUser): Promise<SellerArticle[]> {
    return this.articles.listForSeller(user);
  }

  @Roles(Role.Seller)
  @Get(':id')
  @ApiOkResponse({ type: SellerArticleDetail })
  @ApiNotFoundResponse({ description: 'Article inexistant ou d’un autre vendeur' })
  get(@CurrentUser() user: AuthenticatedUser, @Param('id', ARTICLE_ID) id: string): Promise<SellerArticleDetail> {
    return this.articles.getForSeller(user, id);
  }

  /** Correction et nouvelle soumission d'un article refusé : le contrôle automatique est rejoué. */
  @Roles(Role.Seller)
  @Put(':id')
  @ApiOkResponse({ type: SubmitArticleResponse })
  @ApiBadRequestResponse({ description: 'Requête mal formée, catégorie inconnue ou photo d’un autre vendeur' })
  @ApiNotFoundResponse({ description: 'Article inexistant ou d’un autre vendeur' })
  @ApiConflictResponse({ description: 'L’article n’est pas refusé' })
  resubmit(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ARTICLE_ID) id: string,
    @Body() dto: CreateArticleDto,
  ): Promise<SubmitArticleResponse> {
    return this.articles.resubmit(user, id, dto);
  }
}
