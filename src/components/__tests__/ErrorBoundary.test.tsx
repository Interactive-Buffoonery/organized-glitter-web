import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import RouteErrorBoundary from '@/components/error/RouteErrorBoundary';
import { render, screen } from '@testing-library/react';
import {
  ImageErrorBoundary,
  ProjectContentErrorBoundary,
} from '@/components/error/ComponentErrorBoundaries';

const session = { user: null as { id: string } | null };
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => session }));

const mockCaptureException = vi.fn();

vi.mock('posthog-js', () => ({
  default: {
    captureException: (...args: unknown[]) => mockCaptureException(...args),
  },
}));

const ThrowError = ({ message }: { message: string }) => {
  throw new Error(message);
};

describe('ErrorBoundary', () => {
  beforeEach(() => {
    mockCaptureException.mockClear();
    // Suppress console.error from React's error boundary logging during tests
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('offers Home recovery actions for the current session after a failed import', () => {
    const home = () => (
      <RouteErrorBoundary routeName="/overview">
        <ThrowError message="Failed to fetch dynamically imported module" />
      </RouteErrorBoundary>
    );
    const { rerender } = render(home());
    expect(screen.getByRole('heading', { name: 'Home didn’t load' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();

    session.user = { id: 'test' };
    rerender(home());
    expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Go to Library' })).toHaveAttribute(
      'href',
      '/dashboard'
    );
    expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull();
  });

  it('keeps private image context out of exception properties', () => {
    render(
      <ImageErrorBoundary
        alt="Private project title"
        originalUrl="https://example.test/private.jpg"
      >
        <ThrowError message="image rendering failed" />
      </ImageErrorBoundary>
    );
    expect(mockCaptureException).toHaveBeenCalledTimes(1);
    const properties = mockCaptureException.mock.calls[0][1];
    expect(properties.errorContext).toEqual({ component: 'Image' });
    expect(JSON.stringify(properties)).not.toMatch(/Private project title|private\.jpg/);
  });

  it('keeps private project IDs out of exception properties', () => {
    render(
      <ProjectContentErrorBoundary projectId="private-project-id">
        <ThrowError message="project rendering failed" />
      </ProjectContentErrorBoundary>
    );
    expect(mockCaptureException).toHaveBeenCalledTimes(1);
    const properties = mockCaptureException.mock.calls[0][1];
    expect(properties.errorContext).toEqual({ component: 'ProjectContent' });
    expect(JSON.stringify(properties)).not.toContain('private-project-id');
  });
});
