import { BookOpen, Sparkles } from 'lucide-react';

export function LibraryArtworkPlaceholder({ kind }: { kind: 'kit' | 'book' }) {
  const Icon = kind === 'kit' ? Sparkles : BookOpen;

  return (
    <span className="text-foreground flex size-full items-center justify-center bg-[color-mix(in_srgb,hsl(var(--primary))_14%,hsl(var(--card)))]">
      <Icon aria-hidden className="size-1/3 max-h-12 max-w-12" />
    </span>
  );
}
