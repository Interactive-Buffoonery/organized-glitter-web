import { getCurrentUserId, isAuthenticated } from '@/services/auth';
import { createErrorResponse, type ServiceResponse } from '@/types/shared';

export function withAuthentication<T>(
  operation: (userId: string) => Promise<ServiceResponse<T>>
): Promise<ServiceResponse<T>> {
  if (!isAuthenticated()) {
    return Promise.resolve(createErrorResponse(new Error('User not authenticated')));
  }
  const userId = getCurrentUserId();
  if (!userId) {
    return Promise.resolve(createErrorResponse(new Error('User not authenticated')));
  }
  return operation(userId);
}
