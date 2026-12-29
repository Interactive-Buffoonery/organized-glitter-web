import './mockMainLayout';
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { vi } from 'vitest';
import {
  renderWithProviders,
  screen,
  userEvent,
  describe,
  it,
  expect,
  beforeEach,
} from '../../test-utils';
import type { ProjectFormValues, ProjectType } from '../../types/project';

const navigateMock = vi.fn();
const useParamsMock = vi.fn(() => ({ id: 'project-123' }));
const handleFormDataChangeMock = vi.fn();
const handleSubmitMock = vi.fn();
const handleArchiveMock = vi.fn();
const handleDeleteMock = vi.fn();
const restoreDraftMock = vi.fn();
const discardDraftMock = vi.fn();
const continueWithoutPhotoMock = vi.fn();
const confirmDiscardMock = vi.fn((leave: () => void) => {
  leave();
  return true;
});

const authState = {
  isAuthenticated: true,
  initialCheckComplete: true,
  isLoading: false,
};

const baseProject: ProjectType = {
  id: 'project-123',
  userId: 'abc123def456ghi',
  title: 'Aurora Wolves',
  status: 'progress',
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: '2025-01-02T00:00:00.000Z',
};

const baseFormData: ProjectFormValues = {
  id: 'project-123',
  userId: 'abc123def456ghi',
  title: 'Aurora Wolves',
  status: 'progress',
};

const editProjectState: {
  project: ProjectType | null;
  loading: boolean;
  submitting: boolean;
  companies: Array<{ id: string; name: string }>;
  artists: Array<{ id: string; name: string }>;
  formData: ProjectFormValues;
  fieldErrors: Partial<Record<keyof ProjectFormValues, string>>;
  draft: {
    recoverable: { baselineUpdatedAt?: string } | null;
    pending: boolean;
    storageFailed: boolean;
    restore: () => void;
    discard: () => void;
  };
  photoChoicePending: boolean;
  statusBeforeDateChange: ProjectFormValues['status'] | null;
  setStatusBeforeDateChange: (status: ProjectFormValues['status'] | null) => void;
  continueWithoutPhoto: () => void;
  confirmDiscard: (leave: () => void) => boolean;
  handleFormDataChange: (data: ProjectFormValues) => void;
  handleSubmit: (data: ProjectFormValues) => Promise<void>;
  handleArchive: () => void;
  handleDelete: () => void;
  ConfirmationDialog: () => React.JSX.Element;
  error: Error | null;
} = {
  project: baseProject,
  loading: false,
  submitting: false,
  companies: [{ id: 'company-1', name: 'Diamond Dotz' }],
  artists: [{ id: 'artist-1', name: 'Jane Doe' }],
  formData: baseFormData,
  fieldErrors: {},
  draft: {
    recoverable: null,
    pending: false,
    storageFailed: false,
    restore: restoreDraftMock,
    discard: discardDraftMock,
  },
  photoChoicePending: false,
  statusBeforeDateChange: null,
  setStatusBeforeDateChange: vi.fn(),
  continueWithoutPhoto: continueWithoutPhotoMock,
  confirmDiscard: confirmDiscardMock,
  handleFormDataChange: handleFormDataChangeMock,
  handleSubmit: handleSubmitMock,
  handleArchive: handleArchiveMock,
  handleDelete: handleDeleteMock,
  ConfirmationDialog: () => <div data-testid="confirmation-dialog" />,
  error: null as Error | null,
};

vi.mock('react-router-dom', async importOriginal => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useNavigate: () => navigateMock,
  useParams: () => useParamsMock(),
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => authState,
}));

vi.mock('@/hooks/useEditProject', () => ({
  useEditProject: () => editProjectState,
}));

vi.mock('@/components/projects/EditProjectNotFound', () => ({
  EditProjectNotFound: () => <div data-testid="edit-project-not-found">not found</div>,
}));

vi.mock('@/components/projects/EditProjectSkeleton', () => ({
  default: () => <div data-testid="edit-project-skeleton">loading</div>,
}));

vi.mock('@/components/projects/ProjectFormSections', () => ({
  default: () => null,
}));

import EditProject from '../EditProject';

describe('EditProject page', () => {
  beforeEach(() => {
    navigateMock.mockReset();
    useParamsMock.mockReset().mockReturnValue({ id: 'project-123' });
    handleFormDataChangeMock.mockReset();
    handleSubmitMock.mockReset().mockResolvedValue(undefined);
    handleArchiveMock.mockReset();
    handleDeleteMock.mockReset();
    restoreDraftMock.mockReset();
    discardDraftMock.mockReset();
    continueWithoutPhotoMock.mockReset();
    confirmDiscardMock.mockClear();

    authState.isAuthenticated = true;
    authState.initialCheckComplete = true;
    authState.isLoading = false;

    editProjectState.project = { ...baseProject };
    editProjectState.loading = false;
    editProjectState.submitting = false;
    editProjectState.companies = [{ id: 'company-1', name: 'Diamond Dotz' }];
    editProjectState.artists = [{ id: 'artist-1', name: 'Jane Doe' }];
    editProjectState.formData = { ...baseFormData };
    editProjectState.fieldErrors = {};
    editProjectState.draft.recoverable = null;
    editProjectState.draft.pending = false;
    editProjectState.draft.storageFailed = false;
    editProjectState.photoChoicePending = false;
    editProjectState.error = null;
  });

  it('runs the discard guard once before leaving the edit page', async () => {
    const user = userEvent.setup();
    renderWithProviders(<EditProject />);

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(confirmDiscardMock).toHaveBeenCalledOnce();
    expect(navigateMock).toHaveBeenCalledOnce();
    expect(navigateMock).toHaveBeenCalledWith('/projects/project-123');
  });

  it('blocks saving during draft recovery and requires a photo choice', async () => {
    const user = userEvent.setup();
    editProjectState.draft.recoverable = { baselineUpdatedAt: baseProject.updatedAt };
    editProjectState.draft.pending = true;
    const { rerender } = renderWithProviders(<EditProject />);

    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Restore draft' }));
    expect(restoreDraftMock).toHaveBeenCalledOnce();

    editProjectState.draft.recoverable = null;
    editProjectState.draft.pending = false;
    editProjectState.photoChoicePending = true;
    rerender(<EditProject />);
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Continue without new photo' }));
    expect(continueWithoutPhotoMock).toHaveBeenCalledOnce();
  });
});
