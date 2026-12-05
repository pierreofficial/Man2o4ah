// Form schemas for the admin providers pages (frontend.md §7). UX only: the backend validates again (GEN-13).
import { z } from 'zod';
import { codePointLength } from './blog';

/**
 * Matches ListAdminProvidersQueryDto's @MaxLength(100) constraint on trimmed q.
 * Shared with parseProvidersQuery so server query parsing cannot drift.
 */
export const MAX_PROVIDER_QUERY_LENGTH = 100;

export const PROVIDER_FILTER_TYPES = ['all', 'airline', 'hotel'] as const;
export const PROVIDER_FILTER_STATUSES = ['all', 'active', 'inactive'] as const;

export const providerFilterSchema = z.object({
  type: z.enum(PROVIDER_FILTER_TYPES),
  status: z.enum(PROVIDER_FILTER_STATUSES),
  q: z
    .string()
    .trim()
    .refine(
      (value) => codePointLength(value) <= MAX_PROVIDER_QUERY_LENGTH,
      `Search must be ${MAX_PROVIDER_QUERY_LENGTH} characters or fewer.`,
    )
    .transform((value) => (value.length > 0 ? value : undefined)),
});

export type ProviderFilterFormInput = z.input<typeof providerFilterSchema>;
export type ProviderFilterValues = z.output<typeof providerFilterSchema>;
