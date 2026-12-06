import type { Schemas } from '@/lib/api/types';
import { minorUnits } from '@/lib/format';

export type PlannerDay = Schemas['ItineraryDayResponseDto'];
export type PlannerTransport = Schemas['TransportCostResponseDto'];
export type Money = { amountMinor: number; currency: string };

export type DayGroup = {
  cityId: string;
  days: PlannerDay[];
  fromDay: number;
  toDay: number;
  totals: Money[];
};

export type PlannerView = 'plan' | 'budget';

/** `?view=plan|budget`, defaulting to the plan. */
export function parseView(value: string | string[] | undefined): PlannerView {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === 'budget' ? 'budget' : 'plan';
}

/** Planner URL that always carries the selected day and view. */
export function plannerHref(
  id: string,
  { day, view }: { day?: string; view: PlannerView },
): string {
  const query = new URLSearchParams();
  if (day) query.set('day', day);
  if (view === 'budget') query.set('view', 'budget');
  const qs = query.toString();
  return `/itineraries/${id}${qs ? `?${qs}` : ''}`;
}

function currencyDigits(currency: string): number {
  try {
    return minorUnits(currency.toUpperCase());
  } catch {
    return 2;
  }
}

/** A user-typed major amount ("12.50") as integer minor units, or null when invalid. */
export function toMinorUnits(value: string, currency: string): number | null {
  if (value.trim() === '') return null;
  const amount = Number(value.replace(',', '.'));
  if (!Number.isFinite(amount) || amount < 0) return null;
  return Math.round(amount * 10 ** currencyDigits(currency));
}

/** Integer minor units as an editable major amount. */
export function fromMinorUnits(amountMinor: number, currency: string): string {
  return String(amountMinor / 10 ** currencyDigits(currency));
}

/** Moves one item, returning a new array (reorder is a pure operation). */ export function moveItem<
  T,
>(items: readonly T[], from: number, to: number): T[] {
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= items.length ||
    to >= items.length
  ) {
    return [...items];
  }
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

function addMoney(totals: Map<string, number>, money: Money) {
  totals.set(
    money.currency,
    (totals.get(money.currency) ?? 0) + money.amountMinor,
  );
}

/**
 * Groups consecutive days by city (the backend's `cityGroups` order is the day
 * order) and totals the activities, budget entries and transport per currency.
 * Reordering days therefore regroups them and recomputes each subtotal.
 */
export function groupDays(
  days: readonly PlannerDay[],
  transport: readonly PlannerTransport[] = [],
): DayGroup[] {
  const ordered = [...days].sort((a, b) => a.dayNumber - b.dayNumber);
  const groups: Array<
    Omit<DayGroup, 'totals'> & { totals: Map<string, number> }
  > = [];

  for (const day of ordered) {
    let group = groups.at(-1);
    if (!group || group.cityId !== day.cityId) {
      group = {
        cityId: day.cityId,
        days: [],
        fromDay: day.dayNumber,
        toDay: day.dayNumber,
        totals: new Map(),
      };
      groups.push(group);
    }
    group.days.push(day);
    group.toDay = day.dayNumber;
    for (const activity of day.activities) {
      if (activity.cost) addMoney(group.totals, activity.cost);
    }
    for (const entry of day.budgetEntries) {
      addMoney(group.totals, entry);
    }
    for (const cost of transport) {
      if (cost.dayId === day._id) addMoney(group.totals, cost);
    }
  }

  return groups.map((group) => ({
    ...group,
    totals: [...group.totals.entries()].map(([currency, amountMinor]) => ({
      currency,
      amountMinor,
    })),
  }));
}
