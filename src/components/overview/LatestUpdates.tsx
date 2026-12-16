import { queryFreshness } from '@/hooks/queries/shared/queryUtils';
import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { latestPosts, type PostPreview } from '@/lib/latestPosts';

export function LatestUpdates({ userId }: { userId: string }) {
  const { data } = useQuery({
    queryKey: ['latest-posts'],
    queryFn: latestPosts,
    ...queryFreshness('activity'),
    retry: false,
    refetchOnWindowFocus: true,
  });
  return data?.length ? <UpdatesPopover posts={data} userId={userId} /> : null;
}

export function UpdatesPopover({ userId, posts }: { userId: string; posts: PostPreview[] }) {
  const keys = posts.map(post => `organized-glitter:latest-post:${userId}:${post.url}`);
  const [key] = keys;
  const [opened, setOpened] = useState<string[]>([]);
  let unread = !opened.includes(key);
  try {
    unread = unread && !localStorage.getItem(key);
  } catch {
    // Storage can be blocked in private browsing.
  }

  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === key && event.newValue) setOpened([key]);
    }
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [key]);

  function onOpenChange(open: boolean) {
    if (!open) return;
    setOpened(keys);
    try {
      for (const postKey of keys) localStorage.setItem(postKey, 'seen');
    } catch {
      // Keep the in-memory dismissal for this visit.
    }
  }

  return (
    <Popover onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-updates-trigger
          className="group hover:text-link flex min-h-11 shrink-0 items-center gap-2 rounded-md text-sm font-semibold max-sm:order-last max-sm:basis-full"
        >
          {unread && (
            <span className="bg-primary size-2 rounded-full">
              <span className="sr-only">Unread updates, </span>
            </span>
          )}
          What’s new
          <ChevronDown aria-hidden="true" className="size-4 group-data-[state=open]:rotate-180" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        aria-label="What’s new"
        align="end"
        collisionPadding={16}
        className="divide-border max-h-[var(--radix-popover-content-available-height)] w-[min(23rem,calc(100vw-2rem))] divide-y overflow-y-auto rounded-xl px-5 py-1"
      >
        {posts.map(post => (
          <a href={post.url} key={post.url} className="group block py-4 [overflow-wrap:anywhere]">
            <strong className="block text-base">{post.title}</strong>
            {post.excerpt && (
              <p className="text-muted-foreground mt-2 text-sm leading-relaxed">{post.excerpt}</p>
            )}
            <span className="text-link mt-2 block text-right font-mono text-sm font-semibold group-hover:underline">
              Read the Post <span aria-hidden="true">→</span>
            </span>
          </a>
        ))}
      </PopoverContent>
    </Popover>
  );
}
