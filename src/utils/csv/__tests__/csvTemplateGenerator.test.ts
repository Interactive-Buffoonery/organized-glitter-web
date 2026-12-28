import { expect, it, vi } from 'vitest';
import { downloadCSVTemplate } from '../csvTemplateGenerator';

it('releases the template URL after starting the download', () => {
  // jsdom lacks blob URLs and native downloads.
  const revoke = vi.fn();
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = () => 'blob:template';
      static revokeObjectURL = revoke;
    }
  );
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement
  ) {
    expect(this.download).toBe('diamond_painting_template.csv');
    expect(revoke).not.toHaveBeenCalled();
  });
  try {
    downloadCSVTemplate();
    expect(click).toHaveBeenCalledTimes(1);
    expect(revoke).toHaveBeenCalledWith('blob:template');
  } finally {
    click.mockRestore();
    vi.unstubAllGlobals();
  }
});
