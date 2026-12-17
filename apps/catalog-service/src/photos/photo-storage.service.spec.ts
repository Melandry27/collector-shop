import { NotFound, S3Client, S3ServiceException } from '@aws-sdk/client-s3';
import type { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { validateEnvironment, type EnvironmentVariables } from '../config/environment.js';
import { buildPhotoKey, isAllowedContentType, isPhotoKeyOwnedBy } from './photo-rules.js';
import { PhotoStorageService } from './photo-storage.service.js';

const SELLER = '2b6f3a10-6a7e-4c55-9d43-0d1b8c6a2f11';

const createService = (env: Record<string, string> = {}) => {
  const values = validateEnvironment({
    S3_ACCESS_KEY: 'test',
    S3_SECRET_KEY: 'test-secret',
    ...env,
  });
  const config = {
    get: (key: keyof EnvironmentVariables) => values[key],
  } as unknown as ConfigService<EnvironmentVariables, true>;
  return new PhotoStorageService(config);
};

describe('règles des photos', () => {
  it('accepte JPEG, PNG et WebP uniquement', () => {
    expect(['image/jpeg', 'image/png', 'image/webp'].every(isAllowedContentType)).toBe(true);
    expect(isAllowedContentType('image/gif')).toBe(false);
    expect(isAllowedContentType('toString')).toBe(false);
  });

  it('range la photo sous le préfixe du vendeur', () => {
    const key = buildPhotoKey(SELLER, '0f3c5c1e-1111-4222-8333-444455556666', 'image/png');
    expect(key).toBe(`photos/${SELLER}/0f3c5c1e-1111-4222-8333-444455556666.png`);
    expect(isPhotoKeyOwnedBy(key, SELLER)).toBe(true);
    expect(isPhotoKeyOwnedBy(key, 'autre-vendeur')).toBe(false);
    expect(isPhotoKeyOwnedBy(`photos/${SELLER}/../x.png`, SELLER)).toBe(false);
  });
});

describe('PhotoStorageService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('signe le type et la taille dans l’URL d’envoi, sans somme de contrôle imposée', async () => {
    const upload = await createService({
      PHOTO_UPLOAD_URL_TTL_SECONDS: '120',
      S3_ENDPOINT: 'http://localhost:9000',
    }).createUploadUrl(SELLER, 'image/jpeg', 1234);
    const url = new URL(upload.uploadUrl);
    expect(upload.photoKey).toMatch(new RegExp(`^photos/${SELLER}/[0-9a-f-]{36}\\.jpg$`));
    expect(url.pathname).toBe(`/collector-photos/${upload.photoKey}`);
    expect(url.searchParams.get('X-Amz-SignedHeaders')).toBe('content-length;content-type;host');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('120');
    expect(url.searchParams.has('x-amz-checksum-crc32')).toBe(false);
    // Étiquette signée dans l'URL : le navigateur n'a aucun en-tête de plus à envoyer.
    expect(url.searchParams.get('x-amz-tagging')).toBe('status=pending');
    expect(Date.parse(upload.expiresAt) - Date.now()).toBeGreaterThan(110_000);
  });

  it('utilise le point d’accès AWS par défaut quand S3_ENDPOINT est absent', async () => {
    // Sans S3_ENDPOINT : URL virtuelle d'Amazon S3 dans la région configurée.
    const url = new URL(await createService().createDownloadUrl('photos/x/y.jpg'));
    expect(url.host).toBe('collector-photos.s3.us-east-1.amazonaws.com');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('900');
  });

  it('lit le type et la taille d’une photo envoyée', async () => {
    vi.spyOn(S3Client.prototype, 'send').mockResolvedValue({
      ContentType: 'image/png',
      ContentLength: 42,
    } as never);
    await expect(createService().findPhoto('photos/x/y.png')).resolves.toEqual({
      contentType: 'image/png',
      sizeBytes: 42,
    });
  });

  it('renvoie null pour une photo absente du bucket', async () => {
    vi.spyOn(S3Client.prototype, 'send').mockRejectedValue(new NotFound({ message: 'absent', $metadata: {} }) as never);
    await expect(createService().findPhoto('photos/x/y.png')).resolves.toBeNull();
  });

  it('remonte les autres erreurs du stockage (droits, réseau)', async () => {
    const denied = new S3ServiceException({
      name: 'AccessDenied',
      $fault: 'client',
      $metadata: {},
      message: 'refusé',
    });
    vi.spyOn(S3Client.prototype, 'send').mockRejectedValue(denied as never);
    await expect(createService().findPhoto('photos/x/y.png')).rejects.toBe(denied);
  });

  it('retire l’étiquette des photos rattachées et la remet sur les photos détachées', async () => {
    const send = vi.spyOn(S3Client.prototype, 'send').mockResolvedValue({} as never);
    await createService().updateAttachment(['photos/x/a.jpg'], ['photos/x/b.jpg']);
    const commands = send.mock.calls.map(([command]) => command as { constructor: { name: string }; input: unknown });
    expect(commands.map((command) => command.constructor.name)).toEqual([
      'DeleteObjectTaggingCommand',
      'PutObjectTaggingCommand',
    ]);
    expect(commands[1].input).toMatchObject({ Key: 'photos/x/b.jpg', Tagging: { TagSet: [{ Key: 'status', Value: 'pending' }] } });
  });

  it('n’échoue pas si S3 refuse la mise à jour des étiquettes (au mieux)', async () => {
    vi.spyOn(S3Client.prototype, 'send').mockRejectedValue(new Error('AccessDenied') as never);
    await expect(createService().updateAttachment(['photos/x/a.jpg'], [])).resolves.toBeUndefined();
  });
});
