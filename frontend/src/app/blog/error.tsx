'use client';

import { ErrorBanner } from '@/components/ui/error-banner';
import styles from '@/components/blog/blog.module.css';

export default function BlogError({ reset }: { reset: () => void }) {
  return (
    <main id="main" className={styles.page}>
      <h1 className="type-page-title">Blog</h1>
      <ErrorBanner
        message="We couldn't load the blog. Please try again."
        onRetry={reset}
      />
    </main>
  );
}
