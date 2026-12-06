import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Avatar } from '@/components/ui/avatar';
import { TextLink } from '@/components/ui/text-link';
import { requireRole } from '@/lib/auth';
import { isApiError } from '@/lib/api/errors';
import { serverFetch } from '@/lib/api/server';
import type { Schemas } from '@/lib/api/types';
import { HotelNavigation } from '../../hotel-navigation';
import frame from '../../dashboard.module.css';
import { loadRoom } from './room-data';
import { RoomManagement } from './room-management';

export const metadata: Metadata = {
  title: 'Room management | Voyara',
  robots: { index: false, follow: false },
};

type SearchParams = Record<string, string | string[] | undefined>;

export default async function RoomPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const me = await requireRole('hotel_moderator');
  if (me.moderatorOf?.providerType !== 'hotel') notFound();
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/i.test(id)) notFound();
  const query = await searchParams;
  const requested = query.blocksPage ?? '1';
  if (typeof requested !== 'string' || !/^[1-9]\d*$/.test(requested))
    notFound();
  const page = Number(requested);
  if (!Number.isSafeInteger(page)) notFound();
  const hotelId = me.moderatorOf.providerId;
  let room: Schemas['RoomResponseDto'];
  let hotel: Schemas['HotelProfileResponseDto'];
  let blocks: Schemas['PaginatedRoomBlocksResponseDto'];
  try {
    [room, hotel] = await Promise.all([
      loadRoom(hotelId, id),
      serverFetch<Schemas['HotelProfileResponseDto']>(
        `/hotels/${encodeURIComponent(hotelId)}`,
      ),
    ]);
    blocks = await serverFetch<Schemas['PaginatedRoomBlocksResponseDto']>(
      `/hotels/${encodeURIComponent(hotelId)}/rooms/${id}/blocks?page=${page}&limit=10`,
    );
  } catch (error) {
    if (isApiError(error) && error.statusCode === 404) notFound();
    throw error;
  }
  if (page > Math.max(1, blocks.totalPages)) notFound();
  const hrefFor = (next: number) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) {
        for (const item of Array.isArray(value) ? value : [value])
          search.append(key, item);
      }
    }
    search.set('blocksPage', String(next));
    return `/moderator/hotel/rooms/${id}?${search}`;
  };
  return (
    <div className={frame.frame}>
      <HotelNavigation activeHref="/moderator/hotel/rooms" />
      <main id="main" className={frame.main}>
        <header className={frame.topBar}>
          <div>
            <p className="type-label">{hotel.name}</p>
            <h1 className="type-page-title">Room {room.name}</h1>
            <p>{room.type}</p>
          </div>
          <Avatar name={me.name} />
        </header>
        <RoomManagement
          room={room}
          blocks={blocks}
          blockPageHrefs={{
            previous: page > 1 ? hrefFor(page - 1) : '',
            next: page < blocks.totalPages ? hrefFor(page + 1) : '',
          }}
        />
        <TextLink href="/moderator/hotel/rooms" prefetch={false}>
          Back to rooms
        </TextLink>
        {' · '}
        <TextLink href="/moderator/hotel/calendar" prefetch={false}>
          Room calendar
        </TextLink>
      </main>
    </div>
  );
}
