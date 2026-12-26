import { useCallback, useEffect, useRef, useState } from 'react';
import { useApi } from '../api/api-context';
import { ApiError } from '../api/client';
import { MAX_PHOTOS, MAX_PHOTO_BYTES, PHOTO_TYPES, type PhotoType } from '../api/types';

export type PhotoItem = {
  id: string;
  name: string;
  /** Absent pour une photo déjà rattachée à l'article corrigé. */
  file?: File;
  previewUrl: string;
} & (
  | { status: 'uploading'; progress: number }
  | { status: 'done'; key: string }
  | { status: 'failed'; error: 'session' | 'forbidden' | 'rejected' | 'network' }
);

export type Rejection = { name: string; reason: 'type' | 'size' | 'count' };

function failureOf(error: unknown) {
  const status = error instanceof ApiError ? error.status : 0;
  if (status === 401) return 'session' as const;
  if (status === 403) return 'forbidden' as const;
  if (status === 400) return 'rejected' as const;
  return 'network' as const;
}

export interface ExistingPhoto {
  key: string;
  url: string;
  name: string;
}

/** Libère l'aperçu d'un fichier local ; sans effet sur l'URL d'une photo déjà en ligne. */
const releasePreview = (photo: PhotoItem) => {
  if (photo.file) URL.revokeObjectURL(photo.previewUrl);
};

/** Sélection, validation locale et envoi des photos d'un article, avec celles qu'il porte déjà. */
export function usePhotoUploads(existing: ExistingPhoto[] = []) {
  const api = useApi();
  const [photos, setPhotos] = useState<PhotoItem[]>(() =>
    existing.map(({ key, url, name }) => ({ id: key, name, previewUrl: url, status: 'done', key })),
  );
  const [rejections, setRejections] = useState<Rejection[]>([]);
  const nextId = useRef(0);
  const current = useRef(photos);

  useEffect(() => {
    current.current = photos;
  }, [photos]);
  useEffect(
    () => () => current.current.forEach(releasePreview),
    [],
  );

  const upload = useCallback(
    (id: string, file: File) => {
      const update = (change: (photo: PhotoItem) => PhotoItem) =>
        setPhotos((list) => list.map((photo) => (photo.id === id ? change(photo) : photo)));
      const base = ({ previewUrl }: PhotoItem) => ({ id, name: file.name, file, previewUrl });
      update((photo) => ({ ...base(photo), status: 'uploading', progress: 0 }));
      api
        .uploadPhoto(file, (progress) =>
          update((photo) => (photo.status === 'uploading' ? { ...photo, progress } : photo)),
        )
        .then(
          (key) => update((photo) => ({ ...base(photo), status: 'done', key })),
          (error: unknown) => update((photo) => ({ ...base(photo), status: 'failed', error: failureOf(error) })),
        );
    },
    [api],
  );

  const add = useCallback(
    (files: File[]) => {
      const rejected: Rejection[] = [];
      const accepted: (PhotoItem & { file: File })[] = [];
      for (const file of files) {
        if (!PHOTO_TYPES.includes(file.type as PhotoType)) rejected.push({ name: file.name, reason: 'type' });
        else if (file.size > MAX_PHOTO_BYTES) rejected.push({ name: file.name, reason: 'size' });
        else if (photos.length + accepted.length >= MAX_PHOTOS) rejected.push({ name: file.name, reason: 'count' });
        else
          accepted.push({
            id: `photo-${++nextId.current}`,
            name: file.name,
            file,
            previewUrl: URL.createObjectURL(file),
            status: 'uploading',
            progress: 0,
          });
      }
      setRejections(rejected);
      setPhotos((list) => [...list, ...accepted]);
      accepted.forEach((photo) => upload(photo.id, photo.file));
    },
    [photos.length, upload],
  );

  const remove = useCallback(
    (id: string) => {
      const photo = photos.find((item) => item.id === id);
      if (photo) releasePreview(photo);
      setPhotos((list) => list.filter((item) => item.id !== id));
    },
    [photos],
  );

  return { photos, rejections, add, remove, retry: upload };
}
