import 'server-only';
import { serverFetch } from '@/lib/api/server';
import { withQuery } from '@/lib/api/query';
import type { Schemas } from '@/lib/api/types';
import {
  PAGE_SIZE,
  type ExploreQuery,
} from '@/components/itineraries/public-itineraries';

/** `GET /api/itineraries/public/search` (ITN-20, ITN-21), mapped to the explore URL. */
const PUBLIC_SEARCH_PATH = '/itineraries/public/search';

const MAX_BACKEND_LIMIT = 50;

/**
 * Loads the public itinerary search for `/explore` (`q`, `country`, `city`,
 * `minDays`, `maxDays`, `page` → the backend's `q`, `countryCode`, `cityId`,
 * `minDays`, `maxDays`, `page`, `limit`). Dynamic SSR: every criteria change is
 * a new URL and a new request (frontend.md section 4).
 */
export async function loadExplore({
  q,
  country,
  city,
  minDays,
  maxDays,
  page,
}: ExploreQuery): Promise<
  Schemas['PaginatedPublicItinerarySearchResponseDto']
> {
  const params: Record<string, string | number | undefined> = {
    q,
    countryCode: country,
    cityId: city,
    minDays,
    maxDays,
    page,
    limit: PAGE_SIZE,
  };
  return serverFetch<Schemas['PaginatedPublicItinerarySearchResponseDto']>(
    withQuery(PUBLIC_SEARCH_PATH, params),
  );
}

/** `GET /api/countries` (GEN-12) for the country filter. */
export async function loadExploreCountries(): Promise<
  Schemas['PaginatedCountriesResponseDto']
> {
  return serverFetch<Schemas['PaginatedCountriesResponseDto']>(
    withQuery('/countries', { page: 1, limit: MAX_BACKEND_LIMIT }),
  );
}

/** `GET /api/cities` (GEN-12), scoped by country when one is selected. */
export async function loadExploreCities(
  country?: string,
): Promise<Schemas['PaginatedCitiesResponseDto']> {
  return serverFetch<Schemas['PaginatedCitiesResponseDto']>(
    withQuery('/cities', {
      countryCode: country || undefined,
      page: 1,
      limit: MAX_BACKEND_LIMIT,
    }),
  );
}
