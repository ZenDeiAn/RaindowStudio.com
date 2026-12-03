/// <reference types="vite/client" />

declare module 'virtual:posts' {
  const posts: import('./lib/types').PostMeta[];
  export default posts;
}

declare module 'virtual:search-docs' {
  const docs: import('./lib/types').SearchDoc[];
  export default docs;
}

declare module 'virtual:search-photos' {
  const docs: import('./lib/types').PhotoSearchDoc[];
  export default docs;
}

declare module 'virtual:gallery-latest' {
  const data: { photos: import('./lib/types').Photo[]; total: number; albums: string[] };
  export default data;
}

declare module '*.md' {
  const body: import('./lib/types').PostBody | null;
  export default body;
}

interface Window {
  goatcounter?: { count: (vars: { path?: string; title?: string; event?: boolean }) => void; no_onload?: boolean; allow_local?: boolean };
}
