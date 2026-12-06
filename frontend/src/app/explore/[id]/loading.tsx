import { Skeleton } from '@/components/ui/skeleton';
import styles from '@/components/itineraries/public-itineraries.module.css';

export default function Loading() {
  return (
    <main id="main" className={styles.page} aria-busy="true">
      <div className={styles.header}>
        <div className={styles.headerText}>
          <Skeleton variant="text" width="60%" />
          <p role="status" className={`${styles.subtitle} type-body-sm`}>
            Loading itinerary...
          </p>
        </div>
      </div>
      <div className={styles.skeletonList}>
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className={styles.skeletonCard}>
            <Skeleton variant="text" width="35%" />
            <Skeleton variant="text" lines={3} />
          </div>
        ))}
      </div>
    </main>
  );
}
