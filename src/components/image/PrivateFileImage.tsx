import {
  useContext,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type ImgHTMLAttributes,
} from 'react';
import { usePrivateFileUrl } from '@/hooks/usePrivateFileUrl';
import { PrivateFilesService } from '@/services/pocketbase/privateFiles.service';
import { loadedPhotoUrls, PrivateFileTokenContext } from '@/contexts/privateFileTokenState';
import { largerPhotoUrl } from '@/services/pocketbase/coloringThumbnails';

/** Whether the screen can show more detail than the loaded file has. */
function isSofterThanScreen(image: HTMLImageElement, width: number, height: number) {
  const { objectFit, visibility } = getComputedStyle(image);
  const scales = [image.clientWidth / width, image.clientHeight / height];
  const scale = objectFit === 'cover' ? Math.max(...scales) : Math.min(...scales);
  return visibility !== 'hidden' && scale * window.devicePixelRatio > 1.01;
}

/** Calls back once every photo on screen has appeared, so sharper files never delay one. */
function afterVisibleImages(callback: () => void) {
  let isStopped = false;
  let timer: ReturnType<typeof setTimeout>;
  // An observer skips photos that are clipped, scrolled away or removed while loading.
  const observer = new IntersectionObserver(entries => {
    // Disconnecting doesn't cancel a callback that is already queued.
    if (isStopped) return;
    observer.disconnect();
    if (entries.some(entry => entry.isIntersecting)) timer = setTimeout(check, 250);
    else callback();
  });
  const check = () => {
    const loading = [...document.images].filter(image => !image.complete);
    if (loading.length === 0) return callback();
    loading.forEach(image => observer.observe(image));
  };
  check();
  return () => {
    isStopped = true;
    clearTimeout(timer);
    observer.disconnect();
  };
}

/**
 * Keeps PocketBase file URLs current without refetching their parent records.
 * A visible photo with less detail than the screen can show is replaced by its next larger
 * file once that has loaded.
 */
export function PrivateFileImage({
  src,
  alt,
  fallbackSrc,
  onLoad,
  onError,
  ...props
}: Omit<ImgHTMLAttributes<HTMLImageElement>, 'alt'> & { alt: string; fallbackSrc?: string }) {
  const resolvedSrc = usePrivateFileUrl(src);
  const token = useContext(PrivateFileTokenContext);
  const userId = PrivateFilesService.getCurrentUserId();
  const recovery = useRef({ fileUrl: src, userId, attempts: 0, pending: false, recoveringSrc: '' });
  const [loaded, setLoaded] = useState<{
    fileUrl: string;
    userId: string | undefined;
    resolvedSrc: string;
    shownUrl: string;
    width: number;
    height: number;
  } | null>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  // A loaded image can retain its URL when the token rotates. New or still
  // loading images use the newest token, and account/file changes reset it.
  const current = loaded && loaded.fileUrl === src && loaded.userId === userId ? loaded : null;
  const candidateSrc = current ? current.resolvedSrc : resolvedSrc;
  const isLargerFile = Boolean(current && current.shownUrl !== src);
  const largerUrl = current ? largerPhotoUrl(current.shownUrl) : undefined;
  const largerSrc = usePrivateFileUrl(largerUrl);
  const isShowingFallback = Boolean(fallbackSrc && candidateSrc && failedSrc === candidateSrc);
  const displaySrc = isShowingFallback ? fallbackSrc : candidateSrc;

  useLayoutEffect(() => {
    recovery.current = { fileUrl: src, userId, attempts: 0, pending: false, recoveringSrc: '' };
    return () => {
      recovery.current = { fileUrl: src, userId, attempts: 0, pending: false, recoveringSrc: '' };
    };
  }, [src, userId]);

  const hasLargerSrc = Boolean(largerSrc);
  const loadLarger = useEffectEvent((larger: HTMLImageElement) => {
    if (!current || !largerUrl || !largerSrc) return;
    larger.fetchPriority = 'low';
    larger.src = largerSrc;
    larger.decode().then(
      () =>
        setLoaded(latest =>
          latest === current
            ? {
                ...current,
                resolvedSrc: largerSrc,
                shownUrl: largerUrl,
                width: larger.naturalWidth,
                height: larger.naturalHeight,
              }
            : latest
        ),
      () => {} // Offline or slow: the smaller file stays.
    );
  });

  // ponytail: measured as the photo scrolls into view, so rotating the screen waits for the next scroll.
  useEffect(() => {
    const image = imageRef.current;
    if (!image || !current || !hasLargerSrc || !window.IntersectionObserver) return;
    const larger = new Image();
    let isActive = true;
    let stopWaiting = () => {};
    const isSoft = () => isSofterThanScreen(image, current.width, current.height);
    const observer = new IntersectionObserver(entries => {
      stopWaiting();
      if (!isActive || !entries.at(-1)?.isIntersecting || !isSoft()) return;
      stopWaiting = afterVisibleImages(() => {
        if (!isSoft()) return;
        observer.disconnect();
        loadLarger(larger);
      });
    });
    observer.observe(image);
    return () => {
      isActive = false;
      observer.disconnect();
      stopWaiting();
      larger.src = '';
    };
  }, [current, hasLargerSrc]);

  return (
    <img
      {...props}
      ref={imageRef}
      // Paint a larger file in the same frame it replaces the smaller one.
      decoding={isLargerFile ? 'sync' : props.decoding}
      src={displaySrc || undefined}
      alt={alt}
      onLoad={event => {
        if (isLargerFile) return;
        if (!isShowingFallback && candidateSrc && src) {
          const { naturalWidth: width, naturalHeight: height } = event.currentTarget;
          setLoaded({
            fileUrl: src,
            userId,
            resolvedSrc: candidateSrc,
            shownUrl: src,
            width,
            height,
          });
          loadedPhotoUrls.add(src);
          setFailedSrc(null);
          recovery.current = {
            fileUrl: src,
            userId,
            attempts: 0,
            pending: false,
            recoveringSrc: '',
          };
        }
        onLoad?.(event);
      }}
      onError={event => {
        if (event.currentTarget.getAttribute('src') !== displaySrc) return;
        if (isShowingFallback) return;
        if (isLargerFile) return setLoaded(null);
        const currentRecovery = recovery.current;
        if (currentRecovery.pending) {
          if (candidateSrc === currentRecovery.recoveringSrc) return;
          currentRecovery.pending = false;
        }
        setLoaded(null);

        if (candidateSrc && token?.refreshOnError && currentRecovery.attempts === 0) {
          let failedToken: string | null;
          try {
            failedToken = new URL(candidateSrc, window.location.href).searchParams.get('token');
          } catch {
            failedToken = null;
          }
          if (
            failedToken &&
            failedToken !== token.value &&
            token.userId === userId &&
            resolvedSrc !== candidateSrc
          ) {
            currentRecovery.attempts = 1;
            return;
          }
          if (failedToken === token.value && token.userId === userId) {
            currentRecovery.attempts = 1;
            currentRecovery.pending = true;
            currentRecovery.recoveringSrc = candidateSrc;
            const deferredEvent = { ...event, currentTarget: event.currentTarget };
            void token.refreshOnError(failedToken).then(replacement => {
              if (recovery.current !== currentRecovery || !currentRecovery.pending) return;
              currentRecovery.pending = false;
              if (replacement && replacement !== failedToken) return;
              setFailedSrc(candidateSrc);
              onError?.(deferredEvent);
            });
            return;
          }
        }
        setFailedSrc(candidateSrc || null);
        onError?.(event);
      }}
    />
  );
}
