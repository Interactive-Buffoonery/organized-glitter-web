import { showLatestPost } from './lib/latestPosts';

const section = document.querySelector<HTMLElement>('[data-latest-post]');
if (section) void showLatestPost(section);
