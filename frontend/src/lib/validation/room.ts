import { z } from 'zod';
import type { Schemas } from '@/lib/api/types';
import { parseMoney } from '@/lib/format';

const positiveInteger = z
  .string()
  .trim()
  .regex(/^\d+$/, 'Enter a whole number of at least 1.')
  .refine(
    (text) => Number.isSafeInteger(Number(text)) && Number(text) >= 1,
    'Enter a whole number of at least 1 within the supported range.',
  );

/** FE-36 / HTL-03: CreateRoomDto uses USD cents, with a maximum nightly price of $100,000. */
export const roomSchema = z.object({
  name: z.string().trim().min(1, 'Enter a room number or name.'),
  type: z
    .string()
    .trim()
    .min(1, 'Enter a room type.')
    .max(50, 'Use at most 50 characters.'),
  beds: positiveInteger,
  maxOccupancy: positiveInteger,
  price: z
    .string()
    .trim()
    .superRefine((text, context) => {
      const message =
        'Enter a price from $0.01 to $100,000.00, with at most 2 decimal places.';
      try {
        const minor = parseMoney(text, 'USD');
        if (minor < 1 || minor > 10_000_000) {
          context.addIssue({ code: 'custom', message });
        }
      } catch (error) {
        if (!(error instanceof RangeError)) throw error;
        context.addIssue({ code: 'custom', message });
      }
    }),
});

export type RoomValues = z.infer<typeof roomSchema>;

export function roomPayload(values: RoomValues): Schemas['CreateRoomDto'] {
  return {
    name: values.name,
    type: values.type,
    beds: Number(values.beds),
    maxOccupancy: Number(values.maxOccupancy),
    pricePerNightMinor: parseMoney(values.price, 'USD'),
  };
}
