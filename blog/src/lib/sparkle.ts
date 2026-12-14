export function sparkleReceipt(post: string, browser: Pick<Window, 'localStorage'> = window) {
  const key = 'og-sparkle:' + post;
  let saved: string | null = null;
  let memoryOnly = false;

  function read() {
    if (!memoryOnly) {
      try {
        saved = browser.localStorage.getItem(key);
      } catch {
        memoryOnly = true;
      }
    }
    return saved;
  }

  function save(receipt: string, active: boolean) {
    saved = (active ? 'yes:' : 'no:') + receipt;
    if (memoryOnly) return;
    try {
      browser.localStorage.setItem(key, saved);
    } catch {
      memoryOnly = true;
    }
  }

  return {
    get active() {
      return read()?.startsWith('yes:') ?? false;
    },
    getOrCreate() {
      const existing = read()?.split(':')[1];
      if (existing) return existing;
      const receipt = crypto.randomUUID().replaceAll('-', '');
      save(receipt, false);
      return receipt;
    },
    save,
  };
}

async function initSparkle(root: HTMLElement) {
  const reaction = sparkleReceipt(root.dataset.sparkle!);
  const endpoint = root.dataset.endpoint!;
  const button = root.querySelector('button')!;
  const label = root.querySelector('[data-action]')!;
  const total = root.querySelector('#sparkle-count')!;
  const status = root.querySelector('[role=status]')!;

  function display(count: number, active: boolean) {
    button.setAttribute('aria-pressed', String(active));
    label.textContent = active ? 'Liked' : 'Like';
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
    display(count, reaction.active);
    root.hidden = false;
  } catch {
    return;
  }

  button.onclick = async () => {
    if (button.disabled) return;
    button.disabled = true;
    status.textContent = '';
    try {
      const active = button.getAttribute('aria-pressed') !== 'true';
      const receipt = reaction.getOrCreate();
      const count = await request({ receipt, active });
      reaction.save(receipt, active);
      display(count, active);
    } catch {
      status.textContent = 'Couldn’t save your like. Please try again.';
    } finally {
      button.disabled = false;
    }
  };
}

const sparkle = document.querySelector<HTMLElement>('[data-sparkle]');
if (sparkle) void initSparkle(sparkle);
