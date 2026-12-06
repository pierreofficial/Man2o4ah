// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { availabilitySchema, blockSchema } from './room-management';

describe('inclusive room date ranges (HTL-04/05/06)', () => {
  it('allows one-night and adjacent bookable ranges, including past dates', () => {
    expect(
      availabilitySchema.safeParse({
        ranges: [
          { fromDate: '2020-01-01', toDate: '2020-01-01' },
          { fromDate: '2020-01-02', toDate: '2020-01-03' },
        ],
      }).success,
    ).toBe(true);
  });
  it.each(
    [
      [
        { fromDate: '2099-12-01', toDate: '2099-12-05' },
        { fromDate: '2099-12-05', toDate: '2099-12-08' },
      ],
      [
        { fromDate: '2099-12-02', toDate: '2099-12-06' },
        { fromDate: '2099-12-01', toDate: '2099-12-08' },
      ],
      [{ fromDate: '2027-02-29', toDate: '2027-03-01' }],
      [{ fromDate: '2099-12-05', toDate: '2099-12-01' }],
    ].map((ranges) => ({ ranges })),
  )('rejects overlap, impossible dates or reversed bounds %j', ({ ranges }) => {
    expect(availabilitySchema.safeParse({ ranges }).success).toBe(false);
  });
  it('permits clearing availability for the backend to check reservations', () => {
    expect(availabilitySchema.safeParse({ ranges: [] }).success).toBe(true);
  });
  it('accepts 365 inclusive blocked nights and rejects 366', () => {
    expect(
      blockSchema.safeParse({ fromDate: '2027-01-01', toDate: '2027-12-31' })
        .success,
    ).toBe(true);
    expect(
      blockSchema.safeParse({ fromDate: '2027-01-01', toDate: '2028-01-01' })
        .success,
    ).toBe(false);
  });
});
