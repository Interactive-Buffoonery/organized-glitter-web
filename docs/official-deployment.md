# Official website and ops boundary

Decision: 2026-10-02. Preserve the entire Organized Glitter website in the public
repository, including the React tracker, marketing pages, Astro updates blog,
contact page, newsletter signup, and newsletter page templates.

The public repository is the canonical application source. The official
`organizedglitter.app` deployment builds an immutable revision of this source.
The ops repository contains deployment orchestration, service settings, backups,
monitoring, and operator runbooks. It does not contain a second copy of the app.
No ops repository or production cutover has been created by this change.

## Configuration

[`config/official-site.env.example`](../config/official-site.env.example) records
public service settings for the official deployment. Review the backend and
contact values against the current deployment before cutover. Supply the same
service settings to the build and Node runtime so the generated metadata, sitemap,
CSP, and server CSP agree. Spacefast runtime variables configure its optional
analytics proxy separately.

Set `VITE_APP_VERSION` to the deployed public commit and `VITE_SOURCE_URL` to its
immutable GitHub tree URL. The tracker and Astro footer expose the source link.
Public Vite values are shipped to browsers; never put credentials in them.

Set `VITE_DEPLOYMENT_ENVIRONMENT=production` for official production builds.
Override it to `preview` when building a release preview, even when using Vite
production mode and the same backend. The value is a public analytics dimension,
not a backend selector. An absent or invalid value produces `environment=other`
on ordinary web events. See the [web analytics context contract](analytics/web-context.md).

`BLOG_ENABLED=true` builds and assembles Astro into the same website. An explicit
`WORDPRESS_API_URL` fetches published posts and selected newsletter support pages.
Missing WordPress configuration produces an empty updates page without outbound
fetches. Missing newsletter/contact configuration shows a clear unavailable
message. Configured WordPress failures stop the build rather than publishing a
partial snapshot. MailPoet frames must belong to that WordPress source origin.
On the [Spacefast deployment](./spacefast-routing.md#wordpress-updates),
posts refresh automatically on request. For newsletter links, the WordPress
redirect for post and archive URLs accepts campaign parameters (`utm_*` and
`ref`) and preserves them on the public site. Keep MailPoet actions, previews,
signup frames, WordPress administration and the REST API on the source host.

The MailPoet templates are in [`snippets/`](./snippets/). WordPress and MailPoet
remain external services. Subscriber data, delivery credentials, and WordPress
administration belong to ops. Public source preserves their website integration.

Optional services are disabled by default: analytics needs both a project key and
host, tips need at least one `VITE_STRIPE_TIP_*_URL` Stripe Payment Link, and
feedback needs operator mail settings. Payment Links are plain outbound links,
so they need no Content Security Policy exception.
The Apple association endpoint defaults to an empty app list. Configure
`APPLE_APP_IDS` on PocketBase and `nativeClientId` in the existing private Apple
configuration alongside its signing and grant encryption keys. The official
native client ID is `com.interactivebuffoonery.organizedglitter`.

The authenticated PocketBase feedback route is preferred. The legacy Node mail
route uses the TCP peer for rate limiting by default. Set
`FEEDBACK_TRUSTED_PROXY_HOPS` only behind a trusted proxy that overwrites
`X-Real-IP` and `X-Forwarded-For` and prevents direct access to the Node server.

Analytics sanitizes URL and path properties at the SDK emission boundary,
including session-entry and initial person properties. Authentication tokens,
query strings, and fragments must not be sent to analytics.

## Signup form colors

For the official site, zip the [organized-glitter-signup](./snippets/organized-glitter-signup/)
directory with its folder intact and activate it as a WordPress plugin.
It adds a stylesheet and a listener to MailPoet iframe form 1. The listener
accepts four color values from its parent at `https://organizedglitter.app`.
MailPoet handles the email address and subscription as before. Deactivating the
plugin restores the original form colors after a reload.

## Cutover gates

A passing source PR does not prove a deployed site. Before switching the official
build source, ops must record the pinned revision, backup and restore evidence,
PocketBase schema/migration checks, authenticated browser checks, provider settings,
mail delivery, newsletter confirmation/manage/unsubscribe behavior, and rollback.
Keep the existing domain and data. Production changes require a separate explicit
instruction. This PR performs no deployment or production migration.

A first public bootstrap has an empty root commit and no earlier deployed schema.
The upgrade validator recognizes only that empty root as a bootstrap baseline;
normal public commits retain the prior-schema and immutable migration checks.
Fresh-install and protected-file upgrade checks remain separate required gates.
The protected-file test carries a reviewed schema-only baseline fixture rather
than depending on a private Git commit. It contains no user records or provider
credentials.

## Request a release preview

After a same-repository, non-draft `dev` to `main` PR passes CI, add the
`spacefast-preview` label. This requests one preview build in the private ops
repository for that exact head commit. It does not publish the official site.
Ops must explicitly set `VITE_DEPLOYMENT_ENVIRONMENT=preview` for that build;
the official-site example is for production and must not be reused unchanged.
New pushes do not automatically request another preview. Remove and re-add the
label after the new CI passes to rebuild.

The relay workflow checks event metadata and dispatches ops `main` without
checking out or running application code. Ops rechecks the PR, label, commit,
release CI, and publication checks before building and publishing. Synchronize
new `main` commits into `dev` first so the preview includes the release baseline.

Provision `OPS_PREVIEW_DISPATCH_TOKEN` as a web repository secret. Use a
fine-grained token restricted to `organized-glitter-ops`, with Actions read/write
permission. Spacefast and source-map credentials remain in ops. The relay cannot
use the web repository's default GitHub token to dispatch a private ops workflow.

Follow `Build labeled release preview` in ops Actions for build results and the
immutable preview URL. The existing preview Space serves the accepted build at
`https://organized-glitter-dev.view.fast`. Production promotion is separate.

## Preview an unpublished post locally

In the WordPress editor, choose **Copy all blocks** from the options menu. On a Mac with the project dependencies and Playwright Chromium installed, run this from the web checkout.

```sh
pbpaste | pnpm blog:preview "Post title"
```

Resize the Chromium window to check phone layouts. Close it to finish.
For a saved image, add an output path after the title, such as
`"$HOME/Desktop/post.png"`. Treat the image as an unpublished draft.

The preview uses the article template and sanitizer from this checkout. It keeps
the draft in memory. Images and YouTube players still load from their hosts.
It shows today's date and skips live comments and signup. WordPress may change
dynamic blocks when it publishes them. For an alternative WordPress source,
set `WORDPRESS_API_URL` before running the command.
