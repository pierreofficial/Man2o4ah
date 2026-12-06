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
  resultCount = 3,
) {
  return render(
    <PublicItinerarySearch
      initialQuery={initialQuery}
      daysError={daysError}
      countries={countries}
      cities={cities}
      resultCount={resultCount}
    />,
  );
}

function optionValue(select: HTMLElement, name: string): string {
  return (within(select).getByRole('option', { name }) as HTMLOptionElement)
    .value;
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

  it('follows URL criteria changes from the server (back/forward, Clear filters)', () => {
    const { rerender } = renderSearch({ q: 'nile', minDays: 2, page: 1 });
    expect(screen.getByLabelText('Keyword')).toHaveValue('nile');

    rerender(
      <PublicItinerarySearch
        initialQuery={{ q: 'luxor', maxDays: 7, page: 1 }}
        daysError={null}
        countries={countries}
        cities={cities}
        resultCount={3}
      />,
    );
    expect(screen.getByLabelText('Keyword')).toHaveValue('luxor');
    expect(screen.getByLabelText('Min days')).toHaveValue(null);
    expect(screen.getByLabelText('Max days')).toHaveValue(7);
  });

  it('clears the day-range error when the URL no longer has it', () => {
    const { rerender } = renderSearch(
      { minDays: 9, maxDays: 3, page: 1 },
      'The minimum number of days must be less than or equal to the maximum number of days.',
    );
    expect(
      within(
        screen.getByRole('form', { name: 'Filter public itineraries' }),
      ).getByRole('alert'),
    ).toHaveTextContent('minimum number of days');

    rerender(
      <PublicItinerarySearch
        initialQuery={{ page: 1 }}
        daysError={null}
        countries={countries}
        cities={cities}
        resultCount={3}
      />,
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('opens every filter in a drawer with a "Show {resultCount} results" action', async () => {
    const user = userEvent.setup();
    renderSearch({ page: 1 }, null, 7);

    await user.click(screen.getByRole('button', { name: 'Filters' }));
    const drawer = screen.getByRole('dialog', { name: 'Filters' });
    for (const label of [
      'Keyword',
      'Country',
      'City',
      'Min days',
      'Max days',
    ]) {
      expect(within(drawer).getByLabelText(label)).toBeInTheDocument();
    }
    expect(
      within(drawer).getByRole('button', { name: 'Show 7 results' }),
    ).toBeInTheDocument();
  });

  it('applies the drawer filters and closes the drawer', async () => {
    const user = userEvent.setup();
    renderSearch({ page: 1 }, null, 2);

    await user.click(screen.getByRole('button', { name: 'Filters' }));
    const drawer = screen.getByRole('dialog', { name: 'Filters' });
    await user.selectOptions(within(drawer).getByLabelText('Country'), 'EG');
    await user.click(
      within(drawer).getByRole('button', { name: 'Show 2 results' }),
    );

    expect(push).toHaveBeenCalledWith('/explore?country=EG');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps the drawer open with the inline error for an invalid day range', async () => {
    const user = userEvent.setup();
    renderSearch({ page: 1 }, null, 2);

    await user.click(screen.getByRole('button', { name: 'Filters' }));
    const drawer = screen.getByRole('dialog', { name: 'Filters' });
    await user.type(within(drawer).getByLabelText('Min days'), '9');
    await user.type(within(drawer).getByLabelText('Max days'), '3');
    await user.click(
      within(drawer).getByRole('button', { name: 'Show 2 results' }),
    );

    expect(push).not.toHaveBeenCalled();
    expect(within(drawer).getByRole('alert')).toHaveTextContent(
      'minimum number of days',
    );
  });
});
