/* Kashif site — theme + language memory. No trackers, no cookies. */
(function () {
  var root = document.documentElement;
  var KEY = 'kashif-site-theme';
  var LANG = 'kashif-site-lang';

  try {
    var saved = localStorage.getItem(KEY);
    if (saved === 'light' || saved === 'dark') {
      root.setAttribute('data-theme', saved);
    } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
      root.setAttribute('data-theme', 'light');
    }
  } catch (e) {}

  function paint() {
    var isLight = root.getAttribute('data-theme') === 'light';
    document.querySelectorAll('[data-theme-toggle]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', isLight ? 'true' : 'false');
      var label = btn.getAttribute(isLight ? 'data-label-dark' : 'data-label-light');
      if (label) btn.setAttribute('aria-label', label);
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    paint();

    document.querySelectorAll('[data-theme-toggle]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
        root.setAttribute('data-theme', next);
        try { localStorage.setItem(KEY, next); } catch (e) {}
        paint();
      });
    });

    // Remember the chosen language so a later visit to the site root can land there.
    document.querySelectorAll('a[hreflang]').forEach(function (a) {
      a.addEventListener('click', function () {
        try { localStorage.setItem(LANG, a.getAttribute('hreflang')); } catch (e) {}
      });
    });

    var back = document.querySelector('[data-lang-back]');
    if (back) {
      back.addEventListener('click', function () {
        try { localStorage.setItem(LANG, back.getAttribute('hreflang')); } catch (e) {}
      });
    }
  });
})();
