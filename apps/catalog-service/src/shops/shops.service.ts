import type { AuthenticatedUser } from '@collector/nest-common';
import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { Shop } from './shop.entity.js';

@Injectable()
export class ShopsService {
  /**
   * Boutique utilisée pour publier. Le POC ne gère pas encore plusieurs boutiques (écran hors périmètre) :
   * la plus ancienne boutique du vendeur est utilisée, et elle est créée à sa première publication.
   */
  async getOrCreateDefaultShop(manager: EntityManager, seller: AuthenticatedUser): Promise<Shop> {
    const existing = await manager.findOne(Shop, { where: { sellerId: seller.id }, order: { createdAt: 'ASC' } });
    if (existing) {
      return existing;
    }
    const name = `Boutique de ${seller.username || 'vendeur'}`.slice(0, 80);
    return manager.save(manager.create(Shop, { sellerId: seller.id, name }));
  }
}
