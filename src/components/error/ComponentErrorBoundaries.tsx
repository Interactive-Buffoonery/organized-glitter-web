import React, { ErrorInfo } from 'react';
import ErrorBoundary from '@/components/ErrorBoundary';
import { logger } from '@/utils/logger';
import { HomeLoadFailure } from './HomeLoadFailure';
import { Button } from '@/components/ui/button';
import FallbackImage from '@/components/projects/FallbackImage';
import { getContactEmail } from '@/lib/contactConfig';

function logBoundaryError(
  message: string,
  context: Record<string, unknown>,
  error: Error,
  errorInfo: ErrorInfo
) {
  logger.error(message, {
    ...context,
    timestamp: new Date().toISOString(),
    path: window.location.pathname,
    error: {
      name: error.name,
      message: error.message,
      stack: error.stack,
    },
    componentStack: errorInfo?.componentStack,
  });
}

function openReportIssueEmail(
  subject: string,
  fields: Record<string, string | undefined>,
  email = getContactEmail()
) {
  if (!email) return;
  const body =
    Object.entries(fields)
      .reduce<string[]>((lines, [k, v]) => {
        if (v !== undefined) {
          lines.push(`${k}: ${v}`);
        }
        return lines;
      }, [])
      .join('\n') +
    `\nURL: ${window.location.href}\n` +
    `Error: Please describe what you were doing when the error occurred.`;
  window.open(
    `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  );
}

function withCacheBust(url: string) {
  return url.includes('?') ? `${url}&_t=${Date.now()}` : `${url}?_t=${Date.now()}`;
}

function replaceImageSrc(children: React.ReactNode, src: string): React.ReactNode {
  return React.Children.map(children, child => {
    if (!React.isValidElement(child)) return child;

    if (child.type === 'img') {
      return React.cloneElement(child as React.ReactElement<{ src?: string }>, { src });
    }

    const props = child.props as { children?: React.ReactNode };
    if (!props.children) return child;

    return React.cloneElement(child as React.ReactElement<{ children?: React.ReactNode }>, {
      children: replaceImageSrc(props.children, src),
    });
  });
}

interface ProjectContentErrorBoundaryProps {
  children: React.ReactNode;
  projectId?: string;
}

export const ProjectContentErrorBoundary: React.FC<ProjectContentErrorBoundaryProps> = ({
  children,
  projectId,
}) => {
  return (
    <ErrorBoundary
      onError={(error, errorInfo) =>
        logBoundaryError('Error in project content component', { projectId }, error, errorInfo)
      }
      errorContext={{
        component: 'ProjectContent',
      }}
      fallback={({ resetErrorBoundary, errorId }) => (
        <div className="border-border bg-muted/50 mx-auto max-w-2xl rounded-lg border p-6 shadow-sm">
          <div className="space-y-4">
            <div className="space-y-2">
              <h3 className="text-foreground text-xl font-semibold">
                Unable to display project content
              </h3>
              <p className="text-muted-foreground">
                We encountered an issue while trying to display this project's content. Our team has
                been notified.
              </p>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <Button
                variant="outline"
                onClick={() => resetErrorBoundary()}
                className="flex-1 sm:flex-none"
              >
                Try again
              </Button>
              <Button
                variant="outline"
                onClick={() => window.history.back()}
                className="flex-1 sm:flex-none"
              >
                Go back
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  openReportIssueEmail('Error in Project Content', {
                    'Project ID': projectId || 'N/A',
                  })
                }
                className="flex-1 sm:flex-none"
              >
                Report issue
              </Button>
            </div>

            <details className="border-border border-t pt-2">
              <summary className="text-muted-foreground cursor-pointer text-sm font-medium">
                Technical details
              </summary>
              <div className="bg-background mt-2 overflow-auto rounded-md p-3 font-mono text-xs">
                <div>Project ID: {projectId || 'Not available'}</div>
                <div className="mt-1">Path: {window.location.pathname}</div>
                <div className="mt-1 text-xs opacity-70">Error ID: {errorId}</div>
              </div>
            </details>
          </div>
        </div>
      )}
    >
      {children}
    </ErrorBoundary>
  );
};

interface ImageErrorBoundaryProps {
  children: React.ReactNode;
  alt?: string;
  originalUrl?: string;
  className?: string;
}

export const ImageErrorBoundary: React.FC<ImageErrorBoundaryProps> = ({
  children,
  alt = 'Image',
  originalUrl,
  className = '',
}) => {
  const [cacheBustedUrl, setCacheBustedUrl] = React.useState<string | null>(null);
  const activeUrl = cacheBustedUrl ?? originalUrl;

  return (
    <ErrorBoundary
      onError={(error, errorInfo) =>
        logBoundaryError(
          'Error loading image',
          { component: 'Image', alt, originalUrl: activeUrl },
          error,
          errorInfo
        )
      }
      errorContext={{
        component: 'Image',
      }}
      fallback={({ resetErrorBoundary }) => (
        <div className={`group relative ${className}`}>
          <div className="bg-muted/50 absolute inset-0 flex items-center justify-center p-4 text-center">
            <div className="space-y-2">
              <div className="text-muted-foreground text-sm font-medium">Couldn't load image</div>
              {activeUrl && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => {
                    setCacheBustedUrl(withCacheBust(activeUrl));
                    resetErrorBoundary();
                  }}
                >
                  Retry
                </Button>
              )}
            </div>
          </div>
          <FallbackImage alt={alt} originalUrl={activeUrl} className={className} />
        </div>
      )}
    >
      {activeUrl ? replaceImageSrc(children, activeUrl) : children}
    </ErrorBoundary>
  );
};

interface OverviewErrorBoundaryProps {
  children: React.ReactNode;
  onCacheRefresh?: () => void;
}

export const OverviewErrorBoundary: React.FC<OverviewErrorBoundaryProps> = ({
  children,
  onCacheRefresh,
}) => {
  return (
    <ErrorBoundary
      onError={(error, errorInfo) =>
        logBoundaryError(
          'Error in overview component',
          { component: 'Overview', hasInfrastructureError: false },
          error,
          errorInfo
        )
      }
      errorContext={{
        component: 'Overview',
        hasInfrastructureError: false,
      }}
      fallback={({ resetErrorBoundary }) => (
        <HomeLoadFailure
          onRetry={() => {
            onCacheRefresh?.();
            resetErrorBoundary();
          }}
        />
      )}
    >
      {children}
    </ErrorBoundary>
  );
};
