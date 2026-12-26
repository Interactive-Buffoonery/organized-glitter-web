import { Component, ErrorInfo, ReactNode } from 'react';
import { logger } from '@/utils/logger';
import { captureException } from '@/services/analytics-escape-hatch';
import { buildExceptionContext, truncateComponentStack } from '@/utils/error/exceptionContext';
import { sanitizeSensitivePath } from '@/utils/auth/sensitivePath';

interface ErrorBoundaryStateData {
  error: Error;
  errorInfo: ErrorInfo | null;
  errorId: string;
  errorTime: string;
  resetErrorBoundary: () => void;
}

type FallbackRender = (props: ErrorBoundaryStateData) => ReactNode;

interface ErrorBoundaryProps {
  children: ReactNode;

  fallback: FallbackRender;

  onError?: (error: Error, errorInfo: ErrorInfo) => void;

  errorContext?: Record<string, unknown>;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  errorId: string | null;
  errorTime: string | null;
}

function createErrorId() {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    try {
      return globalThis.crypto.randomUUID().slice(0, 8);
    } catch {
      return createFallbackErrorId();
    }
  }

  return createFallbackErrorId();
}

function createFallbackErrorId() {
  const timePart = Date.now().toString(36).slice(-4).padStart(4, '0');
  const randomPart = Math.random().toString(36).slice(2, 6).padEnd(4, '0');

  return `${timePart}${randomPart}`;
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      errorId: null,
      errorTime: null,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    logger.error('ErrorBoundary caught an error', error, {
      componentStack: error.stack,
    });
    return { hasError: true, error, errorId: createErrorId(), errorTime: new Date().toISOString() };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    const errorDetails = {
      name: error.name,
      message: error.message,
      stack: error.stack,
      componentStack: errorInfo.componentStack,
      context: this.props.errorContext || {},
      timestamp: new Date().toISOString(),
    };

    logger.error('ErrorBoundary caught an error', error, {
      errorDetails,
      location:
        typeof window !== 'undefined' ? sanitizeSensitivePath(window.location.pathname) : 'server',
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'server',
      timestamp: errorDetails.timestamp,
    });

    captureException(
      error,
      buildExceptionContext('react_error_boundary', {
        errorContext: this.props.errorContext,
        componentStack: truncateComponentStack(errorInfo.componentStack),
      })
    );

    this.setState({ error, errorInfo });

    if (this.props.onError) {
      try {
        this.props.onError(error, errorInfo);
      } catch (e) {
        logger.error('Error in onError callback', e as Error);
      }
    }
  }

  private handleReset = (): void => {
    logger.info('Resetting error boundary');

    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
      errorId: null,
      errorTime: null,
    });
  };

  private renderFallback(): ReactNode {
    const { error, errorInfo, errorId, errorTime } = this.state;

    return this.props.fallback({
      error: error!,
      errorInfo,
      errorId: errorId ?? createErrorId(),
      errorTime: errorTime ?? new Date().toISOString(),
      resetErrorBoundary: this.handleReset,
    });
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return this.renderFallback();
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
