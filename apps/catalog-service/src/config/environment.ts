import { EXCHANGE } from '@collector/contracts';
import { BaseEnvironment, createEnvironmentValidator } from '@collector/nest-common';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, IsUrl, Max, Min } from 'class-validator';

/**
 * Chiffrement de la connexion à PostgreSQL, sur le modèle de `sslmode` de libpq :
 * - `disable` : en clair (docker compose en local) ;
 * - `require` : TLS sans vérification du certificat (POC sur RDS, rds.force_ssl) ;
 * - `verify-full` : TLS avec vérification du certificat par l'autorité de `DB_SSL_CA_FILE`
 *   (bundle RDS) ; c'est la cible du plan de remédiation.
 */
export const DB_SSL_MODES = ['disable', 'require', 'verify-full'] as const;
export type DbSslMode = (typeof DB_SSL_MODES)[number];

/** Variables d'environnement de catalog-service. */
export class EnvironmentVariables extends BaseEnvironment {
  override PORT: number = 3000;

  override API_PREFIX: string = 'api/catalog';

  /** Exchange RabbitMQ des événements métier (S2-04). */
  @IsString()
  @IsNotEmpty()
  RABBITMQ_EXCHANGE: string = EXCHANGE;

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
   * `run` : migrations appliquées au démarrage (local et POC à un réplica) ;
   * `skip` : migrations lancées à part, par exemple par un Job Helm avant le déploiement.
   */
  @IsIn(['run', 'skip'])
  DB_MIGRATIONS: 'run' | 'skip' = 'run';

  // --- Photos (S3, ADR-0005) ---

  @IsString()
  @IsNotEmpty()
  S3_BUCKET_PHOTOS: string = 'collector-photos';

  @IsString()
  @IsNotEmpty()
  S3_REGION: string = 'us-east-1';

  /** Point d'accès compatible S3 (RustFS en local). Absent sur AWS. */
  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true })
  S3_ENDPOINT?: string;

  /** Clés statiques pour le stockage local. Absentes sur EKS : droits du nœud (LabRole). */
  @IsOptional()
  @IsString()
  S3_ACCESS_KEY?: string;

  @IsOptional()
  @IsString()
  S3_SECRET_KEY?: string;

  /** Durée de validité d'une URL d'envoi (PUT), en secondes. */
  @Type(() => Number)
  @IsInt()
  @Min(30)
  @Max(3600)
  PHOTO_UPLOAD_URL_TTL_SECONDS: number = 300;

  /** Durée de validité d'une URL d'affichage (GET), en secondes. */
  @Type(() => Number)
  @IsInt()
  @Min(30)
  @Max(86400)
  PHOTO_DOWNLOAD_URL_TTL_SECONDS: number = 900;
}

export const validateEnvironment = createEnvironmentValidator(EnvironmentVariables);
