import { render, screen, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { Schemas } from '@/lib/api/types';

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}));
vi.mock('@/lib/auth', () => ({ requireRole: vi.fn() }));
vi.mock('@/lib/api/server', () => ({ serverFetch: vi.fn() }));
import { ToastProvider } from '@/components/ui/toast';
import { requireRole } from '@/lib/auth';
import { serverFetch } from '@/lib/api/server';
import { ApiError, ErrorCode } from '@/lib/api/errors';
import RoomPage from './page';
import { loadRoom } from './room-data';

const id = 'a'.repeat(24);
const room: Schemas['RoomResponseDto'] = {
  _id: id,
  hotelId: 'hotel',
  name: '101',
  type: 'Double',
  beds: 1,
  maxOccupancy: 2,
  pricePerNightMinor: 1250,
  isActive: true,
  hasEverBeenReserved: false,
  availability: [],
};
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireRole).mockResolvedValue({
    _id: 'moderator',
    name: 'Moderator',
    email: 'mod@example.com',
    role: 'hotel_moderator',
    status: 'active',
    preferredCurrency: 'USD',
    mustChangePassword: false,
    moderatorOf: { providerType: 'hotel', providerId: 'hotel' },
  });
  vi.mocked(serverFetch).mockImplementation(async (path) => {
    if (path === '/hotels/hotel') return { name: 'Test Hotel' };
    if (path.includes('/blocks?'))
      return { items: [], page: 2, limit: 10, total: 21, totalPages: 3 };
    return { items: [room], page: 1, limit: 50, total: 1, totalPages: 1 };
  });
});

it('loads the assigned room and ten-row block page, preserving criteria in both page links', async () => {
  render(
    <ToastProvider>
      {await RoomPage({
        params: Promise.resolve({ id }),
        searchParams: Promise.resolve({ blocksPage: '2', other: ['a', 'b'] }),
      })}
    </ToastProvider>,
  );
  expect(requireRole).toHaveBeenCalledWith('hotel_moderator');
  expect(serverFetch).toHaveBeenCalledWith(
    `/hotels/hotel/rooms/${id}/blocks?page=2&limit=10`,
  );
  expect(screen.getByRole('link', { name: 'Next' })).toHaveAttribute(
    'href',
    `/moderator/hotel/rooms/${id}?blocksPage=3&other=a&other=b`,
  );
  expect(screen.getByRole('link', { name: 'Previous' })).toHaveAttribute(
    'href',
    `/moderator/hotel/rooms/${id}?blocksPage=1&other=a&other=b`,
  );
  expect(screen.getByRole('link', { name: 'Back to rooms' })).toHaveAttribute(
    'href',
    '/moderator/hotel/rooms',
  );
  expect(
    within(screen.getByRole('main')).getByRole('link', {
      name: 'Room calendar',
    }),
  ).toHaveAttribute('href', '/moderator/hotel/calendar');
});

it('finds a later-page room using only the existing assigned-hotel list API', async () => {
  vi.mocked(serverFetch)
    .mockResolvedValueOnce({ items: [], page: 1, totalPages: 2 })
    .mockResolvedValueOnce({ items: [room], page: 2, totalPages: 2 });
  expect(await loadRoom('hotel', id)).toEqual(room);
  expect(serverFetch).toHaveBeenNthCalledWith(
    1,
    '/hotels/hotel/rooms?page=1&limit=50',
  );
  expect(serverFetch).toHaveBeenNthCalledWith(
    2,
    '/hotels/hotel/rooms?page=2&limit=50',
  );
});

it('returns not found for an unknown or other-hotel room without fetching its blocks', async () => {
  vi.mocked(serverFetch).mockImplementation(async (path) =>
    path === '/hotels/hotel'
      ? { name: 'Test Hotel' }
      : { items: [], page: 1, totalPages: 0 },
  );
  await expect(
    RoomPage({
      params: Promise.resolve({ id }),
      searchParams: Promise.resolve({}),
    }),
  ).rejects.toThrow('NOT_FOUND');
  expect(
    vi
      .mocked(serverFetch)
      .mock.calls.some(([path]) => path.includes('/blocks')),
  ).toBe(false);
});

it.each(['0', '-1', '1.5', '9007199254740992', ['1', '2']])(
  'rejects an invalid block page %j before fetching data',
  async (blocksPage) => {
    await expect(
      RoomPage({
        params: Promise.resolve({ id }),
        searchParams: Promise.resolve({ blocksPage }),
      }),
    ).rejects.toThrow('NOT_FOUND');
    expect(serverFetch).not.toHaveBeenCalled();
  },
);

it('rejects a page beyond the last block page and a moderator without a hotel assignment', async () => {
  await expect(
    RoomPage({
      params: Promise.resolve({ id }),
      searchParams: Promise.resolve({ blocksPage: '4' }),
    }),
  ).rejects.toThrow('NOT_FOUND');
  vi.mocked(serverFetch).mockClear();
  const moderator = await requireRole('hotel_moderator');
  vi.mocked(requireRole).mockResolvedValue({
    ...moderator,
    moderatorOf: undefined,
  });
  await expect(
    RoomPage({
      params: Promise.resolve({ id }),
      searchParams: Promise.resolve({}),
    }),
  ).rejects.toThrow('NOT_FOUND');
  expect(serverFetch).not.toHaveBeenCalled();
});

it('maps missing API data to not found and lets server failures reach the retry boundary', async () => {
  const failure = new ApiError({
    statusCode: 503,
    code: ErrorCode.InternalError,
    message: 'Unavailable',
  });
  vi.mocked(serverFetch).mockRejectedValue(failure);
  await expect(
    RoomPage({
      params: Promise.resolve({ id }),
      searchParams: Promise.resolve({}),
    }),
  ).rejects.toBe(failure);
  vi.mocked(serverFetch).mockRejectedValue(
    new ApiError({
      statusCode: 404,
      code: ErrorCode.NotFound,
      message: 'Not found',
    }),
  );
  await expect(
    RoomPage({
      params: Promise.resolve({ id }),
      searchParams: Promise.resolve({}),
    }),
  ).rejects.toThrow('NOT_FOUND');
});
