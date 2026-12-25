import { ClientResponseError } from 'pocketbase';
import { pb } from '@/lib/pocketbase';
import { ErrorHandler } from '@/services/pocketbase/base/ErrorHandler';
import type { AuthResult } from './types';
import { authLogger, normalizeEmail } from './shared';

export const confirmEmailVerification = async (token: string): Promise<AuthResult> => {
  try {
    authLogger.debug('Confirming email verification');

    await pb.collection('users').confirmVerification(token);

    authLogger.debug('Email verification confirmed');

    return {
      success: true,
    };
  } catch (error) {
    authLogger.error('Email verification confirmation failed:', error);

    const handledError = ErrorHandler.handleError(error, 'Email verification confirmation');
    if (handledError.fieldErrors?.token) {
      return {
        success: false,
        reason: 'invalid_token',
        error:
          'Verification link has expired or is invalid. Please request a new verification email.',
      };
    }

    return {
      success: false,
      error: ErrorHandler.getUserMessage(handledError) || 'Failed to verify email',
    };
  }
};

function emailRequestError(error: unknown): string | undefined {
  if (error instanceof ClientResponseError) {
    if (error.status === 429) return 'Too many requests. Please wait a moment and try again.';
    if (error.status === 400) return 'Please check the email address and try again.';
  }
  if (ErrorHandler.isNetworkError(error)) {
    return 'Network connection failed. Please check your connection and try again.';
  }
}

export const requestEmailChange = async (newEmail: string): Promise<AuthResult> => {
  const normalizedEmail = normalizeEmail(newEmail);

  try {
    authLogger.debug('Requesting email change');
    await pb.collection('users').requestEmailChange(normalizedEmail);
    return { success: true };
  } catch (error) {
    authLogger.warn('Email change request failed');
    return { success: false, error: emailRequestError(error) };
  }
};

export const confirmEmailChange = async (token: string, password: string): Promise<AuthResult> => {
  try {
    authLogger.debug('Confirming email change');
    await pb.collection('users').confirmEmailChange(token, password);
    return { success: true };
  } catch (error) {
    authLogger.error('Email change confirmation failed:', error);
    const handledError = ErrorHandler.handleError(error, 'Email change confirmation');
    return {
      success: false,
      error: ErrorHandler.getUserMessage(handledError) || 'Failed to confirm email change',
    };
  }
};

export const requestVerification = async (email: string): Promise<AuthResult> => {
  const normalizedEmail = normalizeEmail(email);

  try {
    authLogger.debug('Requesting email verification');
    await pb.collection('users').requestVerification(normalizedEmail);
    return { success: true };
  } catch (error) {
    authLogger.warn('Verification request failed');
    return { success: false, error: emailRequestError(error) };
  }
};
