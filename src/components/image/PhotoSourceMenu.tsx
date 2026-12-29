import { useRef, useState, type ClipboardEvent, type ReactElement, type RefObject } from 'react';
import { Clipboard, Ellipsis, Image, NotebookPen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { isIOS } from '@/utils/ui/deviceDetection';
import { Slot } from '@radix-ui/react-slot';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { notifyError } from '@/lib/notifications/notify';
import { clipboardPhotos, readClipboardPhotos } from '@/utils/image/clipboardPhotos';
import { GooglePhotosButton, type GooglePhotoBatch } from './GooglePhotosButton';

type Props = {
  initiallyOpen?: boolean;
  directPhoto?: boolean;
  sourceList?: { triggerId?: string; chooseProgress?: () => void };
  inputRef: RefObject<HTMLInputElement | null>;
  children: ReactElement;
  disabled?: boolean;
  multiple?: boolean;
  googleBatch?: GooglePhotoBatch;
  googleCompression?: 'progress' | 'cover';
  onGooglePhoto?: (file: File) => void;
};

export function PhotoSourceMenu({
  initiallyOpen = false,
  directPhoto = false,
  sourceList,
  inputRef,
  children,
  disabled,
  multiple,
  googleBatch,
  googleCompression,
  onGooglePhoto,
}: Props) {
  const [open, setOpen] = useState(initiallyOpen);
  const [reading, setReading] = useState(false);
  const pending = useRef(false);
  const desktop = window.organizedGlitter?.desktop;
  const nativeMenu = desktop && (!multiple || window.organizedGlitter?.multiplePhotos);
  const ios = isIOS();

  function chooseFile() {
    const input = inputRef.current;
    if (!input || input.disabled || disabled || pending.current) return;
    input.value = '';
    input.click();
  }

  function deliver(input: HTMLInputElement, files: File[]) {
    if (
      !input.isConnected ||
      input !== inputRef.current ||
      input.disabled ||
      input.matches(':disabled')
    )
      return;
    try {
      const images = clipboardPhotos(files, input.accept, input.multiple);
      if (!images.length) {
        notifyError('No image on the clipboard', 'Copy a photo and try again.');
        return;
      }
      const transfer = new DataTransfer();
      for (const file of images) transfer.items.add(file);
      input.files = transfer.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    } catch {
      notifyError('Unsupported image format', 'Choose a different photo.');
    }
  }

  function paste(event: ClipboardEvent) {
    const input = inputRef.current;
    if (!input || input.disabled || disabled || pending.current || event.defaultPrevented) return;
    const files = Array.from(event.clipboardData.files);
    if (!files.some(file => file.type.startsWith('image/'))) return;
    event.preventDefault();
    setOpen(false);
    deliver(input, files);
  }

  async function read() {
    const input = inputRef.current;
    if (!input || input.disabled || disabled || pending.current) return;
    pending.current = true;
    setOpen(false);
    setReading(true);
    try {
      deliver(input, await readClipboardPhotos(input.multiple));
    } catch (error) {
      if (!input.isConnected || inputRef.current !== input || input.disabled) return;
      notifyError(
        error instanceof DOMException && error.name === 'NotAllowedError'
          ? 'Clipboard access denied'
          : 'Couldn’t read the clipboard',
        'Paste with ⌘V or Ctrl+V on the photo button, or choose a file.'
      );
    } finally {
      pending.current = false;
      setReading(false);
    }
  }

  if (nativeMenu)
    return (
      <Slot onClick={chooseFile} onPaste={paste}>
        {children}
      </Slot>
    );

  function menu(google?: () => void) {
    const direct = directPhoto && ios;
    const picker = (
      <Slot onClick={chooseFile} onPaste={paste}>
        {children}
      </Slot>
    );
    const canPaste = typeof navigator.clipboard?.read === 'function';
    if (sourceList) {
      const actions = [
        { label: 'Choose photo from device', icon: Image, run: chooseFile },
        { label: 'Paste from clipboard', icon: Clipboard, run: canPaste ? read : undefined },
        { label: 'Choose from progress notes', icon: NotebookPen, run: sourceList.chooseProgress },
        { label: 'Google Photos', icon: Image, run: google },
      ];
      return (
        <div
          role="group"
          aria-label="Add a photo"
          className="bg-background divide-border border-border mx-auto w-full max-w-xs divide-y overflow-hidden rounded-xl border"
          onPaste={paste}
        >
          {actions.map(({ label, icon: Icon, run }) =>
            run ? (
              <Button
                key={label}
                id={run === chooseFile ? sourceList.triggerId : undefined}
                type="button"
                variant="ghost"
                className="text-primary h-auto min-h-11 w-full justify-start gap-3 rounded-none py-3 text-left whitespace-normal focus-visible:ring-inset"
                disabled={disabled || reading}
                onClick={() => void run()}
              >
                <Icon aria-hidden="true" className="size-5" />
                {label}
              </Button>
            ) : null
          )}
        </div>
      );
    }
    if (direct && !canPaste && !google) return picker;
    const options = (
      <DropdownMenu
        open={open && !disabled && !reading}
        onOpenChange={next => setOpen(next && !pending.current)}
      >
        <DropdownMenuTrigger asChild disabled={disabled || reading} onPaste={paste}>
          {direct ? (
            <Button
              type="button"
              variant="ghost"
              className="size-11 shrink-0"
              aria-label="More photo sources"
            >
              <Ellipsis aria-hidden="true" />
            </Button>
          ) : (
            children
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent collisionPadding={8} onPaste={paste}>
          {!direct && (
            <DropdownMenuItem className="min-h-11" onSelect={chooseFile}>
              {ios ? 'Take or choose a photo' : 'Choose file'}
            </DropdownMenuItem>
          )}
          {canPaste && (
            <DropdownMenuItem className="min-h-11" onSelect={() => void read()}>
              Paste from clipboard
            </DropdownMenuItem>
          )}
          {google && (
            <DropdownMenuItem className="min-h-11" onSelect={google}>
              Google Photos
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    );
    return direct ? (
      <span className="inline-flex max-w-full items-center gap-1">
        {picker}
        {options}
      </span>
    ) : (
      options
    );
  }

  if (desktop || (multiple && !onGooglePhoto && !googleBatch)) return menu();
  return (
    <GooglePhotosButton
      disabled={disabled || reading}
      batch={googleBatch}
      compression={googleCompression}
      onPhoto={file => {
        const input = inputRef.current;
        if (!input || input.disabled || disabled || !input.isConnected) return;
        if (onGooglePhoto) onGooglePhoto(file);
        else deliver(input, [file]);
      }}
    >
      {menu}
    </GooglePhotosButton>
  );
}
