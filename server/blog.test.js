import { expect, it } from 'vitest';
import {
  commentFields,
  allowSubmission,
  contactFields,
  publicComments,
  commentAccepted,
} from './blog.js';

it('keeps the Jetpack form identity and maps private messages to its own fields', () => {
  const html = `<form><input name='jetpack_contact_form_jwt' value='abc.def.ghi' />
    <input name='contact-form-id' value='62' /><input name='contact-form-hash' value='abc123' />
    <input name="g62-name"><input name="g62-email"><textarea name="g62-message"></textarea></form>`;
  const fields = contactFields(html, {
    name: 'Lee',
    email: 'lee@example.org',
    message: 'A private question',
    duration: 12,
  });
  expect(Object.fromEntries(fields)).toMatchObject({
    jetpack_contact_form_jwt: 'abc.def.ghi',
    'contact-form-id': '62',
    'contact-form-hash': 'abc123',
    'g62-name': 'Lee',
    'g62-email': 'lee@example.org',
    'g62-message': 'A private question',
  });
  expect(() => contactFields(html.replace('g62-message', 'g62-other'), {})).toThrow();
});

it('publishes only approved replies for the requested post without private fields', () => {
  const reply = {
    id: 9,
    post: 91,
    parent: 3,
    status: 'approved',
    author_name: 'Lee',
    author_email: 'private@example.org',
    content: { rendered: '<p>Thank you!</p>' },
  };
  expect(
    publicComments([reply, { ...reply, status: 'hold' }, { ...reply, post: 99 }], 91)
  ).toStrictEqual([{ id: 9, parent: 3, author: 'Lee', text: 'Thank you!' }]);
});

it('only treats a WordPress comment permalink redirect as success', () => {
  expect(commentAccepted(302, 'https://updates.example.org/post/?unapproved=4#comment-4')).toBe(
    true
  );
  expect(commentAccepted(302, 'https://updates.example.org/wp-login.php')).toBe(false);
  expect(commentAccepted(403, '#comment-4')).toBe(false);
});

it('limits repeated submissions without blocking another reader', async () => {
  for (let i = 0; i < 5; i++) expect(await allowSubmission('reader@example.org')).toBe(true);
  expect(await allowSubmission('READER@example.org')).toBe(false);
  expect(await allowSubmission('another@example.org')).toBe(true);
});

it('sends WordPress only the chosen name and comment fields with the matching account email', () => {
  const input = {
    account: 'reader',
    name: 'Inkling',
    email: 'stale@example.org',
    message: 'Love this!',
    parent: 4,
  };
  const account = { id: 'reader', name: 'Private name', email: 'private@example.org' };
  expect(Object.fromEntries(commentFields(91, input, account))).toStrictEqual({
    comment_post_ID: '91',
    comment_parent: '4',
    author: 'Inkling',
    email: 'private@example.org',
    comment: 'Love this!',
  });
  expect(commentFields(91, input, { ...account, id: 'other' })).toBeNull();
  expect(commentFields(91, input, null)).toBeNull();
  expect(commentFields(91, { ...input, account: null }, null).get('email')).toBe(
    'stale@example.org'
  );
});
