// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { roomPayload, roomSchema } from './room';

const valid = {
  name: ' 101 ',
  type: ' Deluxe King ',
  beds: '2',
  maxOccupancy: '3',
  price: '12.50',
};

describe('room input (HTL-03)', () => {
  it('trims text and sends integer USD cents and capacities', () => {
    expect(roomPayload(roomSchema.parse(valid))).toEqual({
      name: '101',
      type: 'Deluxe King',
      beds: 2,
      maxOccupancy: 3,
      pricePerNightMinor: 1250,
    });
  });

  it.each(['0.01', '100000.00'])(
    'accepts the nightly price boundary %s',
    (price) => {
      expect(roomSchema.safeParse({ ...valid, price }).success).toBe(true);
    },
  );

  it.each([
    { name: ' ' },
    { type: '' },
    { type: 'x'.repeat(51) },
    { beds: '0' },
    { beds: '1.5' },
    { maxOccupancy: '-1' },
    { maxOccupancy: '9007199254740992' },
    { price: '0' },
    { price: '100000.01' },
    { price: '12.501' },
    { price: '1e2' },
  ])('rejects invalid DTO input %j', (invalid) => {
    expect(roomSchema.safeParse({ ...valid, ...invalid }).success).toBe(false);
  });
});
