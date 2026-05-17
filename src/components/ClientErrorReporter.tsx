'use client';

import { useEffect } from 'react';

const isDevelopment = process.env.NODE_ENV !== 'production';

function currentPath(): string {
  return `${window.location.origin}${window.location.pathname}`;
}

// Mounted once from the root layout. The effect's add/remove listener pair is
// idempotent under StrictMode double-invoke, so no module-level guard is needed.
export default function ClientErrorReporter(): null {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleError = (event: ErrorEvent): void => {
      console.error('[client-error]', {
        scope: 'window-error',
        message: event.message,
        type: event.type,
        url: currentPath(),
        stack: isDevelopment && event.error instanceof Error ? event.error.stack : undefined,
        userAgent: isDevelopment ? navigator.userAgent : undefined,
        timestamp: new Date().toISOString(),
      });
    };

    const handleRejection = (event: PromiseRejectionEvent): void => {
      const reason: unknown = event.reason;
      const message =
        reason instanceof Error
          ? reason.message
          : typeof reason === 'string'
            ? reason
            : 'Unhandled promise rejection';
      const stack = reason instanceof Error ? reason.stack : undefined;

      console.error('[client-error]', {
        scope: 'unhandled-rejection',
        message,
        type: event.type,
        url: currentPath(),
        stack: isDevelopment ? stack : undefined,
        userAgent: isDevelopment ? navigator.userAgent : undefined,
        timestamp: new Date().toISOString(),
      });
    };

    window.addEventListener('error', handleError);
    window.addEventListener('unhandledrejection', handleRejection);

    return () => {
      window.removeEventListener('error', handleError);
      window.removeEventListener('unhandledrejection', handleRejection);
    };
  }, []);

  return null;
}
