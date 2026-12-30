/// <reference path="../pb_data/types.d.ts" />

module.exports = {
  ensureJob(app, userId, proofHash = '') {
    const jobs = app.findRecordsByFilter('account_deletion_jobs', 'user_id = {:user}', '', 1, 0, {
      user: userId,
    });
    if (jobs.length) return jobs[0];
    const job = new Record(app.findCollectionByNameOrId('account_deletion_jobs'));
    job.set('user_id', userId);
    job.set('source_kind', proofHash ? 'guarded' : 'legacy');
    job.set('proof_hash', proofHash);
    job.set('posthog_status', 'pending');
    job.set('next_alert', new DateTime());
    app.save(job);
    return job;
  },
  remindPending(app) {
    const key = require(`${__hooks}/hook_settings.js`).get(app, 'POSTHOG_CLEANUP_READ_KEY');
    if (key) require(`${__hooks}/posthog_cleanup.js`).checkDue(app, key);
    const now = new DateTime();
    const rows = arrayOf(new DynamicModel({ ids: '', total: 0, fresh: 0 }));
    // One due request brings the entire open queue onto the same weekly schedule.
    app
      .db()
      .newQuery(
        `
      SELECT json_group_array(id) AS ids, count(*) AS total,
             count(*) FILTER (WHERE alerted_at = '') AS fresh
      FROM account_deletion_jobs
      WHERE (posthog_status != 'completed' OR posthog_verified_at = '')
        AND ({:automated} = 0 OR posthog_status != 'requested' OR next_attempt <= {:now})
      HAVING min(next_alert) <= {:now}
    `
      )
      .bind({ now: now.string(), automated: key ? 1 : 0 })
      .all(rows);
    if (!rows.length) return;
    const { ids, total, fresh } = rows[0];
    const recipient = require(`${__hooks}/hook_settings.js`).get(app, 'FEEDBACK_TO_EMAIL');
    if (!recipient) throw new Error('Deletion reminder recipient is missing.');
    const meta = app.settings().meta;
    const server = meta.appURL
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
    const steps = key
      ? `<ol>
        <li>Open the production admin below and select <b>account_deletion_jobs</b>.</li>
        <li>Only use rows marked <b>pending</b> with <b>"ready": true</b> in <b>posthog_target</b>. Copy the <b>user_id</b>.</li>
        <li>Search <a href="https://us.posthog.com/project/166350/persons">PostHog Persons</a> for that exact ID. Stop if the linked IDs differ from <b>currentIds</b> in PocketBase or the match is unclear.</li>
        <li>Choose <b>Delete person</b> and include events and recordings. Repeat for each ready row.</li>
        </ol>
        <p>You're done. We save the IDs and check again seven days after the profile disappears. No PocketBase edits needed.</p>
        <p>Leave blocked rows alone. Check <b>last_error</b> in the guide below if they persist.</p>`
      : '<p>Automatic checks are off. Leave these records alone until the read key is configured.</p>';
    app.newMailClient().send(
      new MailerMessage({
        from: { address: meta.senderAddress, name: meta.senderName },
        to: [{ address: recipient }],
        subject: 'PostHog deletion requests',
        html: `<p>${total} open request${total === 1 ? '' : 's'} (${fresh} new) on ${server}.</p>
        ${steps}
        <p><a href="https://data.organizedglitter.app/_/">Production admin</a><br>
        <a href="https://github.com/Interactive-Buffoonery/organized-glitter-web/blob/main/docs/pocketbase/account-deletion.md">Cleanup guide</a></p>`,
      })
    );

    // Acknowledge only the snapshot we sent, preserving any dashboard edits.
    app
      .db()
      .newQuery(
        `
      UPDATE account_deletion_jobs SET alerted_at = {:now}, next_alert = {:next}
      WHERE id IN (SELECT value FROM json_each({:ids}))
    `
      )
      .bind({ ids, now: now.string(), next: now.addDate(0, 0, 7).string() })
      .execute();
  },
  cleanupStatus(app, job) {
    const grants = app.countRecords(
      'apple_oauth_grants',
      $dbx.exp('user_id = {:user}', {
        user: job.getString('user_id'),
      })
    );
    return job.getString('posthog_status') === 'completed' &&
      job.getString('posthog_verified_at') !== '' &&
      grants === 0
      ? 'completed'
      : 'pending';
  },
  maintainRetention(app) {
    app.runInTransaction(txApp => {
      const ready = arrayOf(new DynamicModel({ id: '' }));
      txApp
        .db()
        .newQuery(
          `
        SELECT jobs.id FROM account_deletion_jobs jobs
        WHERE jobs.posthog_status = 'completed' AND jobs.posthog_verified_at != ''
          AND NOT EXISTS (SELECT 1 FROM apple_oauth_grants grants WHERE grants.user_id = jobs.user_id)
          AND jobs.cleanup_completed = ''
        LIMIT 100
      `
        )
        .all(ready);
      for (const row of ready) {
        const job = txApp.findRecordById('account_deletion_jobs', row.id);
        job.set('cleanup_completed', new DateTime());
        txApp.save(job);
      }
      const expired = arrayOf(new DynamicModel({ id: '' }));
      const cutoff = new DateTime(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString());
      txApp
        .db()
        .newQuery(
          `
        SELECT jobs.id FROM account_deletion_jobs jobs
        WHERE jobs.posthog_status = 'completed' AND jobs.posthog_verified_at != ''
          AND NOT EXISTS (SELECT 1 FROM apple_oauth_grants grants WHERE grants.user_id = jobs.user_id)
          AND jobs.cleanup_completed != '' AND jobs.cleanup_completed <= {:cutoff}
        ORDER BY jobs.cleanup_completed
        LIMIT 100
      `
        )
        .bind({ cutoff: cutoff.string() })
        .all(expired);
      for (const row of expired)
        txApp.delete(txApp.findRecordById('account_deletion_jobs', row.id));
      // Legacy audits record attempts, including failures. Their PII lifetime is
      // bounded by creation, independent of whether an account was deleted.
      const audits = txApp.findRecordsByFilter(
        'account_deletions',
        'created <= {:cutoff}',
        'created',
        100,
        0,
        { cutoff: cutoff.string() }
      );
      for (const audit of audits) txApp.delete(audit);
    });
  },
  issueProof(app, userId, value, method, provider = '', identityHash = '') {
    const previous = app.findRecordsByFilter(
      'auth_step_up_proofs',
      'user = {:user} && action = "delete_account"',
      '',
      0,
      0,
      { user: userId }
    );
    for (const record of previous) app.delete(record);
    const proof = new Record(app.findCollectionByNameOrId('auth_step_up_proofs'));
    proof.set('user', userId);
    proof.set('action', 'delete_account');
    proof.set('target_provider', 'account');
    proof.set('verification_method', method);
    proof.set('verification_provider', provider);
    proof.set('verification_identity_hash', identityHash);
    proof.set('proof_hash', $security.sha256(value));
    proof.set('expires', new DateTime(new Date(Date.now() + 5 * 60 * 1000).toISOString()));
    app.save(proof);
  },
  requireProof(app, user, hash) {
    const proofs = app.findRecordsByFilter(
      'auth_step_up_proofs',
      'user = {:user} && action = "delete_account" && target_provider = "account" && proof_hash = {:hash}',
      '',
      1,
      0,
      { user: user.id, hash }
    );
    const proof = proofs.length > 0 ? proofs[0] : null;
    if (!proof || !proof.getDateTime('expires').after(new DateTime())) {
      throw new ForbiddenError('Verify your identity again before deleting your account.');
    }
    if (proof.getString('verification_method') === 'oauth') {
      const linked = app
        .findAllExternalAuthsByRecord(user)
        .some(
          link =>
            link.provider() === proof.getString('verification_provider') &&
            $security.equal(
              $security.sha256(link.providerId()),
              proof.getString('verification_identity_hash')
            )
        );
      if (!linked) throw new ForbiddenError('This sign-in method no longer verifies your account.');
    } else if (!app.findCollectionByNameOrId('users').passwordAuth.enabled) {
      throw new ForbiddenError('Password authentication is unavailable.');
    }
  },
};
