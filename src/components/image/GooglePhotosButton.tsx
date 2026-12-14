import { useEffect, useRef, useState } from 'react';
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
import { authorize, loadIdentity, PhotoError, pickPhoto } from '@/utils/image/googlePhotos';
import { compressUserImage } from '@/utils/image/sharedImageCompression';

import { useGooglePhotosPreference } from '@/hooks/useGooglePhotosPreference';

type Props = {
  disabled?: boolean;
  onPhoto: (file: File) => void;
  progressNote?: boolean;
};

export function GooglePhotosButton(props: Props) {
  const { key, clientId, enabled } = useGooglePhotosPreference();
  return enabled ? <Picker key={key} clientId={clientId} {...props} /> : null;
}

function Picker({ disabled, onPhoto, progressNote, clientId }: Props & { clientId: string }) {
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
    const controller = new AbortController();
    attempt.current = controller;
    setStep('loading');
    try {
      await loadIdentity();
      if (!controller.signal.aborted) setStep('ready');
    } catch {
      if (controller.signal.aborted) return;
      setError('Couldn’t load Google Photos. Try again or choose a file from your device.');
      setStep('error');
    }
  }

  async function choose() {
    const signal = attempt.current?.signal;
    if (!signal || signal.aborted) return;
    setStep('authorizing');
    try {
      const token = await authorize(clientId);
      const photo = await pickPhoto(token, signal, url => {
        if (signal.aborted) return;
        picker.current = url;
        setStep('picking');
      });
      signal.throwIfAborted();
      const file =
        photo.size > (progressNote ? 3 : 5) * 1024 * 1024 ? await compressUserImage(photo) : photo;
      if (signal.aborted) return;
      close();
      onPhoto(file);
    } catch (reason) {
      if (signal.aborted) return;
      picker.current = '';
      setError(
        reason instanceof PhotoError
          ? reason.message
          : 'Couldn’t get a photo from Google Photos. Try again or choose a file from your device.'
      );
      setStep('error');
    }
  }

  return (
    <Dialog open={step !== 'closed'} onOpenChange={open => (open ? void start() : close())}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" disabled={disabled} className="min-h-11">
          Google Photos
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Choose from Google Photos</DialogTitle>
          <DialogDescription>
            {step === 'picking'
              ? 'Choose one photo in the new tab, then select Done to return here.'
              : 'Organized Glitter downloads only the photo you choose. Saving attaches a copy to your project. The original stays in Google Photos.'}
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
                  : 'Continue with Google'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
