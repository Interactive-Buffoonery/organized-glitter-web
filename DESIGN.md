---
name: Organized Glitter
description: Track diamond paintings, coloring books and progress photos.
colors:
  primary: '#d13d78'
  primary-dark-mode: '#f58ab5'
  accent: '#8535d4'
  accent-dark-mode: '#caa4f9'
  destructive: '#ca2b2b'
  destructive-dark-mode: '#ca2b2b'
  destructive-text-dark-mode: '#f17e7e'
  link-dark-mode: '#f58ab5'
  background: '#f8e8f6'
  background-dark: '#151533'
  foreground: '#48333f'
  foreground-dark: '#f7f2f7'
  card-light: '#fdf6f9'
  card-dark: '#231e3e'
  muted: '#f2e3eb'
  muted-dark: '#2d2749'
  muted-foreground: '#765669'
  muted-foreground-dark: '#beb1c3'
  border: '#e5cdd9'
  border-dark: '#474059'
  aurora-purple: '#a276da'
  aurora-pink: '#e35da8'
  aurora-blue: '#a464d4'
  aurora-teal: '#29ab97'
typography:
  display:
    fontFamily: 'Caveat Variable, Caveat, cursive'
    fontSize: 'clamp(1.875rem, 4vw, 2.5rem)'
    fontWeight: 500
    lineHeight: 1.05
    letterSpacing: '-0.01em'
  headline:
    fontFamily: 'Karla, ui-sans-serif, system-ui, sans-serif'
    fontSize: '1.5rem'
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: '-0.01em'
  title:
    fontFamily: 'Karla, ui-sans-serif, system-ui, sans-serif'
    fontSize: '1.125rem'
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: 'normal'
  body:
    fontFamily: 'Karla, ui-sans-serif, system-ui, sans-serif'
    fontSize: '0.9375rem'
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: 'normal'
  label:
    fontFamily: 'Karla, ui-sans-serif, system-ui, sans-serif'
    fontSize: '0.75rem'
    fontWeight: 500
    lineHeight: 1.3
    letterSpacing: '0.04em'
  mono:
    fontFamily: 'OpenMono Kinky, ui-monospace, SFMono-Regular, monospace'
    fontSize: '0.8125rem'
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 'normal'
rounded:
  sm: '8px'
  md: '10px'
  lg: '12px'
  panel: '16px'
spacing:
  xs: '4px'
  sm: '8px'
  md: '16px'
  lg: '24px'
  xl: '32px'
components:
  button-primary:
    backgroundColor: '{colors.primary}'
    textColor: '#ffffff'
    rounded: '{rounded.md}'
    padding: '0 16px'
    height: '36px'
  button-primary-hover:
    backgroundColor: '{colors.accent}'
    textColor: '#ffffff'
  button-glass:
    backgroundColor: '{colors.card-light}'
    textColor: '{colors.foreground}'
    rounded: '{rounded.md}'
    padding: '0 16px'
    height: '36px'
  button-glass-destructive:
    backgroundColor: '{colors.destructive}'
    textColor: '#ffffff'
    rounded: '{rounded.md}'
    padding: '0 16px'
    height: '36px'
  panel:
    backgroundColor: '{colors.card-light}'
    textColor: '{colors.foreground}'
    rounded: '{rounded.panel}'
    padding: '24px'
  chip-status:
    backgroundColor: '{colors.muted}'
    textColor: '{colors.foreground}'
    rounded: '{rounded.lg}'
    padding: '4px 10px'
    height: '24px'
  input-field:
    backgroundColor: '{colors.card-light}'
    textColor: '{colors.foreground}'
    rounded: '{rounded.md}'
    padding: '8px 12px'
    height: '36px'
---

# How to design for Organized Glitter

Someone holding a drill pen should be able to open a kit, log progress and get back to it with one hand. Someone sorting a hundred kits on a laptop needs room to compare covers, filter the list and edit details.

Start with what the person came to do. On a kit page, give the photo the most room and make **Log progress** easy to find. Keep Back, Edit and More available without making them look equally important.

## Color and appearance

**Palette** changes the colors. **System, Light and Dark** choose which version of those colors to show. Switching from Light to Dark keeps the same palette.

| Palette           | Light                     | Dark                                           | Selected controls          |
| ----------------- | ------------------------- | ---------------------------------------------- | -------------------------- |
| Berry Cream       | Blush fading to lilac     | Navy with a soft lavender glow near the bottom | Berry or raspberry accents |
| Lilac Dusk        | Violet, lilac and pink    | Indigo, purple and plum                        | Lilac                      |
| Raspberry Sunrise | Pink, peach and lavender  | Raspberry, deep rose and plum                  | Rose                       |
| Sorbet            | Mango, pink and violet    | Red, magenta and violet                        | Mint                       |
| Pool Party        | Aqua, sky blue and yellow | Teal, blue and indigo                          | Pink                       |

- Start new accounts in **Raspberry Sunrise** in both Light and Dark. This is also the iOS default when someone has no saved iOS choice.
- Keep existing web accounts on the look they have today. An empty web preference means Berry Cream. A new browser or a first visit from another device never resets a palette.
- Tell returning users about the new choices once. If they saw the previous update, show just the color announcement. Otherwise include the themes in the full update. Remember dismissal on the account. New users get the welcome tour.
- Use Lilac Dusk for signed-out visitors. Follow the system appearance unless the visitor chooses Light or Dark.
- In Settings, show each palette by name with a small preview of the background and selected color. Mark the current choice with an outline and checkmark. Let long names wrap.
- Web saves the palette in `users.web_theme_palette`. iOS uses `users.theme_palette`. Changing one leaves the other alone. Keep the web picker and announcement hidden until the account can save both the palette and the announcement dismissal.
- Leave the [app icon](docs/design-system/app-icon.md), project artwork and status colors alone when the palette changes.

### Make the header part of the page

On a phone, open Library and look from the top edge down to the craft switcher. With any of the four new palettes, the color should flow behind the logo, the Library title and the controls. If you can see a strip between them, check the header background, blur and bottom border.

1. Draw the background once, behind the page and the top safe area. Anchor it to the screen so a long list looks the same as a short one. On web, the three overlapping colors fade into the base color across the top 43% of the screen.
2. At the top of the page, let the background show through the header and any row pinned below it. This includes the Back and Log progress row, Settings tabs and month headings in Notes.
3. As content scrolls underneath, bring back enough of the row's background to keep the text readable. Clear it again when the user returns to the top. On web, use `palette-sticky-row` under `SiteHeader`.
4. Keep thin lines between groups of information, such as Notes and Tags. Remove the lines that cut across the page behind the navigation.

Keep gradients off buttons, panels, chips, dividers, text and hover states. Palette previews can repeat the page background in miniature. A fade behind photo controls and a loading shimmer each serve a separate purpose.

### Choose colors by what they do

Use the shared color names in components. [Base colors](src/index.css) and [palette colors](src/styles/palettes.css) define the exact values for both modes.

| For                   | Use                                                                                                                                                                           |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Main action           | `primary` with `primary-foreground`. Keep the strongest color to about 10% of the screen or less.                                                                             |
| Active tab or segment | `palette-selected` pairs the fill with readable text. Use `secondary` for ordinary hover feedback.                                                                            |
| Text and links        | `foreground` for body text, `muted-foreground` for supporting details. Use `text-link` and underline links in sentences.                                                      |
| Status                | Keep the existing status color, icon and label together. A person should still know the status in a grayscale screenshot.                                                     |
| Delete and errors     | Pair `bg-destructive` with `text-destructive-foreground` on filled buttons. Use `text-destructive-text` for messages and icons. Dark mode needs a lighter red for small text. |

### Show which craft it is

Use the same icon and color for a craft on every screen.

| Craft            | Icon          | Fill                                             |
| ---------------- | ------------- | ------------------------------------------------ |
| Diamond painting | `Grid3x3`     | `primary` with `primary-foreground`              |
| Coloring         | `Highlighter` | `palette-selected` with a thin `primary` outline |

- Use Lucide icons. Do not draw new ones.
- Berry Cream has no `palette-selected` color. Use `secondary` with `secondary-foreground` there.
- Keep `BookOpen` for an actual coloring book.
- Use `Grid2X2` for a grid view button so it does not look like diamond painting.
- Pair the color with the icon or a text label. Never rely on color alone.
- Take craft colors from the palette. Do not add a fixed color for a craft.

## Layout and type

- Put the page title above the content. Use `container mx-auto px-4 py-6` for the page. Let lists, photos, grids and text sit directly on it.
- Use Caveat for the page title. On create and edit forms, put **Adding** or **Editing** in Caveat above the project name in Karla. Long names are easier to read that way. Journal dates also use Caveat.
- Use Karla for controls, body text and section headings. Keep paragraphs around 65 to 75 characters wide.
- Use OpenMono Kinky for date inputs, color codes, filenames and other values people copy. Use its semibold weight for short links at the end of a section, such as “More about me →” and “Read the Post →”. Align these links with the right edge of the text above them. Keep inline links in the surrounding typeface.
- Use arrow glyphs such as `→` and `←` in link and button text. Avoid typed substitutes such as `->`, `-->` and `<-`.
- Separate small facts with commas, spacing or their own lines. Leave out dots between items. Write dates in words, such as Feb 1, 2027.
- Use `SectionHeading` once for each group. Write **About this kit** in sentence case. Leave out decorative marks, uppercase labels and counts beside the heading. A screen reader can announce a useful count separately.
- Group related controls in one `GlassPanel`, such as the Library filters. Use `Section` and 24px of space on either side of a thin divider between groups. Skip the divider above the first group.
- Keep panels separate. Reuse the [panel's border, blur and shadow](docs/design-system/glass.md). Avoid nested panels, white overlays and a shadow on every item.

## Keep familiar actions consistent across screens

When an action appears on another screen, reuse its component, label, icon and placement. Keep spacing, gestures and feedback consistent so people can use what they learned elsewhere. Adapt the layout to the space available while keeping controls in the same relative order.

For example, Home and Randomizer’s **Next up** each have their own pins and saved order. Both use the same row layout, with a drag handle on the left, a thumbnail and project details in the middle, and actions on the right. Both offer **Reorder** with up and down arrows as an alternative to dragging.

## Actions and forms

| Action                                            | Treatment                                                                     |
| ------------------------------------------------- | ----------------------------------------------------------------------------- |
| Log progress, Save changes or New kit             | One filled primary button in view                                             |
| Back, Edit and More in a toolbar                  | Small `ghost` buttons                                                         |
| Secondary action in a panel                       | `glass` button                                                                |
| Show more, Clear all or inline Save and Cancel    | Underlined text with a visible focus ring                                     |
| Two or three choices where only one can be active | `SegmentedControl` with a solid track on the page or a glass track in a panel |

Use the shared [UI components](src/components/ui). Give fields a visible label. Use `DateField` for dates and keep date-only values as strings. Use `useNumberInput` so clearing a number leaves the field empty.

On phones, use 16px input text and give controls at least 44px of tap space. Keep the keyboard focus ring visible. Give icon buttons accessible names. Respect Reduce Motion and make sure people can tell what changed when animations are off.

Keep the create button in the middle of the five phone navigation slots. Use `ProjectFormFooter` for sticky form actions so Save stays clear of the bottom bar and safe area. Use `useIsPhone` for the 640px phone layout and `useIsMobile` for the 1024px tablet breakpoint.

## Home and Library shortcuts

On mobile web and in the app, tap to open an item. Hold it still for half a second to open More. This works on Home rows and in all three compact Library views, including Grid. Lifting your finger leaves the menu open. Choose an action with a separate tap.

Swipe left on a Home row or a full-width Library row in List or Table to reveal shortcuts on the right. A short swipe back closes them. Keep Grid cards in place so a swipe never covers the next card. Leave desktop tables unchanged.

Keep More within reach without a gesture. See the [shortcut labels and interaction rules](docs/design-system/overview.md#home-and-library-shortcuts).

## Coloring pages and selection

Use a portrait 3:4 frame for each coloring page, with or without artwork. Keep that shape in every grid size, including By tens, and in page thumbnails across the app. Change the number of columns to adjust density. Keep the page number readable when the page is selected or belongs to a collection.

Use a square checkbox with slightly rounded corners for multiple selection. On page tiles, put it in the upper left and make the whole tile tappable. A checked box shows a checkmark. Keep the small round status dot in the upper right. Status stays visible and independent of selection.

## What each screen needs

- **Library** keeps the craft switcher above the results. Desktop has one filter sidebar and a New kit or New book button. On phones, open filters in a drawer about 70% of the screen height so people can see the results change. Keep the existing `/dashboard` route.
- **Kits and coloring pages** lead with the photo on phones. On desktop, put the photo and progress journal beside a 320px sticky sidebar. Keep status, notes and tags editable in place. Group the other facts under About with one way to edit them.
- **Photos** show the whole coloring page by default. For uploads, reuse `ProjectImageDropzone` and its 4:3 preview, keyboard controls and fade behind Replace, Crop and Remove.
- **Coloring books** show the cover and page grid near the top. Keep About collapsed on desktop. A small Mystery badge tells people there are hidden reveals. Keep the cover visible.
- **Progress journals** keep a photo with its note. Use the shared dashed line and handwritten dates to connect entries. Leave text-only entries on the page.
- **Randomizer** puts the wheel and result first on phones. On desktop, show the choices beside the wheel. Keep the pattern, numbered labels, text key and written result so the wheel works without color or motion.
- **Overview** helps people resume their own projects. Keep libraries private. Leave out public rankings, social feeds and rows of decorative statistics.

## Public pages

The home page pairs a borderless Library screenshot and a framed phone with a tilted card of real craft photos. Keep the handwritten labels directly on the paper. Reserve decorative tape for [Updates](blog/src). Keep those textures in the [scrapbook styles](src/styles/scrapbook.css) and the blog. Use Karla for articles. Keep sign-in and password forms simple.

On `/links`, use Karla and plain links on a solid background, including behind the safe areas. Keep `utility-register` on the page so the app background stays hidden.

## Before shipping

Open Library, a kit, a coloring page, Settings and Notes on a phone and desktop. Check each new palette in Light and Dark, then switch to Berry Cream. Scroll down and back up. Try a long title, an empty list and a photo with bright edges. Make sure the controls stay readable and the palette survives a reload. Sign out and confirm the next account gets its own colors. Test an older account with no saved palette as well as a new signup.

See the [implementation notes](docs/design-system/overview.md) for component choices, spacing, notifications and exceptions. Keep the values at the top of this file and [DESIGN.json](DESIGN.json) in sync with the CSS when colors or type change.
