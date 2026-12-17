# Account deletion

## Policy

Account deletion requires fresh authentication using an existing verified
sign-in method, followed by explicit confirmation. A password account verifies
its current password. An Apple account authenticates with Apple again. Any
existing verified method linked to the same account may authorize deletion.
Device unlock alone is insufficient. Account recovery handles lost access;
email support is not the normal deletion flow. Never merge accounts by email.

Delete active account records, owned library records and files. Stop new
analytics captures and session recording when deletion starts. On the web this
covers every open tab, and a few events PostHog already queued may still arrive.
After confirmed server deletion, clear account credentials, local library data,
artwork and pending edits on the requesting device and reset its analytics
identity. The native app also deletes its queued analytics. The web client also
removes the deleted account's remembered analytics choice
(`og:analytics:account-consent`), so signed-out analytics on that browser returns
to the default. Other devices must reject the deleted session and clear their
account data when they reconnect; remote erasure while offline is not guaranteed.

Delete PostHog data linked to the account, including earlier anonymous events
that became linked. Keep only genuinely anonymous events and anonymous
aggregates that cannot identify a specific person. An opaque account ID or a
replacement stable ID does not make events anonymous.

Deleting the app account does not promise a refund or deletion of the app
store's own transaction records.

Keep minimal operational evidence for 30 days after cleanup completes. Keep
necessary vendor identifiers and encrypted Apple grants only while cleanup
needs them. Backups must expire within 30 days, and restoration must reapply
account deletions before the restored system serves requests. Do not publish financial
records, credentials, actual deletion receipts or production configuration.

## Implemented backend contract

The additive `POST /api/account/delete` route derives the account from a normal
PocketBase users token. Initial deletion requires a verified account and a
five-minute, account-bound proof for `delete_account`. It never accepts a target
user ID, email, signup method, feedback or usage snapshot from the caller.

Generate a cryptographically random 32-byte base64url proof (43 characters).
Keep it private, out of URLs and logs. The proof is single-use for deletion and
also authorizes completion-only retries after the account token is invalid.
Store it securely until the client has confirmed deletion.

Password verification uses the existing `POST /api/auth/step-up/password` route:

```json
{
  "action": "delete_account",
  "targetProvider": "account",
  "password": "<current password>",
  "proof": "<random proof>"
}
```

Generic OAuth verification uses the existing unauthenticated
`/api/collections/users/auth-with-oauth2` request with fresh provider credentials
and these `createData` fields. It must authenticate an existing linked provider
identity for the account, not an email match:

```json
{
  "og_step_up_action": "delete_account",
  "og_step_up_target_provider": "account",
  "og_step_up_user_id": "<current account ID>",
  "og_step_up_proof": "<random proof>"
}
```

Native Apple verification uses the existing unauthenticated
`POST /api/auth/apple/native` request. Add `deletionUserId` and `deletionProof`
to its fresh `code` and `nonce`. It rejects a different or unverified account
without creating or linking an account. Normal Apple sign-in remains unchanged.

After confirmation, send the users token and:

```json
{
  "proof": "<random proof>",
  "confirmed": true
}
```

The server transaction verifies the proof and any still-linked OAuth identity,
saves a private cleanup job, and calls PocketBase's existing user deletion.
Both the guarded route and dashboard deletion remove the user's projects
and coloring books through PocketBase before deleting the user. This order
lets PocketBase cascade through notes, pages, tags and files before deleting
list items that were in use. List guards still reject references from other
accounts. If a page has another owner's progress note, color key or
reference, deletion stops for ownership review. Apple hooks queue grant
revocation in the same transaction.

PocketBase processes file removal after commit. A deletion receipt confirms
database deletion. It does not prove that every storage operation succeeded.
Check storage errors separately and reconcile any retained attachments.
A database or queue failure rolls back the user deletion, job and proof
consumption. No external vendor request runs inside the transaction.

The response contains only:

```json
{ "status": "deleted", "cleanup": "pending" }
```

If the response is lost, repeat the deletion request with the same proof; an
existing private receipt allows the retry without an active account session.
It performs no second deletion. A 401 with an unknown proof is not confirmation
that deletion completed. Receipt expiry ends this retry window.

`account_deletion_jobs` is inaccessible to ordinary collection clients. It keeps
an opaque account ID, optional proof hash, source kind, cleanup status, reminder
times, and the saved PostHog IDs until verification. It contains no email,
feedback, library content or usage snapshot. `posthog_target` can contain linked
distinct IDs, which are identifying data and must not enter logs or public
artifacts. Pending jobs survive user deletion and do not expire while cleanup
remains open. The `attempts`, `next_attempt`, `lease_token`, `lease_until` and
`last_error` fields are left over from a retired worker. Nothing writes them.

Completion-only retries report `cleanup: "completed"` only when PostHog is
`completed` with a verification timestamp and no Apple grant remains. The hourly
retention task timestamps overall completion, then removes up to 100 receipts
older than 30 days after completion. Apple revocation remains required. A missing
or expired receipt, including an unknown-proof 401, proves neither deletion nor
that the account is intact.

## PostHog cleanup

Analytics is linked to the internal account ID, so it is not anonymous. The
release owner erases it by hand in PostHog and records the result on the job.
No hook calls the PostHog erasure API, and production holds no erasure key.

### Reminder email

The hourly `account_deletion_reminder` cron looks for open jobs. A job is open
until `posthog_status` is `completed` and `posthog_verified_at` is set. When at
least one open job is due, the cron sends one email covering every open job, then
makes each of them due again in seven days. A new deletion is due at once, so it
is announced within about an hour. No open jobs means no email.

The email goes to `FEEDBACK_TO_EMAIL`, the address that receives app feedback.
It holds counts and links only, never IDs, addresses or status details. A missing
recipient or a failed send changes no dates, reports `server_cron_failed` with the
job `account_deletion_reminder`, and tries again the next hour. A stop between
sending and saving the dates can repeat an email. See
[Server failure signals](../analytics/posthog.md#server-failure-signals).

A successful send does not prove the email arrived. Check the job list from time
to time, even if no reminder came.

### Steps for each job

Work in the production PocketBase admin and the production PostHog project. Keep
IDs and screenshots out of this repository, issues and chat.

1. Open the job in `account_deletion_jobs`. `user_id` is the account's PostHog
   distinct ID. Confirm that `users` has no record with this ID. If
   `posthog_status` is `requested` or `posthog_target` already holds IDs, an
   earlier erasure may have been sent. Keep the saved values and continue from
   step 5.
2. In PostHog, run the [check](#check-for-remaining-data) on the `user_id`. If
   there is no profile, event or recording, go to step 8 now. No seven-day wait is
   needed. Otherwise open the profile and confirm that its distinct IDs include
   the `user_id`.
3. Search `users` for each linked ID. If any belongs to a current account, or the
   match is unclear, stop. Leave the job open.
4. Before deleting anything, save every linked ID in `posthog_target` as
   `{"distinctIds": ["...", "..."]}`. Deleting the person also deletes this list.
   Note whether events and recordings exist, so a later zero has meaning.
5. Run the check on every saved ID. If a profile exists, repeat steps 3 and 4 for
   any new linked IDs, then choose **Delete person** and include events and
   recordings.
6. Set `posthog_status` to `requested` and `posthog_requested_at` to the time of
   the most recent deletion. Save the job.
7. At least seven days later, run the check again. If anything remains, leave the
   job open. Delete a profile that came back by repeating steps 3 to 6, which
   starts a new seven-day wait.
8. When nothing is left, set `posthog_status` to `completed` and
   `posthog_verified_at` to the time of the check, and clear `posthog_target`.

Leave `cleanup_completed` alone. The retention task sets it after Apple revocation
also finishes, then removes the job 30 days later.

### Check for remaining data

Check every saved ID, not only the `user_id`:

- **Profile:** search **Persons** for the exact ID.
- **Events:** run this in the SQL editor with the saved IDs.

  ```sql
  SELECT distinct_id, count(), max(timestamp)
  FROM events
  WHERE distinct_id IN ('<id>', '<id>')
  GROUP BY distinct_id
  ```

- **Recordings:** filter **Session replay** by each ID, with the date range set to
  the project's full recording retention period.

PostHog deletes events in weekend batches, and a request made within two days of a
batch can wait for the following one. Events may therefore remain at the seven-day
check. Wait for the next batch and check again.

### What completes a job

| Finding                                                                                     | Result                    |
| ------------------------------------------------------------------------------------------- | ------------------------- |
| Linked IDs saved before deletion, and all profiles, events and recordings gone 7 days later | Complete                  |
| PostHog accepted the request, or reports event deletion as completed                        | Stays open                |
| Profile gone, but events or recordings remain for any saved ID                              | Stays open                |
| A profile or event came back, such as a late upload from an offline device                  | Stays open                |
| The profile is shared with a current account, or the match is unclear                       | Stays open                |
| The person was deleted before the linked IDs were saved                                     | Stays open                |
| No profile, events or recordings found on the first check                                   | Complete                  |
| The release owner confirms it was their own test account                                    | Complete, no check needed |

Do not complete a job that stays open just to stop the reminders.

### Limits of this check

Reviewed against PostHog's [deletion guide](https://posthog.com/docs/privacy/data-storage)
on 2026-12-17 and its public source on 2026-12-11. The links below pin the
inspected revision, which may differ from the version running our project.

- [Deletion status](https://github.com/PostHog/posthog/blob/91bf421c3992a75773e7b2a5194978f76b57fa22/posthog/api/person.py#L1322-L1347)
  covers events only. It says nothing about the profile, linked IDs or recordings,
  and [repeat requests can reuse an old row](https://github.com/PostHog/posthog/blob/91bf421c3992a75773e7b2a5194978f76b57fa22/posthog/models/person/bulk_delete.py#L766-L790).
- [Event deletion](https://github.com/PostHog/posthog/blob/91bf421c3992a75773e7b2a5194978f76b57fa22/posthog/models/async_deletion/delete_events.py#L164-L189)
  matches the stored person and a cutoff time. Events uploaded later, or stored
  under a person merged earlier, can survive. That is why the check searches events
  by distinct ID.
- [Recordings](https://github.com/PostHog/posthog/blob/91bf421c3992a75773e7b2a5194978f76b57fa22/posthog/models/person/bulk_delete.py#L793-L932)
  are deleted by a separate process whose result is missing from deletion status.
- A clear check shows that nothing is visible in the project. It does not cover
  PostHog's backups, which the guide says last about two weeks for events and about
  12 months for app data, or data already exported elsewhere.
- A device that stays offline longer than seven days can still upload afterwards.
  Events a client queued before deletion started can also arrive late. See
  [Policy](#policy).

PostHog can also create a profile for an ID that has none and then delete it. Do
not do this as routine cleanup. It writes new data and does not show who owned the
old events.

## Compatibility and legacy retention

Owner collection deletes of `users` records are no longer accepted. The
collection `deleteRule` is locked, and a request hook rejects every
non-superuser collection delete, so self-service deletion must use the guarded
route with a fresh proof and explicit confirmation. Superuser collection
deletes remain available. A model deletion hook explicitly wraps job creation
and `e.next()` in the same transaction, including the existing relation cascades
and Apple grant queue.
Failure to create the job prevents deletion; failure later in deletion rolls the
job back. The guarded route inserts its job first and the hook reuses it. A unique
user index prevents duplicate jobs.

Superuser deletes have `source_kind: "legacy"` and an empty optional
`proof_hash`. They get the same cleanup job but do not gain fresh-proof
authorization or a completion retry credential. No proof is fabricated. Guarded
jobs use `source_kind: "guarded"` and a unique nonempty proof hash. New clients
must use the guarded route; older clients that still call the collection delete
endpoint receive 403 until they update.

Legacy `account_deletions` rows are records of attempts, including failed or
abandoned attempts, not evidence that a user was deleted. Their PII expires by
creation time, independent of account existence. The hourly retention job
removes up to 100 rows older than 30 days per run. Backlogs can take multiple runs;
monitor them before claiming the 30-day policy is satisfied. No historical audit
is used to infer a successful deletion or backfill a vendor job. Historical
accounts deleted before this hook need separate evidence-based reconciliation.
This source change performs no production audit purge.

## Retention capacity

The retention task deletes at most 100 audit rows and 100 expired receipts an
hour, or 2,400 of each a day, if every run succeeds. Tests prove the query plan
and the batch limit. They do not measure production load.

The policy target is expiry by 30 days. Hourly batches alone cannot guarantee it,
so do not claim it is met until an operator has measured the backlog, the oldest
expired `created` time and the actual drain rate. A different batch size or
schedule needs its own change. Keep these measurements aggregate and private.

## Deployment and remaining release gates

The migration `1792281600_account_deletion_worker.js` stays in place, and existing
jobs keep their status, saved IDs and dates. Its down migration refuses to run
while receipts or saved IDs may exist. Replacing the worker with the reminder needs
no migration.

When deploying the reminder:

1. Back up the database and the current hooks.
2. Confirm that `FEEDBACK_TO_EMAIL` is set and that a feedback message arrives.
3. Deploy the hooks and remove `account_deletion_posthog.js` from the server.
   Confirm that `POSTHOG_ERASURE_HOST`, `POSTHOG_ERASURE_PROJECT_ID` and
   `POSTHOG_ERASURE_API_KEY` are unset.
4. Leave the existing jobs open until the first email arrives, because no open
   jobs means no email. Confirm that its count matches the open jobs. Jobs last
   handled by the worker can take up to a day to become due.
5. Only then remove `account_deletion_unresolved` from hosted PostHog monitors.
   Keep `server_request_failed` and `server_cron_failed`.

Local tests use checksum-verified PocketBase and capture mail before it is sent.
They do not prove vendor erasure, email delivery or a deployed revision. Remaining gates:

- Run the local backend validation and the strict combined `test:pr`. Cover client
  and native work, including malformed responses, uncertain requests,
  account/session fencing and local cleanup failures.
- Verify that every client stops new captures when deletion starts. A reset alone
  is insufficient proof.
- Verify Google and Discord revocation applicability. Apple revocation and its
  encrypted grant queue still gate overall completion.
- Track legacy audit backlogs and historical deletion reconciliation privately.
- Verify backup expiry within 30 days and rehearse restore while ingress and crons
  are blocked. Reapply the deletion ledger held outside the snapshot, including
  open jobs, before service resumes. Cover a pre-migration snapshot; migration
  alone cannot reconstruct post-snapshot deletions.
- Verify the deployed backend revision, hook and migration hashes, PocketBase
  version, configuration and Apple worker. Pin the native backend contract only
  after deployment is independently verified.

Keep live settings, deletion ledgers and operational evidence private. Legacy
native Apple account remediation is outside this prelaunch scope; existing web
Apple grants still use the shared revocation hooks.
