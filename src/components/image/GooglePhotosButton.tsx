import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Check, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  type GooglePhotosAccount,
  useGooglePhotosConnection,
} from '@/hooks/useGooglePhotosPreference';
import {
  PhotosAccessExpired,
  pickerWindowMs,
  authorize,
  loadIdentity,
  PhotoError,
  pickPhoto,
  pickPhotos,
} from '@/utils/image/googlePhotos';
import { compressUserImage } from '@/utils/image/sharedImageCompression';

export type GooglePhotoBatch = {
  limit: number;
  onPhotos: (files: File[], skipped: string[]) => void;
};

type Props = {
  batch?: GooglePhotoBatch;
  disabled?: boolean;
  onPhoto: (file: File) => void;
  compression?: 'progress' | 'cover';
  children?: (start?: () => void) => ReactNode;
};

export function GooglePhotosButton(props: Props) {
  const account = useGooglePhotosConnection();
  return account?.enabled ? (
    <Picker key={account.key} account={account} {...props} />
  ) : (
    (props.children?.() ?? null)
  );
}

export function GooglePhotosConnect({ children }: { children: (start: () => void) => ReactNode }) {
  const account = useGooglePhotosConnection();
  if (!account) return null;
  return (
    <Picker key={account.key} account={account}>
      {children}
    </Picker>
  );
}

function Picker({
  children,
  disabled,
  onPhoto,
  batch,
  compression,
  account,
}: Omit<Partial<Props>, 'children'> & {
  children?: (start: () => void) => ReactNode;
  account: GooglePhotosAccount;
}) {
  const { clientId, connection, connect, expire } = account;
  const [step, setStep] = useState<
    'closed' | 'loading' | 'ready' | 'authorizing' | 'picking' | 'error'
  >('closed');
  const [downloading, setDownloading] = useState(0);
  const [error, setError] = useState('');
  const attempt = useRef<AbortController | null>(null);
  const requiredLifetime = pickerWindowMs + (batch ? 120_000 : 0);
  const picker = useRef('');

  useEffect(() => () => attempt.current?.abort(), []);

  function close() {
    attempt.current?.abort();
    picker.current = '';
    setStep('closed');
  }

  async function start() {
    if (disabled) return;
    const controller = new AbortController();
    attempt.current = controller;
    setDownloading(0);
    setStep('loading');
    try {
      if (!connection || connection.expiresAt <= Date.now() + requiredLifetime) {
        if (connection) expire(connection);
        await loadIdentity();
      }
      if (!controller.signal.aborted) setStep('ready');
    } catch {
      if (controller.signal.aborted) return;
      setError('Couldn’t load Google Photos. Try again or cancel.');
      setStep('error');
    }
  }

  async function choose() {
    const signal = attempt.current?.signal;
    if (!signal || signal.aborted) return;
    setStep('authorizing');
    let active = connection;
    try {
      if (!active || active.expiresAt <= Date.now() + requiredLifetime) {
        active = await authorize(clientId, signal);
        if (signal.aborted) return;
        connect(active);
      }
      if (!onPhoto) {
        close();
        return;
      }
      const ready = (url: string) => {
        if (signal.aborted) return;
        picker.current = url;
        setStep('picking');
      };
      if (batch) {
        const { photos, skipped, expired } = await pickPhotos(
          active.token,
          signal,
          ready,
          batch.limit,
          setDownloading
        );
        if (signal.aborted) return;
        close();
        if (expired) expire(active);
        batch.onPhotos(photos, skipped);
        return;
      }
      const photo = await pickPhoto(active.token, signal, ready, setDownloading);
      signal.throwIfAborted();
      const file =
        compression && photo.size > (compression === 'progress' ? 3 : 5) * 1024 * 1024
          ? await compressUserImage(photo)
          : photo;
      if (signal.aborted) return;
      close();
      onPhoto(file);
    } catch (reason) {
      if (signal.aborted) return;
      picker.current = '';
      setDownloading(0);
      if (reason instanceof PhotosAccessExpired && active) expire(active);
      setError(
        !active || active.expiresAt <= Date.now()
          ? 'Couldn’t connect to Google Photos. Try again or cancel.'
          : reason instanceof PhotoError
            ? reason.message
            : 'Couldn’t get a photo from Google Photos. Try again or choose a file from your device.'
      );
      setStep('error');
    }
  }

  const description =
    step === 'picking'
      ? batch
        ? `Choose up to ${batch.limit} photos in the new tab, then select Done.`
        : 'Choose one photo in the new tab, then select Done to return here.'
      : !connection
        ? 'Choose a Google account. You’ll see its email address in Settings. Your Organized Glitter sign-in stays the same.'
        : batch
          ? `Choose up to ${batch.limit} photos to review in Organized Glitter.`
          : 'Choose a photo to preview in Organized Glitter.';

  return (
    <Dialog open={step !== 'closed'} onOpenChange={open => (open ? void start() : close())}>
      {children ? (
        children(() => void start())
      ) : (
        <DialogTrigger asChild>
          <Button type="button" variant="outline" disabled={disabled} className="min-h-11">
            Google Photos
          </Button>
        </DialogTrigger>
      )}
      <DialogContent>
        <DialogHeader className="text-left">
          <DialogTitle className="pr-10">
            {onPhoto ? 'Choose from Google Photos' : 'Connect Google Photos'}
          </DialogTitle>
          <DialogDescription asChild>
            <div className="space-y-3 leading-relaxed">
              <div aria-live="polite">
                {downloading ? (
                  <div className="space-y-1.5 pt-1.5">
                    <p className="flex items-center gap-2.5">
                      <Check
                        aria-hidden="true"
                        className="size-4.5 text-emerald-800 dark:text-emerald-300"
                      />
                      {batch ? 'Photos selected' : 'Photo selected'}
                    </p>
                    <p className="text-foreground flex items-center gap-2.5 font-semibold">
                      <LoaderCircle
                        aria-hidden="true"
                        className="text-primary size-4.5 motion-safe:animate-spin"
                      />
                      {batch ? `Getting photo ${downloading}…` : 'Getting photo…'}
                    </p>
                  </div>
                ) : (
                  <p>{description}</p>
                )}
              </div>
              {step !== 'picking' && (
                <p>
                  We can only access photos you choose. When you save or send a photo, Organized
                  Glitter keeps a copy.
                </p>
              )}
            </div>
          </DialogDescription>
        </DialogHeader>
        {step === 'error' && (
          <p role="alert" className="text-destructive-text text-sm">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={close}>
            Cancel
          </Button>
          {downloading ? null : step === 'picking' ? (
            <Button
              type="button"
              onClick={() => window.open(picker.current, '_blank', 'noopener,noreferrer')}
            >
              Open Google Photos
            </Button>
          ) : step === 'error' ? (
            <Button type="button" onClick={start}>
              Try again
            </Button>
          ) : (
            <Button type="button" disabled={step !== 'ready'} onClick={choose}>
              {step === 'authorizing'
                ? 'Connecting…'
                : step === 'loading'
                  ? 'Loading…'
                  : connection
                    ? batch
                      ? 'Choose photos'
                      : 'Choose photo'
                    : 'Continue with Google'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
