# Capacitor client

The [apps repository](https://github.com/Interactive-Buffoonery/organized-glitter-app/tree/dev)
packages this tracker for iOS. Use the two repositories' dev branches together.
Install Node 24 and pnpm 11.1.3, then run `pnpm install --frozen-lockfile` here.
Set `OG_WEB_ROOT` to this checkout's absolute path in the app build shell.
Follow the app README for local sample data and Xcode setup. Use a dedicated
checkout without environment overrides.

The app invokes Vite with `--mode capacitor`. This selects the mobile routes,
library, quick logging, photo viewer and sign-in flow in `src/preview`.
Keep styles for those screens beside their components. The app provides the
startup artwork, native feedback bridge and small adjustments to shared pages. The private device build selects email login with registration disabled.
The simulator uses a local sample database. Regular site builds keep their own
routes and navigation. Never put credentials in a Vite variable.

Keep the PocketBase schema, migrations, request services and shared React
components here. Changes to the packaged client should be checked in the app
as well as the normal browser build. Check that a guest can reach sign-in,
that an existing account keeps its palette and that returning from a search
result keeps its filters. Exercise library refresh, logging and photo navigation
on sample records. Large libraries currently load metadata across multiple pages.

## Adaptive navigation

Narrow windows use Home, Library, Notes, Search and More, with Add in the
header. At 744 × 540 CSS pixels the sidebar includes Settings and Randomizer.
At 1024 pixels wide the sidebar stays available even in shorter windows.
At 1080 × 540 or larger, diamond painting details include an independently
scrolling project list. Resize with a painting selected and verify the same
painting remains open when the list collapses and returns.
