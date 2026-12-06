import 'server-only';
import { publicFetch } from '@/lib/api/server';
import { withQuery } from '@/lib/api/query';
import type { Schemas } from '@/lib/api/types';

/** ISR window for public itinerary pages (frontend.md section 6). */
export const PUBLIC_ITINERARY_REVALIDATE = 300;

const MAX_BACKEND_LIMIT = 50;

/** `GET /api/itineraries/public/:id` (ITN-21), cached per itinerary for ISR. */
export async function loadPublicItinerary(
  id: string,
): Promise<Schemas['PublicItineraryDetailResponseDto']> {
  return publicFetch<Schemas['PublicItineraryDetailResponseDto']>(
    `/itineraries/public/${encodeURIComponent(id)}`,
    {
      revalidate: PUBLIC_ITINERARY_REVALIDATE,
      tags: [`itinerary:${id}`],
    },
  );
}

/** Country code → name and city id → name for display (GEN-12). */
export async function loadReferenceNames(): Promise<{
  countryNames: Map<string, string>;
  cityNames: Map<string, string>;
}> {
  const [countries, cities] = await Promise.all([
    publicFetch<Schemas['PaginatedCountriesResponseDto']>(
      withQuery('/countries', { page: 1, limit: MAX_BACKEND_LIMIT }),
      { revalidate: PUBLIC_ITINERARY_REVALIDATE },
    ),
    publicFetch<Schemas['PaginatedCitiesResponseDto']>(
      withQuery('/cities', { page: 1, limit: MAX_BACKEND_LIMIT }),
      { revalidate: PUBLIC_ITINERARY_REVALIDATE },
    ),
  ]);

  return {
    countryNames: new Map(
      countries.items.map((country) => [country._id, country.name]),
    ),
    cityNames: new Map(cities.items.map((city) => [city._id, city.name])),
  };
}
