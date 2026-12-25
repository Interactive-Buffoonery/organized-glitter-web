(function () {
  if (window.__OG_RESOURCE_RECOVERY__) return;

  const recoveryWindowMs = 25000;
  const startupWindowMs = 60000;
  const startupConcurrency = 4;
  const settleMs = 3000;
  const requestTimeoutMs = 8000;
  const minProgressBytes = 4096;
  const maxAttempts = 3;
  const reloadBudgetKey = 'og-resource-reloads-v1';
  const cancelled = Symbol('ready');
  let state = 'idle';
  let startup = null;
  const chunkRecoveries = new Map();
  let graphRecovery = null;
  const chunkGraphs = new Map();
  let pageRecovery = null;

  const isReady = () => document.getElementById('root')?.getAttribute('data-app-ready') === 'true';

  const assetPath = value => {
    if (typeof value !== 'string') return null;
    try {
      const url = new URL(value, window.location.origin);
      if (
        url.origin !== window.location.origin ||
        url.username ||
        url.password ||
        url.search ||
        url.hash ||
        !/^\/assets\/[a-zA-Z0-9_./-]+\.(?:js|css)$/.test(url.pathname)
      ) {
        return null;
      }
      return url.pathname;
    } catch (_) {
      return null;
    }
  };

  const retryAfterMs = value => {
    if (!value) return 0;
    if (/^\d+$/.test(value.trim())) return Number(value) * 1000;
    const date = Date.parse(value);
    return Number.isFinite(date) ? Math.max(0, date - Date.now()) : 0;
  };

  const fail = () => {
    if (isReady() || state === 'failed') return;
    state = 'failed';
    window.dispatchEvent(new CustomEvent('og:resource-failure'));
  };

  const consumeReloadBudget = () => {
    try {
      const stored = window.sessionStorage.getItem(reloadBudgetKey);
      const budget = stored ? JSON.parse(stored) : { attempts: 0 };
      if (!budget || !Number.isInteger(budget.attempts) || budget.attempts < 0) {
        return false;
      }
      if (budget.attempts >= 2) return false;
      budget.attempts += 1;
      const serialized = JSON.stringify({ attempts: budget.attempts });
      window.sessionStorage.setItem(reloadBudgetKey, serialized);
      return window.sessionStorage.getItem(reloadBudgetKey) === serialized;
    } catch (_) {
      // Without persistent tab-local accounting, a fresh document could loop.
      return false;
    }
  };

  const reloadDocument = () => {
    if (!consumeReloadBudget()) return false;
    // Preserve the current route, search, fragment, and authentication storage.
    window.location.reload();
    return true;
  };

  const requestResource = async (url, attempt, deadline, controller = new AbortController()) => {
    let timeout;
    // Restarted as data arrives, so a slow file is kept. One that stalls, or only
    // trickles a few bytes at a time, is abandoned.
    const watchForStall = () => {
      clearTimeout(timeout);
      timeout = setTimeout(
        () => controller.abort(),
        Math.min(requestTimeoutMs, Math.max(0, deadline - Date.now()))
      );
    };
    watchForStall();
    try {
      const response = await fetch(url, {
        credentials: 'same-origin',
        cache: attempt === 0 ? 'default' : 'reload',
        redirect: 'error',
        signal: controller.signal,
      });
      if (!response.ok) {
        void response.body?.cancel().catch(() => {});
        throw {
          retryable: response.status === 429 || response.status === 408 || response.status >= 500,
          delay: retryAfterMs(response.headers.get('Retry-After')),
          refused: true,
        };
      }
      const mime = response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
      const validMime = url.endsWith('.css')
        ? mime === 'text/css'
        : /^(?:text|application)\/(?:javascript|ecmascript)$/.test(mime || '');
      if (!validMime) {
        void response.body?.cancel().catch(() => {});
        throw { retryable: false, delay: 0, wrongType: true };
      }
      // Consume the complete body so a dropped stream is retried and a healthy
      // immutable resource can warm the HTTP cache without executing ESM.
      const reader = response.body?.getReader();
      let received = 0;
      while (reader) {
        const { done, value } = await reader.read();
        if (done) break;
        received += value.length;
        if (received >= minProgressBytes) {
          received = 0;
          watchForStall();
        }
      }
    } catch (error) {
      if (typeof error?.retryable === 'boolean') throw error;
      throw { retryable: true, delay: 0 };
    } finally {
      clearTimeout(timeout);
    }
  };

  const warmResource = async (url, deadline, startupRecovery, firstAttempt = 0) => {
    for (let attempt = firstAttempt; attempt < maxAttempts; attempt += 1) {
      if (startupRecovery && isReady()) throw cancelled;
      if (Date.now() >= deadline) throw { retryable: false };
      try {
        await requestResource(url, attempt, deadline);
        return attempt > 0;
      } catch (error) {
        // Some limiters refuse a page's files by sending a web page with a 200, so
        // chunk recovery fetches a wrong file type once more.
        const retryType = error.wrongType && !startupRecovery && attempt === 0;
        if (!(error.retryable || retryType) || attempt === maxAttempts - 1) throw error;
        const backoff = 1000 * 2 ** attempt;
        const delay = Math.max(backoff, error.delay || 0) + Math.floor(Math.random() * 250);
        // Never shorten a server Retry-After to fit the local recovery budget.
        if (Date.now() + delay >= deadline) throw error;
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  };

  // Fetch a few files at a time until one is refused or dropped. Everything left
  // then waits out the backoff and loads one at a time, so parallel requests
  // cannot keep a rate limiter tripped. Some limiters send a web page with a 200,
  // so a wrong file type counts as a refusal here and is fetched once more.
  const warmStartup = async (resources, deadline) => {
    const pending = [...resources];
    const failed = [];
    const inFlight = new Set();
    let stopped = false;
    let limited = false;
    let resumeAt = 0;
    const worker = async () => {
      while (pending.length && !failed.length && !stopped) {
        if (isReady()) throw cancelled;
        const url = pending.shift();
        const controller = new AbortController();
        inFlight.add(controller);
        try {
          await requestResource(url, 0, deadline, controller);
        } catch (error) {
          if (!error.retryable && !error.wrongType) throw error;
          limited ||= error.refused || error.wrongType;
          failed.push({ url, firstAttempt: error.refused ? 0 : 1 });
          const delay = Math.max(1000, error.delay) + Math.floor(Math.random() * 250);
          resumeAt = Math.max(resumeAt, Date.now() + delay);
        } finally {
          inFlight.delete(controller);
        }
      }
    };
    try {
      await Promise.all(Array.from({ length: startupConcurrency }, worker));
    } catch (error) {
      stopped = true;
      for (const controller of inFlight) controller.abort();
      throw error;
    }
    if (!failed.length) return;
    // Never shorten a server Retry-After to fit the local recovery budget.
    if (resumeAt >= deadline) throw { retryable: false };
    await new Promise(resolve => setTimeout(resolve, Math.max(0, resumeAt - Date.now())));
    // A refusal caused by our own parallel requests does not use up an attempt.
    for (const { url, firstAttempt } of failed) {
      await warmResource(url, deadline, true, firstAttempt);
    }
    for (const url of pending) await warmResource(url, deadline, true);
    // The app requests its own page files as soon as it runs. Let a rate limiter
    // recover first, or those requests are refused and use up the reloads.
    if (limited) {
      await new Promise(resolve => setTimeout(resolve, settleMs));
    }
  };

  const recoverGraph = resources => {
    if (graphRecovery) return graphRecovery;
    graphRecovery = (async () => {
      try {
        const deadline = Date.now() + recoveryWindowMs;
        for (const url of resources) await warmResource(url, deadline, true);
        if (isReady()) return;
        // An import failure is cached by the document's module map. Reusing
        // that map (even with a new entry query) cannot retry its dependencies.
        if (!reloadDocument()) fail();
      } catch (error) {
        if (error !== cancelled) fail();
      }
    })();
    return graphRecovery;
  };

  // The file is already downloaded, so this does not count against the window.
  const applyStylesheet = url =>
    new Promise((resolve, reject) => {
      const existing = [...document.querySelectorAll('link[rel="stylesheet"]')].find(
        link => assetPath(link.href) === url
      );
      if (existing?.sheet) {
        resolve();
        return;
      }
      existing?.remove();
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = url;
      link.setAttribute('data-og-bootstrap', '');
      const timeout = setTimeout(() => finish(false), requestTimeoutMs);
      const finish = success => {
        clearTimeout(timeout);
        link.onload = null;
        link.onerror = null;
        if (success) resolve();
        else reject({ retryable: true });
      };
      link.onload = () => finish(true);
      link.onerror = () => finish(false);
      document.head.appendChild(link);
    });

  const start = config => {
    if (startup) return startup;
    startup = (async () => {
      try {
        if (isReady()) return;
        const entry = assetPath(config?.entry);
        if (!entry?.endsWith('.js') || !Array.isArray(config?.resources)) {
          throw { retryable: false };
        }
        const resources = [...new Set([...config.resources.map(assetPath), entry])];
        if (resources.includes(null) || resources.length > 256) throw { retryable: false };
        if (config.graphs !== undefined) {
          if (!config.graphs || typeof config.graphs !== 'object' || Array.isArray(config.graphs)) {
            throw { retryable: false };
          }
          const graphs = Object.entries(config.graphs);
          if (graphs.length > 256) throw { retryable: false };
          for (const [name, graph] of graphs) {
            const chunk = assetPath(name);
            if (!chunk?.endsWith('.js') || !Array.isArray(graph)) throw { retryable: false };
            const dependencies = [...new Set([...graph.map(assetPath), chunk])];
            if (dependencies.includes(null) || dependencies.length > 256) {
              throw { retryable: false };
            }
            chunkGraphs.set(chunk, dependencies);
          }
        }
        state = 'loading';
        const deadline = Date.now() + startupWindowMs;
        await warmStartup(resources, deadline);
        if (isReady()) return;
        for (const url of resources.filter(url => url.endsWith('.css'))) {
          try {
            await applyStylesheet(url);
          } catch (_) {
            await recoverGraph(resources);
            return;
          }
        }
        if (isReady()) return;
        const script = document.createElement('script');
        script.type = 'module';
        script.src = entry;
        script.crossOrigin = 'anonymous';
        script.setAttribute('data-og-bootstrap', '');
        script.addEventListener('error', () => void recoverGraph(resources), { once: true });
        state = 'started';
        window.dispatchEvent(new CustomEvent('og:resources-loaded'));
        document.head.appendChild(script);
      } catch (error) {
        if (error !== cancelled) fail();
      }
    })();
    return startup;
  };

  // Expand only the failed chunk, keeping shared imports and cycles bounded.
  const recoveryResources = url => {
    const resources = new Set();
    const visit = path => {
      if (resources.has(path)) return;
      if (resources.size >= 256) throw { retryable: false };
      resources.add(path);
      for (const dependency of chunkGraphs.get(path) ?? []) visit(dependency);
    };
    visit(url);
    return resources;
  };

  // The browser names one failed chunk, but a page asks for many files at once
  // and a rate limiter refuses several. Vite leaves a link for each file, so load
  // them all, one at a time, before spending a reload.
  const recoverPage = deadline => {
    pageRecovery ??= (async () => {
      const links = [...document.querySelectorAll('link')].map(link => assetPath(link.href));
      const files = new Set();
      for (const url of [...chunkRecoveries.keys(), ...links.filter(Boolean)]) {
        for (const file of recoveryResources(url)) files.add(file);
      }
      for (const url of files) {
        if (Date.now() >= deadline) break;
        // The named chunk is already repaired, so another file's failure cannot
        // block the reload.
        await warmResource(url, deadline, false).catch(() => {});
      }
      return reloadDocument();
    })();
    return pageRecovery;
  };

  const recoverChunk = error => {
    const message = typeof error === 'string' ? error : error?.message;
    if (typeof message !== 'string') return Promise.resolve(false);
    const match = message.match(
      /(?:Failed to fetch dynamically imported module:|error loading dynamically imported module:|Importing a module script failed:|Unable to preload CSS for)\s*(\S+)/i
    );
    const url = assetPath(match?.[1]);
    if (!url) return Promise.resolve(false);
    if (chunkRecoveries.has(url)) return chunkRecoveries.get(url);
    const chunkRecovery = (async () => {
      try {
        const deadline = Date.now() + recoveryWindowMs;
        if (chunkGraphs.has(url)) {
          for (const dependency of recoveryResources(url))
            await warmResource(dependency, deadline, false);
        } else {
          const observedTransientFailure = await warmResource(url, deadline, false);
          // Chromium can name a healthy entry when a dependency failed. With
          // no graph metadata, a 200 is insufficient evidence to reload ESM.
          if (url.endsWith('.js') && !observedTransientFailure) return false;
        }
        return await recoverPage(deadline);
      } catch (_) {
        return false;
      }
    })();
    chunkRecoveries.set(url, chunkRecovery);
    return chunkRecovery;
  };

  window.__OG_RESOURCE_RECOVERY__ = {
    start,
    recoverChunk,
    resetReloadBudget() {
      try {
        window.sessionStorage.removeItem(reloadBudgetKey);
      } catch (_) {
        // Explicit user reload still works when storage is unavailable.
      }
    },
    get state() {
      return state;
    },
  };

  const startConfiguredGraph = () => {
    const config = document.getElementById('app-bootstrap-resources');
    if (config) {
      try {
        void start(JSON.parse(config.textContent));
      } catch (_) {
        fail();
      }
    }
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startConfiguredGraph, { once: true });
  } else {
    startConfiguredGraph();
  }
})();
