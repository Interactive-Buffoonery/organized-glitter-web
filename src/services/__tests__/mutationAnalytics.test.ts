import { expect, it } from 'vitest';
import { mutationDetails } from '../mutationAnalytics';

it('reports only the established operation for failed kit session writes', () => {
  const details = (action: string) =>
    mutationDetails('kit_time', {
      write: { action, fields: { note: 'Private note' } },
      identity: { accountId: 'private-id' },
    });
  expect(details('create')).toStrictEqual({ operation: 'add' });
  expect(details('update')).toStrictEqual({ operation: 'edit' });
  expect(details('delete')).toStrictEqual({ operation: 'delete' });
  expect(details('Private note')).toBeUndefined();
});
