import { betaSite, mainSiteUrl } from '@/constants/betaSite';
import { HugeiconsIcon } from '@hugeicons/react';
import { FavouriteIcon, Tick01Icon } from '@hugeicons/core-free-icons';
import { Link } from 'react-router-dom';

import { Button } from '@/components/ui/button';

function BookPreview() {
  return (
    <div className="hero-phone">
      <i className="hero-volume"></i>
      <i className="hero-volume"></i>
      <i className="hero-power"></i>
      <div className="hero-screen">
        <svg aria-hidden="true" viewBox="0 0 440 48" fill="white">
          <rect x="157" y="10" width="126" height="37" rx="18.5" fill="#010102" />
          <circle cx="263" cy="28" r="7" fill="#101017" />
          <circle cx="264" cy="26" r="3" fill="#24243a" />
          <text x="62" y="36" fontFamily="Arial" fontSize="18" fontWeight="700">
            9:41
          </text>
          <path d="M320 35v-4h4v4zm6 0v-7h4v7zm6 0V25h4v10zm6 0V22h4v13z" />
          <path d="M348 25q10-9 20 0l-3 3q-7-6-14 0zm4 5q6-6 12 0l-3 3q-3-3-6 0zm4 4q2-2 4 0l-2 3z" />
          <rect x="373" y="23" width="23" height="12" rx="3" fill="none" stroke="white" />
          <rect x="375" y="25" width="19" height="8" rx="2" />
          <path d="M398 27v4h1v-4z" />
        </svg>
        <img
          width={440}
          height={952}
          src="/images/marketing/contes-de-fees.webp"
          alt="Contes de fées with two completed coloring pages"
        />
      </div>
    </div>
  );
}

export function HomeHero() {
  return (
    <section className="relative z-10 px-5 pt-8 pb-12 md:px-8 md:pt-20 md:pb-16">
      <div className="container mx-auto max-w-6xl">
        <div className="mx-auto grid max-w-xl grid-cols-1 items-center gap-8 min-[900px]:max-w-none [@media(min-width:900px)]:grid-cols-[1.02fr_0.98fr] [@media(min-width:900px)]:gap-14">
          <div className="hero-copy max-w-xl">
            <h1 className="font-handwritten text-foreground mb-4 text-4xl leading-[1.03] font-semibold tracking-tight text-balance sm:text-5xl md:text-6xl">
              Organize your coloring books and diamond art
            </h1>

            <p className="text-muted-foreground mb-7 max-w-lg text-base leading-relaxed md:text-lg">
              {betaSite
                ? 'Try new features with your usual account. You’re editing the same collection you use on the main site.'
                : 'Organized Glitter is designed to allow you to track your coloring books and pages, and your diamond art projects, all in the same web app!'}
            </p>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button asChild size="lg" className="shimmer h-11 text-base md:h-10">
                {betaSite ? (
                  <Link to="/login">Sign in to the beta</Link>
                ) : (
                  <Link to="/register">Start tracking - it's free</Link>
                )}
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="text-foreground h-11 text-base md:h-10"
              >
                {betaSite ? (
                  <a href={mainSiteUrl}>Go to the main site</a>
                ) : (
                  <a href="#features">See what it does</a>
                )}
              </Button>
            </div>

            <ul className="text-muted-foreground mt-7 flex flex-col gap-2 text-sm">
              <li className="flex items-center gap-2">
                <HugeiconsIcon icon={FavouriteIcon} className="text-primary size-4" aria-hidden />
                100% free, made by a fellow crafter
              </li>
              <li className="flex items-center gap-2">
                <HugeiconsIcon icon={Tick01Icon} className="text-primary size-4" aria-hidden />
                Your data is exportable anytime
              </li>
            </ul>
          </div>

          <div className="hero-photo-wrap">
            <div className="hero-library">
              <img
                src="/images/marketing/diamond-library.webp"
                alt="Diamond paintings in progress in the Organized Glitter Library"
                width={1232}
                height={800}
                fetchPriority="high"
              />
            </div>
            <BookPreview />
            <figure className="hero-photo">
              <div className="hero-photo__frame">
                <img
                  src="/images/marketing/floral-portrait.webp"
                  alt="Finished floral portrait on page 9 of Contes de fées"
                  width={720}
                  height={960}
                  className="hero-photo__image"
                />
                <img
                  src="/images/marketing/princess-of-earth.webp"
                  alt="Blue and gold drills on Princess of Earth in progress"
                  width={672}
                  height={900}
                  className="hero-photo__image"
                />
              </div>
              <figcaption className="hero-photo__caption">
                track your coloring and diamond art together
              </figcaption>
            </figure>
          </div>
        </div>
      </div>
    </section>
  );
}
