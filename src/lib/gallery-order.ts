// Display order of gallery photos. Pure: shared by the Gallery page and the content plugin.
import type { Photo } from './types';

type Sortable = Pick<Photo, 'id' | 'takenAt' | 'source'>;

/** Newest first by takenAt (ties: source file name, descending) — same rule the media script uses. */
export function byDateDesc(a: Sortable, b: Sortable): number {
  return b.takenAt.localeCompare(a.takenAt) || b.source.localeCompare(a.source, undefined, { numeric: true });
}

/**
 * Effective display order.
 * - no `order` (or empty) → newest first by takenAt.
 * - with `order` → photos not listed in it first (newest first, so new uploads show up on top),
 *   then the listed ids in that order. Unknown / duplicate ids are skipped.
 * Returns a new array; the input is not modified.
 */
export function orderPhotos<T extends Sortable>(photos: readonly T[], order?: readonly string[] | null): T[] {
  if (!order || order.length === 0) return [...photos].sort(byDateDesc);
  const byId = new Map(photos.map((p) => [p.id, p]));
  const listed: T[] = [];
  const used = new Set<string>();
  for (const id of order) {
    const p = byId.get(id);
    if (!p || used.has(id)) continue;
    used.add(id);
    listed.push(p);
  }
  const rest = photos.filter((p) => !used.has(p.id)).sort(byDateDesc);
  return [...rest, ...listed];
}

/** True when a custom order is in effect (month headers only make sense for date order). */
export function hasCustomOrder(order?: readonly string[] | null): boolean {
  return !!order && order.length > 0;
}
