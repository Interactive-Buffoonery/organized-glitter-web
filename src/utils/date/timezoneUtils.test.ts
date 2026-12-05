import { describe, expect, it } from 'vitest';
import {
  dateOnlyToNoonInUserTimezone,
  formatDateOnlyForDisplay,
  formatNoteDate,
  isFutureDateOnly,
  parseNoteDate,
} from './timezoneUtils';

describe('date-only formatting', () => {
  it('keeps YYYY-MM-DD values on the intended calendar day for US timezones', () => {
    const utcParsed = new Date('2026-05-08');

    expect(
      new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/New_York',
      }).format(utcParsed)
    ).toBe('5/7/2026');
    expect(formatDateOnlyForDisplay('2026-05-08', 'M/d/yyyy')).toBe('5/8/2026');
  });

  it('rejects invalid date-only calendar values', () => {
    expect(formatDateOnlyForDisplay('2026-02-31', 'M/d/yyyy')).toBe('');
  });
});

describe('isFutureDateOnly', () => {
  it.each([
    ['2026-10-04', false],
    ['2026-10-05', true],
    [' 2026-10-05 00:00:00.000Z ', true],
    ['', false],
    [null, false],
    [undefined, false],
    ['not-a-date', false],
    ['2026-02-31', false],
    [new Date(NaN), false],
    [new Date(2026, 9, 4, 23, 59), false],
    [new Date(2026, 9, 5), true],
  ])('checks %s against an explicit today', (value, expected) => {
    expect(isFutureDateOnly(value, '2026-10-04')).toBe(expected);
  });
});

describe('dateOnlyToNoonInUserTimezone', () => {
  it.each([
    ['UTC', '2026-11-20T12:00:00.000Z'],
    ['America/Los_Angeles', '2026-11-20T20:00:00.000Z'],
    ['Pacific/Auckland', '2026-11-19T23:00:00.000Z'],
    ['Pacific/Kiritimati', '2026-11-19T22:00:00.000Z'],
  ])('keeps the calendar day in %s', (timezone, expected) => {
    expect(dateOnlyToNoonInUserTimezone('2026-11-20', timezone)).toBe(expected);
  });

  it('rejects values that are not real calendar days', () => {
    expect(dateOnlyToNoonInUserTimezone('2026-02-31', 'UTC')).toBeNull();
    expect(dateOnlyToNoonInUserTimezone('', 'UTC')).toBeNull();
  });
});

describe('parseNoteDate and formatNoteDate', () => {
  it('keeps date-only strings on the intended local calendar day', () => {
    const parsed = parseNoteDate('2026-06-01');
    expect(parsed).not.toBeNull();
    expect(formatNoteDate('2026-06-01', 'EEE, MMM d')).toBe('Mon, Jun 1');
    expect(formatNoteDate('2026-06-01', 'MMMM d, yyyy')).toBe('June 1, 2026');
    expect(formatNoteDate('2026-06-01', 'yyyy-MM')).toBe('2026-06');
  });

  it('keeps PocketBase midnight timestamps on the intended local calendar day', () => {
    expect(formatNoteDate('2026-06-01 00:00:00.000Z', 'MMMM d, yyyy')).toBe('June 1, 2026');
    expect(formatNoteDate('2026-06-01T00:00:00.000Z', 'yyyy-MM')).toBe('2026-06');
  });

  it('falls back to timestamp parsing for non-midnight ISO values with offsets', () => {
    const parsed = parseNoteDate('2026-05-28T15:30:00-04:00');
    expect(parsed).not.toBeNull();
    expect(formatNoteDate('2026-05-28T15:30:00-04:00', 'yyyy-MM')).toBe('2026-05');
  });

  it('returns null or empty string for blank or impossible dates', () => {
    expect(parseNoteDate('')).toBeNull();
    expect(parseNoteDate('2026-02-31')).toBeNull();
    expect(parseNoteDate('not-a-date')).toBeNull();
    expect(formatNoteDate('2026-02-31', 'EEE, MMM d')).toBe('');
    expect(formatNoteDate('', 'EEE, MMM d')).toBe('');
  });
});
