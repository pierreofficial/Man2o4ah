import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { NewItineraryDialog } from './new-itinerary-dialog';

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const apiFetch = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/client', () => ({ apiFetch }));

const countries = [
  { value: 'EG', label: 'Egypt' },
  { value: 'FR', label: 'France' },
];

function renderDialog() {
  return render(
    <ToastProvider>
      <NewItineraryDialog open onClose={() => {}} countries={countries} />
    </ToastProvider>,
  );
}

function setStartDate(value: string) {
  fireEvent.change(screen.getByLabelText('Start date'), {
    target: { value },
  });
}

beforeEach(() => {
  push.mockReset();
  apiFetch.mockReset();
});

describe('NewItineraryDialog', () => {
  it('requires a title, at least one country and a start date', async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.click(screen.getByRole('button', { name: 'Create itinerary' }));

    expect(screen.getByText('Give your itinerary a title.')).toBeVisible();
    expect(screen.getByText('Choose at least one country.')).toBeVisible();
    expect(screen.getByText('Choose a start date.')).toBeVisible();
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it('rejects a title longer than 100 characters', async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.type(screen.getByLabelText('Title'), 'a'.repeat(101));
    await user.click(screen.getByRole('checkbox', { name: 'Egypt' }));
    setStartDate('2027-05-01');
    await user.click(screen.getByRole('button', { name: 'Create itinerary' }));

    expect(screen.getByText('Use at most 100 characters.')).toBeVisible();
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it('accepts 100 characters and creates the itinerary', async () => {
    const user = userEvent.setup();
    apiFetch.mockResolvedValue({ _id: 'new-id' });
    renderDialog();
    const title = 'a'.repeat(100);

    await user.type(screen.getByLabelText('Title'), title);
    await user.click(screen.getByRole('checkbox', { name: 'Egypt' }));
    setStartDate('2027-05-01');
    await user.click(screen.getByRole('button', { name: 'Create itinerary' }));

    await waitFor(() =>
      expect(apiFetch).toHaveBeenCalledWith('/itineraries', {
        method: 'POST',
        json: { title, countryCodes: ['EG'], startDate: '2027-05-01' },
      }),
    );
    expect(push).toHaveBeenCalledWith('/itineraries/new-id');
  });
});
