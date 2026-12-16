import { googlePhotosClientId } from '@/lib/betaSite';
import { getSupportMailto } from '@/lib/contactConfig';

/** Privacy policy shared by the app route and the static privacy.html. */
export function PrivacyPolicy() {
  const underageReportHref = getSupportMailto('Underage account report') || '#privacy-contact';
  const contactHref =
    getSupportMailto() || (import.meta.env.OG_BLOG_ENABLED === 'true' ? '/contact' : null);
  return (
    <div className="relative z-10 px-4 pt-6 pb-16 md:pt-10 md:pb-24">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-foreground mb-2 text-3xl font-semibold md:text-4xl">Privacy Policy</h1>
        <p className="text-muted-foreground mb-10 text-sm">Last updated December 16, 2026</p>

        <div className="text-foreground/90 space-y-10 leading-relaxed">
          <div className="space-y-3">
            <p>
              Organized Glitter is a place to keep track of your coloring books, diamond paintings,
              and creative progress. Your collection is personal, and we want you to feel
              comfortable keeping it here.
            </p>
            <p>
              We don’t sell your information, use it for advertising, or share it with third parties
              for marketing purposes.
            </p>
          </div>

          <section className="space-y-3">
            <h2 className="text-foreground text-xl font-semibold">What we collect</h2>
            <p>When you use Organized Glitter, we store the information needed to run the app.</p>
            <ul className="marker:text-primary list-disc space-y-2 pl-5">
              <li>
                <strong>Your account.</strong> Your email address, username, and information
                associated with your sign-in method.
              </li>
              <li>
                <strong>Your collection.</strong> The books, pages, diamond painting kits, tags,
                photos, progress notes, and other information you add.
              </li>
              <li>
                <strong>Your preferences.</strong> Settings such as your theme, Library layout, and
                display preferences. Some are saved in your browser, while others sync with your
                account.
              </li>
              <li>
                <strong>Usage and error information.</strong> Information about how you use the app
                and when something goes wrong. You can read more about this below.
              </li>
            </ul>
            <p>
              We don’t track your location, access your contacts, or browse your device’s photo
              library. All photos shared with Organized Glitter first need to be selected by you.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-foreground text-xl font-semibold">
              Where your information is stored
            </h2>
            <p>We use a handful of services to keep Organized Glitter running.</p>
            <ul className="marker:text-primary list-disc space-y-2 pl-5">
              <li>
                <strong>Spacefast</strong> hosts the website.
              </li>
              <li>
                <strong>PocketBase</strong>, hosted on <strong>PikaPods</strong>, stores your
                account and collection.
              </li>
              <li>
                <strong>Cloudflare R2</strong> stores our daily database backups.
              </li>
            </ul>
            <p>
              We take backups to help protect your collection if something goes wrong. While we take
              care to keep your information safe, no online service can guarantee against every
              outage, security incident, or loss of data.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-foreground text-xl font-semibold">Analytics and error reporting</h2>
            <p>
              We use PostHog to understand which features people use, find bugs, and decide what to
              improve.
            </p>
            <p>
              On the main website, we collect information such as which pages you visit and which
              features you use. When you’re signed in, this activity is associated with your account
              ID.
            </p>
            <p>
              These analytics events don’t include your name, email address, project titles, notes,
              or photos.
            </p>
            <p>
              We also collect technical information when something goes wrong, such as error
              messages and stack traces. We try to keep personal information out of these reports,
              although an error message may occasionally contain it.
            </p>
            <p>We never use this information for advertising.</p>
            <h3 className="text-foreground pt-3 text-lg font-semibold">Turning off analytics</h3>
            <p>
              You can turn off <strong>Usage analytics</strong> under{' '}
              <strong>Account settings → Privacy</strong>.
            </p>
            <p>
              This stops your browser from sending new usage analytics and error reports to PostHog.
              Your choice applies to your other signed-in devices when they sync.
            </p>
            <p>We also respect your browser’s Do Not Track setting.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-foreground text-xl font-semibold">Using the beta site</h2>
            <p>
              The beta site lets you try new features before they’re available on the main website.
            </p>
            <p>
              <strong>
                Your beta account and collection are the same ones you use on the main site.
              </strong>{' '}
              Changes you make in the beta affect your actual collection.
            </p>
            <p>
              Because the beta helps us find problems before releasing new features, it collects
              additional information about how you use the app, including where you click.
            </p>
            <p>
              It also offers Session Replay, which lets us see how you interacted with the app when
              something went wrong.
            </p>
            <p>
              Session Replay hides what you type into form fields. However, recordings may show
              information already visible on your screen, including your email address, project
              titles, notes, and photos.
            </p>
            <p>
              You can turn off <strong>Allow Session Replay</strong> before entering the beta or
              later under <strong>Account settings → Privacy</strong>.
            </p>
            <p>
              If you’d prefer to stop sharing beta activity altogether, choose{' '}
              <strong>Leave beta</strong> and return to the main website.
            </p>
            <p>
              Your beta privacy choices apply to the browser you’re using. The beta also respects Do
              Not Track.
            </p>
          </section>

          {!!googlePhotosClientId(import.meta.env) && (
            <section className="space-y-3">
              <h2 className="text-foreground text-xl font-semibold">Google Photos</h2>
              <p>
                If you connect Google Photos, we use your Google email address to show you which
                account is connected.
              </p>
              <p>
                You choose which photos to share. We use a temporary access token to retrieve the
                photos you select for preview. We don’t keep the access token or the original Google
                Photos link.
              </p>
              <p>
                When you save or send a photo, Organized Glitter creates its own copy. Changes you
                make to that copy won’t affect the original in Google Photos.
              </p>
              <p>
                You can disconnect Google Photos in Settings at any time. This clears the connection
                and hides Google Photos in that browser. You can also revoke access through your
                Google Account.
              </p>
              <p>Revoking access won’t remove photos you’ve already saved to Organized Glitter.</p>
              <p>
                Our use of Google Photos data follows the{' '}
                <a
                  className="text-link underline"
                  href="https://developers.google.com/terms/api-services-user-data-policy"
                >
                  Google API Services User Data Policy
                </a>
                , including its Limited Use requirements.
              </p>
            </section>
          )}

          <section className="space-y-3">
            <h2 className="text-foreground text-xl font-semibold">Your information, your choice</h2>
            <p>You can:</p>
            <ul className="marker:text-primary list-disc space-y-2 pl-5">
              <li>View and update your account information.</li>
              <li>Edit or remove items from your collection.</li>
              <li>
                Export your project information as CSV files and download your images in ZIP files.
              </li>
              <li>Change your analytics preferences.</li>
              <li>Delete your account.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-foreground text-xl font-semibold">Deleting your account</h2>
            <p>
              You can delete your account from Account settings. This permanently removes your
              account information and collection from our active database, including your projects,
              books, pages, and notes. If you’d like to keep a copy of your collection, export it
              before deleting your account.
            </p>
            <p>
              Some cleanup happens afterward, including removing stored files. We also retain
              limited technical records to process and verify deletion requests.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-foreground text-xl font-semibold">Children’s privacy</h2>
            <p>Organized Glitter is intended for people aged 13 and older.</p>
            <p>
              If you believe someone under 13 has created an account, please{' '}
              <a href={underageReportHref} className="text-link underline underline-offset-4">
                contact us
              </a>
              . If we confirm that the account belongs to someone under 13, we’ll close it and
              delete their personal information.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-foreground text-xl font-semibold">Changes to this policy</h2>
            <p>
              We may update this policy as Organized Glitter changes. When we do, we’ll update the
              date at the top of this page.
            </p>
          </section>

          <section id="privacy-contact" className="space-y-3">
            <h2 className="text-foreground text-xl font-semibold">Questions?</h2>
            <p>
              If you have questions about your privacy or how Organized Glitter handles your
              information, please{' '}
              {contactHref ? (
                <a href={contactHref} className="text-link underline underline-offset-4">
                  get in touch
                </a>
              ) : (
                'contact your administrator'
              )}
              .
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
