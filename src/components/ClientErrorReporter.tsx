'use client';

import { useEffect } from 'react';

// Mounted once from the root layout. The effect's add/remove listener pair is
// idempotent under StrictMode double-invoke, so no module-level guard is needed.
export default function ClientErrorReporter(): null {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleError = (event: ErrorEvent): void => {
      console.error('[client-error]', {
        scope: 'window-error',
        message: event.message,
        stack: event.error instanceof Error ? event.error.stack : undefined,
        type: event.type,
        url: window.location.href,
        userAgent: navigator.userAgent,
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
        stack,
        type: event.type,
        url: window.location.href,
        userAgent: navigator.userAgent,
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
