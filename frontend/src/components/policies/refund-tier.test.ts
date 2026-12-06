import { describe, expect, it } from 'vitest';
import { applicableTier, daysLeft, tierRows, type Tier } from './refund-tier';

const DAY = 86_400_000;
const START = '2027-03-20T10:00:00.000Z';
const at = (msBeforeStart: number) =>
  new Date(Date.parse(START) - msBeforeStart);

const TIERS: Tier[] = [
  { daysBefore: 3, refundPercent: 50 },
  { daysBefore: 7, refundPercent: 80 },
  { daysBefore: 0, refundPercent: 10 },
];

describe('daysLeft (same rule as the backend, FLT-09)', () => {
  it('counts full days only', () => {
    expect(daysLeft(START, at(7 * DAY))).toBe(7);
    expect(daysLeft(START, at(7 * DAY - 1))).toBe(6);
    expect(daysLeft(START, at(1))).toBe(0);
  });

  it('is negative once the start has passed', () => {
    expect(daysLeft(START, at(0))).toBe(0);
    expect(daysLeft(START, at(-1))).toBe(-1);
  });

  it('reads a hotel check-in date as 00:00 UTC, like HTL-10', () => {
    expect(daysLeft('2027-03-20', new Date('2027-03-17T00:00:00Z'))).toBe(3);
    expect(daysLeft('2027-03-20', new Date('2027-03-17T00:00:01Z'))).toBe(2);
  });

  it('rejects an invalid date instead of silently giving 0%', () => {
    expect(() => daysLeft('not a date', new Date())).toThrow(RangeError);
  });
});

describe('applicableTier (FLT-09)', () => {
  it('picks the tier with the largest daysBefore not above the days left', () => {
    expect(applicableTier(TIERS, 30)?.refundPercent).toBe(80);
    expect(applicableTier(TIERS, 7)?.refundPercent).toBe(80);
    expect(applicableTier(TIERS, 6)?.refundPercent).toBe(50);
    expect(applicableTier(TIERS, 3)?.refundPercent).toBe(50);
    expect(applicableTier(TIERS, 2)?.refundPercent).toBe(10);
    expect(applicableTier(TIERS, 0)?.refundPercent).toBe(10);
  });

  it('gives no tier after the start or below the lowest tier', () => {
    expect(applicableTier(TIERS, -1)).toBeNull();
    expect(
      applicableTier([{ daysBefore: 3, refundPercent: 50 }], 2),
    ).toBeNull();
    expect(applicableTier([], 10)).toBeNull();
  });

  it('does not change the array it was given', () => {
    const tiers = [...TIERS];
    applicableTier(tiers, 5);
    expect(tiers).toEqual(TIERS);
  });
});

describe('tierRows', () => {
  it('lists every tier as a day range, highest first, then the no-refund row', () => {
    expect(tierRows(TIERS, 'flight')).toEqual([
      {
        daysBefore: 7,
        label: '7 or more days before departure',
        refundPercent: 80,
      },
      { daysBefore: 3, label: '3–6 days before departure', refundPercent: 50 },
      {
        daysBefore: 0,
        label: 'Less than 3 days before departure',
        refundPercent: 10,
      },
      { daysBefore: null, label: 'After departure', refundPercent: 0 },
    ]);
  });

  it('says "1 day" for a one-day range and words hotel rows by check-in', () => {
    expect(
      tierRows(
        [
          { daysBefore: 2, refundPercent: 100 },
          { daysBefore: 1, refundPercent: 50 },
        ],
        'hotel',
      ),
    ).toEqual([
      {
        daysBefore: 2,
        label: '2 or more days before check-in',
        refundPercent: 100,
      },
      { daysBefore: 1, label: '1 day before check-in', refundPercent: 50 },
      {
        daysBefore: null,
        label: 'Less than 1 day before check-in',
        refundPercent: 0,
      },
    ]);
  });

  it('shows a single no-refund row when there are no tiers', () => {
    expect(tierRows([], 'flight')).toEqual([
      { daysBefore: null, label: 'Any time', refundPercent: 0 },
    ]);
  });
});
