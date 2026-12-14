import { type ReactNode, useEffect, useRef, useState } from 'react';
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
} from '@/utils/image/googlePhotos';
import { compressUserImage } from '@/utils/image/sharedImageCompression';

type Props = {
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
  const [error, setError] = useState('');
  const attempt = useRef<AbortController | null>(null);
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
    setStep('loading');
    try {
      if (!connection || connection.expiresAt <= Date.now() + pickerWindowMs) {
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
      if (!active || active.expiresAt <= Date.now() + pickerWindowMs) {
        active = await authorize(clientId, signal);
        if (signal.aborted) return;
        connect(active);
      }
      if (!onPhoto) {
        close();
        return;
      }
      const photo = await pickPhoto(active.token, signal, url => {
        if (signal.aborted) return;
        picker.current = url;
        setStep('picking');
      });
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
      ? 'Choose one photo in the new tab, then select Done to return here.'
      : !connection
        ? 'Choose a Google account. We’ll show its email in Settings so you know which account you’re using. Your Organized Glitter sign-in stays the same.'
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
        <DialogHeader>
          <DialogTitle>
            {onPhoto ? 'Choose from Google Photos' : 'Connect Google Photos'}
          </DialogTitle>
          <DialogDescription>
            {description}{' '}
            {step !== 'picking' &&
              'We can only access photos you choose. Saving or sending a photo creates a copy in Organized Glitter.'}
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
          {step === 'picking' ? (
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
                    ? 'Choose photo'
                    : 'Continue with Google'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
