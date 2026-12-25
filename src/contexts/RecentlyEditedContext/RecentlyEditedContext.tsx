/* eslint-disable react-refresh/only-export-components */

import React, { createContext, useContext, useState, useMemo, useCallback, ReactNode } from 'react';
import type { RecentlyEditedContextType } from './types';
import { createLogger } from '@/utils/logger';

const logger = createLogger('RecentlyEditedProvider');

const RecentlyEditedContext = createContext<RecentlyEditedContextType | null>(null);

export type { RecentlyEditedContextType } from './types';

interface RecentlyEditedProviderProps {
  children: ReactNode;
}

export const RecentlyEditedProvider: React.FC<RecentlyEditedProviderProps> = ({ children }) => {
  const [recentlyEditedProjectId, setRecentlyEditedProjectId] = useState<string | null>(null);

  /**
   * Clear the recently edited project state
   */
  const clearRecentlyEdited = useCallback(() => {
    logger.debug('Clearing recently edited project state');
    setRecentlyEditedProjectId(null);
  }, []);

  /**
   * Check if a specific project is the recently edited one
   */
  const isRecentlyEdited = useCallback(
    (projectId: string): boolean => {
      return recentlyEditedProjectId === projectId;
    },
    [recentlyEditedProjectId]
  );

  /**
   * Enhanced setRecentlyEditedProjectId with logging
   */
  const setRecentlyEditedProjectIdWithLogging = useCallback(
    (id: string | null) => {
      setRecentlyEditedProjectId(prevId => {
        logger.debug('Setting recently edited project', {
          previousId: prevId,
          newId: id,
        });
        return id;
      });
    },
    [] // Empty dependency array - optimal performance with no recreations
  );

  const contextValue: RecentlyEditedContextType = useMemo(
    () => ({
      recentlyEditedProjectId,
      setRecentlyEditedProjectId: setRecentlyEditedProjectIdWithLogging,
      clearRecentlyEdited,
      isRecentlyEdited,
    }),
    [
      recentlyEditedProjectId,
      setRecentlyEditedProjectIdWithLogging,
      clearRecentlyEdited,
      isRecentlyEdited,
    ]
  );

  return (
    <RecentlyEditedContext.Provider value={contextValue}>{children}</RecentlyEditedContext.Provider>
  );
};

export const useRecentlyEdited = (): RecentlyEditedContextType => {
  const context = useContext(RecentlyEditedContext);
  if (!context) {
    throw new Error('useRecentlyEdited must be used within a RecentlyEditedProvider');
  }
  return context;
};
