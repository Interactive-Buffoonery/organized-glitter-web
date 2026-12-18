(function () {
  if (window.parent === window) return;
  const site = 'https://organizedglitter.app';
  const root = document.documentElement;
  const keys = ['card', 'foreground', 'primary', 'primary-foreground'];
  window.addEventListener('message', function (event) {
    if (event.origin !== site || event.source !== window.parent) return;
    const colors = event.data?.glitterSignupColors;
    if (
      !colors ||
      !keys.every(
        key =>
          typeof colors[key] === 'string' &&
          /^\d+(?:\.\d+)? \d+(?:\.\d+)?% \d+(?:\.\d+)?%$/.test(colors[key])
      )
    )
      return;
    for (const key of keys) root.style.setProperty('--og-' + key, 'hsl(' + colors[key] + ')');
    root.dataset.glitterSignup = 'true';
    window.parent.postMessage({ glitterSignupApplied: true }, site);
  });
  window.parent.postMessage({ glitterSignupReady: true }, site);
})();
