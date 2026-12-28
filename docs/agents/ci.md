# Continuous integration

Every PR and merge group runs static checks, all unit and server tests in two
parallel shards, the production build, bundle budget and publication security.
React Doctor errors fail `CI result`; warnings do not. The scope job chooses
additional checks.

| Change                             | Dev PR        | Dev merge queue |
| ---------------------------------- | ------------- | --------------- |
| Documentation or unit tests only   | Base checks   | Base checks     |
| Managed smoke specs or inventory   | Browser smoke | Browser smoke   |
| App shell or service worker        | Full suite    | Full suite      |
| Ordinary web app                   | Browser smoke | Base checks     |
| Backend or sensitive app paths     | Full suite    | Backend         |
| Blog and shared blog entry points  | Full suite    | Full suite      |
| CI, tooling, unknown or empty diff | Full suite    | Full suite      |

Markdown at the root or under `docs/` and `e2e/` uses base checks, including
PocketBase documentation. Colocated TypeScript unit tests under `src/` run
in the unit shards. Other changed files still determine the extra checks.

Changes to specs in `browserSpecInventory.pr` or to the managed test ID list
require browser smoke on both commits. If the queue also needs backend
validation, it runs the full suite. Fixtures, discovery rules and unlisted
specs keep full validation. The full suite runs the managed smoke inventory.
Run affected specs outside that inventory separately.

Browser smoke always runs with the Overview layout suite (`pnpm qa:overview`).
It checks touch gestures and layout with fixture data and needs no PocketBase.

The full suite includes backend validation, built app, browser smoke, Overview
layout, protected files and blog browsers. Release PRs, main, manual runs and
dev pushes without a matching queue receipt always run the full suite.
`Complete PR validation` requires exactly the planned phase outcomes.
`CI result` requires all expected jobs. A scoped green check only proves that
profile.

## Nightly dev checks

At 08:17 UTC the default branch checks the current dev SHA against the most
recent successful CI dispatch on dev. All dispatches run the full suite. When
the SHA differs, the scheduler dispatches CI on dev using that previous SHA
as the comparison base, or the default branch SHA on the first run. Failed
runs leave the previous success in place so the next night retries. The
scheduler needs Actions write access only to dispatch CI. It checks out no
code. Dispatches have separate concurrency from pushes and cannot request
a beta deployment. Check the dispatched CI run for the regression result.

## Draft PRs against dev

Use the [local checks and exceptions](../../AGENTS.md#draft-prs-against-dev)
before pushing. Open an ordinary change as a draft once those checks pass.
Batch related fixes because every push replaces the previous PR run.

1. Check that the CI run started for the draft head. The pull request workflow
   runs on opening and new commits. Only pushes to dev can reuse queue results.
2. While CI runs, exercise changed UI flows locally on a production build with
   disposable data. Check mobile WebKit where relevant. For uploads, choose a
   real fixture file and verify the saved image after reload. Record the result
   and any gaps. Smoke tests cover only selected journeys.
3. Check the latest commit for successful `Complete PR validation` and
   `CI result`. Keep the draft open if either is missing or if any required
   phase failed, was skipped or was cancelled. Investigate failures locally.
   A new push needs fresh results. Mark ready only after CI and focused QA pass.

Hosted results cover the selected profile for drafts. Report them separately
from local checks. The merge queue still validates the combined change.

## Cloud drafts and complete validation

```bash
VALIDATION_BASE_REF=origin/dev pnpm test:cloud
```

This cloud profile runs backend, static, unit, React, build and publication
checks. It writes `summary.json` and `report.md` under ignored
`.tmp/local-validation/<run>/`, including source/base identity. Every browser
phase is explicitly `delegated-to-ci`, never a local pass. A successful cloud
run says `cloud-checks-passed`; complete PR validation remains unestablished.
Failures stop execution and remaining executable phases say `not-run`.

After cloud checks, open a **draft** PR against `dev` with exact head/base SHAs,
local results and limitations. If the cloud environment blocks a check, include
the evidence and mark it blocked; the draft may obtain hosted proof. Backend
source changes still require running and reporting the local backend profile
before a draft. `pnpm test:pr` and `pnpm pr:create` remain strict.

`pnpm test:pr:checks` runs the static, unit, React, build and publication
phases that `pnpm test:pr:ci` leaves out. The two commands together equal
`pnpm test:pr` when both pass on the same commit and base, so the browser-free
half can run on a second computer. Its report marks the other phases
`delegated-to-ci-profile`.

Hosted jobs install Node from `.nvmrc` (24.x), pnpm from `packageManager`
(11.1.3), and frozen lockfile dependencies with the existing setup action and
provenance policy. `Static checks` verifies the lockfile policy. The unit,
React, publication and backend jobs set `verify-lockfile: false` and rely on
that required job. They also set `cache-mode: read`, so only jobs that verify
the lockfile can save the dependency cache. Browser jobs verify it themselves
because their container uses a separate cache.
Browser jobs use the official Playwright image resolved by digest for the
locked Playwright version. The image already includes Chromium, WebKit, and
their system libraries. Each browser job allows Git to read its mounted
checkout. The backend phase runs directly on Ubuntu.
Validation extracts the checksum-verified PocketBase binary with Node and
boots a disposable instance with synthetic fixtures. The strict local gate executes, in order:

1. Backend, including schema, migrations, baseline upgrade and runtime suites.
2. Static, unit/server, changed-source React, build/budget and publication checks.
3. Not-found, PWA navigation, cold-load, browser smoke, Overview layout,
   protected-file browser (Chromium and WebKit), and blog browser.

A failure leaves subsequent phases not-run. Fix infrastructure defects and
rerun affected checks; report genuine application failures separately. The
historical PR 91 startup `page.unrouteAll` timeout is not assumed fixed: compare
any recurrence on head and the exact `origin/dev` baseline.

Require `Complete PR validation` and `CI result` before merge. Hosted jobs
check out the PR head and use the event base SHA for comparisons.

The `dev` merge queue runs the same workflow on `merge_group` events. Each queue
run compares the queued commit with the queue base SHA, so it checks a PR
together with `dev` and every PR ahead of it. A normal `dev` push can reuse a
successful run of this workflow for the same head and comparison base. CI runs
every check when the receipt is missing, expired, or differs from the push.
For a matching receipt, the publication job reports the verified queue run
instead of rebuilding and rescanning the identical head and base.
The push still reports its own `Complete PR validation`, `CI result`, and
`Publication security`. The Spacefast preview gate verifies the last two
checks on the exact current `dev` commit.

Actions uses ordinary `pull_request` semantics, read-only contents permission,
no persisted checkout credentials, bounded timeouts and cancellation of
superseded PR runs. The scope job also has read-only Actions permission to
look up merge queue runs and receipts. No privileged PR-code trigger or production service is
used. CI publishes sanitized phase summaries and a two-day merge queue receipt
containing the branch name and two public commit IDs. Databases, authentication
state, traces, images, runtime logs and private files stay on the runner. Keep
local reports private unless reviewed for publication.

`pnpm test:release` and `pnpm test:pr` run the same managed browser suite.
After backend passes, local gates may write the advisory [native sync report](../native-sync-report.md);
it is skipped in CI. Passing these checks does not deploy, release, certify
provider settings or validate hosted production hooks and migrations.

## Event comparisons and scope

Pull requests compare the checked-out head with the event's exact base SHA by
using a merge-base diff. Pushes compare the pushed head with the event's exact
before SHA. If a force push makes a nonzero before SHA unavailable locally, the
scope job fetches that exact commit and fails closed if it cannot. It never
substitutes a different reachable commit.

An all-zero push before SHA means GitHub created a branch. That case selects the
full suite and compares with the populated public extraction revision
`04789b9d000e6eb1390ca2a6ae60f855a3b1fca6`. It does not claim that the new
branch previously deployed that schema.

The scope job exports the event comparison baseline for React review and the
complete PR validation job. Scheduled and manual runs execute the same full gate.

Branch protection and fork execution must be verified separately by an owner.
Passing checks do not prove official provider, mail, backup, or deployment gates.

## Publication security

`Publication security` runs on standard GitHub-hosted Ubuntu runners without
service credentials. The installed Husky pre-push hook rejects private runtime
files and scans Git history before upload. `pnpm test:publication` installs
Gitleaks 8.30.1 from its
[official releases](https://github.com/gitleaks/gitleaks/releases/tag/v8.30.1)
and verifies the platform archive checksum. A missing or unverifiable scanner
blocks publication validation. The history scan covers `HEAD` and every branch,
remote and tag. It leaves out the private checkpoint commits T3 Code keeps under
`refs/t3/`, which are never published.

Unless reusing queue evidence, the CI job builds the website, enforces the bundle budget, then checks all
available Git history, the clean tracked tree, and the generated website.
Gitleaks 8.30.1 is pinned and its download checksum is verified. A missing
scanner, unavailable clean tracked-tree archive, missing build output, or
incomplete Git history fails the job. Scanner output is fully redacted. This job
does not upload source, databases, auth state, traces, or scanner reports as
artifacts.

`node scripts/check-publication-files.mjs` rejects runtime databases, backups,
auth state, private keys, and environment files in tracked paths or history.
It also checks historical Git blobs for the SQLite header, including renamed
or deleted databases. Shallow history fails the check. Public schema JSON,
JavaScript migrations, and the two reviewed environment examples remain source.

`.gitleaks.toml` retains the default scanner rules. Exceptions match only two
synthetic logger-test values at their exact source path and a verified PocketBase
SDK identifier sequence in its generated sourcemap. Review changes to this file
and security workflow steps before merging. A passing scanner is not proof that
all private data or third-party assets are safe to publish.

## Bootstrap and default branch transition

The empty public root has no React source to compare. For that first PR only,
the blocking changed-source review uses the initial public extraction revision
`30aebeccf408ce7aa2cb3fdea55e06de1d838ecc`. The runner verifies it is an ancestor
of HEAD. Subsequent PRs use the event's actual target base. No rules are disabled.

Only a commit with an empty tree and no parent receives the React and PocketBase
bootstrap exception. A commit that deletes an existing tree remains a normal
comparison base. The populated broad comparison revision is separate from this
empty-root exception.

As observed on 2026-10-03, the remote has no `dev` branch and its symbolic
default still identifies `bootstrap/public-extraction`. The workflow does not
create branches or change repository settings. Until the owner creates `dev`
from the accepted post-bootstrap history and chooses the intended default
branch, pull requests targeting `main` receive the full release selection.
Branch protection changes remain a separate owner operation after `CI result`
has run successfully on the installed workflow.

The whole initial extraction was also scanned: React Doctor reported ten errors
in unchanged code (nine ref writes during render and one effect-cleanup warning).
The latter hook already clears its timer and removes its event listener in its
cleanup. Ref writes in crop/avatar reset handling, editor callbacks, offline
checks, mystery reveal state, and render telemetry need a separate correctness
review. This baseline does not claim those findings have been fixed.

Follow-up: [INT-1208](https://linear.app/interactive-buffoonery/issue/INT-1208/review-react-lifecycle-findings-from-public-extraction).

## Dependency security reports

The scheduled dependency workflow reports both production and development
advisories. Do not disable pnpm's release-age or trust-downgrade protections to
refresh the lockfile. Security refreshes preserve compatible major versions.

On 2026-10-03, the available brace-expansion, fast-uri, serialize-javascript, and
DOMPurify fixes were applied. The production audit then reported no advisories.
The full audit retained two high entries with no published upstream fix:

- `http-cache-semantics@4.2.0` was patched locally. The later Astro update moved
  it to 4.3.0, which fixes the reported issue, and removed the patch. Astro uses
  this package only to cache optimized remote images during a build, a feature
  the blog does not use. Version 4.3.0 can still cache an image whose `Vary`
  header lists `*` with other values. Review this before enabling Astro remote
  images.
- `braces@3.0.3` is used by the development-only ts-prune tool. No deployed
  request path supplies its glob patterns. The nested-pattern denial of service
  remains a tooling follow-up until a patched version is published.

Open entries remain visible in the audit report. This does not certify provider
settings or production behavior.
