'use client';

import { ErrorBanner } from '@/components/ui/error-banner';
import frame from '../dashboard.module.css';

export default function RoomsError({ retry }: { retry: () => void }) {
  return (
    <main id="main" className={frame.standalone}>
      <h1 className="type-page-title">Rooms</h1>
      <div className={frame.section}>
        <ErrorBanner
          message="We couldn't load your rooms. Please try again."
          onRetry={retry}
        />
      </div>
    </main>
  );
}
