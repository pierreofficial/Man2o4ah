import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PublicItinerarySearch } from './public-itinerary-search';

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const countries = [
  { value: 'EG', label: 'Egypt' },
  { value: 'FR', label: 'France' },
];
const cities = [
  { value: 'cairo', label: 'Cairo' },
  { value: 'paris', label: 'Paris' },
];

function renderSearch(
  initialQuery: Parameters<typeof PublicItinerarySearch>[0]['initialQuery'] = {
    page: 1,
  },
  daysError: string | null = null,
) {
  return render(
    <PublicItinerarySearch
      initialQuery={initialQuery}
      daysError={daysError}
      countries={countries}
      cities={cities}
    />,
  );
}

function optionValue(select: HTMLElement, name: string): string {
  return (
    within(select).getByRole('option', { name }) as HTMLOptionElement
  ).value;
}

beforeEach(() => {
  push.mockReset();
});

describe('PublicItinerarySearch', () => {
  it('offers empty "Any country" and "Any city" options', () => {
    renderSearch();
    const country = screen.getByLabelText('Country');
    const city = screen.getByLabelText('City');
    expect(optionValue(country, 'Any country')).toBe('');
    expect(optionValue(city, 'Any city')).toBe('');
    expect((country as HTMLSelectElement).value).toBe('');
    expect((city as HTMLSelectElement).value).toBe('');
  });

  it('clears one filter while keeping the other active filters', async () => {
    const user = userEvent.setup();
    const first = renderSearch({
      q: 'nile',
      country: 'EG',
      city: 'cairo',
      minDays: 2,
      page: 1,
    });

    await user.selectOptions(screen.getByLabelText('Country'), '');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(push).toHaveBeenCalledWith('/explore?q=nile&city=cairo&minDays=2');
    first.unmount();

    push.mockReset();
    renderSearch({
      q: 'nile',
      country: 'EG',
      city: 'cairo',
      minDays: 2,
      page: 1,
    });
    await user.selectOptions(screen.getByLabelText('City'), '');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(push).toHaveBeenCalledWith('/explore?q=nile&country=EG&minDays=2');
  });
});
