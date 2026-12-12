import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.addStyleTag({ content: css });
  const rows = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const luminance = color => {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = [...ctx.getImageData(0, 0, 1, 1).data]
        .slice(0, 3)
        .map(value => value / 255)
        .map(value => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };

    return ['light', 'dark'].flatMap(theme => {
      document.documentElement.dataset.theme = theme;
      const style = getComputedStyle(document.documentElement);
      const read = name => {
        const value = style.getPropertyValue(`--${name}`).trim();
        if (!value) throw new Error(`Missing ${name} in ${theme} theme`);
        return luminance(`hsl(${value})`);
      };
      return ['card', 'popover', 'muted'].map(surface => {
        const foreground = read('foreground');
        const background = read(surface);
        const ratio =
          (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
        return { theme, surface, ratio };
      });
    });
  });
  for (const { theme, surface, ratio } of rows) {
    console.log(`${theme} ${surface}: ${ratio.toFixed(2)}:1`);
  }
  if (rows.some(row => row.ratio < 4.5)) process.exitCode = 1;
} finally {
  await browser.close();
}
