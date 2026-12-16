import { describe, expect, it } from 'vitest';
import { isBetaSite, betaFeatureKeys } from '../betaSite';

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

it('excludes failed, unknown and disabled flags from the beta build', () => {
  const flags = {
    'og-kit-details': { enabled: true },
    'og-kit-time': { enabled: false },
    'og-custom-colors': { enabled: true, failed: true },
    unrelated: { enabled: true },
  };
  expect(betaFeatureKeys({ flags, errorsWhileComputingFlags: false })).toEqual(['og-kit-details']);
  expect(betaFeatureKeys({ flags, errorsWhileComputingFlags: true })).toEqual([]);
});
