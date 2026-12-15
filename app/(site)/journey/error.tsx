'use client';

import Link from 'next/link';
import { useEffect } from 'react';

/** Shown when the gallery cannot be loaded — usually the database being down. */
export default function JourneyError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('The gallery failed to load:', error);
  }, [error]);

  return (
    <section className="section">
      <div className="container" style={{ textAlign: 'center', maxWidth: '46ch' }}>
        <p className="eyebrow eyebrow--rule">Journey</p>
        <h1 style={{ marginTop: '1rem' }}>The gallery could not be loaded</h1>
        <p style={{ marginTop: '1rem', color: 'var(--text-muted)' }}>
          Something went wrong while fetching the photographs. Please try again in a moment.
        </p>
        <div
          style={{ marginTop: '2rem', display: 'flex', gap: '1rem', justifyContent: 'center' }}
        >
          <button type="button" className="btn btn--outline" onClick={reset}>
            Try again
          </button>
          <Link href="/" className="link-arrow link-arrow--muted">
            Back to the homepage
          </Link>
        </div>
      </div>
    </section>
  );
}
