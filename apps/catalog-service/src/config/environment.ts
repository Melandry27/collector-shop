import { BaseEnvironment, createEnvironmentValidator } from '@collector/nest-common';
import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, IsUrl, Max, Min } from 'class-validator';

/** Variables d'environnement de catalog-service. */
export class EnvironmentVariables extends BaseEnvironment {
  override PORT: number = 3000;

  override API_PREFIX: string = 'api/catalog';

  override DB_NAME: string = 'catalog';

  /** Intervalle de relève de l'outbox par le relais vers RabbitMQ, en millisecondes. */
  @Type(() => Number)
  @IsInt()
  @Min(100)
  @Max(60_000)
  OUTBOX_POLL_INTERVAL_MS: number = 1000;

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
