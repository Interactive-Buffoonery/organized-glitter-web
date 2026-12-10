import { describe, expect, it, vi } from 'vitest';
import { capture } from '@/services/analytics-escape-hatch';
import {
  isUncertainProjectSaveError,
  ProjectRelationLookupError,
  reportProjectSaveFailure,
} from '../projectSaveError';

vi.mock('@/services/analytics-escape-hatch', () => ({ capture: vi.fn() }));

describe('project save outcome classification', () => {
  it.each([
    ['authentication', 'auth', undefined],
    ['expired session', 'server', 401],
    ['rate limit', 'server', 429],
  ] as const)('treats a retryable %s response as a definite failure', (_, type, status) => {
    expect(
      isUncertainProjectSaveError({ type, status, retryable: true, message: 'Save rejected' })
    ).toBe(false);
  });
});

describe('reportProjectSaveFailure', () => {
  it.each([
    [
      'a hook rejection without field details',
      { type: 'validation', status: 400, retryable: false, message: 'Invalid tag selection.' },
      { status: 400, error_type: 'validation', outcome: 'failed', field_names: [] },
    ],
    [
      'server field errors by name only',
      {
        type: 'validation',
        status: 400,
        retryable: false,
        message: 'Failed to update record.',
        fieldErrors: { source_url: 'Must be a valid url: My Secret Shop', title: 'Too long' },
      },
      { status: 400, field_names: ['source_url', 'title'] },
    ],
    [
      'a gateway failure as uncertain',
      { type: 'server', status: 502, retryable: true, message: 'Bad gateway' },
      { status: 502, outcome: 'uncertain' },
    ],
    [
      'a relation lookup failure with its relation',
      new ProjectRelationLookupError('artist', {
        type: 'permission',
        status: 403,
        retryable: false,
        message: 'Forbidden',
      }),
      { status: 403, reason: 'relation_lookup_artist' },
    ],
  ])('reports %s without user content', (_, error, expected) => {
    vi.mocked(capture).mockClear();

    reportProjectSaveFailure('update', error, { hasImage: true, hasTagChange: false });

    expect(capture).toHaveBeenCalledWith(
      'project_save_failed',
      expect.objectContaining({
        operation: 'update',
        has_image: true,
        has_tag_change: false,
        ...expected,
      })
    );
    expect(JSON.stringify(vi.mocked(capture).mock.calls)).not.toMatch(
      /Secret|Invalid tag|Too long|gateway|Forbidden/
    );
  });
});
