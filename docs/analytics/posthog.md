# PostHog Analytics

Status: active guidance for INT-202 and future analytics changes.

Proposed reporting definitions: [Reporting specification v1](reporting-v1.md).
Offline validation: [Safe symbolication smoke](symbolication-smoke.md).
These plans do not apply live PostHog configuration.

## Current integration

- Provider: `src/components/AnalyticsProvider.tsx`
- Lifecycle hook: `src/hooks/useAnalytics.ts`
- Event registry: `src/services/analytics-events.ts`
- Escape hatch: `src/services/analytics-escape-hatch.ts`
- Coloring property helpers: `src/services/coloring-analytics.ts`
- Privacy disclosure: `src/pages/Privacy.tsx`
- Ordinary web build context: [metadata and web/native naming contract](web-context.md)

## Privacy contract

Organized Glitter uses explicit analytics only. Do not enable autocapture, session recording, or
console-error capture without a separate privacy review.

Allowed properties:

- booleans
- enum/status values already visible in app controls
- counts
- buckets
- route templates
- non-identifying surface names
- durations

Do not capture:

- project, book, page, company, artist, tag, publisher, illustrator, or medium names
- notes, descriptions, URLs, image URLs, file names, or search terms
- auth tokens, reset tokens, email verification tokens, or full URLs containing secrets
- PocketBase record IDs unless there is a separate documented reason
- email addresses, display names, IP-derived fields, or payment details

## Route privacy

Route analytics must call `sanitizeAnalyticsPath()` before capture. The helper removes query
strings and hashes, redacts known auth-token routes, and replaces project, book, and page IDs
with route parameters. The final event sanitizer also applies this to SDK-added URL and path
properties. It strips `title` and `$title` from pageviews because document titles can contain
user-entered project and book names. Navigating between different records still captures each pageview even when their
route template is the same.

The provider waits for account deletion recovery before initializing the shared SDK.
The beta site also waits for Continue. Lifecycle captures wait for the initial auth check
and account identity before sending session context and the initial pageview. Restoration
is not a sign-out. Component error boundaries send fixed component labels instead of project IDs,
image URLs, or image alt text.

## Event naming

Use snake_case names in `AnalyticsEvent`. Prefer past-tense product events:

- `project_created`
- `dashboard_search_performed`
- `coloring_page_status_changed`

Do not inline new event strings in components or hooks. Add the name to
`src/services/analytics-events.ts` first.

## Escape hatch

Use `capture()` from `src/services/analytics-escape-hatch.ts` only where React hooks cannot run,
such as global error handlers, route error boundaries, and mutation hooks outside component event
handlers. The escape hatch accepts only registered `AnalyticsEvent` values.

## Pre-React bootstrap failure

When the Vite app never mounts, `AnalyticsProvider` and the escape hatch are unavailable. The
static recovery surface (`#app-error` in `index.html` / `about.html`) still needs a product signal.

Approach:

1. Vite `transformIndexHtml` injects `window.__OG_PUBLIC_ANALYTICS__` with the public
   `VITE_PUBLIC_POSTHOG_KEY` and host (`/glimmer` in production builds; `VITE_PUBLIC_POSTHOG_HOST`
   or `https://us.i.posthog.com` in development). Same public key pattern as the React SDK; no
   private tokens. The config also carries the build identifier as `release`.
2. `public/js/bootstrap-analytics.js` posts `bootstrap_failure_shown` with `navigator.sendBeacon`
   (fallback `fetch` + `keepalive`) to `{host}/e/`.
3. `public/js/loading.js` calls that helper after displaying recovery, with a low-cardinality
   `reason`: `module_resource`, `startup_timeout`, or `runtime_error`.
4. If a real page becomes ready after recovery was displayed, the shell sends
   `bootstrap_recovered` once, with the original failure reason. This covers recovery in the
   same document only. A retry that reloads the page does not emit this event.

Both events include the release, environment (`production`, `preview`, `local`, or `other`),
browser family, route category from a fixed allowlist, online state, service-worker control,
the browser's automation flag, and milliseconds since the bootstrap analytics script started.
The Railway and Spacefast preview hostnames both report `preview`.
These are diagnostic signals, not proof of a network connection or a human visitor.
Diagnostic properties exclude raw user agents, URLs, record IDs, failed filenames, and
exception text. Signed-in shell events always use the separate anonymous
`og_bootstrap_anon_id`, never the stored SDK identity or PocketBase user ID. This preserves
release, route, and browser diagnostics while dropping linkage to the identified account or
PocketBase ID. The anonymous ID is stable per browser, shared by accounts on that browser and
the signed-out fallback. Repeated failures from one browser are still correlated, and timing
correlation with later identified events is possible.
Signed-out events reuse the stored SDK identity only when it is anonymous (no `$user_id` or
identified `$user_state`), otherwise the separate anonymous ID stored in the browser.
Do Not Track applies to both events. Signed-in startup capture requires a remembered, confirmed
opt-in for the same account ID in saved PocketBase auth (`record.id`, or legacy `model.id`).
Missing, corrupt, mismatched, opted-out, or unreadable signed-in consent suppresses capture.
Signed-out capture honors remembered account opt-out and the legacy browser opt-out.
The startup failure reporter skips both events while any deletion marker is present.
Rejected fallback requests are handled locally.

Review these events alongside Error Tracking. They are custom events, not `$exception` issues.
Older bootstrap events lack browser and environment context. PostHog's `Automation` label with
`no_user_agent` is not evidence that those failures came from tests. Keep them in failure
reviews until other evidence establishes their source. Distinct analytics identities are not
necessarily distinct people. The payload cannot establish the HTTP status or failed dependency
behind a module resource error.

Do not route this through `analytics-escape-hatch` or `posthog-js`. Keep stacks in `console.error`
only; the recovery UI must not render `#error-details` or raw exception text.

## Server failure signals

PocketBase hooks report failures that never reach the browser's error handlers. Code:
`pb_hooks/posthog_reporter.js`, `pb_hooks/record_request_observer.js`.

| Event                   | Sent when                                                                                                                             | Properties                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `server_request_failed` | A record API request ends with a 5xx, or with a hook crash that PocketBase returns as a 400 (for example "Failed to create record."). | `route`, `collection`, `status`, `error_class` |
| `server_cron_failed`    | `account_deletion_reminder`, `apple_grant_revocation` or `completed_account_deletion_retention` throws.                               | `job`, `error_class`                           |

Every event also carries `environment` (`production`, `preview`, `local` or `other`). `route` is
the matched pattern, such as `POST /api/collections/{collection}/records`, never the request
path. `collection` is the resolved collection name. `error_class` is a standard script error
class (`TypeError`, `GoError` and so on) or `Error`; messages are never sent. Events use `distinct_id: "server"`
with `$process_person_profile: false` and GeoIP disabled, so they carry no user, record,
email or request data and are not linked to any person.

Requests are observed from the record create, update, delete, list and view request hooks.
A global `routerUse` middleware is not used because it would hold a JS VM for every open
realtime connection. Custom routes, auth, file and batch requests are not covered.

PocketBase loads hook files in no fixed order, and handlers run in the order they were bound.
Every hook file that binds a record request hook must start with
``require(`${__hooks}/record_request_observer.js`)`` so the observer runs before every other
record request hook and also sees their crashes. `test/pb-hooks/observability.pb.test.js`
enforces this.

A 400 is reported only when its cause is a script exception. Validation failures, rule
denials, hook rejections (`BadRequestError`), 401, 403 and 404 responses are not reported. Record `onRecordAfter*Error` hooks are not used: in PocketBase 0.43 they fire for
every failed save, including validation, and would report a crash twice. Reporting never
throws, waits at most 3 seconds, and always re-throws the original request error.

Settings, read from the PocketBase environment or `hook-settings-private/config.json`:

- `POSTHOG_PROJECT_KEY`: the public project key, the same value as `VITE_PUBLIC_POSTHOG_KEY`.
  Reporting is off without it.
- `POSTHOG_ENVIRONMENT`: `production`, `preview` or `local`. Other values report `other`.
- `POSTHOG_HOST`: optional, defaults to `https://us.i.posthog.com`.

## Coverage map

| Area               | Current coverage                                                                                  | Notes                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App lifecycle      | `session_context`, `$pageview`, identify/reset, `bootstrap_failure_shown`, `bootstrap_recovered`  | Page paths are sanitized and page titles are stripped before capture. The static shell captures displayed failures and same-document recovery with the safe diagnostics described above. Both bootstrap events respect DNT. No stacks, full paths, emails, or user text.                                                                                                                           |
| API health         | `api_rate_limited`, `api_request_failed`                                                          | `api_rate_limited` covers PocketBase 429 responses with route bucket, auth state, and consecutive count bucket. `api_request_failed` covers other 4xx and 5xx responses (except 401 and 404) with status, method, route bucket, and `has_field_errors`. A 400 without field errors usually means a backend hook failed. No full URLs, IPs, record IDs, query strings, messages, or request bodies. |
| Mutations          | `mutation_failed`                                                                                 | Captured once per failed React Query mutation with `mutation_label` (from `meta.label`, then a string mutation key, then `unknown`), `error_type`, and `status` when present. Project create and update are skipped because `project_save_failed` reports them. No error messages, which can contain user text.                                                                                    |
| Auth               | `registration_started`, `auth_login_succeeded`, `auth_registration_succeeded`                     | Low-cardinality method/provider/entrypoint only. Device, OS, and browser come from PostHog's automatic event properties. Auth tokens, query strings, hashes, emails, and user-entered names must stay out of captured paths and payloads.                                                                                                                                                          |
| Growth reporting   | Successful creation, progress-note, photo, spin, and import events                                | Derive first recorded use per account in PostHog. Browser-local milestone and activation flags are retired.                                                                                                                                                                                                                                                                                        |
| Dashboard          | sort, search, filters, status segments, view mode, project open, load timing                      | Search captures length only.                                                                                                                                                                                                                                                                                                                                                                       |
| Overview           | craft filter and sort                                                                             | No card impression tracking.                                                                                                                                                                                                                                                                                                                                                                       |
| Diamond projects   | create, update, status change, archive, delete, progress note, `project_save_failed`              | Payloads avoid names, notes, URLs, images, and record IDs. Save failures send status, error type and server field names only.                                                                                                                                                                                                                                                                      |
| Options metadata   | company, artist, tag, publisher, illustrator, and coloring medium create/update/delete            | Names are not captured.                                                                                                                                                                                                                                                                                                                                                                            |
| Randomizer         | spin                                                                                              | Payload stays low-cardinality.                                                                                                                                                                                                                                                                                                                                                                     |
| Import/export      | archive, DAC, bulk photo, and CSV completion events                                               | Counts, status, duration, file-size buckets, archive schema version, and `settings_data` only. No filenames, record IDs, manifest paths, user-entered names, notes, or URLs.                                                                                                                                                                                                                       |
| Coloring books     | create/update/delete/status, search/sort/filter/view                                              | Uses low-cardinality helpers.                                                                                                                                                                                                                                                                                                                                                                      |
| Coloring pages     | status, photos, mystery reveal, progress notes                                                    | No photo URLs or page subjects.                                                                                                                                                                                                                                                                                                                                                                    |
| Profile/settings   | vertical preference updates                                                                       | Theme and account changes are pageview-only unless a product question justifies more.                                                                                                                                                                                                                                                                                                              |
| Public/legal pages | pageviews only                                                                                    | No explicit action events.                                                                                                                                                                                                                                                                                                                                                                         |
| Support page       | `tip_link_clicked`, `support_alternative_clicked`, pageviews of `/support` and `/support/success` | `amount` is the preset (2, 3, 5, 10) or `custom`; `action` is `feedback` or `app_store_review`. Sent by beacon because each link leaves the page. Stripe owns payment amounts and receipts, so no payment details, emails, or Stripe IDs.                                                                                                                                                          |
| Server health      | `server_request_failed`, `server_cron_failed`                                                     | Sent by PocketBase hooks with fixed labels only. See [Server failure signals](#server-failure-signals).                                                                                                                                                                                                                                                                                            |
| Errors             | `$exception` via app and route error handlers                                                     | Manual exceptions carry platform, environment, and validated release for deploy filtering. Do not include user-entered content in error properties.                                                                                                                                                                                                                                                |

## Release monitoring

Filter by web release when available. Compare `mutation_failed` with `mutation_succeeded`
for the same `mutation_label` and `operation` in these flows.

- `project_cover_album` covers each album action. A full album also reports
  `reason=album_full` on `project_save_failed` when editing a project.
- `color_reference_save` covers notes, photos and removal. Split by `reference_kind`
  to separate strips from swatches.
- `coloring_page_update` reports paired outcomes for `undo_status`. Split by `surface`
  to compare book and page details. Ordinary status changes use
  `coloring_page_status_changed` and failures use `operation=set_status`.

Separate expected protections (`album_full`, `stale_undo`, `note_conflict`) from
network failures and server errors. Check `photo_preparation_failed` by `surface`
for problems before upload. A selection with some usable photos has `partial=true`.

Compare `import_started` by `source` with `import_completed` for Organized Glitter CSV
and `dac_import_completed` for DAC. Check failed and partial outcomes separately.
For GemsFlow, filter by `source=gemsflow`. Compare `gemsflow_reviewed` with
`import_started` and `import_completed`. Check `gemsflow_photos_retried` for
remaining uploads and `gemsflow_undone` for kits kept after edits. These
events use counts, duration and file size ranges. They exclude filenames,
kit text, ZIP digests and import IDs.

Switching accounts can leave a start without a completion. For missing album files
during archive restore, filter `$exception` by `operation=restore_project_album_photo`.

These events follow the existing analytics preference and DNT checks. Alerts require
separate configuration in PostHog.

## Manual exception privacy

The escape hatch replaces manually captured errors with fresh Errors before calling the SDK.
Messages use fixed labels and allowlisted error types. Thrown strings, object keys and values,
custom names, causes, aggregate members and custom serialization are not forwarded. Rejection
handling reports only a fixed reason type and never calls `String(reason)`.

Stack inspection is bounded to 16 KiB and 100 lines, with at most 20 retained frames. Only
same-origin JavaScript chunk paths listed in the document's build-generated
`app-bootstrap-resources.graphs` are retained, with line and column numbers for grouping and
source-map lookup. This existing Rollup graph includes entry, vendor and lazy chunks; a path
must match an emitted chunk exactly. The reader accepts at most 256 chunk keys and 512 KiB of
inert JSON, and fails closed when the graph is missing or malformed. No network lookup is needed.
Query strings, fragments, credentials, function labels, arbitrary filenames, source paths,
extension frames and third-party locations are discarded. Development source frames and chunks
from another build are omitted. Reports without approved frames keep the fixed error type and
redacted message. The fixed `exception_stack_status` property distinguishes `retained`,
`missing_stack`, `missing_build_graph` and `no_matching_frames`; it never copies rejected input.
No sanitizer-generated stack is used as a replacement throw site.

This is preventive hardening, not evidence of an observed leak. It does not enable automatic
exception capture or change consent, DNT, account opt-out, autocapture or replay settings.

## Adding or changing events

`tag_created` records successful interactive diamond-tag creation through
`useCreateTag`, with only the fixed `craft: diamond` context. Failed
creation, tag names/IDs/colors and input content are excluded. Coloring-tag
and import-created-tag coverage is not implied by this event.

1. Decide what product question the event answers.
2. Add or reuse an `AnalyticsEvent` constant.
3. Normalize properties through a helper when values come from user records.
4. Capture only after successful user actions or committed mutations.
5. Add or update a focused test for redaction, bucketing, or event payload shape.
6. Update this coverage map.

## Import And Export Events

Import/export telemetry is intentionally narrow because uploaded files and archives can contain
user-entered names, filenames, notes, URLs, and record references. Use
`src/features/import-export/importExportTelemetry.ts` for event and exception payloads.

For bulk photo imports, the start event's `records` is the selected count. The completion
event's `records` and `imported_photos` are the successfully imported count.

Current import/export events:

- `archive_export_started`
- `archive_export_completed`
- `archive_import_started`
- `archive_import_completed`
- `bulk_photo_import_started`
- `bulk_photo_import_completed`
- `import_started`, for Organized Glitter and DAC CSV imports
- `dac_import_previewed`
- `dac_import_completed`
- `csv_export_completed`
- `import_completed`, for legacy Organized Glitter CSV import only

Allowed import/export properties:

- `source`: `archive`, `dac_csv`, `organized_csv`, or `bulk_photos`
- `status`: `success`, `partial`, or `failed`
- `reason` for early CSV failures, either `invalid_columns` or `no_valid_rows`
- `records`, `warnings`, `errors`, `skipped`, and `imported_photos`
- `duration_ms`
- `file_size_bucket`
- `archive_schema_version`
- `surface: settings_data`

Exception captures replace the local error with a fixed `ImportExportError` and
`Import/export operation failed` message before calling `captureException`. The original
error stays in the import/export flow for local handling and is never sent with its
message or stack. Captured properties are limited to:

- `$exception_source`
- `operation`
- `archive_schema_version`, only for supported versions 1 through 5
- `status`
- `failed_count_bucket`
- `warning_count_bucket`
- `impact: cache_refresh`, for non-fatal cache refresh failures
- `surface: settings_data`
- `suspected_external_script` and fixed `error_origin`, classified locally from
  the original error without forwarding its message or stack

Never add filenames, project/book/page/company/artist/tag/publisher/illustrator/medium names,
PocketBase record IDs, notes, URLs, image URLs, manifest paths, or raw error messages to
import/export analytics properties. Non-Error object payloads must not be serialized into
exception messages or properties.

## Auth and device questions

Use `auth_login_succeeded` for questions about successful sign-ins by platform.
The event intentionally records only:

- `auth_method`: `password` or `oauth`
- `auth_provider`: `email`, `apple`, `google`, or `discord`
- `auth_entrypoint`: `login` or `register`

Break the event down by PostHog's automatic `$device_type`, `$os`, `$browser`,
or `$device` properties to understand where signed-in users are coming from. Do
not add user emails, usernames, PocketBase IDs, provider account IDs, raw URLs,
or auth errors to the event payload.

Use `auth_registration_succeeded` for successful email/password account creation.
OAuth buttons on the Register page still emit `auth_login_succeeded` with
`auth_entrypoint: register` because PocketBase may be signing in an existing
OAuth account rather than creating a new one.

## Growth reporting

Capture ordinary successful actions on every use. Derive the earliest recorded action per
account in PostHog, so a new browser does not manufacture a new first-use event. This means
first recorded use, not proof of the user's first-ever action: opt-outs, blocked requests,
and activity before instrumentation leave gaps.

Use `project_created`, `coloring_book_created`, `progress_note_added`,
`coloring_page_progress_note_added`, `coloring_page_photo_added`, and `randomizer_spin`.
Progress-note events include `has_photo`; randomizer events include `mode`.
Registration events remain separate from successful product use.

Archive completion counts separate `records` (new logical records), `existing_records`
(already present), `prepared_records` (v3 parent scaffolds), and `skipped`. Status describes the whole restore attempt: `partial` can mean an existing
record was handled successfully while another failed, even when `records` is zero. Do not count
existing records as growth or add prepared parents to new logical records. Imports contribute to first recorded use through their successful completion events.
`created_library_items` counts new diamond projects and coloring books only, excluding notes,
assets, existing records, and prepared parents. Use that property for the library-item
threshold, rather than the general record count.

The legacy `first_*`, `randomizer_first_spin`, and `activation_completed` events are no longer
emitted. Historical events remain in PostHog. Existing browser milestone storage is inert.
Do not combine legacy activation counts with ordinary action counts as if they were the same
metric. For the proposed activation definition, follow the exact ordering, seven-day
entry window, maturity and received-event limitations in [reporting v1](reporting-v1.md).
It combines ordinary project/book creation and successful import counts with a
subsequent productive action. These reports describe received events, not the
current full library.

## Local verification

Analytics is disabled unless both `VITE_PUBLIC_POSTHOG_KEY` and
`VITE_PUBLIC_POSTHOG_HOST` are set. For local manual testing, use a
development PostHog project key and host:

```bash
VITE_PUBLIC_POSTHOG_KEY=<dev key> \
VITE_PUBLIC_POSTHOG_HOST=https://us.i.posthog.com \
pnpm dev:local
```

Use browser devtools network filtering for `/glimmer`, `posthog`, or `e/`. Do not commit real
PostHog keys.

## SDK configuration notes

`src/components/AnalyticsProvider.tsx` keeps the SDK explicit and privacy-first:

- `capture_pageview: false` and `capture_pageleave: false`, because React Router pageviews are
  handled manually.
- `autocapture: false`, `disable_session_recording: true`, and `disable_surveys: true`.
- `capture_heatmaps: false`, `capture_dead_clicks: false`, `capture_performance: false`, and
  `rageclick: false` pin remote-enableable click and web-vitals capture off.
- `disable_product_tours: true`, `disable_conversations: true`, and
  `disable_web_experiments: true` prevent remote activation of these features.
- `before_send` allows only registered `AnalyticsEvent` values and required SDK events
  `$exception`, `$identify`, and `$set`. All other events are dropped after the consent gate.
- Manual `$exception` events receive the same validated `platform`, `environment`, and
  optional `release` as ordinary web events; identity and person events are not enriched.
- `capture_exceptions` is not enabled for automatic exception capture. Use manual
  `captureException()` calls with redacted properties.
- `respect_dnt: true`.
- `save_campaign_params: false`; the event sanitizer also removes stored `utm_*` and
  `$initial_utm_*` properties from older sessions. Campaign query values can contain free text.
- `advanced_disable_flags: true` and `advanced_disable_feature_flags: true`, so the browser SDK
  never needs to evaluate release flags.
- `mask_all_element_attributes: true`, `mask_all_text: true`, and
  `mask_personal_data_properties: true` as defensive privacy defaults.

## Beta releases

Keep shipping unrelated changes through dev to main. Only a preview build for
`beta.organizedglitter.app` or `organized-glitter-dev.view.fast` checks flags.
The app checks the origin again when it runs. Main ignores the flags.

In the Organized Glitter PostHog project, use boolean flags with a 100% rollout
filtered to the person property `og_release_channel` equal to `beta`.
The build sends this value and the fixed ID `organized-glitter-web-beta-build`
to the US flags endpoint with the public project key. It sends no visitor data.
Missing configuration, timeout or evaluation failure leaves features off.

| Flag                       | Scope                                       |
| -------------------------- | ------------------------------------------- |
| `og-collections`           | Private collections in Library and Notes    |
| `og-collection-randomizer` | Collection spins. Requires `og-collections` |
| `og-kit-details`           | Costs, rating, outcome and drill coverage   |
| `og-kit-time`              | Kit timer, sessions and canvas sections     |
| `og-gemsflow-import`       | Reserved for the importer                   |
| `og-kit-colors`            | Kit color charts and symbols                |
| `og-spare-drills`          | Reserved for spare drills                   |
| `og-custom-colors`         | Reserved for custom colors                  |

For local review against loopback PocketBase, use
`OG_BETA_FEATURES=og-kit-time pnpm dev:local`. The timer works on its own.
Only kits with a grid show a canvas summary.

For private iPhone and iPad builds, set
`OG_CAPACITOR_KIT_FEATURES=og-kit-details,og-kit-time` when bundling Glitter Dev.
Either key can be used alone. Each key enables its kit fields and its Stats
report together. Both default to off. Only the `capacitor-dev` build running
at `capacitor://localhost` accepts these keys. The sample app and public
website ignore this setting.

1. Apply and verify the required PocketBase migrations and hooks separately.
   Both sites use the same records. Flags control the web interface only.
2. Enable the desired flag, rebuild and deploy beta. Check the enabled keys
   in the build log and verify the feature on beta and its absence on main.
3. To roll back, disable the flag and redeploy beta. Existing tabs and offline
   installations need to load the new build. Stored values remain in PocketBase.
4. To release one feature on main, remove its gate in a reviewed PR to dev.
   Keep the other gates in place. Retire the flag after the release.

## PostHog project settings

Disable GeoIP enrichment and enable **Discard client IP data**. The `/glimmer` proxy strips
`X-Forwarded-For`, so PostHog sees the proxy IP and `$geoip_*` properties would be misleading.
Keep heatmaps, session replay, and surveys off in project settings as well. These are recommended
project settings; this code change does not apply them remotely.

## Source Maps

PostHog error tracking uses uploaded source maps for readable production stack traces. Production
builds emit hidden Vite source maps, so bundles do not link to `.map` files. After `vite build`,
`scripts/upload-sourcemaps.mjs` runs automatically from `pnpm build` and
`pnpm build:with-sitemap`.

The uploader:

- injects PostHog chunk IDs and uploads source maps when both the CLI token and project ID are present
- bounds each CLI call to two minutes, then continues the build and strips maps on failure
- ties uploads to the build release from `GITHUB_SHA`, `RAILWAY_GIT_COMMIT_SHA`, or
  `VITE_APP_VERSION`
- deletes local `.map` files whether upload succeeds, fails, or is skipped, so source maps do not
  ship from `dist`
- treats upload failure as non-fatal diagnostics and allows the app deploy to continue

Set these variables on the build host before deploying the [hog migration](https://posthog.com/docs/cli/migrating).
Reuse the existing key and project ID under the new names. A local login alone never enables uploads.

- `HOG_PERSONAL_API_KEY` with `error_tracking:write` for the target project
- `HOG_PROJECT_ID`
- `HOG_HOST` (optional, defaults to `https://us.posthog.com`)

## SDK maintenance

Keep `posthog-js`, `@posthog/react`, and `hog` current together. The
first two are the browser runtime and React integration; the CLI is used only
for production source-map uploads. Routine upgrades must preserve the privacy
configuration above and the existing first-party `/glimmer` proxy.

The app explicitly disables PostHog's automatic pageviews, page-leave events,
autocapture, exception capture, session recording, surveys, heatmaps, dead clicks,
performance, rageclick, product tours, conversations, and web experiments. Recheck those
options against the upgraded browser SDK defaults so new automatic collection
does not bypass the app's explicit instrumentation and consent behavior.

Before deploying a CLI upgrade, check the JavaScript symbol sets on a fresh Vite
build. Run this in a disposable checkout because the dry run leaves maps in
`dist`. The last command strips them without uploading.

```bash
VITE_POCKETBASE_URL=http://127.0.0.1:8090 VITE_APP_VERSION=local-build pnpm exec vite build
pnpm exec hog error-tracking process dist --kind js --release-mode symbol-set --release-name organized-glitter --release-version local-build --delete-after --dry-run
HOG_PERSONAL_API_KEY='' node scripts/upload-sourcemaps.mjs
```

After a credentials-present production build, confirm the matching symbol set appears
in PostHog and inspect a deployed JavaScript bundle for its injected
`//# chunkId=...` marker. The upload remains non-fatal so diagnostics cannot
block an application deployment.

After each production upgrade, verify the deployed traffic reports the new
`properties.$lib_version` value and that older versions are declining in the
[PostHog SDK Health page](https://us.posthog.com/project/166350/health). The
health check may remain active briefly while cached browser bundles age out.

Dependabot checks these three packages on Mondays and Thursdays at 09:00 UTC
and groups their updates so compatibility and source-map behavior are reviewed
together. The repository's
`minimumReleaseAge` policy still applies to automated updates.

## Analytics proxy deadlines

The local build server and Spacefast adapter allow 10 seconds for upstream response
headers, then 10 seconds of inactivity between response chunks. Each received chunk
resets the response deadline, so a slow response can finish while a stalled stream
still closes. The local timeout is configurable with `GLIMMER_PROXY_REQUEST_TIMEOUT_MS`.
Request uploads retain their separate size and time limits. Upstream failures before
headers return the existing controlled empty response; a stalled response stream closes.

## Usage analytics preference

Account settings includes a Usage analytics switch. The source of truth is the user record's
`analytics_opt_out` boolean. Its default is false, so accounts start with usage analytics enabled.
The preference is shared by signed-in clients. Do Not Track also prevents web capture.

The web client pauses capture until it has read the current account preference from PocketBase.
It stops capture immediately while saving an opt-out and only enables capture after the server
confirms an opt-in. Failed saves show an error and reread the server value. Capture stays paused if that read fails.

Open web clients listen for user-record changes and reread the preference on focus or when
the document becomes visible, including PWA resume. A timer checks visible tabs every 30 seconds:
failed reads or a record subscription that failed to establish trigger a refresh at that cadence;
healthy subscriptions refresh every 5 minutes. Every realtime connect or reconnect also triggers
a reread to recover preference changes missed during a connection gap. Concurrent reads are
deduplicated: a refresh requested while a read is in flight runs once more after it settles.
Failed reads pause capture until a successful refresh.

Every confirmed signed-in load, realtime update, or save remembers
`og:analytics:account-consent` in localStorage as `{"accountId":"<id>","enabled":true|false}`.
Pending opt-outs also write `enabled: false` before the save request, so signing out during a
save keeps capture off. Confirmation or a successful reread replaces it with server truth.
Pending opt-ins and failed loads do not replace the remembered record. Storage errors are contained,
and an in-memory opt-out takes precedence over stored consent, including a stale stored opt-in.
Otherwise, stored consent takes precedence, with memory as the fallback when storage is missing
or unreadable. Failed writes attempt to remove the stored record so signed-in shell capture
fails closed. The in-memory choice does not survive a reload, so if storage is full when someone
opts out, signed-out capture in that browser resumes after a reload until a later write succeeds.
After sign-out, a remembered `enabled: false` keeps anonymous capture off in that browser.
If neither storage nor memory has a choice, anonymous capture is allowed; opted-in records allow it too. Signing into any account always
uses that account's server preference and replaces the remembered record after confirmation.

When deletion starts, the web client calls `opt_out_capturing()` and `stopSessionRecording()`.
Every tab checks for localStorage keys starting with `og:account-deletion:analytics-fence:v1:`
in `getAnalyticsEnabled()`, including in the SDK's `before_send` hook. A marker or unreadable
storage blocks new captures. PostHog batching stays on, so a few events already queued may
still arrive.

After confirmed deletion, including an already deleted response, local cleanup resets the SDK
identity and clears only the deleted account's remembered consent from storage and memory.
Other tabs do the same through `DeletionRecoveryBoundary` once signed out. Signed-out capture
then follows the default above. If sign-out fails, a later realtime update for the deleted
session could write the record again until the session is cleared.

Cancelling a request proven unsent keeps the same account identity. After cleanup or safe
cancellation, `syncAnalyticsConsent()` restores capture according to the current preference.

No local browser choice is copied to another account. Signing out resets an identified SDK
identity before applying remembered opt-out. Signed-in opt-out alone does not reset identity.

A pre-existing edge remains: signing back into the same account before a pending opt-out save
resolves can briefly re-enable capture from the server's older preference. Once the save lands,
a realtime update or the next refresh corrects it. This behavior predates the privacy-hardening branch.

The pre-React bootstrap beacon cannot fetch an account preference. With a saved PocketBase sign-in,
it captures only when the remembered consent account ID matches `record.id` (or legacy `model.id`)
and `enabled === true`. Missing IDs, missing or corrupt consent, mismatches, opt-out, auth parse
failures, and storage access failures suppress capture. Without a sign-in, remembered opt-out
suppresses capture; missing or corrupt consent records permit it. Storage access failures
suppress shell capture. It also honors Do Not Track
and the legacy `og:analytics:enabled === 'false'` browser opt-out. A remembered choice can lag a
server change until a successful web refresh; the shell cannot confirm it with PocketBase.

Turning usage analytics off stops new captures. Previously queued or delivered events may remain;
this control does not delete historical data. Deploy the additive user-field migration before
releasing clients that read or update it. Native clients must read and update the same field before
shipping an account-wide control.
