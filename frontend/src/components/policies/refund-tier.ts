/**
 * The cancellation tier rule (FLT-09, HTL-10), copied from the backend's `refund-tiers.ts` so a
 * page can say which tier applies. The refund preview endpoint is still the authority for the
 * percent and the amount (GEN-13); this only explains them.
 */

export type Tier = { daysBefore: number; refundPercent: number };

/** What the tiers are counted back from: the departure (flights) or the check-in date (hotels). */
export type PolicyKind = 'flight' | 'hotel';

/** One line of a tier list. `daysBefore` is `null` on the closing "no refund" row. */
export type TierRow = {
  daysBefore: number | null;
  label: string;
  refundPercent: number;
};

const DAY_MS = 86_400_000;

const EVENT: Record<PolicyKind, string> = {
  flight: 'departure',
  hotel: 'check-in',
};

/**
 * Full days from `now` until `startIso`, negative once it has started. A date-only value
 * (`YYYY-MM-DD`, a hotel check-in) is read as 00:00 UTC, like the backend.
 */
export function daysLeft(startIso: string, now: Date): number {
  const start = Date.parse(startIso);
  // An invalid date would make every comparison false and silently show 0%.
  if (Number.isNaN(start) || Number.isNaN(now.getTime())) {
    throw new RangeError(`Invalid start or now: ${startIso}`);
  }
  return Math.floor((start - now.getTime()) / DAY_MS);
}

/** The tier with the largest `daysBefore` not above `days`; `null` when none applies (0%). */
export function applicableTier(
  tiers: readonly Tier[],
  days: number,
): Tier | null {
  let best: Tier | null = null;
  for (const tier of tiers) {
    if (
      tier.daysBefore <= days &&
      (best === null || tier.daysBefore > best.daysBefore)
    ) {
      best = tier;
    }
  }
  return best;
}

function dayWord(days: number): string {
  return days === 1 ? '1 day' : `${days} days`;
}

/**
 * Every tier as the range of full days it covers, highest first, then the row where no tier
 * applies. A tier runs from its `daysBefore` up to one day below the next higher tier.
 */
export function tierRows(tiers: readonly Tier[], kind: PolicyKind): TierRow[] {
  const event = EVENT[kind];
  // `readonly` arrays can't be sorted in place, so sort a copy.
  const sorted = [...tiers].sort((a, b) => b.daysBefore - a.daysBefore);

  const rows: TierRow[] = sorted.map((tier, i) => {
    const higher = sorted[i - 1];
    let label: string;
    if (!higher) {
      label =
        tier.daysBefore === 0
          ? `Any time before ${event}`
          : `${tier.daysBefore} or more days before ${event}`;
    } else if (tier.daysBefore === 0) {
      label = `Less than ${dayWord(higher.daysBefore)} before ${event}`;
    } else if (tier.daysBefore === higher.daysBefore - 1) {
      label = `${dayWord(tier.daysBefore)} before ${event}`;
    } else {
      label = `${tier.daysBefore}–${higher.daysBefore - 1} days before ${event}`;
    }
    return {
      daysBefore: tier.daysBefore,
      label,
      refundPercent: tier.refundPercent,
    };
  });

  const lowest = sorted.at(-1);
  let noRefund: string;
  if (!lowest) noRefund = 'Any time';
  else if (lowest.daysBefore === 0)
    noRefund =
      kind === 'flight' ? 'After departure' : 'On or after the check-in date';
  else noRefund = `Less than ${dayWord(lowest.daysBefore)} before ${event}`;
  rows.push({ daysBefore: null, label: noRefund, refundPercent: 0 });

  return rows;
}
