import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Body, Controller, Get, INestApplication, Post } from '@nestjs/common';
import { IsInt, Min } from 'class-validator';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApp } from './configure-app.js';

class QuantityDto {
  @IsInt()
  @Min(1)
  quantity!: number;
}

@Controller()
class RootController {
  @Get()
  root(): string {
    return 'métier';
  }

  @Post('quantities')
  create(@Body() dto: QuantityDto): QuantityDto {
    return dto;
  }
}

@Controller('health')
class HealthController {
  @Get()
  health(): string {
    return 'ok';
  }
}

describe('configureApp', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [RootController, HealthController],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app, { apiPrefix: 'api/test' });
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('sert les routes métier sous le préfixe', async () => {
    await request(app.getHttpServer()).get('/api/test').expect(200, 'métier');
    await request(app.getHttpServer()).get('/').expect(404);
  });

  it('sert les sondes hors préfixe', async () => {
    await request(app.getHttpServer()).get('/health').expect(200, 'ok');
  });

  it('pose les en-têtes de sécurité, y compris sur une erreur', async () => {
    for (const path of ['/api/test', '/inconnu']) {
      const response = await request(app.getHttpServer()).get(path);
      expect(response.headers).toMatchObject({
        'x-content-type-options': 'nosniff',
        'x-frame-options': 'DENY',
        'referrer-policy': 'no-referrer',
      });
      expect(response.headers).not.toHaveProperty('cache-control');
    }
  });

  it('interdit la mise en cache des réponses propres à un utilisateur', async () => {
    const response = await request(app.getHttpServer()).get('/api/test').set('Authorization', 'Bearer jeton');
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it("n'annonce pas le framework dans les en-têtes", async () => {
    const res = await request(app.getHttpServer()).get('/api/test');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('valide les corps de requête avec les DTO (400 avec la liste des erreurs)', async () => {
    const res = await request(app.getHttpServer()).post('/api/test/quantities').send({ quantity: 0 }).expect(400);
    expect(res.body.message).toEqual(['quantity must not be less than 1']);
  });

  it('refuse les champs non déclarés dans le DTO (pas d’affectation de masse)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/test/quantities')
      .send({ quantity: 2, admin: true })
      .expect(400);
    expect(res.body.message).toEqual(['property admin should not exist']);
  });

  it('accepte un corps valide', async () => {
    await request(app.getHttpServer()).post('/api/test/quantities').send({ quantity: 2 }).expect(201, { quantity: 2 });
  });
});
