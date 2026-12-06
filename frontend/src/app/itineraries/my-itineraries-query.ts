/** List page size (`PaginationQueryDto`, backend max 50). */
export const PAGE_SIZE = 10;

/** `CreateItineraryDto.title` limits (ITN-01). */
export const TITLE_MIN = 1;
export const TITLE_MAX = 100;

/** Reads `?page`; malformed values fall back to page 1. */
export function parsePage(
  searchParams: Record<string, string | string[] | undefined>,
): number {
  const raw = searchParams.page;
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value && /^[1-9]\d*$/.test(value) ? Number(value) : 1;
}

/** Keeps `?page` in the URL, omitting page 1. */
export function itinerariesHref(page: number): string {
  return page > 1 ? `/itineraries?page=${page}` : '/itineraries';
}
