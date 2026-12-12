import { describe, expect, it, vi } from 'vitest';
import { capture } from '@/services/analytics-escape-hatch';
import { AlbumFullError } from '@/features/project-cover-album/coverAlbumCommands';
import {
  getProjectSaveErrorMessage,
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

describe('getProjectSaveErrorMessage', () => {
  it('explains how to preserve a cover when the album is full', () => {
    expect(getProjectSaveErrorMessage(new AlbumFullError())).toBe(
      'This album is full. Remove a photo from the album before adding another. Your changes are still here.'
    );
  });
  it.each([
    [
      'a hook rejection without field details',
      {
        type: 'validation',
        status: 400,
        retryable: false,
        message: 'Please check your input and try again.',
        cause: new Error('Invalid tag selection.'),
      },
      'Invalid tag selection. Your changes are still here.',
    ],
    [
      'an unmapped field error',
      {
        type: 'validation',
        status: 400,
        retryable: false,
        message: 'Source URL: Must be a valid url.',
        fieldErrors: { source_url: 'Must be a valid url.' },
      },
      'Source URL: Must be a valid url. Your changes are still here.',
    ],
    [
      'a permission rejection',
      {
        type: 'permission',
        status: 403,
        retryable: false,
        message: "You don't have permission to perform this action.",
      },
      "You don't have permission to perform this action. Your changes are still here.",
    ],
  ] as const)('shows the server reason for %s', (_, error, expected) => {
    expect(getProjectSaveErrorMessage(error)).toBe(expected);
  });
});

describe('reportProjectSaveFailure', () => {
  it.each([
    ['a full album', new AlbumFullError(), { reason: 'album_full', error_type: 'validation' }],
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
