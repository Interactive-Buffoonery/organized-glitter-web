import { useCallback, useEffect, useRef, useState } from 'react';
import { requestPocketBaseHealth } from '@/services/pocketbase/connection.service';

const CONNECTION_CHECK_TIMEOUT_MS = 5_000;
const RECHECK_DELAYS_MS = [5_000, 10_000, 20_000, 40_000, 60_000];

const CONNECTION_CHECK_ERROR = 'Still unable to connect. Please try again.';

type ConnectionRecoveryState =
  | { status: 'online' }
  | { status: 'offline' }
  | { status: 'checking' }
  | { status: 'failed'; message: typeof CONNECTION_CHECK_ERROR };

interface ActiveCheck {
  id: number;
  controller: AbortController;
  timeout: ReturnType<typeof setTimeout>;
}

interface ConnectionRecovery {
  state: ConnectionRecoveryState;
  checkConnection: () => void;
}

export const useConnectionRecovery = (): ConnectionRecovery => {
  const [state, setState] = useState<ConnectionRecoveryState>(() =>
    navigator.onLine ? { status: 'online' } : { status: 'offline' }
  );
  const stateRef = useRef(state);
  const activeCheckRef = useRef<ActiveCheck | null>(null);
  const nextCheckIdRef = useRef(0);
  const recheckTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const recheckCountRef = useRef(0);
  const mountedRef = useRef(true);

  const transition = useCallback((nextState: ConnectionRecoveryState) => {
    stateRef.current = nextState;
    if (mountedRef.current) {
      setState(nextState);
    }
  }, []);

  const cancelChecks = useCallback(() => {
    nextCheckIdRef.current += 1;
    clearTimeout(recheckTimerRef.current);

    const activeCheck = activeCheckRef.current;
    if (!activeCheck) {
      return;
    }

    activeCheckRef.current = null;
    clearTimeout(activeCheck.timeout);
    activeCheck.controller.abort();
  }, []);

  const startCheck = useCallback(() => {
    cancelChecks();

    const id = ++nextCheckIdRef.current;
    const controller = new AbortController();
    let rejectTimeout: (reason: DOMException) => void = () => undefined;
    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      rejectTimeout = reject;
    });
    const timeout = setTimeout(() => {
      controller.abort();
      rejectTimeout(new DOMException('Connection check timed out', 'AbortError'));
    }, CONNECTION_CHECK_TIMEOUT_MS);

    activeCheckRef.current = { id, controller, timeout };

    void Promise.race([requestPocketBaseHealth(controller.signal), timeoutPromise])
      .then(
        response => response.ok,
        () => false
      )
      .then(connected => {
        if (activeCheckRef.current?.id !== id) {
          return;
        }

        clearTimeout(timeout);
        activeCheckRef.current = null;

        if (connected) {
          transition({ status: 'online' });
          return;
        }

        // An automatic recheck leaves the failed screen as it is.
        if (stateRef.current.status === 'checking') {
          transition({ status: 'failed', message: CONNECTION_CHECK_ERROR });
        }

        const delay =
          RECHECK_DELAYS_MS[Math.min(recheckCountRef.current, RECHECK_DELAYS_MS.length - 1)];
        recheckCountRef.current += 1;
        recheckTimerRef.current = setTimeout(
          () => {
            // A hidden tab rechecks when it becomes visible instead.
            if (!document.hidden) {
              startCheck();
            }
          },
          // Up to 20% shorter at random, so devices do not all recheck together.
          delay * (1 - Math.random() * 0.2)
        );
      });
  }, [cancelChecks, transition]);

  const checkConnection = useCallback(() => {
    if (activeCheckRef.current && stateRef.current.status === 'checking') {
      return;
    }

    // navigator.onLine is only a hint; an explicit Check connection should
    // still make the bounded request so a stale flag cannot wedge recovery.
    recheckCountRef.current = 0;
    transition({ status: 'checking' });
    startCheck();
  }, [startCheck, transition]);

  useEffect(() => {
    mountedRef.current = true;

    const handleOffline = () => {
      cancelChecks();
      transition({ status: 'offline' });
    };
    const handleOnline = () => {
      if (stateRef.current.status !== 'online') {
        checkConnection();
      }
    };
    const handleVisibilityChange = () => {
      if (!document.hidden && stateRef.current.status === 'failed') {
        startCheck();
      }
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (navigator.onLine) {
      handleOnline();
    } else {
      handleOffline();
    }

    return () => {
      mountedRef.current = false;
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      cancelChecks();
    };
  }, [cancelChecks, checkConnection, startCheck, transition]);

  return { state, checkConnection };
};
