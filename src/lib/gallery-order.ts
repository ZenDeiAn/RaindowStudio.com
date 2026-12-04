// Display order of gallery photos: always newest first. Pure: shared by the Gallery page and the content plugin.
import { photoDay, photoSortDay } from './gallery-meta';
import type { Photo } from './types';

type Sortable = Pick<Photo, 'takenAt' | 'takenTo' | 'source'>;

/** Newest first by the photo's (last) day, then its first day, then source file name (descending). */
export function byDateDesc(a: Sortable, b: Sortable): number {
  return (
    photoSortDay(b).localeCompare(photoSortDay(a)) ||
    photoDay(b.takenAt).localeCompare(photoDay(a.takenAt)) ||
    b.takenAt.localeCompare(a.takenAt) ||
    b.source.localeCompare(a.source, undefined, { numeric: true })
  );
}

/** A sorted copy, newest first. */
export function sortPhotos<T extends Sortable>(photos: readonly T[]): T[] {
  return [...photos].sort(byDateDesc);
}
