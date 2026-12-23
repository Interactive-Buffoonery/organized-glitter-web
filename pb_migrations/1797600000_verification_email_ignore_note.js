/// <reference path="../pb_data/types.d.ts" />

const USERS = '_pb_users_auth_';
const SIGN_OFF = '<p>\n  Thanks,<br/>\n  Sarah from {APP_NAME}\n  {APP_URL}\n</p>';
const INTRO =
  '<p>Hello,</p>\n<p>Thank you for registering on {APP_NAME}!</p>\n<p>Click on the button below to verify your email address.</p>\n<p>\n  <a class="btn" href="{APP_URL}/auth/verify-email/{TOKEN}" target="_blank" rel="noopener">Verify your email</a>\n</p>\n';
const BEFORE = INTRO + SIGN_OFF;
const AFTER =
  INTRO + "<p><i>If you didn't sign up, you can ignore this email.</i></p>\n" + SIGN_OFF;

// Replace only the exact text this change was written against, so an email
// edited in the dashboard keeps its wording.
const replaceBody = (app, from, to) => {
  const users = app.findCollectionByNameOrId(USERS);
  if (users.verificationTemplate.body !== from) {
    console.log('Verification email left unchanged: its text is not the expected version.');
    return;
  }
  users.verificationTemplate.body = to;
  app.save(users);
};

migrate(
  app => replaceBody(app, BEFORE, AFTER),
  app => replaceBody(app, AFTER, BEFORE)
);
