# AGENTS.md

Concise map for contributors and automation working in this repository.

| Need              | Doc                                                                  |
| ----------------- | -------------------------------------------------------------------- |
| Where code lives  | [`docs/codebase/README.md`](./docs/codebase/README.md)               |
| Domain terms      | [`CONTEXT.md`](./CONTEXT.md)                                         |
| Product or UX     | [`PRODUCT.md`](./PRODUCT.md)                                         |
| Visual system     | [`DESIGN.md`](./DESIGN.md)                                           |
| UI implementation | [`docs/design-system/overview.md`](./docs/design-system/overview.md) |

## Stack

React + TypeScript + Vite with a PocketBase backend.

- pnpm 11.1.3 or newer. Node 24.x.
- `@/*` maps to `src/*`.
- Typecheck with `pnpm typecheck` only.
- Prettier with the Tailwind plugin. ESLint with TypeScript and React Hooks.
- Vitest, Testing Library, and Playwright.

## Boundaries

- `src/`: Vite web app only.
- Native SwiftUI app: separate repo `Interactive-Buffoonery/organized-glitter-app`.
- `api/`, `server/`: server-side adapters only. No secrets in `src/`.
- `pb_hooks/`, `pb_migrations/`: PocketBase backend source.
- `src/services/pocketbase/`: collection access and mutations.
- `src/hooks/queries/` and `src/hooks/mutations/`: React Query.

## Hard rules

- Feature branches target `dev`. Release PRs merge `dev` to `main`.
- Secrets stay server-side. Never commit `.env`, keys, dumps, or auth fixtures.
- Imperative commit messages. No emojis.
- No em dashes in product UI copy or repo documentation.
- Before every push, including follow-up pushes to an open PR, run `pnpm format:check`, `pnpm lint`, and `pnpm test` on the changed areas. For copy changes, search tests for the old string first.
- Treat ESLint warnings as failures. Fix the cause before pushing. Do not weaken rules or add suppressions to make lint pass.

## Checking individual files while editing

For quick feedback, pass paths directly to Prettier and ESLint. For example:

```sh
pnpm exec prettier --check src/utils/tagNames.ts src/utils/__tests__/tagNames.test.ts
pnpm exec eslint --max-warnings 0 src/utils/tagNames.ts src/utils/__tests__/tagNames.test.ts
```

Replace both paths with the files you edited. Use ESLint only for files it
covers. The `format:check` and `lint` scripts already include `.`, so adding
paths to them still checks the whole repo. Run both full scripts before pushing.

## Commands

| Area       | Commands                                                                                         |
| ---------- | ------------------------------------------------------------------------------------------------ |
| Install    | `pnpm install`; clean reinstall: `pnpm setup`                                                    |
| App        | `pnpm dev:local`, `pnpm dev:lan`                                                                 |
| PocketBase | `pnpm pb:local`, `pnpm pb:bootstrap:local -- --seed`                                             |
| Checks     | `pnpm typecheck`, `pnpm lint`, `pnpm lint:pb-boundary`, `pnpm format:check`                      |
| Tests      | `pnpm test`; full: `pnpm test:pr`; cloud draft: `pnpm test:cloud`                                |
| Build      | `pnpm build`, `pnpm preview`                                                                     |
| PB types   | `pnpm pb:types`, `pnpm pb:types:local`, `pnpm pb:validate:schema`, `pnpm pb:validate:migrations` |

Local PocketBase: [`docs/pocketbase/local-development.md`](./docs/pocketbase/local-development.md).

### Testing a source edit

While editing, run a known test directly with `pnpm test path/to/file.test.ts`.
If you know the source file but need to find its callers' tests, run
`pnpm test:related src/utils/tagNames.ts` with your source paths. Vitest follows
static imports. Check the selected files and run any missing suites directly,
especially for dynamic imports, shared configuration and backend changes.
Keep the pre-push and full validation requirements below.

## Browser accounts

- **Beta** uses production data. For [read-only reviews](docs/testing-playwright.md#read-only-beta-reviews), use the example account only.
- **Shared Playwright** and [branch previews](e2e/RUNNING-AGAINST-PREVIEW.md#branch-previews) use the [Pangolin dev account](docs/testing-playwright.md#shared-dev-account-and-fixtures).
- **CI and mutation suites** use disposable loopback PocketBase.

Never run suites or seeders on beta or the manual pre-ship preview.

## Draft PRs against dev

For ordinary app and documentation changes, use a draft PR for scoped validation.
Run the pre-push checks above plus `pnpm typecheck` locally on each push.
Open with `gh pr create --draft --base dev`. Report what ran locally and what
CI still needs to prove. [Draft workflow](docs/agents/ci.md#draft-prs-against-dev)

- Before marking ready, require both checks below on the latest commit and
  finish focused local QA for changed UI flows. Fix failures while in draft.
- Run full `pnpm test:pr` locally for changes to CI workflows, test discovery
  or the validation harness. Finish the local PocketBase checks below first
  when applicable. Recheck scope on each push.
- Direct ready-for-review PRs and drafts use the same local checks. Release
  and Codex Cloud procedures stay separate.

## Runtime verification

Run `pnpm qa:runtime` with Chromium installed (`pnpm exec playwright install chromium`).
It builds the app, starts disposable local PocketBase and the app server, signs
in through the UI, and checks note search, photo matching, desktop-to-phone
review and saved images after reload. Both servers stop automatically.
Open `playwright-report/index.html` for screenshots and request counts. Keep
the report and the printed `.tmp/pocketbase-release-qa/` run directory private.

## PocketBase before a PR

For changes to `pb_hooks/`, `pb_migrations/`, or the canonical schema:

1. Run `VALIDATION_BASE_REF=origin/dev pnpm pb:validate:local` on the computer
   doing the work. This boots verified PocketBase binaries and runs the real
   local backend suites before any other validation phase.
2. Inspect the generated `.tmp/local-validation/<run>/report.md` and report
   results to Sarah before opening the PR. Include the machine, comparison
   baseline, changed hook or migration behavior tested, and failures or gaps.
3. Include the local PocketBase results in the PR.
   Never treat hosted Actions as a substitute for this local runtime check.

The local instance may be updated or recreated. The example library can be
seeded with `pnpm pb:bootstrap:local -- --seed-examples`. Synthetic edge-case
fixtures remain required in addition to the shared sample projects.

## Codex Cloud drafts and merge acceptance

In Codex Cloud, run `VALIDATION_BASE_REF=origin/dev pnpm test:cloud` before
opening a draft PR. This reuses the backend, static, unit, React, build and
publication phases. Its report explicitly delegates all six browser phases to
CI; it is not a passing `test:pr` result. Include the exact head/base SHAs and
passed, failed, blocked or not-run outcomes. A cloud limitation may be recorded
as blocked with evidence and the draft opened to obtain hosted proof. This
exception also applies to the local browser requirement above; backend source
changes still require the backend run and its report before a draft.

Before merge, require `CI result` and `Complete PR validation` to succeed on the
latest PR commit. Check the [CI profile](docs/agents/ci.md) for required phases.
Ordinary dev app PRs run browser smoke. Sensitive PRs, releases and manual
runs require the full suite. For release PRs, verify the successful full
`pull_request` CI run targeting `main` for the current head and base. A queue
or dev push check on the same commit cannot establish release readiness.
Require every planned phase to pass. Report
skipped phases accurately. Keep local `pnpm test:pr` and `pnpm pr:create` strict.

`pnpm test:pr:ci` and `pnpm test:pr:checks` together run every `pnpm test:pr`
phase and may run on different computers. The pair counts as `pnpm test:pr`
only when both pass on the same commit and base. Report both results.

`dev` merges through a merge queue. Within a minute of `gh pr merge`, confirm
the PR is queued with
`gh api graphql -f query='{repository(owner:"Interactive-Buffoonery",name:"organized-glitter-web"){pullRequest(number:N){isInMergeQueue}}}'`.
If it isn't, look for unresolved review threads first; one open thread keeps
auto-merge on without queueing the PR.

Workflow trigger changes (`workflow_run`, `schedule`, `repository_dispatch`)
only take effect from `main`. Open a matching PR to `main` in the same session.

For changes to validation orchestration, write regression tests before the
implementation. Verify phase preservation, cloud delegation reporting, failure
reporting, and fail-closed CI aggregation. Use fresh independent reviewers when
available; state when only self-review was possible. Keep runtime data, auth
state, traces, databases and private artifacts out of this public repository
and Actions uploads.

## Code

Conventions: [`docs/agents/code-conventions.md`](./docs/agents/code-conventions.md).

- Keep derived values in selectors and memoized helpers, not extra state.
- Prefer app wrappers in `src/components/ui` over raw third-party primitives.
- Log with `createLogger('ModuleName')` from `@/utils/logger`.
- Surface async errors through notifications or error boundaries.
- Do not add `stores/` for server state.
- Before writing, changing, or reviewing tests, follow
  [`.agents/skills/writing-tests/SKILL.md`](./.agents/skills/writing-tests/SKILL.md).
  When new behavior needs a test, write the test first.
- For date or CSV parsing changes, list the accepted formats and the time and
  zone rules in the PR body, and add tests for impossible dates, month names,
  UTF-16, CR-only lines and ISO offsets before the first review. Cases that
  share an entry point and a behavior go in one table test.
- For import, dedupe or match changes, list the match key and how each part is
  normalized (case, whitespace, accents, units, URL form) in the PR body, and
  add tests for each normalization, plus re-importing an export, before the
  first review. Cases that share an entry point and a behavior go in one table
  test.

## UI

Read `PRODUCT.md`, `DESIGN.md`, and design-system docs before UI work.

- Buttons need `type="button"` unless they submit or reset.
- Check mobile Safari for forms, editors, uploads, and PWA changes.
- Before saying a UI change is done or opening its PR, capture light and 320px
  screenshots and attach them to the PR. Don't wait to be asked.
- Before merging or turning on a feature with approved designs, compare each
  screen with the saved plan and tell Sarah what is missing.

### iOS Home Screen status bar

Run `pnpm qa:pwa:ios` on the Mac hosting the iOS Simulator. It builds once
and serves two temporary previews. Before omits the two Apple status bar
settings. After uses the current build. No account or PocketBase is needed.

Open each printed URL in Simulator Safari. Choose Share > Add to Home Screen,
enable Open as Web App, and name the icons Before and After. Launch each icon
in light mode and capture the same screen. Before has a solid strip above the
logo. After should show the gradient behind the clock with the logo below it.
Check dark mode and reopen After. Remove both test icons and press Ctrl+C.

## PR review

Kody's retrigger is `@kody start-review` (not `@kody review`). It skips stacked
PRs; post it after retargeting.

## Review checklist

Prioritize correctness, auth, privacy, cache invalidation, mobile behavior,
accessibility, and tests for behavior changes.
