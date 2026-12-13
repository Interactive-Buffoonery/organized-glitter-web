import { TAG_COLOR_PALETTE } from '@/utils/ui/tagColors';

const TAG_EXAMPLES = [
  { label: '#drillsandchills', color: 'Orange' },
  { label: '#chrissabug', color: 'Purple' },
  { label: '#26-for-26', color: 'Teal' },
  { label: '#gardens', color: 'Green' },
  { label: '#pastels', color: 'Pink' },
] as const;

function ScribbleUnderline() {
  return (
    <svg className="feat-underline" viewBox="0 0 300 14" preserveAspectRatio="none" aria-hidden>
      <path
        d="M2 8 C 40 2, 90 12, 150 5 S 260 10, 298 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ScrapbookFeatures() {
  return (
    <section
      className="relative z-10 scroll-mt-(--site-header-total-height) px-4 pt-[42px] pb-[52px] min-[900px]:pt-[84px] min-[900px]:pb-[110px] sm:pt-[60px] sm:pb-[70px]"
      id="features"
    >
      <div className="container mx-auto max-w-5xl">
        <article className="features-sheet paper-shadow">
          <div className="feature-spotlight">
            <div>
              <h2 className="feat-title-hand">
                Can't decide what to work on?
                <ScribbleUnderline />
              </h2>
              <p className="feat-body">
                Use the <strong>randomizer wheel</strong>! It knows what kits or coloring books are
                currently being worked on and lets you randomly choose what to work on today.
              </p>
            </div>
            <div>
              <img
                src="/images/marketing/randomizer-screenshot.png"
                alt="Screenshot of the Organized Glitter randomizer with colorful numbered wheel segments"
                width={916}
                height={892}
                className="wheel-preview"
                loading="lazy"
              />
            </div>
          </div>
          <div className="feature-grid">
            <section className="feature-item">
              <div className="feature-photo__frame">
                <img
                  src="/images/marketing/princess-of-earth.webp"
                  alt="Placed drills beside the unfinished canvas of Princess of Earth"
                  width={672}
                  height={900}
                  className="feature-photo__image"
                  loading="lazy"
                  decoding="async"
                />
              </div>
              <h2 className="feature-photo__caption">Progress notes &amp; photos</h2>
              <p className="feat-body">
                Save photos of your WIPs, add notes, and look back at your notes over time.
              </p>
            </section>

            <section className="feature-item">
              <h2 className="feat-title-hand">Mystery pages</h2>
              <p className="feat-body">
                Track your coloring book pages, including your in-progress photos. Additionally, if
                you're into mystery coloring books, you can track what each mystery page reveals
                when you're done.
              </p>
              <div className="mystery-portrait mt-4">
                <div className="feature-photo__frame">
                  <img
                    src="/images/marketing/floral-portrait.webp"
                    alt="The finished mystery portrait framed by flowers"
                    width={720}
                    height={960}
                    className="feature-photo__image feature-photo__image--mystery"
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                <img
                  src="/images/marketing/coloring-in-progress.webp"
                  alt="The same portrait with the background still uncolored"
                  className="mystery-portrait__before"
                  width={720}
                  height={960}
                  loading="lazy"
                  decoding="async"
                />
              </div>
            </section>

            <section className="feature-item">
              <h2 className="feat-title-hand">Organize with tags</h2>
              <ul className="tag-strip">
                {TAG_EXAMPLES.map(tag => (
                  <li
                    key={tag.label}
                    className="tag-chip"
                    style={{
                      backgroundColor: `${TAG_COLOR_PALETTE.find(color => color.name === tag.color)?.hex ?? '#3B82F6'}33`,
                    }}
                  >
                    {tag.label}
                  </li>
                ))}
              </ul>
              <p className="feat-body">
                Organize your projects via tags. This is a great way to track kits by event, theme,
                and anything else you might want to sort by quickly in the future.
              </p>
            </section>
          </div>
        </article>
      </div>
    </section>
  );
}
