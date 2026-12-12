import type { ReactElement, ReactNode } from 'react';
import { render, renderHook } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import type { ProjectType } from '@/types/project';
import TestWrapper from '@/test-utils/TestWrapper';

// Re-export commonly used testing functions
export { screen, waitFor, fireEvent, act } from '@testing-library/react';
export { default as userEvent } from '@testing-library/user-event';
export { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

export const createTestQueryClient = (): QueryClient => {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
        staleTime: 0,
      },
      mutations: {
        retry: false,
      },
    },
  });
};

interface ProviderOptions {
  queryClient?: QueryClient;
  initialRoute?: string;
}

function createWrapper({
  queryClient = createTestQueryClient(),
  initialRoute,
}: ProviderOptions = {}) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <TestWrapper queryClient={queryClient} initialRoute={initialRoute}>
        {children}
      </TestWrapper>
    );
  };
}

export function renderWithProviders(ui: ReactElement, options?: ProviderOptions) {
  return render(ui, { wrapper: createWrapper(options) });
}

export function renderHookWithProviders<T>(hook: () => T, options?: ProviderOptions) {
  return renderHook(hook, { wrapper: createWrapper(options) });
}

export const createMockProject = (overrides: Partial<ProjectType> = {}): ProjectType => {
  return {
    id: `project-${Math.random().toString(36).substring(2, 11)}`,
    title: 'Test Diamond Painting',
    status: 'wishlist',
    company: 'Test Company',
    artist: 'Test Artist',
    width: 30,
    height: 40,
    drillShape: 'round',
    totalDiamonds: 25000,
    colorCount: 48,
    sourceUrl: 'https://example.com/project',
    kitCategory: 'full',
    generalNotes: 'Test notes',
    datePurchased: undefined,
    dateReceived: undefined,
    dateStarted: undefined,
    dateCompleted: undefined,
    imageUrl: undefined,
    userId: 'test-user-id',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    tagNames: ['test'],
    ...overrides,
  };
};

export const createMockUser = (
  overrides: Partial<{
    id: string;
    email: string;
    username: string;
    verified: boolean;
    created: string;
    updated: string;
  }> = {}
) => {
  return {
    id: 'test-user-id',
    email: 'test@example.com',
    username: 'testuser',
    verified: true,
    created: new Date().toISOString(),
    updated: new Date().toISOString(),
    ...overrides,
  };
};
