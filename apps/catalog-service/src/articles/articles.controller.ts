import { AuthenticatedUser, CurrentUser, Public, Role, Roles } from '@collector/nest-common';
import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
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
  SubmitArticleResponse,
} from './dto/article.responses.js';
import { CreateArticleDto } from './dto/create-article.dto.js';
import { ListArticlesQuery } from './dto/list-articles.query.js';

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
  get(@Param('id', new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND })) id: string) {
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
}
