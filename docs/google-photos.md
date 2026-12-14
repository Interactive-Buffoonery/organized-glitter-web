# Google Photos attachments

On beta, sign in to Organized Glitter in the usual way, including with email and password.
In **Settings → Preferences → Photos**, turn on **Google Photos**. This choice
starts off and applies to your account in this browser. It does not sign you in
to Google or link a Google identity to your Organized Glitter account.

Choose **Google Photos** from the [photo source menu](photo-sources.md). Authorize the
Google account that owns the photo, open the picker, choose one photo and
select **Done**. Return to the form to review the photo. Cancel in
Organized Glitter to abandon a selection, including if you close Google's tab.
The local file chooser works independently.

Turning the switch off hides the menu item and cancels an open picker request.
It leaves saved copies in Organized Glitter. To withdraw Google's grant, use
[Google Account connections](https://myaccount.google.com/connections).

## Configure an installation

1. Enable the **Google Photos Picker API** in the existing Organized Glitter Google Cloud project. Configure
   Google Auth Platform branding, audience, support contact, authorized domains,
   homepage and privacy policy. Add test users while the app is in testing.
2. Reuse the Google sign-in **Web application** OAuth client configured in
   PocketBase if you control it. Copy only the public client ID. Leave its
   sign-in redirect URI and login scopes unchanged. A separate web client
   in the same project is also supported. Register each exact
   authorized JavaScript origin (scheme, host and port, no path). Use HTTPS
   for hosted origins. Include `https://beta.organizedglitter.app`.
   The browser token popup uses no redirect handler, client secret, API key,
   offline access or refresh token.
3. Request only `https://www.googleapis.com/auth/photospicker.mediaitems.readonly`.
   Complete [Google's OAuth verification](https://developers.google.com/photos/picker/guides/get-started-picker)
   before public rollout. Review the [Photos policy](https://developers.google.com/photos/support/api-policy)
   and [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy).
4. Only on beta, set `VITE_GOOGLE_PHOTOS_ENABLED=true` and put the public
   client ID in `VITE_GOOGLE_PHOTOS_CLIENT_ID` before building. Rebuild and
   stage Spacefast. The feature requires `VITE_DEPLOYMENT_ENVIRONMENT=preview`
   and a recognized beta `VITE_APP_URL`. Production stays off even if both
   Photos variables are set. To disable beta access, turn the flag off and
   rebuild. The local build server needs the same environment as the build.
5. Route `POST /api/google-photo` to the included handler. Preserve the browser origin and host.
   Forward Authorization and X-Picker-Session privately. Exclude headers, request and response bodies
   and Google URLs from logs and traces. Disable caching and rate-limit the
   endpoint at the edge. A valid Picker token and session are required, but
   the handler does not authenticate an Organized Glitter account.

## Data flow and verification

Google Identity Services loads on demand. A single-item [session](https://developers.google.com/photos/picker/guides/sessions)
is polled at Google's interval and deleted on a best-effort basis. The browser
sends the short-lived bearer token and session ID in headers to the same-origin
handler. It checks the browser origin and lists the selection directly with
Google. Before returning success, it checks the actual byte count of the
[bounded photo](https://developers.google.com/photos/picker/guides/media-items)
(up to 2048 × 2048, 50 MiB). The original filename, Google ID, access token and
temporary URL are never added to the project. Normal crop and upload rules apply.

Before rollout, use a test Google account on Mac and Windows. Sign in to the
app with a password, opt in, select a photo, save and reopen a cover and a
new and edited note. Check that the signed-in app account is unchanged. Repeat
with consent denied, a closed picker, an expired session and a video. Check
that existing photos and form text survive and that local files still work
after opting out. Avoid recording credentials or private photo URLs.
