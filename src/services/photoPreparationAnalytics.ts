import { capture } from '@/services/analytics-escape-hatch';
import { AnalyticsEvent } from '@/services/analytics-events';
import { isCurrentSessionIdentity, type SessionIdentity } from '@/services/auth/sessionIdentity';

/** One signal per selection that failed before the save mutation could run. */
export function reportPhotoPreparationFailure(
  session: SessionIdentity,
  surface: 'project_image' | 'color_strip' | 'swatch',
  partial: boolean
): void {
  if (!session.accountId || !isCurrentSessionIdentity(session)) return;
  capture(AnalyticsEvent.PHOTO_PREPARATION_FAILED, { surface, partial });
}
