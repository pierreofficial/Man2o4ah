'use client';

import { ErrorBanner } from '@/components/ui/error-banner';
import frame from '../../dashboard.module.css';

export default function RoomError({ retry }: { retry: () => void }) {
  return (
    <main id="main" className={frame.standalone}>
      <h1 className="type-page-title">Room management</h1>
      <ErrorBanner
        message="We couldn't load this room. Please try again."
        onRetry={retry}
      />
    </main>
  );
}
