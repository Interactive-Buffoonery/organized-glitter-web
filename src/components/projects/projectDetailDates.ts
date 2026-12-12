import type { DateFieldKey } from '@/hooks/mutations/projectCommands';

export const PROJECT_DATES: { key: DateFieldKey; label: string; addLabel: string }[] = [
  { key: 'dateStarted', label: 'Started', addLabel: 'add start date' },
  { key: 'dateCompleted', label: 'Finished', addLabel: 'add finish date' },
];
