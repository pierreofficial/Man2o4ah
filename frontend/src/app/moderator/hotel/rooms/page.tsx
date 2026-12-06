import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BedDouble } from 'lucide-react';
import { Price } from '@/components/money/price';
import { Avatar } from '@/components/ui/avatar';
import { DataTable, type DataTableColumn } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import { StatusBadge } from '@/components/ui/status-badge';
import { TextLink } from '@/components/ui/text-link';
import { requireRole } from '@/lib/auth';
import { isApiError } from '@/lib/api/errors';
import { serverFetch } from '@/lib/api/server';
import type { Schemas } from '@/lib/api/types';
import { HotelNavigation } from '../hotel-navigation';
import frame from '../dashboard.module.css';
import { AddRoomDialog } from './add-room-dialog';
import styles from './rooms.module.css';

export const metadata: Metadata = {
  title: 'Rooms | Voyara',
  robots: { index: false, follow: false },
};

const roomColumns: DataTableColumn<Schemas['RoomResponseDto']>[] = [
  {
    key: 'name',
    header: 'Number / name',
    render: (room) => (
      <TextLink
        href={`/moderator/hotel/rooms/${encodeURIComponent(room._id)}`}
        prefetch={false}
        className={styles.name}
      >
        {room.name}
      </TextLink>
    ),
  },
  { key: 'type', header: 'Type' },
  { key: 'beds', header: 'Beds', numeric: true },
  { key: 'maxOccupancy', header: 'Max guests', numeric: true },
  {
    key: 'pricePerNightMinor',
    header: 'Price / night',
    numeric: true,
    render: (room) => (
      <Price
        amountMinor={room.pricePerNightMinor}
        currency="USD"
        suffix="/ night"
      />
    ),
  },
  {
    key: 'isActive',
    header: 'Status',
    render: (room) => (
      <StatusBadge
        label={room.isActive ? 'Active' : 'Inactive'}
        tone={room.isActive ? 'success' : 'neutral'}
      />
    ),
  },
];

type SearchParams = Record<string, string | string[] | undefined>;

export default async function RoomsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const me = await requireRole('hotel_moderator');
  if (me.moderatorOf?.providerType !== 'hotel') notFound();
  const query = await searchParams;
  const requested = query.page ?? '1';
  if (typeof requested !== 'string' || !/^[1-9]\d*$/.test(requested))
    notFound();
  const page = Number(requested);
  if (!Number.isSafeInteger(page)) notFound();
  const hotelId = me.moderatorOf.providerId;
  let hotel: Schemas['HotelProfileResponseDto'];
  let rooms: Schemas['PaginatedRoomsResponseDto'];
  try {
    [hotel, rooms] = await Promise.all([
      serverFetch<Schemas['HotelProfileResponseDto']>(
        `/hotels/${encodeURIComponent(hotelId)}`,
      ),
      serverFetch<Schemas['PaginatedRoomsResponseDto']>(
        `/hotels/${encodeURIComponent(hotelId)}/rooms?page=${page}&limit=10`,
      ),
    ]);
  } catch (error) {
    if (isApiError(error) && error.statusCode === 404) notFound();
    throw error;
  }
  if (page > Math.max(1, rooms.totalPages)) notFound();

  const hrefFor = (next: number) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) {
        for (const item of Array.isArray(value) ? value : [value])
          params.append(key, item);
      }
    }
    params.set('page', String(next));
    return `/moderator/hotel/rooms?${params}`;
  };

  return (
    <div className={frame.frame}>
      <HotelNavigation activeHref="/moderator/hotel/rooms" />
      <main id="main" className={frame.main}>
        <header className={frame.topBar}>
          <div>
            <p className="type-label">Hotel moderator</p>
            <h1 className="type-page-title">Rooms</h1>
            <p className={frame.hotelName}>{hotel.name}</p>
          </div>
          <Avatar name={me.name} />
        </header>
        <div className={styles.toolbar}>
          <p className="type-body-sm">
            {rooms.total} {rooms.total === 1 ? 'room' : 'rooms'} in your hotel
          </p>
          {rooms.total > 0 && <AddRoomDialog hotelId={hotelId} />}
        </div>
        <DataTable
          caption="Hotel rooms"
          columns={roomColumns}
          rows={rooms.items}
          rowKey={(room) => room._id}
          empty={
            <EmptyState
              icon={BedDouble}
              title="No rooms yet"
              description="Add your first room, then open it to set bookable dates."
              action={<AddRoomDialog hotelId={hotelId} />}
            />
          }
          footer={
            <Pagination
              page={page}
              totalPages={rooms.totalPages}
              hrefFor={hrefFor}
              aria-label="Rooms pagination"
            />
          }
        />
        <p className={frame.description}>
          Open a room to manage its details and availability.
        </p>
        <TextLink href="/moderator/hotel" prefetch={false}>
          Back to dashboard
        </TextLink>
      </main>
    </div>
  );
}
