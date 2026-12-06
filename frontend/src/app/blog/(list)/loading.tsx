import { Skeleton } from '@/components/ui/skeleton';
import styles from '@/components/blog/blog.module.css';

export default function Loading() {
  return (
    <main id="main" className={styles.page} aria-busy="true">
      <div className={styles.header}>
        <div className={styles.headerText}>
          <h1 className="type-page-title">Blog</h1>
          <p role="status" className={`${styles.subtitle} type-body-sm`}>
            Loading posts...
          </p>
        </div>
      </div>
      <div className={styles.skeletonGrid}>
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} variant="block" height={280} />
        ))}
      </div>
    </main>
  );
}
