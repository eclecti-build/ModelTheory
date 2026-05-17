'use client';

import { useEffect } from 'react';

const isDevelopment = process.env.NODE_ENV !== 'production';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[client-error]', {
      scope: 'global-error',
      message: error.message,
      stack: isDevelopment ? error.stack : undefined,
      digest: error.digest,
    });
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          backgroundColor: '#050510',
          color: '#e8e8ed',
          minHeight: '100vh',
          margin: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '2rem',
          fontFamily:
            'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
        }}
      >
        <h1
          style={{
            fontSize: '1.5rem',
            fontWeight: 300,
            letterSpacing: '0.05em',
            marginBottom: '1rem',
            textAlign: 'center',
          }}
        >
          Something drifted out of frame.
        </h1>
        <p
          style={{
            color: '#7a7a8e',
            fontSize: '0.95rem',
            marginBottom: '2rem',
            textAlign: 'center',
            maxWidth: '32rem',
            lineHeight: 1.6,
          }}
        >
          The page ran into an error. You can try loading it again.
        </p>
        <button
          type="button"
          onClick={() => reset()}
          style={{
            backgroundColor: 'transparent',
            color: '#e8e8ed',
            border: '1px solid #1a1a2e',
            padding: '0.6rem 1.4rem',
            fontSize: '0.85rem',
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            cursor: 'pointer',
            fontFamily: 'inherit',
          }}
        >
          Try again
        </button>
      </body>
    </html>
  );
}
