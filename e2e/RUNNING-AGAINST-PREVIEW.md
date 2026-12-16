# Running browser checks against a deployed preview

The curated local release check is `pnpm qa:browser:full`, which provisions
disposable PocketBase data. For every project in the developer Playwright
config, use the [complete disposable run](../docs/testing-playwright.md).
`pnpm test:e2e` defaults to the Pangolin dev database. On Spacefast, use
`pnpm test:e2e:spacefast` by default. It runs four tests: real login setup
and three read-only journeys covering public pages, signed-in routes, and
mobile Safari. Each journey reuses one browser context and waits 15 seconds between
page loads. It runs with one worker, no retries, and stops after the first
failure so an HTTP 429 does not trigger more browser traffic. Each run writes
`run.json`, an HTML report, and failure artifacts under
`.tmp/spacefast-preview-qa/<run-id>/`.

This is a hosted acceptance check, not a replacement for the full local suite.
Follow the [backend environment boundary](../docs/agents/backend-environment-safety.md)
before choosing a target or writing fixtures.
Run focused additional read-only journeys when a change needs them, using small
batches and leaving time for the preview limit to reset. A red hosted run still
needs investigation; do not assume every failure is rate limiting.

## Branch previews

Use a dedicated `organized-glitter-<branch>.view.fast` Spacefast URL. The permanent pre-ship preview
`organized-glitter-dev.view.fast` shares production data and is reserved
for manual verification. Its version URLs are also excluded from E2E.

Set `VITE_APP_URL` to the branch origin before building. Vite selects
`https://ogdev.serabi.dev` for the app and security headers. Build a fresh
bundle for each Space. A copied production bundle will fail the login check.

```sh
export E2E_APP_URL=https://organized-glitter-kits.view.fast
# For private Spaces, supply an authorized viewer session outside Git.
export E2E_ACCESS_STORAGE_STATE=/absolute/path/to/ignored/access-state.json
pnpm test:e2e:spacefast
```

Use the dedicated dev account and fixture IDs described in
[Playwright browser tests](../docs/testing-playwright.md). Keep access tokens
out of the URL. Omit the access file for a public Space. The runner blocks
service workers and restricts browser traffic to the preview and dev backend.
Keep signed-in storage state private.

## Coloring and randomizer fixtures

The coloring fixture IDs are seeded by
`scripts/seed-e2e-coloring-fixture.mjs`. This script writes records; apply the
shared backend environment boundary before running it.

The randomizer wheel-key a11y fixture IDs are seeded by
`scripts/seed-e2e-randomizer-fixture.mjs`. This script writes eight `progress`
diamond projects. Apply the same boundary before running it.
Print output is `E2E_RANDOMIZER_PROJECT_IDS=...`.

## Local-safety guard behavior

Most mutating specs call `assertLocalE2ETargets` from
`e2e/fixtures/local-safety.ts`. That helper **skips** (via `test.skip`) when
the app or PocketBase URL is not localhost. It still refuses to run mutating
setup against hosted targets; those tests count as **skipped**, not failed, so
serial siblings stay readable. Specs such as `import-export-local` and
`archive-recovery-local` also use describe-level `test.skip` for the same
guard.

A typical hosted run therefore shows many intentional local-only skips rather
than a wall of guard failures. The earlier classification (when guards threw)
is documented in
[`docs/audits/preview-e2e-verification-2026-09-09.md`](../docs/audits/preview-e2e-verification-2026-09-09.md).

## Note on remaining skips

Some specs discover their own fixtures. Check each skip reason before relying on the results.
