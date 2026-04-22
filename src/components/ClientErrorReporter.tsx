'use client';

import { useEffect } from 'react';

// Module-level guard so listeners only attach once even if multiple
// instances of this component somehow render concurrently.
let listenersMounted = false;

export default function ClientErrorReporter(): null {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (listenersMounted) return;
    listenersMounted = true;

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
      listenersMounted = false;
    };
  }, []);

  return null;
}
