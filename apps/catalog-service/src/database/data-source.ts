import { createPostgresOptions } from '@collector/nest-common';
import { DataSource } from 'typeorm';
import { validateEnvironment } from '../config/environment.js';
import { CATALOG_SCHEMA } from './schema.js';

/**
 * Source de données pour la CLI TypeORM (`npm run migration:*`), lue depuis les variables d'environnement.
 * L'application, elle, passe par DatabaseModule.
 */
export default new DataSource(createPostgresOptions(validateEnvironment(process.env), CATALOG_SCHEMA));
