import { lazy, Suspense, useState, type MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import { Section, SectionHeading } from '@/components/shared/Section';
import { Button } from '@/components/ui/button';
import { useColorKeys, useSymbolRequests } from '@/hooks/queries/coloring/useColorKeys';
import {
  useColorReference,
  useColorReferenceImages,
} from '@/hooks/queries/coloring/useColorReference';
import { useAuth } from '@/hooks/useAuth';
import type { ColorKey } from '@/services/pocketbase/colorKeys.service';
import type {
  ColorReference,
  ColorReferenceKind,
} from '@/services/pocketbase/colorReferences.service';
import { getColoringPageColorsPath } from '@/pages/coloringBookNavigation';
import { copyColorKeys } from './colorKeys/copyColorKeys';
import { ColorKeyRowContent } from './colorKeys/ColorKeyRowContent';
import { colorKeyLabel, requestFor } from './colorKeys/symbolName';

const ColorsDrawer = lazy(() => import('./ColorsDrawer'));

const MAX_THUMBNAILS = 4;
const PREVIEW_COLORS = 6;

interface ColorsSummaryProps {
  bookId: string;
  bookLabel?: string;
  pageId: string;
  returnTo: string;
}

/** Quick edits open over the page. The links also support opening the full editor separately. */
export function ColorsSummary(props: ColorsSummaryProps) {
  const { user } = useAuth();
  if (!user) return null;
  return <ColorsSummaryContent key={`${user.id}:${props.pageId}`} {...props} userId={user.id} />;
}

function ColorsSummaryContent({
  bookId,
  bookLabel,
  pageId,
  returnTo,
  userId,
}: ColorsSummaryProps & { userId: string }) {
  const [expanded, setExpanded] = useState(false);
  const [editor, setEditor] = useState<{ kind?: ColorReferenceKind; row?: ColorKey } | null>(null);
  const openEditor = (event: MouseEvent, target: NonNullable<typeof editor> = {}) => {
    if (event.button !== 0 || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey)
      return;
    event.preventDefault();
    setEditor(target);
  };
  const keys = useColorKeys(pageId, userId);
  const strip = useColorReference(pageId, userId, 'strip');
  const swatch = useColorReference(pageId, userId, 'swatch');
  const references = [strip, swatch];
  const rows = keys.data ?? [];
  const visibleRows = expanded ? rows : rows.slice(0, PREVIEW_COLORS);
  const requests = useSymbolRequests(
    userId,
    rows.map(row => row.symbol)
  ).data;
  const colorsPath = getColoringPageColorsPath(bookId, pageId, returnTo);
  const filled = rows.filter(row => row.code.trim()).length;
  const hasError = keys.isError || references.some(reference => reference.isError);
  const isPending = [keys, ...references].some(query => query.isPending && !query.isError);
  const isEmpty =
    !hasError &&
    rows.length === 0 &&
    references.every(reference => !reference.data?.photos.length && !reference.data?.notes.trim());

  return (
    <Section className="space-y-3" landmark={false}>
      {editor && (
        <Suspense fallback={null}>
          <ColorsDrawer
            pageId={pageId}
            bookLabel={bookLabel ?? ''}
            initialKind={editor.kind}
            initialRow={editor.row}
            onClose={() => setEditor(null)}
          />
        </Suspense>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionHeading>Colors</SectionHeading>
        {!isEmpty && (
          <div className="flex gap-3">
            {rows.length > 0 && (
              <Button
                type="button"
                variant="link"
                className="min-h-11 px-0"
                onClick={() => void copyColorKeys(rows, requests)}
              >
                Copy
              </Button>
            )}
            <Button asChild variant="link" className="min-h-11 px-0">
              <Link to={colorsPath} onClick={event => openEditor(event)}>
                Edit colors
              </Link>
            </Button>
          </div>
        )}
      </div>
      {hasError ? (
        <div role="alert" className="text-sm">
          Could not load the colors for this page.{' '}
          <Button
            type="button"
            variant="link"
            onClick={() => {
              if (keys.isError) void keys.refetch();
              references.forEach(reference => {
                if (reference.isError) void reference.refetch();
              });
            }}
          >
            Try again
          </Button>
        </div>
      ) : null}
      {isPending ? (
        <p role="status" className="text-muted-foreground text-sm">
          Loading colors…
        </p>
      ) : isEmpty ? (
        <Button asChild variant="link" className="min-h-11 px-0">
          <Link to={colorsPath}>Track the colors used for this page</Link>
        </Button>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                ['strip', 'Color strip', strip.data],
                ['swatch', 'Swatches', swatch.data],
              ] as const
            ).map(([kind, label, reference]) =>
              reference && (reference.photos.length > 0 || reference.notes.trim()) ? (
                <div key={kind} className="relative min-w-0">
                  <SummaryPhotos
                    reference={reference}
                    userId={userId}
                    label={kind === 'strip' ? 'Strip photo' : 'Swatch photo'}
                  />
                  <Link
                    className="block min-h-11 py-2 text-sm font-medium after:absolute after:inset-0"
                    to={colorsPath}
                    onClick={event => openEditor(event, { kind })}
                  >
                    <span className="block">{label}</span>
                  </Link>
                </div>
              ) : null
            )}
          </div>
          {rows.length ? (
            <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5">
              {visibleRows.map(row => {
                const request = requestFor(row.symbol, requests);
                return (
                  <li
                    key={row.id}
                    title={row.code.trim() || row.color_name.trim() || undefined}
                    className="min-w-0"
                  >
                    <span className="sr-only">{colorKeyLabel(row, request)}</span>
                    <Link
                      to={colorsPath}
                      className="hover:bg-muted/60 focus-visible:ring-ring/50 flex min-h-11 items-center gap-2 rounded-md px-1 focus-visible:ring-2"
                      onClick={event => openEditor(event, { row })}
                      aria-label={`Edit ${colorKeyLabel(row, request)}`}
                    >
                      <ColorKeyRowContent
                        row={{ ...row, color_name: row.code.trim() ? row.color_name : 'Add code' }}
                        request={request}
                        compact
                      />
                      {!row.swatch && (
                        <span
                          aria-hidden="true"
                          className="border-border size-4 shrink-0 rounded border border-dashed"
                        />
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : null}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {rows.length ? (
              <span className="text-muted-foreground text-sm">
                {filled} of {rows.length} filled in
              </span>
            ) : null}
            {rows.length > PREVIEW_COLORS && (
              <Button
                type="button"
                variant="link"
                className="min-h-11 px-0"
                aria-expanded={expanded}
                onClick={() => setExpanded(!expanded)}
              >
                {expanded ? 'Show less' : `Show all ${rows.length} colors`}
              </Button>
            )}
          </div>
        </>
      )}
    </Section>
  );
}

function SummaryPhotos({
  reference,
  userId,
  label,
}: {
  reference: ColorReference | null | undefined;
  userId: string;
  label: string;
}) {
  const images = useColorReferenceImages(reference, userId);
  const photoCount = reference?.photos.length ?? 0;
  const tileCount = Math.min(photoCount, MAX_THUMBNAILS);
  const hiddenPhotos = photoCount - tileCount;
  if (!tileCount) return null;
  if (images.isError)
    return (
      <p role="alert" className="text-sm">
        Could not load photos.{' '}
        <Button
          type="button"
          variant="link"
          className="relative z-10"
          onClick={() => void images.refetch()}
        >
          Try again
        </Button>
      </p>
    );
  return (
    <ul aria-label={`${label}s`} className="grid grid-cols-2 gap-2">
      {Array.from({ length: tileCount }, (_, index) => {
        const image = images.data?.[index];
        const isLast = index === tileCount - 1;
        return (
          <li key={image?.filename ?? index} className="relative aspect-square min-w-0">
            {image ? (
              <PrivateFileImage
                src={image.thumbnail}
                loading="lazy"
                decoding="async"
                alt={`${label} ${index + 1}`}
                className="border-border size-full rounded-md border object-cover"
              />
            ) : (
              <span
                aria-hidden="true"
                className="bg-muted block size-full animate-pulse rounded-md"
              />
            )}
            {isLast && hiddenPhotos > 0 ? (
              <span className="bg-background/80 absolute inset-0 flex items-center justify-center rounded-md text-sm font-medium">
                <span aria-hidden="true">+{hiddenPhotos}</span>
                <span className="sr-only">{hiddenPhotos} more photos</span>
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
