'use client';

import { ErrorBanner } from '@/components/ui/error-banner';
import styles from './my-itineraries.module.css';

export default function MyItinerariesError({ reset }: { reset: () => void }) {
  return (
    <main id="main" className={styles.page}>
      <h1 className="type-page-title">My itineraries</h1>
      {/* reset() re-renders the same URL, so ?page is preserved. */}
      <ErrorBanner
        message="We couldn't load your itineraries. Please try again."
        onRetry={reset}
      />
    </main>
  );
}
