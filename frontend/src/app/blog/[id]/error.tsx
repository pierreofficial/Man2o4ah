'use client';

import { ErrorBanner } from '@/components/ui/error-banner';
import styles from '@/components/blog/post-page.module.css';

export default function PostError({ reset }: { reset: () => void }) {
  return (
    <main id="main" className={styles.page}>
      <ErrorBanner
        message="We couldn't load this post. Please try again."
        onRetry={reset}
      />
    </main>
  );
}
