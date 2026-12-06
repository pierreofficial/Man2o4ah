import { z } from 'zod';
import { formatDate } from '@/lib/format';
import { roomSchema } from './room';

export const roomEditSchema = roomSchema.pick({
  beds: true,
  maxOccupancy: true,
  price: true,
});
export type RoomEditValues = z.infer<typeof roomEditSchema>;

const dateOnly = z.string().refine((text) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  try {
    formatDate(text);
    return true;
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return false;
  }
}, 'Enter a valid calendar date.');

const rangeSchema = z
  .object({ fromDate: dateOnly, toDate: dateOnly })
  .refine((range) => range.toDate >= range.fromDate, {
    message: 'The last night must be on or after the first night.',
    path: ['toDate'],
  });

export const availabilitySchema = z
  .object({ ranges: z.array(rangeSchema) })
  .superRefine(({ ranges }, context) => {
    for (let index = 0; index < ranges.length; index++) {
      const current = ranges[index];
      if (
        ranges
          .slice(0, index)
          .some(
            (other) =>
              current.fromDate <= other.toDate &&
              current.toDate >= other.fromDate,
          )
      ) {
        context.addIssue({
          code: 'custom',
          path: ['ranges', index, 'fromDate'],
          message:
            'Bookable ranges must not overlap, including their first and last nights.',
        });
      }
    }
  });
export type AvailabilityValues = z.infer<typeof availabilitySchema>;

export const blockSchema = rangeSchema.refine(
  (range) => {
    const nights =
      (Date.parse(`${range.toDate}T00:00:00Z`) -
        Date.parse(`${range.fromDate}T00:00:00Z`)) /
        86_400_000 +
      1;
    return nights <= 365;
  },
  {
    message: 'Block at most 365 nights, including both endpoints.',
    path: ['toDate'],
  },
);
export type BlockValues = z.infer<typeof blockSchema>;
