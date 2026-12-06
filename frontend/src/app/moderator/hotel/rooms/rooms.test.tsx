import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import type { Schemas } from '@/lib/api/types';

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh }),
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
}));
vi.mock('@/lib/auth', () => ({ requireRole: vi.fn() }));
vi.mock('@/lib/api/server', () => ({ serverFetch: vi.fn() }));
vi.mock('@/lib/api/client', () => ({ apiFetch: vi.fn() }));

import { ToastProvider } from '@/components/ui/toast';
import { requireRole } from '@/lib/auth';
import { apiFetch } from '@/lib/api/client';
import { ApiError, ErrorCode } from '@/lib/api/errors';
import { serverFetch } from '@/lib/api/server';
import RoomsPage from './page';
import RoomsError from './error';
import { AddRoomDialog } from './add-room-dialog';

const room: Schemas['RoomResponseDto'] = {
  _id: 'room',
  hotelId: 'hotel',
  name: '101',
  type: 'Deluxe',
  beds: 2,
  maxOccupancy: 3,
  pricePerNightMinor: 1250,
  isActive: false,
  availability: [],
  hasEverBeenReserved: false,
};
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireRole).mockResolvedValue({
    _id: 'moderator',
    name: 'Moderator',
    email: 'mod@example.com',
    role: 'hotel_moderator',
    status: 'active',
    preferredCurrency: 'EGP',
    mustChangePassword: false,
    moderatorOf: { providerType: 'hotel', providerId: 'hotel' },
  });
  vi.mocked(serverFetch).mockImplementation(async (path) => {
    if (path === '/hotels/hotel') return { name: 'Test Hotel' };
    return { items: [room], page: 2, limit: 10, total: 21, totalPages: 3 };
  });
});

it('loads ten-row pages for the assigned hotel, retains query criteria and displays the API USD price', async () => {
  render(
    <ToastProvider>
      {await RoomsPage({
        searchParams: Promise.resolve({ page: '2', other: ['a', 'b'] }),
      })}
    </ToastProvider>,
  );
  expect(requireRole).toHaveBeenCalledWith('hotel_moderator');
  expect(serverFetch).toHaveBeenCalledWith(
    '/hotels/hotel/rooms?page=2&limit=10',
  );
  expect(screen.getByRole('link', { name: 'Rooms' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  expect(screen.getByRole('link', { name: '101' })).toHaveAttribute(
    'href',
    '/moderator/hotel/rooms/room',
  );
  expect(screen.getByText('$12.50')).toBeInTheDocument();
  expect(screen.getByText('Inactive')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Next' })).toHaveAttribute(
    'href',
    '/moderator/hotel/rooms?page=3&other=a&other=b',
  );
});

it.each(['0', '-1', '1.5', '9007199254740992', ['1', '2']])(
  'rejects an invalid page %j before fetching rooms',
  async (page) => {
    await expect(
      RoomsPage({ searchParams: Promise.resolve({ page }) }),
    ).rejects.toThrow('NOT_FOUND');
    expect(serverFetch).not.toHaveBeenCalled();
  },
);

it('offers Add room for an empty hotel and rejects a page beyond the last page', async () => {
  vi.mocked(serverFetch).mockImplementation(async (path) =>
    path === '/hotels/hotel'
      ? { name: 'Test Hotel' }
      : { items: [], page: 1, limit: 10, total: 0, totalPages: 0 },
  );
  render(
    <ToastProvider>
      {await RoomsPage({ searchParams: Promise.resolve({}) })}
    </ToastProvider>,
  );
  expect(screen.getByText('No rooms yet')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Add room' })).toBeInTheDocument();
  await expect(
    RoomsPage({ searchParams: Promise.resolve({ page: '2' }) }),
  ).rejects.toThrow('NOT_FOUND');
});

it('maps a missing hotel to not found and propagates other API failures to the retry boundary', async () => {
  const failure = new ApiError({
    statusCode: 503,
    code: ErrorCode.InternalError,
    message: 'Unavailable',
  });
  vi.mocked(serverFetch).mockRejectedValue(failure);
  await expect(RoomsPage({ searchParams: Promise.resolve({}) })).rejects.toBe(
    failure,
  );
  vi.mocked(serverFetch).mockRejectedValue(
    new ApiError({
      statusCode: 404,
      code: ErrorCode.NotFound,
      message: 'Not found',
    }),
  );
  await expect(
    RoomsPage({ searchParams: Promise.resolve({}) }),
  ).rejects.toThrow('NOT_FOUND');
  const retry = vi.fn();
  render(<RoomsError retry={retry} />);
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(retry).toHaveBeenCalledOnce();
});

it('retains dialog values after a duplicate, then submits corrected data and refreshes on success', async () => {
  vi.mocked(apiFetch)
    .mockRejectedValueOnce(
      new ApiError({
        statusCode: 409,
        code: ErrorCode.Conflict,
        message: 'Duplicate',
      }),
    )
    .mockResolvedValueOnce(room);
  render(
    <ToastProvider>
      <AddRoomDialog hotelId="hotel" />
    </ToastProvider>,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Add room' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Add room' }));
  await userEvent.type(dialog.getByLabelText('Room number or name'), '101');
  await userEvent.type(dialog.getByLabelText('Room type'), 'Deluxe');
  await userEvent.type(dialog.getByLabelText('Price per night (USD)'), '12.50');
  await userEvent.click(dialog.getByRole('button', { name: 'Add room' }));
  expect(
    await dialog.findByText(/already exists in your hotel/),
  ).toBeInTheDocument();
  expect(dialog.getByLabelText('Price per night (USD)')).toHaveValue('12.50');
  expect(refresh).not.toHaveBeenCalled();
  await userEvent.clear(dialog.getByLabelText('Room number or name'));
  await userEvent.type(dialog.getByLabelText('Room number or name'), '102');
  await userEvent.click(dialog.getByRole('button', { name: 'Add room' }));
  expect(await screen.findByText('Room added')).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(apiFetch).toHaveBeenLastCalledWith('/hotels/hotel/rooms', {
    method: 'POST',
    json: {
      name: '102',
      type: 'Deluxe',
      beds: 1,
      maxOccupancy: 1,
      pricePerNightMinor: 1250,
    },
  });
  expect(refresh).toHaveBeenCalledOnce();
});
