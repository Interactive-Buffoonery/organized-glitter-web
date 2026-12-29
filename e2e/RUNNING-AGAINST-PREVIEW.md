# Running browser checks against a deployed preview

Use these commands only for dev-backed Spacefast branches.
See [read-only beta reviews](../docs/testing-playwright.md#read-only-beta-reviews)
or [disposable local runs](../docs/testing-playwright.md) for other targets.

## Branch previews

Use `organized-glitter-<branch>.view.fast` and the
[shared dev account and fixtures](../docs/testing-playwright.md#shared-dev-account-and-fixtures).
Reserve `organized-glitter-dev.view.fast` and its version URLs for manual
checks only. They share production data.

Build each Space from scratch with `VITE_APP_URL` set to the branch origin
and `VITE_POCKETBASE_URL=https://ogdev.serabi.dev`.

```sh
export E2E_APP_URL=https://organized-glitter-kits.view.fast
# For private Spaces, supply an authorized viewer session outside Git.
export E2E_ACCESS_STORAGE_STATE=/absolute/path/to/ignored/access-state.json
pnpm test:e2e:spacefast
```

For public Spaces, omit the access file. Keep it private and tokens out of URLs.
The runner blocks service workers and limits traffic to the preview and dev backend.

One worker checks login, public pages, signed-in routes and mobile Safari,
waiting 15 seconds between page loads. It stops on the first failure without
retries. Inspect `.tmp/spacefast-preview-qa/<run-id>/` before rerunning.

## Local-safety guard behavior

[`assertLocalE2ETargets`](fixtures/local-safety.ts) skips mutation tests in
manual runs if either URL is off localhost. It fails them instead when `CI` is
set or in managed `smoke` and `full` runs. Check each skip reason. Missing
fixtures can also cause skips. In older reports, distinguish guard failures
from product bugs.
