import { randomUUID } from 'node:crypto';
import { GetObjectCommand, HeadObjectCommand, NotFound, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../config/environment.js';
import { buildPhotoKey, type PhotoContentType } from './photo-rules.js';

export interface UploadUrl {
  photoKey: string;
  uploadUrl: string;
  method: 'PUT';
  headers: Record<string, string>;
  expiresAt: string;
}

export interface StoredPhoto {
  contentType: string | undefined;
  sizeBytes: number | undefined;
}

/**
 * Accès au bucket privé des photos (ADR-0005). Les fichiers ne transitent pas par le service :
 * le navigateur les envoie directement à S3 avec une URL pré-signée.
 *
 * Identifiants : sur EKS, chaîne par défaut du SDK, donc le profil d'instance du nœud (LabRole) ;
 * en local, clés statiques de RustFS. Cible : un rôle IAM dédié au service (IRSA ou Pod Identity).
 */
@Injectable()
export class PhotoStorageService implements OnModuleDestroy {
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly uploadTtlSeconds: number;
  private readonly downloadTtlSeconds: number;

  constructor(config: ConfigService<EnvironmentVariables, true>) {
    const endpoint = config.get('S3_ENDPOINT', { infer: true });
    const accessKeyId = config.get('S3_ACCESS_KEY', { infer: true });
    const secretAccessKey = config.get('S3_SECRET_KEY', { infer: true });

    this.client = new S3Client({
      region: config.get('S3_REGION', { infer: true }),
      // Sans cela, le SDK signe la somme de contrôle d'un corps vide et S3 rejette l'envoi du navigateur.
      requestChecksumCalculation: 'WHEN_REQUIRED',
      ...(endpoint ? { endpoint, forcePathStyle: true } : {}),
      ...(accessKeyId && secretAccessKey ? { credentials: { accessKeyId, secretAccessKey } } : {}),
    });
    this.bucket = config.get('S3_BUCKET_PHOTOS', { infer: true });
    this.uploadTtlSeconds = config.get('PHOTO_UPLOAD_URL_TTL_SECONDS', { infer: true });
    this.downloadTtlSeconds = config.get('PHOTO_DOWNLOAD_URL_TTL_SECONDS', { infer: true });
  }

  /**
   * URL d'envoi d'une photo. Le type et la taille déclarés sont signés : S3 refuse (403)
   * un envoi dont le Content-Type ou le Content-Length diffère.
   */
  async createUploadUrl(sellerId: string, contentType: PhotoContentType, sizeBytes: number): Promise<UploadUrl> {
    const photoKey = buildPhotoKey(sellerId, randomUUID(), contentType);
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: photoKey,
      ContentType: contentType,
      ContentLength: sizeBytes,
    });
    const uploadUrl = await getSignedUrl(this.client, command, {
      expiresIn: this.uploadTtlSeconds,
      signableHeaders: new Set(['content-type', 'content-length']),
    });
    return {
      photoKey,
      uploadUrl,
      method: 'PUT',
      // Content-Length est posé par le navigateur à partir du fichier ; il doit valoir sizeBytes.
      headers: { 'Content-Type': contentType },
      expiresAt: new Date(Date.now() + this.uploadTtlSeconds * 1000).toISOString(),
    };
  }

  /** Métadonnées d'une photo envoyée, ou `null` si l'objet n'existe pas. */
  async findPhoto(photoKey: string): Promise<StoredPhoto | null> {
    try {
      const head = await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: photoKey }));
      return { contentType: head.ContentType, sizeBytes: head.ContentLength };
    } catch (error) {
      if (error instanceof NotFound || (error as { name?: string }).name === 'NotFound') {
        return null;
      }
      throw error;
    }
  }

  /** URL de lecture temporaire : le bucket reste privé, aucun objet n'est public. */
  createDownloadUrl(photoKey: string): Promise<string> {
    return getSignedUrl(this.client, new GetObjectCommand({ Bucket: this.bucket, Key: photoKey }), {
      expiresIn: this.downloadTtlSeconds,
    });
  }

  onModuleDestroy(): void {
    this.client.destroy();
  }
}
