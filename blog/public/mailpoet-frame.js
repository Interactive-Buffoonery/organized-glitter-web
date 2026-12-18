(function () {
  var iframe = document.getElementById('mailpoet-subscribe');
  if (!iframe) return;

  var expectedOrigin = new URL(iframe.src).origin;
  function sendColors() {
    if (!iframe.contentWindow || iframe.contentDocument) return;
    var style = getComputedStyle(iframe);
    var colors = {
      card: style.getPropertyValue('--paper-bg').trim(),
      foreground: style.getPropertyValue('--paper-fg').trim(),
      primary: style.getPropertyValue('--primary').trim(),
      'primary-foreground': style.getPropertyValue('--primary-foreground').trim(),
    };
    iframe.contentWindow.postMessage({ glitterSignupColors: colors }, expectedOrigin);
  }

  new MutationObserver(sendColors).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class', 'data-theme', 'data-palette'],
  });
  iframe.addEventListener('load', function () {
    delete iframe.dataset.themed;
    sendColors();
  });
  sendColors();

  window.addEventListener('message', function (event) {
    if (event.origin !== expectedOrigin || event.source !== iframe.contentWindow) return;
    if (event.data?.glitterSignupReady) sendColors();
    if (event.data?.glitterSignupApplied) iframe.dataset.themed = 'true';
    var value = event.data && event.data.MailPoetIframeHeight;
    if (typeof value !== 'string' || !/^\d+(?:\.\d+)?px$/.test(value)) return;
    var height = Number.parseFloat(value);
    if (!Number.isFinite(height) || height < 120 || height > 1600) return;
    iframe.style.height = Math.ceil(height) + 16 + 'px';
  });
})();
