async function initSparkle(root: HTMLElement) {
  const key = 'og-sparkle:' + root.dataset.sparkle;
  const endpoint = root.dataset.endpoint!;
  const button = root.querySelector('button')!;
  const label = root.querySelector('[data-action]')!;
  const total = root.querySelector('#sparkle-count')!;
  const status = root.querySelector('[role=status]')!;

  function display(count: number, active: boolean) {
    button.setAttribute('aria-pressed', String(active));
    label.textContent = active ? 'Sparkled' : 'Sparkle';
    total.textContent = String(count);
  }

  async function request(change?: { receipt: string; active: boolean }) {
    const response = await fetch(endpoint, {
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
      ...(change && {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(change),
      }),
    });
    if (!response.ok) throw new Error('Sparkle unavailable');
    const { count } = await response.json();
    if (!Number.isSafeInteger(count) || count < 0) throw new Error('Invalid count');
    return count;
  }

  try {
    const count = await request();
    display(count, localStorage.getItem(key)?.startsWith('yes:') ?? false);
    root.hidden = false;
  } catch {
    return;
  }

  button.onclick = async () => {
    if (button.disabled) return;
    button.disabled = true;
    status.textContent = '';
    try {
      const saved = localStorage.getItem(key);
      const active = button.getAttribute('aria-pressed') !== 'true';
      const receipt = saved?.split(':')[1] || crypto.randomUUID().replaceAll('-', '');
      if (!saved) localStorage.setItem(key, 'no:' + receipt);
      const count = await request({ receipt, active });
      localStorage.setItem(key, (active ? 'yes:' : 'no:') + receipt);
      display(count, active);
    } catch {
      status.textContent = 'Couldn’t save that sparkle. Please try again.';
    } finally {
      button.disabled = false;
    }
  };
}

const sparkle = document.querySelector<HTMLElement>('[data-sparkle]');
if (sparkle) void initSparkle(sparkle);
