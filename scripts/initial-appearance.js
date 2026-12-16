// Session contract: src/lib/pocketbase.ts uses the PocketBase SDK's default
// LocalAuthStore (pocketbase_auth, token, record with legacy model fallback).
// BaseAuthStore.isValid reads the JWT exp claim in seconds. Keep this adapter
// aligned when upgrading the SDK or configuring a custom auth store.
// This only sets navigation and appearance; it must never authorize access.
(function () {
  function currentAccount() {
    try {
      var session = JSON.parse(window.localStorage.getItem('pocketbase_auth') || 'null');
      var record = session && (session.record || session.model);
      if (!session || !session.token || !record || !record.id) return null;

      var parts = session.token.split('.');
      if (parts.length !== 3) return null;
      var encoded = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      var padding = encoded.length % 4;
      if (padding) encoded += '='.repeat(4 - padding);
      var payload = JSON.parse(window.atob(encoded));
      return typeof payload.exp === 'number' && payload.exp * 1000 > Date.now() ? record : null;
    } catch {
      return null;
    }
  }

  var systemDark = window.matchMedia('(prefers-color-scheme: dark)');

  function updateMode() {
    var preference;
    try {
      preference = window.localStorage.getItem('theme');
    } catch {
      // Follow the system when storage is unavailable.
    }
    var dark = preference === 'dark' || (preference !== 'light' && systemDark.matches);
    var root = document.documentElement;
    root.classList.toggle('dark', dark);
    root.dataset.theme = dark ? 'dark' : 'light';
  }

  function applyPalette() {
    var account = currentAccount();
    var palette = account ? account.web_theme_palette : 'lilac-dusk';
    if (['lilac-dusk', 'raspberry-sunrise', 'sorbet', 'pool-party'].includes(palette)) {
      document.documentElement.dataset.palette = palette;
    } else {
      delete document.documentElement.dataset.palette;
    }

    return !!account;
  }

  function updateActions() {
    updateMode();
    var isMember = applyPalette();
    document.querySelectorAll('[data-static-auth="guest"]').forEach(function (actions) {
      actions.hidden = isMember;
    });
    document.querySelectorAll('[data-static-auth="member"]').forEach(function (actions) {
      actions.hidden = !isMember;
    });
  }

  applyPalette();
  if (!document.currentScript?.hasAttribute('data-static-auth')) return;

  document.addEventListener('DOMContentLoaded', function () {
    updateActions();
    var header = document.querySelector('[data-static-landing] .site-header-safe-area');
    if (!header) return;
    function updateHeader() {
      var scrolled = String(window.scrollY > 20);
      if (header.dataset.scrolled !== scrolled) header.dataset.scrolled = scrolled;
    }
    updateHeader();
    window.addEventListener('scroll', updateHeader, { passive: true });
  });
  systemDark.addEventListener('change', updateMode);
  window.addEventListener('pageshow', updateActions);
  window.addEventListener('storage', function (event) {
    if (event.key === 'theme') updateMode();
    if (event.key === 'pocketbase_auth' || event.key === null) updateActions();
  });
})();
