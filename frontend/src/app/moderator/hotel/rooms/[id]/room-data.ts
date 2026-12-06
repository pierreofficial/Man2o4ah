import 'server-only';
import { notFound } from 'next/navigation';
import { serverFetch } from '@/lib/api/server';
import type { Schemas } from '@/lib/api/types';

/** FE-37: the existing list API is the source of room details, scoped to the assigned hotel. */
export async function loadRoom(hotelId: string, roomId: string) {
  for (let page = 1; ; page++) {
    const rooms = await serverFetch<Schemas['PaginatedRoomsResponseDto']>(
      `/hotels/${encodeURIComponent(hotelId)}/rooms?page=${page}&limit=50`,
    );
    const room = rooms.items.find((item) => item._id === roomId);
    if (room) return room;
    if (page >= rooms.totalPages) notFound();
  }
}
