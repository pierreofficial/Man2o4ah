import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError, ErrorCode } from '@/lib/api/errors';
import { PublicItineraryActions } from './public-itinerary-actions';

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  usePathname: () => '/explore/abc123',
  useSearchParams: () => new URLSearchParams(),
}));

const apiFetch = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/client', () => ({ apiFetch }));

const getViewerRole = vi.hoisted(() => vi.fn());
vi.mock('./actions', () => ({ getViewerRole }));
vi.mock('@/lib/actions/moderation', () => ({
  revalidateModeratedContent: vi.fn(),
}));

function renderActions() {
  return render(
    <ToastProvider>
      <PublicItineraryActions itineraryId="abc123" ownerId="owner123" />
    </ToastProvider>,
  );
}

beforeEach(() => {
  push.mockReset();
  apiFetch.mockReset();
  getViewerRole.mockReset();
});

describe('PublicItineraryActions', () => {
  it('sends a guest who clones to login with next back to the itinerary', async () => {
    getViewerRole.mockResolvedValue(null);
    apiFetch.mockRejectedValue(
      new ApiError({
        statusCode: 401,
        code: ErrorCode.NotAuthenticated,
        message: 'Sign in to continue',
        path: '/api/itineraries/abc123/clone',
      }),
    );
    const user = userEvent.setup();
    renderActions();
    await screen.findByRole('link', { name: 'Report' });

    await user.click(
      screen.getByRole('button', { name: 'Clone to my itineraries' }),
    );

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith('/login?next=%2Fexplore%2Fabc123'),
    );
  });

  it('clones for a signed-in user and opens the new itinerary', async () => {
    getViewerRole.mockResolvedValue('user');
    apiFetch.mockResolvedValue({ _id: 'new-itinerary-id' });
    const user = userEvent.setup();
    renderActions();
    await screen.findByRole('button', { name: 'Report itinerary' });

    await user.click(
      screen.getByRole('button', { name: 'Clone to my itineraries' }),
    );

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith('/itineraries/new-itinerary-id'),
    );
    expect(apiFetch).toHaveBeenCalledWith('/itineraries/abc123/clone', {
      method: 'POST',
    });
  });
});
