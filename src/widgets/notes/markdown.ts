// Markdown → sanitized HTML. `marked` and `dompurify` are loaded on demand (only when a preview is opened).

export type RenderMarkdown = (md: string) => string;

let loading: Promise<RenderMarkdown> | null = null;

export function loadMarkdown(): Promise<RenderMarkdown> {
  loading ??= Promise.all([import('marked'), import('dompurify')])
    .then(([{ marked }, purifyMod]) => {
      // a private DOMPurify instance, so our link hook doesn't affect other code on the site
      const purify = purifyMod.default(window);
      purify.addHook('afterSanitizeAttributes', (node) => {
        if (node.tagName === 'A' && node.getAttribute('href')) {
          node.setAttribute('target', '_blank');
          node.setAttribute('rel', 'noopener noreferrer');
        }
      });
      return (md: string) => purify.sanitize(marked.parse(md, { async: false, gfm: true, breaks: true }));
    })
    .catch((e: unknown) => {
      loading = null; // allow a retry (e.g. chunk failed to load while offline)
      throw e;
    });
  return loading;
}
