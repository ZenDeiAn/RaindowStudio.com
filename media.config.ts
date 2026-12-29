// ─────────────────────────────────────────────────────────────
//  照片管线配置 —— `npm run photos` 读取这里
//  - 照片原图不进 git；生成的 WebP 写到 public/media/，清单写到 content/media/
//  - 同一张图重复运行不会重复添加（按内容哈希去重）
//  - 想从网站上移除某张照片：在清单 JSON 里给它加 "hidden": true，或者删掉那一项再运行一次
// ─────────────────────────────────────────────────────────────

export interface CollectionConfig {
  /** content/media/<name>.json + public/media/<name>/ */
  name: string;
  /** folder with the original images (absolute, or relative to the repo root) */
  source: string;
  include?: string[];
  exclude?: string[];
  /** sub-folders become albums (gallery only) */
  albums?: boolean;
  widths?: number[];
  /** also produce a 1200x630 JPEG for social previews */
  og?: boolean;
  /** pixel art: nearest-neighbour scaling + lossless WebP */
  pixelArt?: boolean;
}

export interface MediaConfig {
  widths: number[];
  quality: number;
  collections: CollectionConfig[];
}

/** 你的照片文件夹：新照片放进来，然后运行 `npm run photos` */
const PHOTO_DIR = 'C:/Users/DeiAnzen/Downloads/photo';

const config: MediaConfig = {
  widths: [480, 960, 1600],
  quality: 72,
  collections: [
    { name: 'avatar', source: 'media-src/avatar', widths: [256, 512, 1024], og: true },
    // Cafe* / Post* / Product* / SNS* are the CafeVersion job-portfolio pictures: they belong to the post, not the gallery
    { name: 'gallery', source: PHOTO_DIR, exclude: ['Cafe*', 'Post*', 'Product*', 'SNS*'], albums: true },
    { name: 'posts/cafeversion-product-shoot', source: 'media-src/posts/cafeversion-product-shoot', og: true },
    { name: 'posts/autorace-seedance-ad', source: 'media-src/posts/autorace-seedance-ad', og: true },
    { name: 'posts/trap-it', source: 'media-src/posts/trap-it', og: true, pixelArt: true },
    { name: 'posts/built-with-claude-code', source: 'media-src/posts/built-with-claude-code', og: true },
    { name: 'posts/trap-it-1-2-0-ai-revamp', source: 'media-src/posts/trap-it-1-2-0-ai-revamp', og: true },
    { name: 'posts/boxfolk-in-development', source: 'media-src/posts/boxfolk-in-development', og: true },
  ],
};

export default config;
