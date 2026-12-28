import { PhotoSourceMenu } from '@/components/image/PhotoSourceMenu';
import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Images } from 'lucide-react';
import { DetailSheet } from '@/components/shared/DetailSheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DateField } from '@/components/ui/date-field';
import { getDateFieldSelectedDate } from '@/components/ui/date-field-utils';
import { invalidatePageProgressNotes } from '@/hooks/mutations/coloring/useColoringPageProgressNotes';
import { invalidateProjectDetailAndProgressNotes } from '@/hooks/mutations/projectCache';
import { invalidateStatsQueries } from '@/hooks/mutations/statsInvalidation';
import { useUserTimezone } from '@/hooks/useUserTimezone';
import { getCurrentDateInUserTimezone, toUserDateString } from '@/utils/date/timezoneUtils';
import { formatFileSize } from '@/utils/image/imageCompression';
import { useAutomaticReloadBlocker } from '@/utils/pwa/automaticReload';
import { batchMiB, batchLimit, preparePhotos, type Journal, type Photo } from './importPhotos';
import { savePhotos } from './savePhotos';

type Props = Journal & { notes: { id: string }[] };

export function ProgressPhotoImport({ disabled, ...props }: Props & { disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Button
        type="button"
        disabled={disabled}
        variant="link"
        className="min-h-11 px-0"
        onClick={event => {
          trigger.current = event.currentTarget;
          setOpen(true);
        }}
      >
        <Images aria-hidden="true" />
        Import photos
      </Button>
      {open && (
        <Review
          key={props.parentId}
          {...props}
          close={() => setOpen(false)}
          restoreFocus={() => trigger.current?.focus()}
        />
      )}
    </>
  );
}

function Review({
  kind,
  parentId,
  notes,
  close,
  restoreFocus,
}: Props & { close: () => void; restoreFocus: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const timezone = useUserTimezone();
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [preparing, setPreparing] = useState('');
  const [saving, setSaving] = useState(false);
  // Prepared photos, dates and captions exist only while this sheet is open.
  useAutomaticReloadBlocker(true);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState('');
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const ordered = [...photos].sort((a, b) => a.date.localeCompare(b.date));
  const pending = ordered.filter(p => p.status !== 'saved');
  const saved = photos.length - pending.length;
  const bytes = pending.reduce((total, p) => total + p.image.size, 0);
  const overBudget = bytes > batchMiB * 1024 ** 2;
  const update = (id: string, patch: Partial<Photo>) =>
    setPhotos(current => current.map(p => (p.id === id ? { ...p, ...patch } : p)));
  const choose = async (files: File[], googleSkipped?: string[]) => {
    setSkipped([]);
    setError('');
    if (files.length > batchLimit) {
      setError(`Choose up to ${batchLimit} photos at a time.`);
      return;
    }
    const job = new AbortController();
    controller.current = job;
    const result = await preparePhotos(
      { kind, parentId },
      files,
      new Set(notes.map(n => n.id)),
      getCurrentDateInUserTimezone(timezone),
      job.signal,
      count => setPreparing(`Preparing ${count} of ${files.length}…`),
      googleSkipped
        ? file =>
            file.lastModified ? toUserDateString(new Date(file.lastModified), timezone) : null
        : undefined
    );
    if (job.signal.aborted) return;
    setPhotos(result.photos);
    setSkipped([...(googleSkipped ?? []), ...result.skipped]);
    setPreparing('');
  };

  const save = async () => {
    const job = new AbortController();
    controller.current = job;
    setSaving(true);
    setError('');
    try {
      await savePhotos({ kind, parentId }, pending, job.signal, (id, status) =>
        update(id, { status })
      );
    } catch {
      setError('Could not check your saved notes. Try again.');
    } finally {
      setSaving(false);
      setStopping(false);
      if (kind === 'kit') {
        invalidateStatsQueries(queryClient, 'overview');
        void invalidateProjectDetailAndProgressNotes(queryClient, parentId);
      } else void invalidatePageProgressNotes(queryClient, parentId);
    }
  };

  return (
    <DetailSheet
      open
      onOpenChange={next => {
        if (!next) close();
      }}
      onCloseAutoFocus={restoreFocus}
      title="Import progress photos"
      description="Review the date and caption for each photo before saving."
      dismissible={!saving}
      showCloseButton={!saving}
      fill
      wide
    >
      <div className="space-y-4">
        {!photos.length && !preparing && (
          <>
            <p>
              You can add up to {batchLimit} photos to this{' '}
              {kind === 'kit' ? 'project' : 'coloring page'}. Each photo becomes a separate progress
              note.
            </p>
            <p>
              We use the date each photo was taken if it’s available. Otherwise, we use today’s
              date. You can change the dates and add notes before saving.
            </p>
            <PhotoSourceMenu
              inputRef={inputRef}
              multiple
              googleBatch={{
                limit: batchLimit,
                onPhotos: (files, failures) => void choose(files, failures),
              }}
            >
              <Button type="button">Choose progress photos</Button>
            </PhotoSourceMenu>
            <input
              ref={inputRef}
              aria-label="Choose progress photos"
              data-photo-source=""
              tabIndex={-1}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
              hidden
              onChange={event => {
                const files = Array.from(event.target.files ?? []);
                event.target.value = '';
                if (files.length) void choose(files);
              }}
            />
          </>
        )}
        {preparing && <p role="status">{preparing}</p>}
        {skipped.length > 0 && (
          <ul className="text-muted-foreground text-sm wrap-anywhere">
            {skipped.map((message, index) => (
              <li key={index}>{message}</li>
            ))}
          </ul>
        )}
        {ordered.map((photo, index) => {
          const locked = saving || photo.status === 'saved' || photo.status === 'unconfirmed';
          const valid = getDateFieldSelectedDate(photo.date);
          return (
            <div key={photo.id} className="space-y-3">
              {photo.date !== ordered[index - 1]?.date && (
                <h3 className="border-border border-b pb-1 font-semibold">
                  {valid?.toString() ?? 'Check date'}
                </h3>
              )}
              <div className="flex items-center gap-3">
                <img
                  src={photo.preview}
                  alt=""
                  className="size-16 shrink-0 rounded-md object-contain sm:size-24"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{photo.name}</p>
                  {photo.unchanged && (
                    <p className="text-muted-foreground text-sm">
                      Already compact. Keeps original metadata, including location if present.
                    </p>
                  )}
                  {photo.status === 'saved' ? (
                    <p>Saved</p>
                  ) : (
                    <Button
                      type="button"
                      variant="link"
                      className="min-h-11 px-0"
                      disabled={locked}
                      aria-label={`Remove ${photo.name}`}
                      onClick={() => setPhotos(current => current.filter(p => p.id !== photo.id))}
                    >
                      Remove
                    </Button>
                  )}
                </div>
              </div>
              {photo.status !== 'saved' && (
                <>
                  <label htmlFor={photo.id} className="block text-sm font-medium">
                    Date
                  </label>
                  <DateField
                    id={photo.id}
                    value={photo.date}
                    disabled={locked}
                    clearable={false}
                    required
                    calendarLabel={`Choose date for ${photo.name}`}
                    aria-invalid={!valid}
                    onChange={date => update(photo.id, { date, uncertain: false })}
                  />
                  {!valid ? (
                    <p className="text-destructive-text text-sm">Enter a valid date.</p>
                  ) : (
                    photo.uncertain && (
                      <p className="text-muted-foreground text-sm">
                        Check the date. The camera date was missing or uncertain.
                      </p>
                    )
                  )}
                  <label
                    htmlFor={photo.id + '-caption'}
                    className="block space-y-1 text-sm font-medium"
                  >
                    <span>Caption (optional)</span>
                    <Input
                      className="min-h-11"
                      disabled={locked}
                      id={photo.id + '-caption'}
                      value={photo.caption}
                      onChange={event => update(photo.id, { caption: event.target.value })}
                    />
                  </label>
                  {photo.status === 'unconfirmed' && (
                    <p role="alert" className="text-destructive-text">
                      Could not confirm this save. Retry to check before uploading again.
                    </p>
                  )}
                  {photo.status === 'failed' && (
                    <p role="alert" className="text-destructive-text">
                      Could not save this photo.
                    </p>
                  )}
                </>
              )}
            </div>
          );
        })}
        <div className="bg-background border-border sticky -bottom-4 z-10 space-y-2 border-t pt-3 pb-4">
          {overBudget && (
            <p role="alert" className="text-destructive-text">
              Remove photos to stay within {batchMiB} MiB.
            </p>
          )}
          {error && (
            <p role="alert" className="text-destructive-text">
              {error}
            </p>
          )}
          {photos.length > 0 && (
            <div role="status" className="text-sm">
              {saved > 0 && <p>{saved} saved</p>}
              {pending.length > 0 && <p>Estimated upload {formatFileSize(bytes)}</p>}
            </div>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            {saving ? (
              <Button
                type="button"
                variant="glass"
                disabled={stopping}
                onClick={() => {
                  controller.current?.abort();
                  setStopping(true);
                }}
              >
                {stopping ? 'Stopping…' : 'Stop after this photo'}
              </Button>
            ) : (
              <>
                <Button type="button" variant="ghost" onClick={close}>
                  {saved ? 'Done' : 'Cancel'}
                </Button>
                {pending.length > 0 && (
                  <Button
                    type="button"
                    disabled={
                      overBudget ||
                      pending.some(p => getDateFieldSelectedDate(p.date)?.toString() !== p.date)
                    }
                    onClick={() => void save()}
                  >
                    {pending.some(p => p.status === 'failed' || p.status === 'unconfirmed')
                      ? 'Retry'
                      : 'Save'}{' '}
                    {pending.length} {pending.length === 1 ? 'photo' : 'photos'}
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </DetailSheet>
  );
}
