const refreshMs = 30_000;

export function publication(load, staleMs = 300_000) {
  let current, pending;
  let retryAt = 0;
  let failed = false;

  async function refresh(now) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const revision = Math.floor(now / refreshMs);
      const value = await load(revision, controller.signal);
      current = { value, at: now };
      failed = false;
      retryAt = (revision + 1) * refreshMs;
    } catch {
      failed = true;
      retryAt = Date.now() + 5000;
    } finally {
      clearTimeout(timer);
      pending = undefined;
    }
  }

  return async allowStale => {
    const now = Date.now();
    if (now >= retryAt) await (pending ??= refresh(now));
    if (!current || (failed && !allowStale) || Date.now() - current.at >= staleMs) return null;
    return { value: current.value, stale: failed };
  };
}
