// Applies a stored light/dark choice before first paint (classic script, loaded synchronously in <head>
// before the stylesheets). Without a stored choice nothing is set and tokens.css follows the system.
// Key and colours mirror lib/theme.js (THEME_KEY, THEME_COLORS).
(function () {
  var theme = null;
  try {
    theme = localStorage.getItem('swapit-theme');
  } catch (e) { /* storage blocked – follow the system */ }
  if (theme !== 'light' && theme !== 'dark') return;
  document.documentElement.setAttribute('data-theme', theme);
  var color = theme === 'dark' ? '#121815' : '#1f5c43';
  var metas = document.querySelectorAll('meta[name="theme-color"]');
  for (var i = 0; i < metas.length; i++) metas[i].setAttribute('content', color);
})();
