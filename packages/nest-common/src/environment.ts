import 'reflect-metadata';
import { ClassConstructor, plainToInstance, Type } from 'class-transformer';
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, IsUrl, Matches, Max, Min, validateSync } from 'class-validator';

/**
 * Chiffrement de la connexion à PostgreSQL, sur le modèle de `sslmode` de libpq :
 * - `disable` : en clair (docker compose en local) ;
 * - `require` : TLS sans vérification du certificat (POC sur RDS, rds.force_ssl) ;
 * - `verify-full` : TLS avec vérification du certificat par l'autorité de `DB_SSL_CA_FILE`
 *   (bundle RDS) ; c'est la cible du plan de remédiation.
 */
export const DB_SSL_MODES = ['disable', 'require', 'verify-full'] as const;
export type DbSslMode = (typeof DB_SSL_MODES)[number];

/**
 * Variables d'environnement communes aux services. Chaque service étend cette classe
 * avec ses propres variables et ses valeurs par défaut.
 */
export class BaseEnvironment {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 3000;

  /** Préfixe des routes métier, aligné sur le chemin routé par l'ALB. */
  @IsString()
  @IsNotEmpty()
  API_PREFIX: string = 'api';

  /** Version déployée (SHA du commit de main, injecté au build de l'image). */
  @IsString()
  @IsNotEmpty()
  APP_VERSION: string = 'dev';

  /**
   * Émetteur des jetons (URL publique du realm Keycloak). En local :
   * http://localhost:8080/realms/collector ; sur EKS : https://<ALB>/auth/realms/collector.
   */
  @IsUrl({ require_tld: false, require_protocol: true })
  OIDC_ISSUER: string = 'http://localhost:8080/realms/collector';

  /** JWKS du realm, par l'adresse interne de Keycloak sur EKS (sinon déduite de OIDC_ISSUER). */
  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true })
  OIDC_JWKS_URI?: string;

  // --- PostgreSQL (RDS sur EKS : identifiants issus de Secrets Manager) ---

  @IsString()
  @IsNotEmpty()
  DB_HOST: string = 'localhost';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  DB_PORT: number = 5432;

  @IsString()
  @IsNotEmpty()
  DB_USER: string = 'collector';

  @IsString()
  DB_PASSWORD: string = '';

  /** Une base par service sur la même instance RDS : chaque service est seul maître de son schéma. */
  @IsString()
  @IsNotEmpty()
  DB_NAME: string = 'collector';

  @IsIn(DB_SSL_MODES)
  DB_SSL_MODE: DbSslMode = 'disable';

  /** Chemin du certificat de l'autorité (bundle RDS), exigé en `verify-full`. */
  @IsOptional()
  @IsString()
  DB_SSL_CA_FILE?: string;

  /**
   * Connexions PostgreSQL au plus par pod. À régler avec le nombre maximal de pods :
   * RDS db.t3.micro accepte environ 80 connexions, tous services confondus.
   */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  DB_POOL_MAX: number = 10;

  /**
   * `run` : migrations appliquées au démarrage (local et POC) ;
   * `skip` : migrations lancées à part, par exemple par un Job Helm avant le déploiement.
   */
  @IsIn(['run', 'skip'])
  DB_MIGRATIONS: 'run' | 'skip' = 'run';

  // --- RabbitMQ (S2-04) ---

  /** URL AMQP, identifiants compris (sur EKS : secret créé par le RabbitMQ Cluster Operator). */
  @Matches(/^amqps?:\/\/\S+$/, { message: 'RABBITMQ_URL doit commencer par amqp:// ou amqps://' })
  RABBITMQ_URL: string = 'amqp://localhost:5672';

  /** Exchange topic des événements métier. */
  @IsString()
  @IsNotEmpty()
  RABBITMQ_EXCHANGE: string = 'collector.events';
}

/**
 * Crée la fonction de validation passée à `ConfigModule.forRoot({ validate })`.
 * Une configuration invalide arrête le service au démarrage au lieu de le faire échouer plus tard.
 */
export function createEnvironmentValidator<T extends object>(
  environmentClass: ClassConstructor<T>,
): (config: Record<string, unknown>) => T {
  return (config) => {
    const environment = plainToInstance(environmentClass, config, {
      enableImplicitConversion: true,
    });
    const errors = validateSync(environment, { skipMissingProperties: false });
    if (errors.length > 0) {
      const details = errors.map((error) => Object.values(error.constraints ?? {}).join(', '));
      throw new Error(`Configuration invalide : ${details.join(' ; ')}`);
    }
    return environment;
  };
}
