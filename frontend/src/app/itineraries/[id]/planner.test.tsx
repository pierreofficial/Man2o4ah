import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { formatMoney } from '@/lib/format';
import { DayList } from './day-list';
import { moveItem, type PlannerDay } from './planner';

function day(
  id: string,
  dayNumber: number,
  cityId: string,
  amounts: { activity?: number; budget?: number } = {},
): PlannerDay {
  return {
    _id: id,
    dayNumber,
    date: `2027-04-0${dayNumber}`,
    cityId,
    activities: amounts.activity
      ? [
          {
            _id: `${id}-activity`,
            name: 'Museum',
            images: [],
            cost: { amountMinor: amounts.activity, currency: 'EGP' },
          },
        ]
      : [],
    budgetEntries: amounts.budget
      ? [
          {
            _id: `${id}-budget`,
            category: 'food',
            amountMinor: amounts.budget,
            currency: 'EGP',
          },
        ]
      : [],
  };
}

function Harness({ initial }: { initial: PlannerDay[] }) {
  const [days, setDays] = useState(initial);
  return (
    <DayList
      days={days}
      cityNames={{ cairo: 'Cairo', dubai: 'Dubai' }}
      selectedDayId={days[0]?._id ?? ''}
      onSelect={() => {}}
      onMove={(id, direction) => {
        const ordered = [...days].sort((a, b) => a.dayNumber - b.dayNumber);
        const from = ordered.findIndex((item) => item._id === id);
        const to = direction === 'up' ? from - 1 : from + 1;
        setDays(
          moveItem(ordered, from, to).map((item, index) => ({
            ...item,
            dayNumber: index + 1,
          })),
        );
      }}
      onReorder={() => {}}
      onDelete={() => {}}
    />
  );
}

describe('DayList', () => {
  it('regroups by city and recomputes each group subtotal after a reorder', async () => {
    const user = userEvent.setup();
    render(
      <Harness
        initial={[
          day('d1', 1, 'cairo', { activity: 1000, budget: 500 }),
          day('d2', 2, 'cairo', { budget: 250 }),
          day('d3', 3, 'dubai', { activity: 2000 }),
        ]}
      />,
    );

    expect(
      screen
        .getAllByRole('heading', { level: 2 })
        .map((node) => node.textContent),
    ).toEqual(['Cairo', 'Dubai']);
    expect(
      screen.getAllByTestId('group-subtotal').map((node) => node.textContent),
    ).toEqual([
      `2 days · ${formatMoney(1750, 'EGP')}`,
      `1 day · ${formatMoney(2000, 'EGP')}`,
    ]);

    // Dubai moves above day 2, so Cairo splits into two groups with own totals.
    await user.click(screen.getByRole('button', { name: 'Move day 3 up' }));

    expect(
      screen
        .getAllByRole('heading', { level: 2 })
        .map((node) => node.textContent),
    ).toEqual(['Cairo', 'Dubai', 'Cairo']);
    const subtotals = screen
      .getAllByTestId('group-subtotal')
      .map((node) => node.textContent);
    expect(subtotals).toContain(`1 day · ${formatMoney(1500, 'EGP')}`);
    expect(subtotals).toContain(`1 day · ${formatMoney(2000, 'EGP')}`);
    expect(subtotals).toContain(`1 day · ${formatMoney(250, 'EGP')}`);
  });
});
