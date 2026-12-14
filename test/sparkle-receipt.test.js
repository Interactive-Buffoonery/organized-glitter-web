import { JSDOM } from 'jsdom';
import { expect, it } from 'vitest';
import { sparkleReceipt } from '../blog/src/lib/sparkle';

it.each([
  ['blocked storage', {}],
  ['a full storage quota', { url: 'https://site.example.test/', storageQuota: 1 }],
])('keeps the same receipt for retry and undo with %s', (_, options) => {
  const { window } = new JSDOM('', options);
  try {
    const reaction = sparkleReceipt('91', window);
    expect(reaction.active).toBe(false);
    const receipt = reaction.getOrCreate();
    expect(receipt).toMatch(/^[a-f0-9]{32}$/);
    expect(reaction.getOrCreate()).toBe(receipt);
    reaction.save(receipt, true);
    expect(reaction.active).toBe(true);
    expect(reaction.getOrCreate()).toBe(receipt);
    reaction.save(receipt, false);
    expect(reaction.active).toBe(false);
  } finally {
    window.close();
  }
});
