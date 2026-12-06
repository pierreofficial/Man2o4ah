import 'server-only';
import { publicFetch } from '@/lib/api/server';
import { withQuery } from '@/lib/api/query';
import type { Schemas } from '@/lib/api/types';

/** ISR interval for the public itinerary and the reference lists it renders. */
const REVALIDATE = 300;

/** The backend caps list pages at 50; the reference dataset is far smaller. */
const REFERENCE_LIMIT = 50;

/**
 * `GET /api/itineraries/public/{id}` (ITN-21) for an ISR page: no cookies,
 * cached for 300s and tagged so publishing/editing can revalidate it.
 */
export async function loadPublicItinerary(
  id: string,
): Promise<Schemas['PublicItineraryDetailResponseDto']> {
  return publicFetch<Schemas['PublicItineraryDetailResponseDto']>(
    `/itineraries/public/${encodeURIComponent(id)}`,
    { revalidate: REVALIDATE, tags: [`itinerary:${id}`] },
  );
}

/** `GET /api/countries` (GEN-12) to show country names, not codes. */
export async function loadCountries(): Promise<
  Schemas['PaginatedCountriesResponseDto']
> {
  return publicFetch<Schemas['PaginatedCountriesResponseDto']>(
    withQuery('/countries', { page: 1, limit: REFERENCE_LIMIT }),
    { revalidate: REVALIDATE },
  );
}

/** `GET /api/cities` (GEN-12) to show city names, not IDs. */
export async function loadCities(): Promise<
  Schemas['PaginatedCitiesResponseDto']
> {
  return publicFetch<Schemas['PaginatedCitiesResponseDto']>(
    withQuery('/cities', { page: 1, limit: REFERENCE_LIMIT }),
    { revalidate: REVALIDATE },
  );
}
