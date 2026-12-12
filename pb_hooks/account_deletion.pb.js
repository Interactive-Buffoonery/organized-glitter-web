/// <reference path="../pb_data/types.d.ts" />

require(`${__hooks}/record_request_observer.js`);

routerAdd(
  'POST',
  '/api/account/delete',
  e => {
    const body = e.requestInfo().body;
    if (
      Object.keys(body).some(key => !['proof', 'confirmed'].includes(key)) ||
      typeof body.proof !== 'string' ||
      !/^[A-Za-z0-9_-]{43}$/.test(body.proof) ||
      body.confirmed !== true
    ) {
      throw new BadRequestError('Confirm deletion and provide a valid deletion authorization.');
    }
    const hash = $security.sha256(body.proof);
    let cleanup = 'pending';
    e.app.runInTransaction(app => {
      const receipts = app.findRecordsByFilter(
        'account_deletion_jobs',
        'proof_hash = {:hash}',
        '',
        1,
        0,
        { hash }
      );
      // The proof also serves as a private retry credential after the session is deleted.
      if (receipts.length > 0) {
        cleanup = require(`${__hooks}/account_deletion.js`).cleanupStatus(app, receipts[0]);
        return;
      }
      if (!e.auth || e.auth.collection().name !== 'users') {
        throw new UnauthorizedError('Authentication is required.');
      }
      const user = app.findRecordById('users', e.auth.id);
      if (!user.getBool('verified')) {
        throw new ForbiddenError('Email verification is required.');
      }
      require(`${__hooks}/account_deletion.js`).requireProof(app, user, hash);
      require(`${__hooks}/account_deletion.js`).ensureJob(app, user.id, hash);
      app.delete(user);
    });
    return e.json(200, { status: 'deleted', cleanup });
  },
  $apis.bodyLimit(4096)
);

cronAdd('completed_account_deletion_retention', '15 * * * *', () => {
  try {
    require(`${__hooks}/account_deletion.js`).maintainRetention($app);
  } catch (error) {
    try {
      const reporter = require(`${__hooks}/posthog_reporter.js`);
      reporter.report($app, 'server_cron_failed', {
        job: 'completed_account_deletion_retention',
        error_class: reporter.errorClass(error),
      });
    } catch (_) {}
    throw error;
  }
});

onRecordDeleteRequest(e => {
  if (e.hasSuperuserAuth()) {
    e.next();
    return;
  }

  throw new ForbiddenError('Use the guarded account deletion route to delete an account.');
}, 'users');

// This wraps all model deletion paths, including the guarded route and superusers.
// Queue creation and the existing cascade/Apple hooks share one transaction.
onRecordDelete(e => {
  const originalApp = e.app;
  try {
    originalApp.runInTransaction(txApp => {
      e.app = txApp;
      require(`${__hooks}/account_deletion.js`).ensureJob(txApp, e.record.id);
      // A legacy or administrative write can leave a page with another owner's data.
      for (const collection of [
        'coloring_page_progress_notes',
        'coloring_page_color_keys',
        'coloring_page_color_references',
      ]) {
        const conflicts = txApp.findRecordsByFilter(
          collection,
          'page.book.user = {:owner} && user != {:owner}',
          '',
          1,
          0,
          { owner: e.record.id }
        );
        if (conflicts.length) throw new BadRequestError('Account data needs an ownership review.');
      }
      // List guards reject deletion while a kit or book still references the item.
      // Delete through PocketBase so child cascades and file cleanup still run.
      for (const collection of ['projects', 'coloring_books']) {
        while (true) {
          const records = txApp.findRecordsByFilter(collection, 'user = {:owner}', 'id', 100, 0, {
            owner: e.record.id,
          });
          if (!records.length) break;
          for (const record of records) txApp.delete(record);
        }
      }
      e.next();
    });
  } finally {
    e.app = originalApp;
  }
}, 'users');

cronAdd('account_deletion_posthog', '*/5 * * * *', () => {
  try {
    require(`${__hooks}/account_deletion_posthog.js`).processPending($app);
  } catch (error) {
    $app.logger().warn('Account deletion worker failed.', 'reason', 'worker_failure');
    try {
      const reporter = require(`${__hooks}/posthog_reporter.js`);
      reporter.report($app, 'server_cron_failed', {
        job: 'account_deletion_posthog',
        error_class: reporter.errorClass(error),
      });
    } catch (_) {}
  }
});
