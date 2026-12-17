import { DataSource } from 'typeorm';
import { validateEnvironment } from '../config/environment.js';
import { createDataSourceOptions } from './data-source-options.js';

/**
 * Source de données pour la CLI TypeORM (`npm run migration:*`), lue depuis les variables d'environnement.
 * L'application, elle, passe par DatabaseModule.
 */
export default new DataSource(createDataSourceOptions(validateEnvironment(process.env)));
