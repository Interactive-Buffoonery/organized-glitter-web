import { expect, it } from 'vitest';
import { validateAvatarPhoto } from './avatarPhoto';

it('rejects a GIF even when the source bypasses the avatar file filter', () => {
  const gif = new File([new Uint8Array(256)], 'avatar.gif', { type: 'image/gif' });
  expect(validateAvatarPhoto(gif).isValid).toBe(false);
});
