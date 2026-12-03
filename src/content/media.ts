import type { ImgHTMLAttributes } from 'react';
import avatarManifest from '../../content/media/avatar.json';
import trapItManifest from '../../content/media/posts/trap-it.json';
import type { MediaManifest, Photo } from '@/lib/types';

export const avatars: Photo[] = (avatarManifest as MediaManifest).photos.filter((p) => !p.hidden).sort((a, b) => a.source.localeCompare(b.source));

const small: Record<string, MediaManifest> = {
  avatar: avatarManifest as MediaManifest,
  'posts/trap-it': trapItManifest as MediaManifest,
};

export function findPhotoIn(collection: string, key: string): Photo | undefined {
  return small[collection]?.photos.find((p) => p.key === key);
}

export function pickSrc(p: Photo, target: number): string {
  const sorted = [...p.srcset].sort((a, b) => a.w - b.w);
  return (sorted.find((s) => s.w >= target) ?? sorted[sorted.length - 1]).src;
}

/** <img> props with srcset, intrinsic size (no layout shift), LQIP blur and dominant colour. */
export function imgProps(p: Photo, sizes: string, opts: { eager?: boolean; target?: number } = {}): ImgHTMLAttributes<HTMLImageElement> {
  return {
    src: pickSrc(p, opts.target ?? 960),
    srcSet: p.srcset.map((s) => `${s.src} ${s.w}w`).join(', '),
    sizes,
    width: p.width,
    height: p.height,
    loading: opts.eager ? 'eager' : 'lazy',
    decoding: 'async',
    // fetchPriority is a valid React 19 prop
    ...(opts.eager ? { fetchPriority: 'high' as const } : {}),
    style: { backgroundColor: p.color, backgroundImage: `url(${p.lqip})`, backgroundSize: 'cover' },
  };
}

export function largest(p: Photo): string {
  return p.srcset[p.srcset.length - 1].src;
}
