import { cn } from '@/lib/utils';
import type { getDetailNotePreview } from '@/utils/detailNotePreview';
import MarkdownContent from './MarkdownContent';

export function DetailNotePreview({
  preview,
  className,
}: {
  preview: ReturnType<typeof getDetailNotePreview>;
  className?: string;
}) {
  if (!preview.legacy) return <MarkdownContent content={preview.content} className={className} />;
  return (
    <p
      className={cn(
        'wrap-anywhere whitespace-pre-wrap',
        !preview.content && 'text-muted-foreground',
        className
      )}
    >
      {preview.content || 'This note uses an older format. Edit it to view or update its contents.'}
    </p>
  );
}
