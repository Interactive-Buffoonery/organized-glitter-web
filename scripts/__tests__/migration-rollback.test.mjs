import { expect, it } from 'vitest';
import { validateMigrationSource } from '../validate-migration.cjs';

it('checks rollback deletes after a nested arrow in a traditional function', () => {
  const findings = validateMigrationSource(`
    migrate(() => {}, function (app) {
      records.forEach(record => { inspect(record); });
      app.delete(collection);
    });
  `);
  expect(findings.map(finding => finding.label)).toStrictEqual(['app.delete(...)']);
});
