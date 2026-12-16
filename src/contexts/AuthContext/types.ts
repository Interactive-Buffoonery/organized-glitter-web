// PocketBase user record type
export interface PocketBaseUser {
  id: string;
  email?: string;
  username?: string;
  name?: string;
  avatar?: string;
  beta_tester?: boolean;
  analytics_opt_out?: boolean;
  theme_preference?: string;
  timezone?: string;
  default_currency?: string;
  created: string;
  updated: string;
  verified?: boolean;
  coloring_walkthrough_seen?: boolean;
  last_seen_announcement?: string;
  web_theme_palette?: string;
}

export interface AuthContextType {
  user: PocketBaseUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  initialCheckComplete: boolean;
  signOut: () => Promise<{ success: boolean; error: Error | null }>;
}

export interface AuthProviderProps {
  children: React.ReactNode;
}
