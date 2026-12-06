import { Skeleton } from '@/components/ui/skeleton';
import styles from '@/components/itineraries/public-itineraries.module.css';

export default function Loading() {
  return (
    <main id="main" className={styles.page} aria-busy="true">
      <div className={styles.header}>
        <div className={styles.headerText}>
          <h1 className="type-page-title">Explore</h1>
          <p role="status" className={`${styles.subtitle} type-body-sm`}>
            Loading public itineraries...
          </p>
        </div>
      </div>
      <div className={styles.skeletonList}>
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} variant="card" />
        ))}
      </div>
    </main>
  );
}
