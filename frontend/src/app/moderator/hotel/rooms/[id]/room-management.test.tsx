import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import type { Schemas } from '@/lib/api/types';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}));
vi.mock('@/lib/api/client', () => ({ apiFetch: vi.fn() }));
import { apiFetch } from '@/lib/api/client';
import { ApiError, ErrorCode } from '@/lib/api/errors';
import { RoomManagement } from './room-management';

const room: Schemas['RoomResponseDto'] = {
  _id: 'room',
  hotelId: 'hotel',
  name: '101',
  type: 'Double',
  beds: 1,
  maxOccupancy: 2,
  pricePerNightMinor: 1250,
  isActive: true,
  hasEverBeenReserved: false,
  availability: [{ fromDate: '2099-12-01', toDate: '2099-12-05' }],
};
function renderRoom() {
  render(
    <ToastProvider>
      <RoomManagement
        room={room}
        blocks={{ items: [], page: 1, limit: 10, total: 0, totalPages: 0 }}
        blockPageHrefs={{ previous: '', next: '' }}
      />
    </ToastProvider>,
  );
}

it('rejects inclusive overlap in the form before sending any request', async () => {
  vi.mocked(apiFetch).mockClear();
  renderRoom();
  await userEvent.click(
    screen.getByRole('button', { name: 'Add bookable range' }),
  );
  await userEvent.type(
    screen.getByLabelText('First bookable night 2'),
    '2099-12-05',
  );
  await userEvent.type(
    screen.getByLabelText('Last bookable night 2'),
    '2099-12-08',
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'Save bookable dates' }),
  );
  expect(
    await screen.findByText(/Bookable ranges must not overlap/),
  ).toBeInTheDocument();
  expect(apiFetch).not.toHaveBeenCalled();
});

it('keeps a rejected deactivation open and names the reservation and date', async () => {
  vi.mocked(apiFetch).mockRejectedValueOnce(
    new ApiError({
      statusCode: 409,
      code: ErrorCode.RoomHasReservations,
      message: 'Room has reserved nights from today onward',
      details: [
        { field: 'reservationId', message: 'reservation-123 on 2099-12-02' },
      ],
    }),
  );
  renderRoom();
  await userEvent.click(
    screen.getByRole('button', { name: 'Deactivate room' }),
  );
  const dialog = within(
    screen.getByRole('dialog', { name: 'Deactivate this room?' }),
  );
  await userEvent.click(
    dialog.getByRole('button', { name: 'Deactivate room' }),
  );
  expect(
    await dialog.findByText('Reservation: reservation-123 on 2099-12-02'),
  ).toBeInTheDocument();
  expect(screen.getByText('Active', { exact: true })).toBeInTheDocument();
  await userEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
});

it('confirms an inclusive one-night block before sending it and preserves dates on cancellation', async () => {
  vi.mocked(apiFetch).mockClear();
  vi.mocked(apiFetch).mockResolvedValueOnce({ blockId: 'block-123' });
  renderRoom();
  await userEvent.type(
    screen.getByLabelText('First blocked night'),
    '2099-12-02',
  );
  await userEvent.type(
    screen.getByLabelText('Last blocked night'),
    '2099-12-02',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Block dates' }));
  const dialog = within(
    screen.getByRole('dialog', { name: 'Block these dates?' }),
  );
  expect(apiFetch).not.toHaveBeenCalled();
  await userEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
  expect(screen.getByLabelText('First blocked night')).toHaveValue(
    '2099-12-02',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Block dates' }));
  await userEvent.click(
    within(
      screen.getByRole('dialog', { name: 'Block these dates?' }),
    ).getByRole('button', { name: 'Block dates' }),
  );
  expect(apiFetch).toHaveBeenCalledExactlyOnceWith(
    '/hotels/hotel/rooms/room/availability',
    {
      method: 'PATCH',
      json: { op: 'BLOCK', fromDate: '2099-12-02', toDate: '2099-12-02' },
    },
  );
});
