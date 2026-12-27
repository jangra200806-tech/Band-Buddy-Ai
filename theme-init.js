/* Apply the saved theme before CSS paints, avoiding a light/dark flash.
 * Kept as an external same-origin script so the page can use a strict CSP
 * without allowing inline scripts. */
(function () {
  'use strict';
  try {
    var t = localStorage.getItem('bandbuddy_theme_v1');
    if (t !== 'dark' && t !== 'light') {
      t = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    document.documentElement.setAttribute('data-theme', t);
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'light');
  }
})();
