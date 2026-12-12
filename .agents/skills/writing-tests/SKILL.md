---
name: writing-tests
description: Use before writing, adding, changing, deleting, or reviewing tests in organized-glitter-web (Vitest, Testing Library, Playwright, PocketBase hook and backend suites). Covers "add tests for this", coverage requests, test cleanup, and reviewing the tests in a PR. Decides whether a test is warranted, picks the cheapest layer that can catch the regression, and keeps the suite small.
---

# Writing tests for Organized Glitter web

The unit suite runs on every PR, and the backend and browser suites run on most
of them. A test that protects nothing still costs time on every run, and it
makes the suite look safer than it is.

Counting `it` and `test` declarations in every `*.test.*` and `*.spec.*` file,
the repo had 613 at commit `74b9b924`, right after the October 2026 cleanup in
[#146](https://github.com/Interactive-Buffoonery/organized-glitter-web/pull/146),
and 1,113 at commit `3efc14a6` on `dev` in December 2026. This skill exists to
keep that growth in check.

Your goal is the **fewest tests that would catch a realistic regression**. Zero
new tests is often the right answer. Deleting a test that protects nothing is
as useful as adding one that does.

## 1. Decide whether a test is warranted

Repo rules in `AGENTS.md` decide **whether** to test. This skill decides
**how**. Those rules include the date and CSV parsing cases, the import and
dedupe cases, validation orchestration, and the PocketBase pre-PR run. When a
rule lists required cases, keep every case. Cases that share an entry point and
a behavior go in one table test instead of separate tests.

Section 6 overrides everything else in this skill.

Write no new test for:

- copy, label, or translation changes (update any test that asserts the old
  string, then stop);
- styling, Tailwind classes, spacing, or layout;
- wiring already exercised by a behavioral test: routes, providers, query keys,
  re-exports;
- config, constants, and type-only changes;
- a service call that passes arguments straight through with no branching.

When you add no test, give a one-line reason in the PR description (see the
report below). Don't add a filler test to satisfy a checklist or a reviewer.

## 2. Name the regression

Before you keep a test, write one sentence naming a realistic code change that
would make it fail and that no existing test already catches.

1. Search first. Grep `src/`, `test/pb-hooks/`, `e2e/`, `scripts/__tests__/`,
   and the backend suites that the `pb:test:*` entries in `package.json` run,
   for the component, hook, service, or collection you are touching. Read what
   you find.
2. Write the sentence. Good: "If `validateProjectData` stopped rejecting
   2026-02-30 as a purchase date, an import would save an impossible date."
   Bad: "Tests that the form renders."
3. If an existing test already catches it, extend that test or leave it alone.
   The example above is already covered in `csvValidation.test.ts`. Another
   impossible date that should be cleared and reported the same way gets a new
   row in that table, not a new test.

**No sentence, no test.**

Cover the main success path plus one to three high-impact flows. A flow is high
impact when it is one of these:

- losing or corrupting a crafter's data: save, delete, import, export, archive
  restore;
- auth, session, or account deletion;
- privacy: secrets, analytics consent, other users' records;
- the bug being fixed;
- the main error a caller actually handles.

Skip extra empty-input, boundary, and odd-format variants unless one of them is
the bug or a repo rule requires it.

## 3. Pick the cheapest layer that can catch it

| What changed                                   | Where the test goes                                                                            |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Pure logic: parsers, selectors, utils, schemas | Plain Vitest. No render.                                                                       |
| Component or hook behavior a user can see      | `renderWithProviders` from `@/test-utils`, `userEvent`, role and label queries                 |
| PocketBase rules, hooks, migrations            | Extend the matching `pnpm pb:test:*` script, which runs a real PocketBase                      |
| Pure helper logic inside a hook file           | The `test/pb-hooks` `node:vm` harness                                                          |
| Cross-page flows, mobile Safari, PWA           | Extend an existing Playwright spec. Add a new spec only when no existing one covers that area. |

Test each behavior at one layer only. If a Playwright spec or a real-backend
suite already proves it, don't add a mocked unit test for the same thing.

## 4. Keep mocks rare

A test that mocks its collaborators mostly tests the mocks. The heavy-mock page
tests already in `src/pages/__tests__/` are not a pattern to copy.

- **Don't add a new `vi.mock` of an app module** (`@/hooks/*`,
  `@/services/*`, `@/components/*`). Render through `TestWrapper` and drive
  the real hook or component instead.
- **Accepted seams**, each with a one-line reason in the test:
  - `@/lib/pocketbase`, the network boundary, with responses shaped like real
    PocketBase records;
  - the clock, through `vi.useFakeTimers()` and `vi.setSystemTime()`;
  - browser APIs that jsdom lacks;
  - `@posthog/react` and other third-party SDKs;
  - narrow injected runners in script and security checks, such as the command
    runner that proves a password never reaches process arguments.
- If you think you need any other double, stop and ask Sarah. Name the
  collaborator and say why the real one can't run. In a non-interactive run,
  don't write the test. List it under "Not written (needs a mock)".

## 5. Write it well

- Query by role, label, or text. Don't use `querySelector`, `className`, or
  `toHaveClass` unless the class is the behavior.
- Assert exact values with `toBe` or `toStrictEqual`. Use `toEqual` only to
  compare objects by value on purpose.
- When you check a call, use `toHaveBeenCalledWith(...)`, then also assert the
  result the user sees. A bare `toHaveBeenCalled()` proves almost nothing.
- Use literals for expected values. Don't recompute them with the helper under
  test.
- Test one behavior per test. Put near-identical cases in one `it.each` table
  of three to six rows, one row per distinct outcome.
- Don't wait for real time to pass. Use `findBy*` or `waitFor` for UI, and
  fake timers for code that depends on time.
- In Playwright, wait for the page's data before you assert scroll position,
  and act on a toast in the same step that waits for it to appear. Its
  timeout can close it before a later step runs. Both caused WebKit-only
  failures on [#309](https://github.com/Interactive-Buffoonery/organized-glitter-web/pull/309).
- Don't commit `it.skip` or `it.todo`. Delete the test, or fix it.
- Don't read app source and match its implementation text. Two exceptions
  are fine: the `test/pb-hooks` harness, which loads hook files into `node:vm`
  to run them, and checks on files whose text is the contract, such as
  workflows, `package.json` scripts, and validation config.
- For a bug fix, write the regression test first and watch it fail.
- **Prove every kept test can fail.** Break the line it protects: flip the
  condition, return early, or delete the guard. Confirm the test fails, then
  revert. If it still passes, tighten it or drop it.

## 6. Never cut these without an equal replacement

This section overrides the rest of the skill. Before you delete, merge, or
weaken a test in these areas, name the test that still protects the same path
with an equal or stronger assertion. If you can't, keep it:

- secret handling anywhere: credentials kept out of logs, URLs, and process
  arguments, CORS, and log redaction, including checks in `scripts/`;
- destructive writes: deletes, atomic project deletion, and rollback after a
  failed write;
- any path that could lose or corrupt a crafter's data;
- auth, session expiry and renewal, and account deletion;
- analytics consent;
- import and export round trips, and archive restore;
- PocketBase collection rules and migrations.

## 7. Check before you push

1. List the distinct failures your new tests catch. If several tests catch the
   same failure, merge or drop them. A small guard can still need several
   cases when each catches a different failure.
2. Scan your added lines:

   ```bash
   git diff origin/dev...HEAD -U0 -- '*.test.*' '*.spec.*' 'scripts/test-*.mjs' 'scripts/run-*-tests.mjs' | grep '^+' \
     | grep -nE 'vi\.mock\(|toHaveBeenCalled\(\)|\.toEqual\(|toBeDefined\(\)|querySelector|\.(skip|todo)\(|readFileSync'
   ```

   Fix each hit, or keep it with a specific one-line reason in a comment.
   "Needed" is not a reason.

3. Run the checks `AGENTS.md` requires.

## 8. Reviewing or cleaning up existing tests

- **Reviewing a PR:** apply sections 1 to 5 and report findings. Don't edit.
- **Cleanup PR:** delete a test only when another test that actually runs
  protects the same path with an equal or stronger assertion, or when the test
  can't fail (for example, it only checks a mock). Respect section 6. Keep
  cleanup PRs separate from feature PRs.
- Don't edit tests you didn't write in a feature PR. Mention serious problems
  in your report.

## 9. Report

```
### Tests
**Kept**
- `file.test.ts` > `does X`: catches <regression>; fails when <line you broke>

**Dropped or merged**
- `does A`, `does B` merged into one `it.each` table (same branch)

**Mocks**
- none | `@/lib/pocketbase`: <why>

**Not written (needs a mock)**
- <test>: needs a double for <collaborator>

**PR Testing line** (when no tests were added)
No new tests: copy-only change. Existing tests updated for the new label.
```
