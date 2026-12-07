// Shared types: used by the browser app, the Vite content plugin and the Node scripts.
// Keep this file free of runtime imports.

export const LANGS = ['ko', 'en', 'zh'] as const;
export type Lang = (typeof LANGS)[number];
export type Localized<T = string> = Record<Lang, T>;
export type PartialLocalized<T = string> = Partial<Record<Lang, T>>;

// ---------- media ----------
export interface PhotoSource {
  w: number;
  src: string; // absolute URL path, e.g. /media/gallery/20261203-a1b2c3-960.webp
}

export interface PhotoExif {
  camera?: string;
  lens?: string;
  f?: number;
  shutter?: string;
  iso?: number;
  focal?: number;
}

export interface Photo {
  id: string;
  hash: string; // content hash of the original file (dedupe)
  key: string; // slug of the original file name (used to reference images from Markdown)
  source: string; // original file name
  album: string;
  width: number;
  height: number;
  takenAt: string; // ISO date-time from EXIF / the file, or a hand-set day "YYYY-MM-DD" (kept by the media script)
  takenTo?: string; // last day "YYYY-MM-DD" for photos from a trip (shown as a date range)
  addedAt: string; // ISO date-time when first ingested
  srcset: PhotoSource[];
  lqip: string; // data URI
  color: string; // #rrggbb
  og?: string; // 1200x630 JPEG for social previews
  exif?: PhotoExif;
  // hand-editable fields (the media script never overwrites them)
  caption?: PartialLocalized;
  alt?: PartialLocalized;
  featured?: boolean;
  hidden?: boolean;
  place?: string; // free text, e.g. "Sangūbashi Station, Tokyo"
  tags?: string[]; // free text, without '#'; shown as filter chips on the Gallery page
}

/** Search entry for a gallery photo that has a place, tags or a caption (virtual:search-photos). */
export interface PhotoSearchDoc {
  id: string;
  takenAt: string;
  takenTo?: string;
  place?: string;
  tags?: string[];
  caption?: PartialLocalized;
}

export interface MediaManifest {
  collection: string;
  updatedAt: string;
  photos: Photo[];
}

// ---------- posts ----------
export const POST_CATEGORIES = ['dev', 'photo', 'story', 'ai', 'life'] as const;
export type PostCategory = (typeof POST_CATEGORIES)[number];

export const GEAR_ICONS = ['camera', 'lens', 'reflector', 'light', 'ai', 'edit'] as const;
export type GearIcon = (typeof GEAR_ICONS)[number];
/** "case" = portfolio case study: wide hero with facts + gear, full-width body, no table of contents */
export type PostLayout = 'case';

export interface PostVersion {
  lang: Lang;
  title: string;
  summary: string;
  readingMinutes: number;
  /** case layout: small label/value table under the title */
  facts?: { label: string; value: string }[];
  /** case layout: equipment shown as icons joined by "+" */
  gear?: { icon: GearIcon; name: string; note?: string }[];
  /** heading of the gear strip when it is not camera equipment (default: "Shot with") */
  gearLabel?: string;
  /** case layout: small outbound buttons under the lead (store pages, live site …) */
  links?: { label: string; href: string }[];
}

export interface PostMeta {
  slug: string;
  date: string; // YYYY-MM-DD
  updated?: string;
  category: PostCategory;
  tags: string[];
  cover?: Photo;
  coverPixelated?: boolean;
  draft: boolean;
  layout?: PostLayout;
  legacyIds: string[];
  baseLang: Lang;
  langs: Lang[];
  versions: PartialLocalized<PostVersion>;
}

export interface TocItem {
  id: string;
  text: string;
  depth: 2 | 3;
}

export interface PostBody {
  html: string;
  toc: TocItem[];
  images: Photo[]; // images in the order they appear (for the lightbox)
}

export interface SearchDoc {
  id: string;
  type: 'post';
  slug: string;
  lang: Lang;
  title: string;
  summary: string;
  tags: string;
  text: string;
  date: string;
}

export interface YoutubeVideo {
  id: string;
  title: string;
  published: string;
  thumbnail: string;
}

export interface YoutubeFeed {
  fetchedAt: string | null;
  videos: YoutubeVideo[];
}
