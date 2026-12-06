import type { Schemas } from '@/lib/api/types';

/** Page size for `GET /api/itineraries/public/search` (GEN-05, backend max 50). */
export const PAGE_SIZE = 10;

/** The criteria the public search page reads from and writes to the URL. */
export type ExploreQuery = {
  q?: string;
  country?: string;
  city?: string;
  minDays?: number;
  maxDays?: number;
  page: number;
};

export type ExploreParseResult = {
  query: ExploreQuery;
  /** Inline validation error for the day range, or null when the query is usable. */
  daysError: string | null;
};

export const DAY_RANGE_ERROR =
  'The minimum number of days must be less than or equal to the maximum number of days.';

export const DAY_RANGE_INVALID_ERROR =
  'Trip length filters must be whole numbers of at least 1 day.';

const POSITIVE_INT = /^[1-9]\d*$/;

function single(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    const first = value[0];
    return typeof first === 'string' ? first : undefined;
  }
  return typeof value === 'string' ? value : undefined;
}

/**
 * Parses the `minDays` / `maxDays` pair of the explore URL (frontend.md section
 * 7: whole numbers of at least 1, minimum not above maximum).
 */
export function parseDayRange(
  minDays: string | string[] | undefined,
  maxDays: string | string[] | undefined,
): { minDays?: number; maxDays?: number; error: string | null } {
  const clean = (value?: string): string | undefined =>
    value && value.trim() !== '' ? value.trim() : undefined;
  const rawMin = clean(single(minDays));
  const rawMax = clean(single(maxDays));
  const min = rawMin && POSITIVE_INT.test(rawMin) ? Number(rawMin) : undefined;
  const max = rawMax && POSITIVE_INT.test(rawMax) ? Number(rawMax) : undefined;

  // Each bound is optional on its own (PublicSearchQueryDto): validate only the
  // supplied ones, and compare them only when both exist.
  if (
    (rawMin !== undefined && min === undefined) ||
    (rawMax !== undefined && max === undefined)
  ) {
    return { minDays: min, maxDays: max, error: DAY_RANGE_INVALID_ERROR };
  }
  if (min !== undefined && max !== undefined && min > max) {
    return { minDays: min, maxDays: max, error: DAY_RANGE_ERROR };
  }
  return { minDays: min, maxDays: max, error: null };
}

/**
 * Reads the explore criteria from the URL search params. Empty strings and
 * unknown values fall back to the defaults, so a shared or hand-written URL can
 * never produce a broken query.
 */
export function parseExploreParams(
  searchParams: Record<string, string | string[] | undefined>,
): ExploreParseResult {
  const q = (single(searchParams.q) ?? '').trim();
  const country = (single(searchParams.country) ?? '').trim().toUpperCase();
  const city = (single(searchParams.city) ?? '').trim();
  const { minDays, maxDays, error } = parseDayRange(
    searchParams.minDays,
    searchParams.maxDays,
  );
  const rawPage = single(searchParams.page);
  const page = rawPage && POSITIVE_INT.test(rawPage) ? Number(rawPage) : 1;

  const query: ExploreQuery = {
    page,
    ...(q ? { q } : {}),
    ...(country ? { country } : {}),
    ...(city ? { city } : {}),
    ...(minDays !== undefined ? { minDays } : {}),
    ...(maxDays !== undefined ? { maxDays } : {}),
  };

  return { query, daysError: error };
}

export type ExploreHrefInput = {
  q?: string;
  country?: string;
  city?: string;
  minDays?: number;
  maxDays?: number;
  page?: number;
};

/** Builds `/explore` keeping every active criterion (frontend.md section 8). */
export function exploreHref(input: ExploreHrefInput = {}): string {
  const query = new URLSearchParams();
  if (input.q) query.set('q', input.q);
  if (input.country) query.set('country', input.country);
  if (input.city) query.set('city', input.city);
  if (input.minDays !== undefined) query.set('minDays', String(input.minDays));
  if (input.maxDays !== undefined) query.set('maxDays', String(input.maxDays));
  const page = input.page && input.page > 1 ? input.page : 1;
  if (page > 1) query.set('page', String(page));
  const qs = query.toString();
  return qs ? `/explore?${qs}` : '/explore';
}

/** `1 day` / `N days` (DESIGN.md states: singular and plural day labels). */
export function formatDayCount(dayCount: number): string {
  return dayCount === 1 ? '1 day' : `${dayCount} days`;
}

export type PublicItinerarySearchItem =
  Schemas['PublicItinerarySearchItemResponseDto'];
