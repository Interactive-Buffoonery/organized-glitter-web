import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useColoringPageCommand } from '@/hooks/coloring/useColoringPageCommand';
import type { UseColoringPageCommandExecutorResult } from '@/hooks/coloring/useColoringPageCommandExecutor';
import type { ColoringPageDTO } from '@/services/pocketbase/coloring.service';
import {
  dateOnlyToNoonInUserTimezone,
  getCurrentDateInUserTimezone,
  toUserDateString,
} from '@/utils/date/timezoneUtils';

export interface UseColoringPageMysteryRevealResult {
  isPending: boolean;
  isEditingReveal: boolean;
  revealedSubject: string;
  setRevealedSubject: (revealedSubject: string) => void;
  revealedDate: string;
  setRevealedDate: (revealedDate: string) => void;
  startRevealEditing: () => void;
  cancelRevealEditing: () => void;
  submitReveal: () => Promise<ColoringPageDTO | null>;
  clearReveal: () => Promise<ColoringPageDTO | null>;
}

export function useColoringPageMysteryReveal(
  page: ColoringPageDTO | null | undefined,
  commandExecutor: UseColoringPageCommandExecutorResult,
  userTimezone: string
): UseColoringPageMysteryRevealResult {
  const runCommand = useColoringPageCommand(commandExecutor);
  const [isEditingReveal, setIsEditingReveal] = useState(false);
  const [revealedSubject, setRevealedSubject] = useState('');
  const revealedSubjectRef = useRef('');
  const [revealedDate, setRevealedDate] = useState('');
  const revealedDateRef = useRef('');
  const savedRevealedDate = toUserDateString(page?.revealedAt, userTimezone) ?? '';
  const [prevPageId, setPrevPageId] = useState<string | undefined>(page?.id);

  if (prevPageId !== page?.id) {
    const nextRevealedSubject = page?.revealedSubject ?? '';
    setPrevPageId(page?.id);
    setIsEditingReveal(false);
    setRevealedSubject(nextRevealedSubject);
  }

  useLayoutEffect(() => {
    revealedSubjectRef.current = revealedSubject;
  }, [page?.id, revealedSubject]);

  const setRevealedSubjectValue = useCallback((value: string) => {
    revealedSubjectRef.current = value;
    setRevealedSubject(value);
  }, []);

  const setRevealedDateValue = useCallback((value: string) => {
    revealedDateRef.current = value;
    setRevealedDate(value);
  }, []);

  const startRevealEditing = useCallback(() => {
    setRevealedSubjectValue(page?.revealedSubject ?? '');
    setRevealedDateValue(savedRevealedDate || getCurrentDateInUserTimezone(userTimezone));
    setIsEditingReveal(true);
  }, [
    page?.revealedSubject,
    savedRevealedDate,
    setRevealedDateValue,
    setRevealedSubjectValue,
    userTimezone,
  ]);

  const cancelRevealEditing = useCallback(() => {
    setRevealedSubjectValue(page?.revealedSubject ?? '');
    setIsEditingReveal(false);
  }, [page?.revealedSubject, setRevealedSubjectValue]);

  const submitReveal = useCallback(() => {
    const trimmedSubject = revealedSubjectRef.current.trim();
    if (!trimmedSubject) return Promise.resolve(null);
    const date = revealedDateRef.current;
    const revealedAt =
      page?.revealedAt && date === savedRevealedDate
        ? page.revealedAt
        : !date || date === getCurrentDateInUserTimezone(userTimezone)
          ? new Date().toISOString()
          : (dateOnlyToNoonInUserTimezone(date, userTimezone) ?? new Date().toISOString());

    return runCommand(
      page,
      { type: 'reveal-mystery', revealedSubject: trimmedSubject, revealedAt },
      { failureTitle: 'Reveal failed', onSuccess: () => setIsEditingReveal(false) }
    );
  }, [page, runCommand, savedRevealedDate, userTimezone]);

  const clearReveal = useCallback(() => {
    return runCommand(
      page,
      { type: 'clear-mystery-reveal' },
      {
        failureTitle: 'Could not mark unrevealed',
        onSuccess: () => {
          setIsEditingReveal(false);
          setRevealedSubjectValue('');
        },
      }
    );
  }, [page, runCommand, setRevealedSubjectValue]);

  return {
    isPending: commandExecutor.isPending,
    isEditingReveal,
    revealedSubject,
    setRevealedSubject: setRevealedSubjectValue,
    revealedDate,
    setRevealedDate: setRevealedDateValue,
    startRevealEditing,
    cancelRevealEditing,
    submitReveal,
    clearReveal,
  };
}
