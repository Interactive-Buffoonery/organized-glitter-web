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

  /**
   * Clear the recently edited project state
   *
   * Convenience method equivalent to setRecentlyEditedProjectId(null)
   */
  clearRecentlyEdited: () => void;

  /**
   * Check if a specific project is the recently edited one
   *
   * @param projectId - Project ID to check
   * @returns True if the project is recently edited
   */
  isRecentlyEdited: (projectId: string) => boolean;
}
