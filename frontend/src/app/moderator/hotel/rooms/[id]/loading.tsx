import { Skeleton } from '@/components/ui/skeleton';
import frame from '../../dashboard.module.css';

export default function RoomLoading() {
  return (
    <main id="main" className={frame.standalone} aria-busy="true">
      <h1 className="type-page-title">Room management</h1>
      <p role="status">Loading room...</p>
      <Skeleton variant="card" />
    </main>
  );
}
