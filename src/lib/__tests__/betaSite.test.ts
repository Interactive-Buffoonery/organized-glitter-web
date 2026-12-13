import { describe, expect, it } from 'vitest';
import { isBetaSite } from '../betaSite';

describe('beta site branding', () => {
  it.each([
    ['preview', 'https://organized-glitter-dev.view.fast', true],
    ['preview', 'https://beta.organizedglitter.app', true],
    ['production', 'https://organizedglitter.app', false],
    ['preview', 'https://another-instance.example', false],
    ['production', 'https://organized-glitter-dev.view.fast', false],
  ] as const)('identifies the %s build at %s', (environment, url, expected) => {
    expect(isBetaSite(environment, url)).toBe(expected);
  });
});
