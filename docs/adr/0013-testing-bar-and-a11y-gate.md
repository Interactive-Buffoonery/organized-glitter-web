# ADR-0013: Gate PRs on typecheck, lint, unit tests, and accessibility checks

Date: 2026-06-12 (records a bar raised incrementally; written down during the
2026-06 ADR backfill)

## Status

Accepted. Gate implementation refreshed on 2026-10-03. Browser suites cut to
critical journeys on 2026-10-23.

## Context

A solo-maintained app cannot rely on reviewer count to catch regressions; the
validation gate has to do that work. Accessibility in particular tends to decay
silently, and building accessibly is a personal commitment for this project,
independent of audience analysis or compliance pressure.

## Decision

Ordinary changes can open as [drafts](../agents/ci.md#draft-prs-against-dev)
after focused local checks. Full validation must pass before review.
The full local gate, `pnpm test:pr`, runs local PocketBase first, then static checks,
React Doctor, PocketBase schema and upgrade validation, the full Vitest suite,
the production build and bundle budget, publication security, and production
browser smoke with blocking public and authenticated accessibility checks.
Browser tests use disposable PocketBase data and include mobile WebKit.
`pnpm test:release` runs the same browser inventory as the PR gate. `pnpm pr:create` runs the
PR gate before opening a PR. Local commands and Actions share the same phase
commands; see [the CI contract](../agents/ci.md).

Hosted pull-request CI runs static, unit, React, build, budget, and publication
checks as separate jobs, and `Complete PR validation` runs the PocketBase
runtime and browser phases. Report local backend results before opening hook,
migration or schema PRs.

Testing stack and rules:

- **Vitest + Testing Library** for unit and component tests, colocated under
  `src/`; deterministic runs (`isolate: true`, no retries); queries by role or
  label before test IDs.
- **Playwright** for e2e, including dedicated a11y specs and screen-review
  flows; guidance in `docs/testing-playwright.md`.
- Bug fixes and shared-behavior changes require focused regression tests.

Accessibility checks are a first-class, blocking part of the gate, not an
optional audit.

## Rejected Alternatives

### A11y as periodic audit instead of a gate

Audits find decay after it ships. The axe checks are cheap enough to run every
PR, and the commitment is that inaccessible UI is a defect, not a backlog item.

### Full e2e suite as the PR gate

Running a broad Playwright matrix per PR was too slow and too flaky for solo
iteration. The browser inventory is limited to critical journeys and a11y
checks, and release PRs run the same set. Coverage beyond those journeys
belongs in focused unit tests or in a dedicated release gate with its own
fixture.

## Consequences

- Every PR pays the gate cost (minutes), which buys regression and a11y
  coverage no reviewer headcount provides.
- Ordinary drafts can use hosted backend and browser checks without repeating
  the full suite locally.
- Axe-based checks catch mechanical issues (labels, contrast, roles); they do
  not replace manual checks for flow-level accessibility, which stay part of UI
  review (`AGENTS.md` checklist).
- Mobile Safari behavior is an explicit review concern for forms, uploads, and
  PWA changes, since automated coverage there is thinner.
