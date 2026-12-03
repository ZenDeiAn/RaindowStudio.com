// Runs before first paint: apply the saved theme (or the system one) and the UI language,
// so there is no flash of the wrong colours. Kept external so the CSP needs no 'unsafe-inline'.
(function () {
  var d = document.documentElement;
  var mode = 'system';
  try { mode = localStorage.getItem('deian:theme') || 'system'; } catch (e) {}
  var m = location.search.match(/[?&]theme=(dark|light|system)\b/);
  if (m) mode = m[1];
  var dark = mode === 'dark' || (mode === 'system' && !(window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches));
  d.dataset.theme = dark ? 'dark' : 'light';
  d.dataset.themeMode = mode;

  var lang = null;
  var q = location.search.match(/[?&]lang=(ko|en|zh)\b/);
  if (q) lang = q[1];
  if (!lang) { try { lang = localStorage.getItem('deian:lang'); } catch (e) {} }
  if (!lang) {
    var list = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''];
    for (var i = 0; i < list.length && !lang; i++) {
      var l = String(list[i]).toLowerCase();
      if (l.indexOf('ko') === 0) lang = 'ko';
      else if (l.indexOf('zh') === 0) lang = 'zh';
      else if (l.indexOf('en') === 0) lang = 'en';
    }
  }
  if (lang !== 'ko' && lang !== 'en' && lang !== 'zh') lang = 'ko';
  d.lang = lang === 'zh' ? 'zh-CN' : lang;
  d.classList.add('js');
})();
