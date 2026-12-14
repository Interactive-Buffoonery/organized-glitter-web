import { useEffect, useRef } from 'react';
import { showLatestPost } from '@/lib/latestPosts';

export function LatestPost() {
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    if (section.current) void showLatestPost(section.current);
  }, []);

  return (
    <section ref={section} data-latest-post hidden className="relative z-10 px-4 py-6 md:py-10">
      <a
        href="/updates/"
        className="group mx-auto grid max-w-4xl items-center gap-3 has-[img:not([hidden])]:grid-cols-[31%_1fr] sm:gap-10 sm:has-[img:not([hidden])]:grid-cols-[36%_1fr]"
      >
        <img
          hidden
          alt=""
          loading="lazy"
          className="mt-1 max-h-52 w-full self-start rounded-lg object-cover object-top sm:mt-0 sm:self-center"
        />
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <h2 className="font-handwritten text-xl leading-tight font-semibold text-balance sm:text-3xl md:text-4xl" />
          <p className="text-muted-foreground mt-2 text-sm leading-relaxed sm:mt-3 sm:text-base md:text-lg" />
          <span className="text-link mt-3 block text-right font-mono text-sm font-semibold group-hover:underline md:text-base">
            Read the Post <span aria-hidden="true">→</span>
          </span>
        </div>
      </a>
    </section>
  );
}
