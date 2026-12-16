import { expect, it } from 'vitest';
import { sessionDate, sessionFields } from './session';

it('keeps imported session times intact and counts manual dates as finished time', () => {
  const zone = 'America/New_York';
  const imported = {
    started_at: '2026-03-08 03:15:00.000Z',
    ended_at: '2026-03-08 04:00:00.000Z',
  };
  expect(sessionDate(imported, zone)).toBe('2026-03-07');
  expect(sessionFields('2026-03-07', '0', '45', zone, imported)).toEqual({ minutes: 45 });
  const manual = sessionFields('2026-03-08', '1', '15', zone);
  expect(manual).toMatchObject({
    minutes: 75,
    started_at: '',
    ended_at: '2026-03-08T16:00:00.000Z',
  });
  expect(sessionFields('', '6', '18', zone, imported)).toEqual({
    minutes: 378,
    started_at: '',
    ended_at: '',
  });
  for (const [date, hours, minutes] of [
    ['2026-02-30', '1', '0'],
    ['', '0', '0'],
    ['', '1', '60'],
    ['', '1.5', '0'],
    ['', '-1', '20'],
  ]) {
    expect(sessionFields(date, hours, minutes, zone)).toBeNull();
  }
});
