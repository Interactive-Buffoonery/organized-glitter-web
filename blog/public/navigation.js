(function () {
  var script = document.currentScript;
  if (!script || !script.dataset.entry) return;
  var loading = false;
  var loaded = false;

  var login = document.querySelector('[data-load-login]');
  function loadNavigation(requested) {
    if (loading || loaded) return;
    if (!requested) {
      try {
        var session = JSON.parse(window.localStorage.getItem('pocketbase_auth') || 'null');
        if (!session?.token || !(session.record || session.model)?.id) return;
      } catch {
        return;
      }
    } else {
      login.disabled = true;
      login.textContent = 'Loading sign-in…';
    }
    loading = true;
    var styles = JSON.parse(script.dataset.styles || '[]').map(function (href) {
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      document.head.append(link);
      return link;
    });
    import(script.dataset.entry)
      .then(function () {
        if (login) login.hidden = true;
        loaded = true;
        loading = false;
      })
      .catch(function () {
        if (login) {
          login.disabled = false;
          login.textContent = 'Sign-in unavailable. Try again';
        }
        styles.forEach(function (link) {
          link.remove();
        });
        loading = false;
      });
  }

  if (login) {
    login.hidden = false;
    login.addEventListener('click', function () {
      loadNavigation(true);
    });
  }
  loadNavigation();
  window.addEventListener('storage', function (event) {
    if (event.key === 'pocketbase_auth' || event.key === null) loadNavigation();
  });
})();
