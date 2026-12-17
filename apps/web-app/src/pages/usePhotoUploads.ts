import { useCallback, useEffect, useRef, useState } from 'react';
import { useApi } from '../api/api-context';
import { ApiError } from '../api/client';
import { MAX_PHOTOS, MAX_PHOTO_BYTES, PHOTO_TYPES, type PhotoType } from '../api/types';

export type PhotoItem = {
  id: string;
  file: File;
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

/** Sélection, validation locale et envoi des photos d'un article. */
export function usePhotoUploads() {
  const api = useApi();
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [rejections, setRejections] = useState<Rejection[]>([]);
  const nextId = useRef(0);
  const current = useRef(photos);

  useEffect(() => {
    current.current = photos;
  }, [photos]);
  useEffect(
    () => () => current.current.forEach((photo) => URL.revokeObjectURL(photo.previewUrl)),
    [],
  );

  const upload = useCallback(
    (id: string, file: File) => {
      const update = (change: (photo: PhotoItem) => PhotoItem) =>
        setPhotos((list) => list.map((photo) => (photo.id === id ? change(photo) : photo)));
      const base = ({ previewUrl }: PhotoItem) => ({ id, file, previewUrl });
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
      const accepted: PhotoItem[] = [];
      for (const file of files) {
        if (!PHOTO_TYPES.includes(file.type as PhotoType)) rejected.push({ name: file.name, reason: 'type' });
        else if (file.size > MAX_PHOTO_BYTES) rejected.push({ name: file.name, reason: 'size' });
        else if (photos.length + accepted.length >= MAX_PHOTOS) rejected.push({ name: file.name, reason: 'count' });
        else
          accepted.push({
            id: `photo-${++nextId.current}`,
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
      if (photo) URL.revokeObjectURL(photo.previewUrl);
      setPhotos((list) => list.filter((item) => item.id !== id));
    },
    [photos],
  );

  return { photos, rejections, add, remove, retry: upload };
}
