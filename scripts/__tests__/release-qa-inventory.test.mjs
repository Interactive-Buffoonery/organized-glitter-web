import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { parseListedInventory, validateManagedPlaywrightReport } from '../run-local-release-qa.mjs';

const ids = JSON.parse(
  readFileSync(new URL('../managed-browser-inventory.json', import.meta.url), 'utf8')
);
const parts = id => id.match(/^\[([^\]]+)\] › (.+?) › (.+)$/).slice(1);
const listing = testIds =>
  [
    'Listing tests:',
    ...testIds.map(id => {
      const [project, file, title] = parts(id);
      return `  [${project}] › ${file}:1:1 › ${title}`;
    }),
    `Total: ${testIds.length} tests in 16 files`,
  ].join('\n');

// Shaped like playwright-safe-qa-reporter.mjs output: absolute file paths.
const report = testIds => ({
  runStatus: 'passed',
  errors: [],
  stats: { expected: testIds.length, skipped: 0, unexpected: 0, flaky: 0 },
  suites: [
    {
      title: 'managed',
      specs: testIds.map(id => {
        const [projectName, file, title] = parts(id);
        return {
          title,
          file: path.resolve('e2e', file),
          tests: [
            {
              projectName,
              expectedStatus: 'passed',
              status: 'expected',
              results: [{ status: 'passed' }],
            },
          ],
        };
      }),
    },
  ],
});

describe('managed browser inventory', () => {
  it('names added and missing tests at discovery instead of only counts', () => {
    const renamed = [...ids.slice(1), '[setup] › fixtures/new.setup.ts › new check'];
    const error = (() => {
      try {
        parseListedInventory(listing(renamed), 'smoke');
      } catch (caught) {
        return caught.message;
      }
    })();
    expect(error).toContain('added: [setup] › fixtures/new.setup.ts › new check');
    expect(error).toContain(`missing: ${ids[0]}`);
  });

  it('matches structured report tests by id and names a missing one', () => {
    expect(() => validateManagedPlaywrightReport(report(ids), 'smoke')).not.toThrow();
    expect(() => validateManagedPlaywrightReport(report(ids.slice(1)), 'smoke')).toThrow(
      `missing: ${ids[0]}`
    );
  });
});
