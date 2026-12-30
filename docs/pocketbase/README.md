# PocketBase Schema History

For local app development without production data, use
[`local-development.md`](local-development.md).

For PocketBase JSVM hook development, route-scope gotchas, local hook testing,
and production upload cautions, use [`hooks.md`](hooks.md).

For the native app's complete owner-scoped snapshot and idempotent existing-record
edits, use [`mobile-sync.md`](mobile-sync.md).

This repo keeps PocketBase schema history in two separate places:

- `pb_migrations/` contains deployable migrations only. Files in that directory are
  executable PocketBase migration steps and should be safe to upload and run.
- `docs/pocketbase/migration-archive/` contains historical generated migrations for
  reference. Files in the archive are not deployment inputs.

## Rollback safety policy

Deployable migrations must be safe to upload and run against production-like
data. A migration `down` function must not silently delete user-entered data.

If rolling back would drop user-entered fields, collections, files, taxonomy,
relations, or preferences, the `down` function must throw an explicit error
instead of performing the destructive rollback. Production recovery for a
destructive schema mistake should be a backup restore or a purpose-built forward
migration, not a silent `migrate down`.

Rollbacks that only remove indexes or restore access rules are allowed when they
do not delete records, files, relation values, preferences, or expose cross-user
data. Local-only resets should use `pnpm pb:bootstrap:local -- --seed` or a
local schema import instead of relying on destructive down migrations.

Run the static migration safety check before deployment:

```bash
pnpm pb:validate:migrations
```

## SFTP migration deploys

Finish every deploy with the [post-rollout check](hooks.md#after-every-production-rollout).

For INT-1084, deploy the two dashboard-generated revision field migrations
(`1790568959_updated_projects.js` and
`1790568959_updated_coloring_books.js`) before the revision and coloring hook
changes. Deploy the web build only after both migrations and hooks are active.
Existing rows read as revision zero; later project or coloring book record saves
and direct tag-link changes increment it. Derived sort-proxy SQL maintenance does
not change the revision. Older clients may omit the expected-revision header and
remain writable. Web edit forms send `X-OG-Expected-Revision`; when their tag
selection changed, they also send `og_tag_ids` as a JSON array string in the
update body. The hook validates at most 1,000 IDs and 1,000 link changes, then
saves the parent and links in one transaction. Keep `tag_revision_helpers.js`
with the revision and coloring hooks when deploying; the hooks must never run
against a schema without the new fields. Both request hooks load the shared
guarded-update handler inside their callbacks. It validates the expected
revision and owner, saves the parent and tags, and restores the request app
after the transaction. Header-free coloring book updates also use this
transaction so page cleanup remains atomic; header-free project requests
continue directly.
Rehearse this order on a disposable or production-like copy and verify a
header-free update, an accepted guarded update, and a stale HTTP 409 before
releasing the web build. Do not roll back the fields after writes because doing
so would erase revision history.

Deploy the updated `coloring.pb.js` before the web build that offers guarded
page status Undo. Undo sends the saved page's `updated` value in
`X-OG-Expected-Page-Updated`. The hook checks it in the same transaction as
the write and returns HTTP 409 if the page has changed. Ordinary page edits
omit the header. This check requires no migration. Upload
`coloring_helpers.js` before `coloring.pb.js`; page and book saves fail without
it.

PocketBase migrations are deployed by explicitly selecting the migration files for
the current change, uploading only those files over SFTP, and then running the
PocketBase migration command on the target environment.

Do not sync or upload the whole `pb_migrations/` directory unless the target
environment's migration history has been reconciled against every file in that
directory.

Production applied the changes in `1778500000_add_users_coloring_walkthrough_seen.js`,
`1778600000_int_306_stats_native_readiness.js`, and
`1778700000_randomizer_spins_owner_update_rule.js` under other filenames.
Replaying them would fail on duplicate stats indexes and replace the verified
`coloring_page_progress_notes` rules and the `randomizer_spins` update rule.
`1778499999_skip_already_applied_legacy.js` runs first. It checks each file on
its own and records it in `_migrations` only when that file's effects are
already present: the walkthrough field, the five stats indexes with verified
progress-note rules, or a verified `randomizer_spins` update rule. Files whose
effects are missing still run, so fresh installs run all three as before.
The guard records them as the oldest history, so `migrate down` of later files
never reaches their down steps. Rolling back past the oldest history is not
supported, because their down steps would restore the old public rules.
No manual `_migrations` edit is needed.

`1792500000_restore_verified_rules.js` is a second safety net. It restores the
canonical rules only where the weakened values landed. Both rollbacks are
no-ops so they can never reintroduce weaker rules. `1792600000_projects_color_count_min_zero.js`
lowers `projects.color_count` min from 1 to 0 to match the schema JSON.
`pnpm pb:test:legacy-migration-guard` and `pnpm pb:test:restore-verified-rules`
cover these cases.

For INT-1081, deploy these six protected-file migrations in this order only
after the token-capable web release is live. The web release works before the
migration, but old tokenless URLs still work until these migrations run. No iOS
app has been released yet; validate the compatible native build before its
first release:

- `pb_migrations/1790268548_updated_users.js`
- `pb_migrations/1790268597_updated_projects.js`
- `pb_migrations/1790268631_updated_progress_notes.js`
- `pb_migrations/1790268632_updated_coloring_books.js`
- `pb_migrations/1790268634_updated_coloring_pages.js`
- `pb_migrations/1790268635_updated_coloring_page_progress_notes.js`

After the recovery-capable web build is live and the six fields are protected,
deploy PR 292's
`pb_migrations/1790268636_rotate_users_file_token.js` as the seventh step to
revoke previously issued file tokens. That rotation does not change login
tokens. Do not run it before the six protection migrations. These are the seven
selected deployment files; do not upload the entire migration directory.

The six field migrations were generated by the local PocketBase 0.40.4 Admin
Dashboard and retain the existing field IDs, positions, file limits, and MIME
types. Their rollback refuses to make private files public again. The rotation
also refuses rollback because an old signing secret cannot be restored safely.

Before deployment, confirm the target PocketBase version and six field
definitions and View rules against the committed schema; reconcile its
`_migrations` history with the seven filenames. Confirm a restorable database
and file-storage backup, the storage endpoint policy, cache headers, and CDN
behavior for tokenized originals and thumbnails. Rehearse against a production-
like copy. After deployment, check all six original and thumbnail URLs using
owner, other-account, missing, malformed, expired, and old file tokens; verify
existing files and uploads still work and an existing login refreshes. Do not
roll back by clearing `protected`: that would restore public URL access.

The repeatable local upgrade check seeds existing records and file bytes in a
disposable pre-change PocketBase database, applies the six migrations, and
checks ownership for all six fields plus already-protected color-reference
photos. It checks upload, replacement, and deletion after protection. The
optional rotation path tests the seventh step on that same data:

```bash
pnpm pb:test:protected-file-upgrade
pnpm pb:test:protected-file-upgrade -- --rotation-migration=/path/to/1790268636_rotate_users_file_token.js
```

The first command is part of `pnpm test:pr` and the local backend validation phase. It applies
the seventh migration automatically once that file is committed in PR 292.
Until then, the second command is a local combined rehearsal using PR 292's
migration file from another worktree. It checks that the old owner file token works after the six
protection changes, proving the View rules enforce ownership independently of
rotation, then that rotation revokes it. Neither check inspects live storage or
cache/CDN behavior.

The rotation generates a new users file-token secret on the target server; no
local secret is committed. PocketBase still evaluates collection View rules on
each protected-file request. The current web client requests a fresh token
after a private image fails and retries that image once. Older open tabs may
need a later reload to pick up that recovery code; let users save forms first.
Run `pnpm test:protected-file-rotation-browser` for the disposable active-session
Chromium and mobile WebKit check. It is required by `pnpm test:pr` and CI.

For the coloring book page branch, the deployable migrations are:

- `pb_migrations/1778100000_cleanup_coloring_book_options.js`
- `pb_migrations/1778200000_create_coloring_tags.js`
- `pb_migrations/1778300000_allow_non_mystery_coloring_books.js`

For the randomizer refresh branch, deploy:

- `pb_migrations/1778500000_add_randomizer_next_up.js`
- `pb_migrations/1778500100_allow_one_item_randomizer_spins.js`

## Coloring book schema notes

`coloring_books.is_mystery` is optional in PocketBase so records can represent
standard coloring books as well as mystery coloring books. App code should still
send an explicit boolean when creating or updating books:

- `false` means a standard, non-mystery coloring book.
- `true` enables mystery-page reveal behavior.
- omitted or legacy missing values should be treated as non-mystery at app
  boundaries.

When changing this field, update the deployable migration, the committed schema
snapshot, and the generated TypeScript contract together. The current app
service default lives in `src/services/pocketbase/coloring.service.ts`.

## Generated TypeScript contract

`src/types/pocketbase.types.ts` is the generated app contract used by TypeScript.
It should stay committed, but it is not a complete schema backup and does not
replace either deployable migrations or archived schema history.

## Coloring page progress note indexes

Deploy `pb_migrations/1788654277_updated_coloring_page_progress_notes.js` with
the note retrieval changes. The page-leading index supports latest-note and
archive duplicate checks for one coloring page. The user-leading index supports
the descending `date`, `created`, and `id` cursor used by the coloring notes
feed. Keep both indexes aligned with the committed collection schema.

## Dashboard settings JSON fields

`GET /api/randomizer/pins` reads ordered `targetType:id` keys from
`user_dashboard_settings.randomizer_pins`. Until the first edit, it reads
legacy `randomizer_next_up` picks newest first. POST sends `previous` and
`next` arrays. A stale order returns 409. An empty saved array stays empty.
Older clients can still edit their per-mode picks independently. Only a GET
404 selects legacy per-mode editing without reordering. Other errors leave
the list unavailable. Deploy the migration before the hooks. Home pins use
a separate field.

`user_dashboard_settings.user` is unique because all settings fields share one
row. Deploy `pb_migrations/1788705263_updated_user_dashboard_settings.js` only
after confirming there are no users with duplicate settings rows. The migration
fails without changing records when duplicates exist because their
`vertical_enabled` history cannot be merged safely from row-level timestamps.
The service recovers a concurrent first-write conflict by loading the row that
won creation and applying the other field-specific update.

`randomizer_spins.selected_count` allows a minimum of `1` so a one-target pool
can still produce a durable spin-history record.

## Native artwork thumbnails

Deploy `pb_migrations/1790500000_add_native_artwork_thumbs.js` to add
`480x600f` and `960x1200f` (4:5 thumbnails that fit without cropping) to `projects.image`,
`coloring_books.cover_image`, `coloring_pages.photos`, `progress_notes.image`,
and `coloring_page_progress_notes.image`. All existing sizes remain available,
including `300x200` and `600x400` on `projects.image`.

Native clients can request `?thumb=480x600f` or `?thumb=960x1200f` with the
existing protected-file token. Unlisted sizes such as `320x420` still return
the original file. Originals, web requests, access rules, and older clients
remain unchanged. Rollback removes only the two new sizes from these fields.

PocketBase thumbnails only JPEG, PNG, GIF (first frame), and WebP, so HEIC and
HEIF uploads keep returning the original at these sizes. The rollback deletes
no originals: removed sizes fall back to the original file like any unlisted
size.

## Account deletion

See [the account deletion contract](account-deletion.md) for fresh authentication,
retry behavior, vendor cleanup and release gates.

### Page tags and automatic collections

Before serving this web build on any backend, back up the database and hooks,
apply `1798800000_page_tag_rules.js`, and install `collection_rules.js`,
`collection_rules.pb.js` and `taxonomy_deletion_guard.pb.js`. Verify the
authenticated tag-restore, collection-matches and page-tags routes, page
search and ZIP export. Beta shares the production backend. Keep the existing
web build until those checks pass. Dropping the new relations loses user data.
