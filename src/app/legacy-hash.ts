// The previous site used a HashRouter (/#/blog/1). Turn such links into real paths before the
// router starts; /blog/1 is then redirected to the post's slug through its `legacyIds`.
if (location.hash.startsWith('#/')) {
  history.replaceState(null, '', location.hash.slice(1) || '/');
}
export {};
