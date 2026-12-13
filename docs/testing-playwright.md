# Playwright browser tests

Run the persistent developer Playwright inventory with:

```bash
pnpm exec playwright test
```

This uses `playwright.config.ts`, including its configured public,
authenticated, and screen-review projects. For the fixed production-build pull
request smoke inventory, use the disposable PocketBase harness:

```bash
pnpm qa:browser
```

That command creates a fresh local PocketBase data directory under
`.tmp/pocketbase-release-qa/<run-id>/`, imports the committed schema, syncs
`pb_hooks/`, seeds fake `.test` users and fixture records, builds `dist/`, and
serves that bundle through `server/local-build-server.js` on a free localhost port.
It then runs the fixed Chromium and iPhone WebKit smoke inventory and stops both
background processes. It never reads or writes `local-pb-db/pb_data` and does
not require E2E repository secrets.

This local server does not run Spacefast Functions. Use
`pnpm test:e2e:spacefast` against the hosted preview to verify Spacefast behavior.

For built-artifact cold-load recovery without accounts or a backend process:

```bash
pnpm exec playwright test --config playwright.built-app.config.ts --project=cold-load
```

This dedicated Chromium suite injects resource 429s and 404s
in fresh contexts with service workers and HTTP caching disabled. It checks
bounded recovery, Retry-After, static public content, and protected-route
delivery. See [Cold-load regression tests](./testing-cold-load.md) for its
integration contract, local port override, and artifacts. It runs separately
from the normal public project and disposable PocketBase smoke inventory.

The smoke inventory covers public and authenticated accessibility, project
create and edit persistence, cover upload, atomic project delete, coloring book
creation, archive restore, import and export, session expiry, account deletion
recovery, safe-area layout, Library filters and long titles, coloring tracker
links, and mobile WebKit menu and drawer interactions. It sets retries to zero and runs a list preflight, so a bad filter or retry cannot
turn a missing test into a green result. Required seed fixtures are checked
before Playwright starts.

Pull requests and releases run the same `pnpm qa:browser` suite.
Two single-worker Playwright processes share the build and local PocketBase.
One runs login and every test that uses the seeded account, across both browsers.
The other runs public tests and tests that create their own disposable users.
Keep new seeded-account tests in the shared group. Both processes finish before
the harness checks their combined results against the full inventory.

The older `pnpm qa:browser:full` and `pnpm qa:browser:full:ci` commands
run serially with the same fixtures and report paths. The validation
plan also runs the separate blog, standalone 404, PWA navigation, cold-load,
and protected-file rotation checks.

Every Playwright spec has one coverage role. The inventory check fails when a
new spec is not assigned or when a spec appears in more than one role.

| Role              | Runs                    | Decision                                                       |
| ----------------- | ----------------------- | -------------------------------------------------------------- |
| PR                | `qa:browser`            | Critical journeys checked on each pull request                 |
| Affected/release  | Dedicated release gates | Specs that need their own server, fixture, or browser config   |
| Manual visual     | Screen-review commands  | Screenshot atlas that needs human review                       |
| Hosted deployment | Hosted preview commands | Deployment integration the disposable local stack cannot prove |
| Obsolete          | None currently          | Kept so retired specs are removed deliberately                 |

Run the inventory check without starting browsers:

```bash
node --test e2e/ci/browser-inventory.test.mjs
```

That check classifies files only. To confirm the managed suite's inventory
against what Playwright discovers, run one bounded `--list` with synthetic
fixture values:

```bash
node scripts/check-browser-discovery.mjs
```

Both commands run in `pnpm test:ci:static`, locally and in CI. When a test is
added to, renamed in or removed from a managed suite, update its ID in
`scripts/managed-browser-inventory.json`. A mismatch lists each added and
missing test ID, so you can fix the file and confirm with the command above.

The manual visual inventory remains `e2e/screen-review/screen-review.spec.ts`.
Hosted deployment coverage remains `e2e/hosted/authenticated.spec.ts`,
`e2e/hosted/mobile.spec.ts`, and `e2e/hosted/public.spec.ts`.

Both harness inventories explicitly exclude `e2e/screen-review/`. The screen
atlas remains a separate visual-review tool and is not a CI correctness gate.

For Library and Stats screenshots, run `pnpm qa:screens`. From a clean
committed checkout on Midnight Pro, use `process-gate pnpm qa:screens`.
The disposable app uses the checked-in example library, including sample
artwork. No existing database or hosted login is required. Desktop Chromium
and 320px WebKit capture light mode. Look for `library.png` and `stats.png`
under `.tmp/pocketbase-release-qa/<run>/artifacts/test-results/`. Inspect
the four images before sharing. Keep the rest of the run directory private.

For the public and authenticated developer projects, run:

```bash
pnpm qa:release:local -- --project=public --project=authenticated
```

This uses `playwright.config.ts` against the harness's isolated app and
PocketBase servers. The `setup` project runs through the selected projects'
dependencies, and its auth state stays in the run directory. This is broader
than `pnpm qa:browser`; expect a longer run. Direct `pnpm test:e2e` uses
the persistent developer setup.

Default artifacts:

- `.tmp/pocketbase-release-qa/<run-id>/release-qa-report.md`
- `.tmp/pocketbase-release-qa/<run-id>/logs/`
- `.tmp/pocketbase-release-qa/<run-id>/artifacts/playwright-report/`
- `.tmp/pocketbase-release-qa/<run-id>/artifacts/playwright-results.json`
- `.tmp/pocketbase-release-qa/<run-id>/artifacts/test-results/`

The harness and direct-mutating E2E specs refuse non-local app or PocketBase
URLs. Use them only with fake local records.

Run the focused accessibility subset with:

```bash
pnpm test:e2e:a11y:local
```

Playwright loads E2E env values in this order: `.env.e2e`, then
`.env.e2e.local`, then exported process environment variables. Later sources
win. The local accessibility runner and screen-review runner use the same
precedence, start the Vite app through Playwright's `webServer`, and run their
focused suites. Authenticated setup validates the required login settings
before signed-in tests run.

The local accessibility runner requires a fresh Vite server so `APP_TEST_ENV=test`
can disable developer overlays that intercept mobile taps. Stop an existing
preview on the test port first, or choose another loopback port allowed by your
local PocketBase CORS settings with `E2E_APP_URL` and a matching
`E2E_WEB_SERVER_COMMAND`. For example, use `http://localhost:3001` with
`pnpm dev --host 127.0.0.1 --port 3001 --strictPort`. An occupied port fails
rather than silently reusing a server started with different settings.

Use `.env.e2e.local` with these seeded values when testing against the
persistent local PocketBase database:

```bash
VITE_POCKETBASE_URL=http://localhost:8090
E2E_TEST_EMAIL=sarah-local@example.test
E2E_TEST_PASSWORD=local-test-password-123
E2E_FIXTURE_PROJECT_ID=localproject003
```

The local accessibility command refuses non-loopback PocketBase or app URLs
before starting Playwright. It accepts HTTP(S) URLs on `localhost`, `127.0.0.1`,
and `[::1]`, without embedded credentials. Use `E2E_APP_URL` to select another
local app port.

Run either focused suite directly when debugging one half of the coverage:

```bash
pnpm test:e2e:a11y:public
pnpm test:e2e:a11y:authenticated
```

Authenticated tests need either `.env.e2e.local`, `.env.e2e`, or exported
environment variables. The app server also needs `VITE_POCKETBASE_URL`, because
Playwright starts Vite locally:

```bash
VITE_POCKETBASE_URL=...
E2E_TEST_EMAIL=...
E2E_TEST_PASSWORD=...
```

Public axe scans include color contrast. Authenticated axe scans currently focus
on structural rules and skip `color-contrast` so existing signed-in theme debt
does not hide regressions in semantics, roles, focusability, or labels.

The shared axe helper waits for the startup splash to detach, the app root to
reach full opacity, and fonts to settle before scanning. A visible main element
can still be fading in or covered by the splash, which changes the contrast
measured by Linux WebKit.

Install browser engines locally before running the full browser matrix:

```bash
pnpm exec playwright install chromium webkit
```

The screen-review command runs desktop Chrome and mobile Chrome on every local
run. If Playwright WebKit is not installed locally, it skips the mobile Safari
screen review with an explicit setup message so Chrome results still finish.
CI must have WebKit installed. If `CI=true` and WebKit is missing, the runner
fails before the suite starts and prints the install command.

CI runs the same harness with fixed loopback ports, and the harness creates its
own production build against the disposable PocketBase server. Browser failures
retain the HTML report, structured results, test results, server logs, and the
Markdown run report under `.tmp/pocketbase-release-qa/ci/` for smoke or
`.tmp/pocketbase-release-qa/ci-full/` for full. CI installs both Chromium and
WebKit and does not use a shared cloud backend or stored credentials.

When running authenticated specs with an iPhone WebKit device profile, assert the
mobile presentation: photo-import review uses cards, and Manage Lists is inside
the account menu. Opening that menu must preserve its accessible dialog name and
description without Radix title warnings. Let the drawer primitives generate and
connect their title and description IDs.

## Hosted preview runs

Keyboard tests must wait for `#root[data-app-ready="true"]` and for `#root`
to lose `inert` before sending keys. Content can already be in the DOM while
the startup splash is fading, but it cannot receive keyboard focus yet.

The local harness and CI both target localhost. To run the suite against a
deployed Railway preview (or any other hosted environment), see the recipe in
[`e2e/RUNNING-AGAINST-PREVIEW.md`](../e2e/RUNNING-AGAINST-PREVIEW.md). The key
differences:

- Override `baseURL` to the preview URL and disable `webServer`.
- Source hosted-environment credentials and fixture IDs instead of the local
  `.env.e2e.local` values.

### Local-safety guards on hosted runs

Specs that mutate data call `assertLocalE2ETargets` from
[`e2e/fixtures/local-safety.ts`](../e2e/fixtures/local-safety.ts). This helper
**skips** (via `test.skip`) when the app or PocketBase URL is not localhost. It
still refuses to mutate non-local targets; hosted preview runs just report those
specs as skipped instead of failed. Specs such as `import-export-local` and
`archive-recovery-local` also use describe-level `test.skip` for the same
guard.

When reading older hosted-run results from before this skip behavior, classify
guard failures separately from real product bugs. The
preview E2E verification report (historical reference outside this extraction)
documents one full classification pass from that earlier state.

## Coloring date editor navigation regression

Navigation cleanup must preserve successful query entries. Query labels such as
`coloring-pages` and `coloring-books` are namespace strings, not record IDs.
Treating those labels as malformed IDs evicted loaded data 100 ms after navigation,
briefly replaced the page with its loading state, and erased a newly typed date.
The regression in `src/utils/query/__tests__/cacheValidation.test.ts` advances the
navigation cleanup timer with real query keys and verifies that loaded entries
survive. Cleanup still removes queries with confirmed 404 responses. The coloring
book creation browser test covers editing and saving the newly generated page.
