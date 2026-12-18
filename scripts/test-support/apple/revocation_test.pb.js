onBootstrap(e => {
  e.next();
  cronRemove('apple_grant_revocation');
  cronRemove('account_deletion_reminder');
  cronRemove('completed_account_deletion_retention');
});

routerAdd(
  'GET',
  '/api/test/apple/revocation-cron',
  e => {
    return e.json(200, {
      registered: e.app
        .cron()
        .jobs()
        .some(job => job.id() === 'apple_grant_revocation'),
    });
  },
  $apis.requireSuperuserAuth()
);

routerAdd(
  'POST',
  '/api/test/apple/revoke-pending',
  e => {
    return e.json(
      200,
      require(`${__hooks}/apple_revocation.js`).processPending(
        e.app,
        `${$os.getenv('TEST_APPLE_OAUTH_URL')}/revoke`,
        ['apple', 'discord']
      )
    );
  },
  $apis.requireSuperuserAuth()
);

routerAdd(
  'DELETE',
  '/api/test/apple/link/{userId}',
  e => {
    const links = e.app.findRecordsByFilter(
      '_externalAuths',
      'recordRef = {:user} && provider = "apple"',
      '',
      1,
      0,
      { user: e.request.pathValue('userId') }
    );
    if (links.length === 0) throw new NotFoundError('Apple link is missing.');
    e.app.delete(links[0]);
    return e.noContent(204);
  },
  $apis.requireSuperuserAuth()
);

routerAdd(
  'POST',
  '/api/test/apple/deletion-cron',
  e => {
    const deletion = require(`${__hooks}/account_deletion.js`);
    if (e.requestInfo().body.reminder) {
      e.app.store().set('mail', '[]');
      deletion.remindPending(e.app);
      return e.json(200, JSON.parse(e.app.store().get('mail')));
    }
    deletion.maintainRetention(e.app);
    return e.noContent(200);
  },
  $apis.requireSuperuserAuth()
);

// Stop before SMTP or sendmail, including when the test simulates a delivery failure.
onMailerSend(e => {
  const to = e.message.to[0].address;
  if (to === 'fail@example.test') throw new Error('Controlled delivery failure');
  if (to === 'concurrent@example.test') {
    require(`${__hooks}/account_deletion.js`).ensureJob(e.app, 'duringdelivery1');
    e.app
      .db()
      .newQuery(
        "UPDATE account_deletion_jobs SET last_error = 'edited' WHERE posthog_status = 'blocked'"
      )
      .execute();
  }
  const mail = JSON.parse(e.app.store().get('mail') || '[]');
  mail.push({ to, subject: e.message.subject, html: e.message.html, text: e.message.text });
  e.app.store().set('mail', JSON.stringify(mail));
});
