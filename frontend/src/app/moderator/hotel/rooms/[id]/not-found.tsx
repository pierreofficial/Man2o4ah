import { Button } from '@/components/ui/button';
import frame from '../../dashboard.module.css';

export default function RoomNotFound() {
  return (
    <main id="main" className={frame.standalone}>
      <h1 className="type-page-title">Room not found</h1>
      <p>This room is not available in your assigned hotel.</p>
      <Button href="/moderator/hotel/rooms" prefetch={false}>
        Back to rooms
      </Button>
    </main>
  );
}
