# Community Events

## Review a submission

1. Open the private Contact inbox. **Submit an event** sends the title and labeled event details here. Verify the host, dates, crafts, links and hashtags. For a one-day event the form fills in the same date twice. Check the directory and pending pages for duplicates.
2. In WordPress, create a **Page** under **Events** and save it as a draft. Use the event name for the title. Pick a permanent lowercase slug with letters, numbers and single hyphens. Reserve `new` and `submit`. Give a new edition its own page.
3. Add one default **Code** block. Copy the reviewed fields from the message, or fill in the example below. Keep each field on one line. Use `Coloring`, `Diamond painting` or both separated by a comma. Omit optional fields you don't need. Check each link and hashtag before including it. Use public HTTPS links without credentials. Keep names of senders, email addresses, private notes, images, forms and embeds out of the page.
4. Check the draft and choose **Publish**. This is the approval step. A Contact message never creates a page.
5. Check the listing and its direct link after the next refresh. To correct it, edit the same page, keep the slug and choose **Update**. To withdraw it, switch to draft. Leave past events published to preserve links.

```text
Host: Pine & Paper
Crafts: Coloring, Diamond painting
Start: 2027-01-01
End: 2027-01-31
Announcement: https://example.org/winter-woods
Summary: Choose a scene with a winter woodland animal.
Instagram: #WinterWoods, #WinterPages
Link: https://example.org/host-group
```

A listing needs a page title, `Crafts` and at least one public link, video or hashtag. Omit the host, summary and dates if you don't know them. Keep the same page when more details arrive.

Use `When: 2027` or `When: 2027-01` if only a year or month is confirmed. Leave out `Start` and `End` in that case. These events appear under **Dates to be confirmed** and move to past events after that month or year. A known month also appears in its month view. Only exact dates mark calendar days. An event that runs from January 1 to December 31 appears under **All year** instead of filling every day. Replace `When` with both `Start` and `End` once the dates are known.

```text
Crafts: Diamond painting
When: 2027-01
Link: https://example.org/group
```

- Add one `Host` line per person or group, up to ten. Use `Host: Alex | Paper & Pine | @paperpine` for a name, channel and YouTube handle. Use `Host: Paper & Pine` if you only have a name. When a submission includes a channel link, the message repeats the handle as the channel name. Replace the first one with the channel's name if you know it. Check each channel before approving the event.
- `Announcement` is the main public link. A TikTok, Instagram or YouTube post can be the announcement.
- `Link` adds a public link under **Where to join**. Repeat this line for each extra post, group or website, up to ten links. Recognized video links appear as players.
- `Instagram` makes each hashtag a link to Instagram. Use `Hashtag` for plain text tags. Separate multiple tags with spaces or commas.
- `YouTube` takes a watch, youtu.be, Shorts, Live or embed URL.
- `TikTok` takes a full video URL in the form `https://www.tiktok.com/@creator/video/7123456789012345678`. The submission form accepts short TikTok shares as `Link`. Open the share when reviewing it and replace it with the full video address for playback. Short links alone stay clickable.
- The event detail page shows each distinct video from these fields, `Announcement` and `Link` once, with a direct link under **Where to join**. Verify that the video is public and permits embedding. Never paste iframe code into WordPress.
- The calendar ignores older `Rules` lines. Use `Summary` for the event description.

Both dates are inclusive calendar days in America/New_York. Use YYYY-MM-DD, with the same date twice for one day. Times and offsets are rejected. Blank lines, empty fields, extra commas and different capitalization are ignored. Anything else that can't be read hides that listing, and the server log records the page ID and reason once. Use one Code block with its default styling, no extra paragraphs. Check the rendered WordPress response if the host rewrites that markup.

## Review an update

When submissions are enabled, anyone can choose **Update this event** on a listing. The form sends the proposed change and optional source link to the private Contact inbox with the event title, WordPress key and page URL. The public listing stays as it is until you approve a change.

Check the key and link against the original WordPress page and confirm the change with the host. Keep the sender's contact information private. Edit the existing page and choose **Update** to keep the listing's ID and link. Confirm the change on the calendar and the event page after refresh.

## Set up a private test site

- Use a separate WordPress site with pretty permalinks, the usual Updates pages and a top-level published page with slug `events`. Publishing a page under **Events** makes it public on the calendar, so give publishing access only to people who approve events.
- Treat WordPress itself as a public source. Check its own search, sitemap, feed and direct page handling separately from the app.
- In the web build, use the existing `BLOG_ENABLED=true` and `WORDPRESS_API_URL` settings and add `WORDPRESS_EVENTS_PARENT_ID` with the same parent ID. Omit it to disable the directory. Set `EVENT_SUGGESTIONS_ENABLED=true` only when `WORDPRESS_CONTACT_URL` is configured and delivery, spam filtering, inbox access and retention have been verified. Until then, leave submissions off. Decline submissions privately and follow the agreed inbox retention period.
- Build with `pnpm build` and serve the combined output with `pnpm start`. Open `/events/`. The Astro build supplies the layout and assets. The local server and Spacefast handler render the directory and details on request. Astro preview alone does not run these handlers.
- Validate publishing, correction, withdrawal, a direct reload, craft filters, narrow screens and Contact on a nonproduction host. Check Updates and RSS for leaks. The site sitemap links to the directory and each approved listing. The Updates sitemap stays article-specific.

The server reads public child pages without credentials. It refreshes on the first request in each 30-second window. During a read failure, saved listings under a day old carry a warning. The copy lives in memory, so restarting the server clears it. The reader retries after five seconds and returns 503 when no usable copy remains. A successful refresh replaces the entire set, including removals. The stable key is `og-wp-<page ID>`. Private saving is a separate feature.

## Check search visibility at launch

Set `VITE_APP_URL` to the public Astro site origin. Check the response HTML for `/events/` and a listing before loading JavaScript. The title, description, canonical URL, social tags and links should point readers to the public site. Check that the event breadcrumb uses the same canonical URL. Verify that robots.txt advertises the root sitemap and allows these pages. Keep raw WordPress event pages out of search if the backend is on a separate public domain.

Check `/sitemap.xml` on the public site for approved event URLs only, without date or craft filters. Submit the root sitemap in Google Search Console and inspect the directory and a sample listing after launch. Online-only craft events can appear as regular search results. Google's [event experience](https://developers.google.com/search/docs/appearance/structured-data/event) requires a physical location.
