'use client';

import { ErrorBanner } from '@/components/ui/error-banner';
import styles from '@/components/itineraries/public-itineraries.module.css';

export default function ExploreError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main id="main" className={styles.page}>
      <h1 className="type-page-title">Explore</h1>
      <ErrorBanner
        message="We couldn't load public itineraries. Please try again."
        onRetry={reset}
      />
    </main>
  );
}
