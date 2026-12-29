/**
 * Core recently edited context type definition
 *
 * Simple context for tracking the most recently edited project in the dashboard.
 * Provides lightweight state management for tracking which project was most
 * recently edited, allowing the UI to highlight or provide special handling.
 */
export interface RecentlyEditedContextType {
  recentlyEditedProjectId: string | null;

  setRecentlyEditedProjectId: (id: string | null) => void;
}
