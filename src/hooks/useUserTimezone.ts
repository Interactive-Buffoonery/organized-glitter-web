import { useAuth } from '@/hooks/useAuth';
import { detectUserTimezone } from '@/utils/date/timezoneUtils';

export function useUserTimezone(): string {
  const { user } = useAuth();

  return user?.timezone || detectUserTimezone();
}
