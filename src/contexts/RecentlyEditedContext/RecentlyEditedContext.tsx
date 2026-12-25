/* eslint-disable react-refresh/only-export-components */

import React, { createContext, useContext, useState, useMemo, ReactNode } from 'react';
import type { RecentlyEditedContextType } from './types';

const RecentlyEditedContext = createContext<RecentlyEditedContextType | null>(null);

export type { RecentlyEditedContextType } from './types';

interface RecentlyEditedProviderProps {
  children: ReactNode;
}

export const RecentlyEditedProvider: React.FC<RecentlyEditedProviderProps> = ({ children }) => {
  const [recentlyEditedProjectId, setRecentlyEditedProjectId] = useState<string | null>(null);

  const contextValue: RecentlyEditedContextType = useMemo(
    () => ({
      recentlyEditedProjectId,
      setRecentlyEditedProjectId,
    }),
    [recentlyEditedProjectId, setRecentlyEditedProjectId]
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
