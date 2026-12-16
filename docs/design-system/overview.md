# Design system overview

Start with [How to design for Organized Glitter](../../DESIGN.md) for the rules and examples. This page covers the web components and the reasons for a few exceptions.

## Typography

Current implementation in `src/index.css` defines these Tailwind font tokens:

- `font-sans`: Karla, used as the default body family.
- `font-handwritten`: Caveat, used as a friendly accent. Default use is the page H1; project create/edit forms may instead use it for the small rotated `Adding`/`Editing` label above a Karla H1.
- `font-mono`: OpenMono Kinky for exact values and short, right-aligned links at the end of a section. Use semibold for these links and a single arrow glyph, as in “More about me →”.

## Font hosting

Self-host all app fonts. Karla and Caveat come from Fontsource. The app bundles Latin subsets of [OpenMono Kinky](https://github.com/anomalyco/openmono/tree/6a91729ee0fcdd22894bac658db77145cf128401/fonts/OpenMonoKinky/woff2) Regular and SemiBold. Other scripts use the system monospace fallback. Keep the license in `public/fonts/` and check the offline cache budget when refreshing fonts.

Transactional email templates may need separate compatibility decisions. If remote email fonts are retained, document that as an explicit exception.

## Color tokens

Use semantic Tailwind utilities backed by HSL CSS custom properties in `src/index.css`:

- surfaces: `bg-background`, `bg-card`, `bg-popover`, `bg-muted`
- text: `text-foreground`, `text-muted-foreground`, semantic status text
- borders: `border-border`, `border-input`
- actions: `bg-primary`, `text-primary-foreground`, `bg-accent`, `text-accent-foreground`

Use `text-link` for readable link text on public surfaces. Inline links in prose
also need a persistent underline; the decorative `text-primary` color alone is
not a sufficient text-link treatment in Berry Cream Light.

Guests see Lilac Dusk in the system appearance by default. Signing out returns to Lilac Dusk and System.

[The account creation hook](../../pb_hooks/appearance.pb.js) sets `web_theme_palette` to `raspberry-sunrise` when a new record has no web choice. Keep that decision out of sign-in and profile reads. Existing accounts with an empty value keep Berry Cream. iOS reads its own `theme_palette` and defaults to Raspberry Sunrise.

Use [the shared palette styles](../../src/styles/palettes.css) for Lilac Dusk, Raspberry Sunrise, Sorbet and Pool Party. The picker shows each background in miniature. Keep the Settings picker and announcement hidden until the profile supports both `web_theme_palette` and `last_seen_announcement`.

New visitors start in System mode (matching the device light or dark appearance), including on public marketing, auth, and `/links` pages. Visitors can choose Light, Dark, or System, and the browser remembers their choice. Signing in applies the saved account preference; accounts without a saved preference use System. Browser preferences do not overwrite account preferences.

In Light, quiet interactive hover and highlighted option surfaces use `secondary` with `secondary-foreground`. Reserve the stronger purple `accent` for selected states and deliberate emphasis, not generic mouse-over feedback.

Avoid hardcoded gray/white surface classes unless an explicit implementation exception applies. Product code should prefer semantic tokens such as `bg-card`, `bg-background`, `text-foreground`, and `border-border`; glass surfaces should prefer `GlassPanel` and the glass variables below.

## Page backgrounds

- In the app, draw `.page-atmosphere` once behind the viewport. On the four new palettes, `SiteHeader` and rows with `palette-sticky-row` start transparent. The header's `data-scrolled` state restores their backgrounds as content moves beneath them. Keep dividers between groups of fields.
- The home page and the Astro blog at `/updates/` can use paper and handwritten labels. Only the blog uses decorative washi tape. Keep those styles in `src/components/marketing/`, `src/styles/scrapbook.css` and `blog/src/`. Use Karla for articles. Keep the signed-out header and footer consistent.
- Use `html.utility-register` on `/links` to cover the whole viewport, including safe areas, with a solid background. Use plain links and Karla.

## Home and Library shortcuts

Use the same [tap, hold and swipe gestures](../../DESIGN.md#home-and-library-shortcuts) on mobile web and in the app. Swipe left to reveal the actions below, in order from left to right. More opens the same menu as a long press. Swiping alone never changes a record.

| Item                                            | Visible shortcuts   |
| ----------------------------------------------- | ------------------- |
| Home, including pinned items and coloring pages | Log, Photo, More    |
| Library kit in progress                         | Log, Photo, More    |
| On hold                                         | Resume, Log, More   |
| In stash                                        | Kit up, Start, More |
| Kitted                                          | Start, Edit         |
| Wishlist                                        | Purchased, Edit     |
| Purchased                                       | Received, Edit      |
| Completed                                       | Photo, Edit         |
| Archived or destashed                           | Edit                |
| Coloring book                                   | Pages, Status, More |

Show More on swipe only when the menu has actions beyond the first two. Keep Pause and Complete in More for active kits. A coloring book opens its pages. Log progress against a page.

- Keep one row open at a time. Close it on a short swipe right, a tap outside, scrolling or Escape. Keep the title readable and the row height steady as actions appear.
- Cancel a hold when the finger starts scrolling or swiping. Keep screen edges available for browser navigation in Library. Respect Reduce Motion.
- Give full-width rows and every Library Grid card a visible More button with the item name in its accessible label. Support Shift+F10 on Library items and keep hidden shortcuts out of the tab order.
- Keep reordering on the Home grip separate from swiping. Show a grip only when two or more pins can be reordered. Keep an open progress form intact when other pins change.

When Library artwork is missing, center Sparkles for a kit or BookOpen for a coloring book. Use the foreground color on a mix of 14% palette primary and 86% card.

In kit Grid, keep colored status text on the left and dimensions and drill shape on the right. Wrap measurements below the status on narrow cards. On the smallest cards, keep measurements available to screen readers and shrink the visible More icon while preserving its 44px target.

In compact kit List, use a 72px square inset cover. Show dimensions and drill shape above the status. On desktop, use a 92×69px inset cover and align dimensions, drill shape, status and More in columns. Keep company and artist under the title when available. In both Grid and List, show the corresponding date when sorting by purchase, receipt, start or finish.

On desktop, show an × on each selected Library status except All. On compact screens, keep the status picker beside Library and show removable status chips above the results. Show other applied filters by name beside the result count. Removing a chip keeps the search and all other selections. Offer Clear filters for multiple selections.

## Feedback notifications

The app uses Sonner through a small local notification layer:

- `src/components/ui/sonner.tsx`: the global `<Toaster />` wrapper mounted once
  in `src/components/layout/AppProviders.tsx`.
- `src/lib/notifications/index.ts`: the public app-facing barrel for feature
  code.
- `src/lib/notifications/notify.ts`: routes app notifications to Sonner and
  owns default durations.

Feature code should import from the `@/lib/notifications` barrel and call
`notify()` or the `notifySuccess`, `notifyWarning`, `notifyError`, and
`notifyInfo` helpers instead of importing `toast` from `sonner` directly. This
keeps durations, kind routing, and copy shape consistent.

Treat the barrel as the public boundary. Direct relative imports from
`notify.ts` or `types.ts` are for files inside `src/lib/notifications/**`, such
as implementation tests.

```ts
import { notify } from '@/lib/notifications';

notify({
  kind: 'success',
  title: 'Project saved',
  description: 'Everything synced correctly.',
});
```

`notify()` accepts the `AppNotification` shape from
`src/lib/notifications/types.ts`:

```ts
type NotificationKind = 'success' | 'warning' | 'error' | 'info';

interface AppNotification {
  kind: NotificationKind;
  title: string;
  description?: string;
  durationMs?: number;
}
```

The convenience helpers use the same optional description and duration
arguments:

```ts
import { notifyError, notifyInfo } from '@/lib/notifications';

notifyError('Could not save project', 'Please review the highlighted fields.');
notifyInfo('Import complete', '12 projects were added.', 7000);
```

Use `notify()` when the call site already has a structured object or needs to
branch on `kind`. Use the convenience helpers for simple title, description,
and duration calls. Pass `durationMs` only when the copy needs a deliberate
override from the shared default.

Current default durations are defined in `notify.ts`:

- success: `4000`
- warning: `5000`
- error: `6000`
- info: `4000`

The global toaster is intentionally a solid overlay surface, not a glass panel:

- position is `top-right`
- `closeButton` is enabled for dismissibility
- `richColors` is disabled so local class names control contrast
- app themes are mapped to Sonner's supported `light`/`dark` color schemes
  before they reach Sonner; legacy Catppuccin preference names must never be
  passed through as Sonner's `theme` prop
- base toast styling uses forced `bg-card`, `text-card-foreground`,
  `border-border`, and explicit title/description colors
- success and warning use readable emerald/amber status surfaces
- error uses the destructive token pair (filled surfaces use `bg-destructive`;
  standalone danger text uses `text-destructive-text`, which is the same red in
  Light but a lighter readable red in Dark)
- info stays neutral on the card surface

Sonner's default close control is restyled in `src/index.css` with
`[data-sonner-*]` selectors so it sits on the **right** inside toast padding:
transparent background, no border or shadow, bare X glyph (not Sonner's
floating chrome).

When adding a notification kind, update `NotificationKind`, `DEFAULT_DURATION_MS`,
the `notify()` switch, `toastClassNames` and icons in `sonner.tsx`, the
this section.

## Glass system

See [`glass.md`](./glass.md) for the detailed glass style guide, including the
Dialog close-button contract (glass icon button, coarse-pointer sizing, and the
`showCloseButton` opt-out for media dialogs).

Use these shared styles for glass surfaces and highlights so they stay consistent across themes.

- `GlassPanel` from `src/components/ui/glass-panel.tsx`
- `--glass-bg`
- `--glass-border`
- `--glass-highlight`

Avoid new `bg-white/*`, `border-white/*`, `shadow-white/*`, or equivalent `rgba(255, 255, 255, …)` glass styling in app UI. Existing usages should be migrated case-by-case to semantic surface or glass tokens. Public home paper surfaces and `/links` should not be converted to glass to satisfy this rule.

## Page layout direction

Prefer the modern glass/iOS page patterns documented in `glass.md` when working on product app page-level surfaces:

- `container mx-auto px-4 py-6` page chrome
- handwritten/friendly H1 treatment where appropriate, with the project create/edit label exception documented in `DESIGN.md`
- `GlassPanel` for grouped content
- consistent section rhythm inside panels
- ghost Back/Edit/overflow buttons in sticky top bars, so the page H1 stays the visual anchor
- `SectionHeading` for page-region headings: sentence case Karla at `text-base`, no dash, count, or uppercase eyebrow label

## Mobile touch targets

`src/index.css` applies a global mobile-only rule that forces a `min-height: 44px` floor on raw `<button>`, `input[type="submit"]`, and `input[type="button"]` elements (Apple HIG / Material tap-target guidance). The rule lives inside the mobile `@media` block and is intentional; it should not be removed or weakened.

Consequences to be aware of when authoring components:

- Any `<button>` rendered inline (inside a badge, chip, table cell, breadcrumb, etc.) will inflate to at least 44px tall on phones, which can stretch its container. This includes the shared `Button` when it renders a native button.
- The rule has a narrow opt-out: `[data-close-button]`. This was carved out for Sonner toast close affordances and is reused by the X button inside `TagBadge` (`src/components/tags/TagBadge.tsx`) for the same reason: a destructive-adjacent inline icon where a 44px hit area would visually dominate the surrounding chip. Use `data-close-button` only for similar incidental dismiss/remove icons inline in text, never for primary actions.
- For standalone primary actions (e.g. "Add tag" in `InlineTagManager`), let the 44px floor apply on mobile even if the desktop styling is smaller (`h-8`, `text-xs`). The asymmetry is correct: desktop stays compact, phones get a reliable hit target.
- `Button asChild` renders its child element, often an anchor, so the global `button` selector cannot size it. The shared `Button` gives these links a 44px minimum height and width on coarse pointers. Keep compact desktop sizes such as `size="sm"` for quiet chrome; the shared touch rule covers the link.

If a future inline button looks unexpectedly tall on phones, this rule is the first place to look.

## UI primitive choices

shadcn/Radix remains the default foundation for simple primitives, app chrome, and composed
surfaces. Use the app-owned wrappers in `src/components/ui` before importing a third-party
primitive directly into product code.

React Aria may be used behind app-owned wrappers for interaction-heavy primitives where it provides
stronger behavior than the available shadcn/Radix wrapper. Good candidates include calendars,
date/time inputs, comboboxes, and advanced selection widgets. Keep the wrapper API app-shaped so
callers do not depend on React Aria types unless the public contract explicitly needs them.

## Date fields

Product UI should use `DateField` from `src/components/ui/date-field.tsx` instead of native
`input[type="date"]`. The shared field keeps manual `YYYY-MM-DD` entry for fast desktop editing,
normalizes common US slash dates like `7/3/2024` on blur, and opens an app-styled React Aria
calendar with month/year navigation so mobile users do not see the browser-native date picker.
Product code should not import React Aria date primitives directly.

Date values remain date-only strings. Do not convert them through `new Date(value)` before storage
or form submission; use the shared date-field helpers or existing date-only helpers in
`src/utils/date/timezoneUtils.ts` when a date object is needed for display or calendar selection.

## Detail sidebars

Applies to the kit, coloring book and coloring page detail sidebars.

- **Sections get a hairline.** `border-border/60` between sections, 24px above and below, headings at `SectionHeading` size. Equal gaps with nothing between them made the sidebar read as one long list.
- **About is read-only.** Facts render as `DetailFields` rows. One Edit link in the heading opens the edit drawer, and Add on an empty row opens the same drawer. The book and the phone kit sidebar use the page's own Edit button instead. Inline editors made every row a 44px target, so rows sat further apart than sections, and the kit sidebar had six different ways to edit.
- **Status, notes and tags edit in place.** They change often; the rest does not.
- **Same formats everywhere.** Dates read "Mar 2", with the year only for past years (`formatDetailDate`). Links show the site name and open the full URL.
- **Touch hides empty rows.** On coarse pointers an empty row is hidden, and one "Add details" link shows when every row is empty. A column of Add links is a column of 44px targets again.
- **Book exception.** About stays collapsed on desktop so the full-width page grid stays near the top.

## Progress journal

Kit and coloring page journals use [JournalEntryRow](../../src/components/shared/JournalEntryRow.tsx). Keep the handwritten date above the entry on phones and to its left on desktop. Align the markers on one dashed line. Keep the photo with its text and leave text-only entries flat. Grid view keeps its own layout.

## Current product surfaces

- Library (`/dashboard`): shared project collection shell with craft segmented control, one craft-specific primary action on desktop, glass filter sidebars on desktop, and flat result grids/lists.
- Diamond painting detail: photo-led on mobile; title above a main photo/journal column and 320px sticky metadata sidebar on desktop. The sidebar follows Detail sidebars and the journal follows Progress journal above.
- Project edit: opens as a drawer over the detail page rather than a route navigation. Desktop uses a right-side Radix `Sheet`; phones use a vaul `Drawer` at full viewport height. The `/projects/:id/edit` route remains as a direct-link fallback. See `glass.md` for the layout contract.
- Coloring book edit: follows the same drawer-first pattern from `/coloring/:id`, with `/coloring/:id/edit` preserved as the direct-link fallback. Archive and Delete sit in the drawer footer alongside Cancel and Save changes.
- Randomizer: wheel-first two-column layout. On phones the numbered wheel and result lead; on desktop the selection list sits on the left with the wheel on the right. Craft mode and status eligibility checkboxes sit above the target list. The wheel uses numbered segments with a text key mapping numbers to target names; it is the only full-palette data-visualization exception and must keep its pattern/key/reduced-motion support. Spin history lives in a collapsible accordion below the wheel.
- Coloring books: cover-led detail pages with quiet chrome, dense page grids, mystery chips, and inline notes/tags. Publisher and illustrator taxonomy belongs to the coloring vertical, but the page still follows the shared library model.
- Coloring pages: a flat artwork canvas and progress journal, with a sticky 320px sidebar on desktop. Mobile leads with the photo, then the title, status, dates, colors and mystery reveal, then the journal. The sidebar follows Detail sidebars and the journal follows Progress journal above. Page photos preserve the whole artwork by default.

## Maintenance rules

- Keep detailed design guidance in `docs/design-system/`.
- Keep `AGENTS.md` concise and link here for design-system specifics.
- When implementation and docs disagree, update this overview or file a follow-up before continuing design-system work.

## App icon

The app icon uses Sarah's hand-drawn pink and lilac pieces with a raspberry diamond on a navy tile, without an added outer border. See [App icon](./app-icon.md) for the approved colors, editable source, and export command.

Coloring page Colors follows the summary strip and dates, with a two-column
symbol, code and swatch key. Copy and Edit colors lead to the existing color
workflow. Empty codes use a dashed swatch and Add code. No extra panel is added.

## Page-not-found recovery

`public/404.html` is the server's standalone recovery page, styled by
`public/css/not-found.css`. It uses the flat public utility register, the approved
app icon, and a self-hosted Karla font. Keep its Light and Dark colors aligned
with the semantic palette. It follows System without JavaScript and reads an
explicit saved Light or Dark preference when JavaScript is available.

`src/pages/NotFound.tsx` handles unmatched client-side routes inside the product
shell, with the product Caveat H1. Both versions offer a primary Back to home
link and a quieter Open your library link. Their copy and destinations come
from `src/content/not-found.json`. The build generates `public/404.html` from
`scripts/templates/404.html` with `scripts/generate-not-found.mjs`. After changing
the shared content or template, run `node scripts/generate-not-found.mjs` and
commit the generated page. The server version must remain usable without React, JavaScript, or PocketBase.

Run `pnpm exec playwright test --config playwright.built-app.config.ts --project=not-found`
to check both recovery surfaces. The suite checks a built server response for
HTTP 404, then reaches the client fallback through browser history without a
document reload, and follows the shared recovery links. Static checks verify
the generated HTML is current. Results are written to `.tmp/built-app-qa/report/`.
