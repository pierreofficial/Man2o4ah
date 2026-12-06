import 'server-only';
import { serverFetch } from '@/lib/api/server';
import { withQuery } from '@/lib/api/query';
import type { Schemas } from '@/lib/api/types';
import { PAGE_SIZE } from './my-itineraries-query';

/** `GET /api/itineraries` (ITN-03): the signed-in user's itineraries, newest updated first. */
export async function loadMyItineraries(
  page: number,
): Promise<Schemas['PaginatedItinerariesResponseDto']> {
  return serverFetch<Schemas['PaginatedItinerariesResponseDto']>(
    withQuery('/itineraries', { page, limit: PAGE_SIZE }),
  );
}

/** `GET /api/countries` (GEN-12) for the create dialog's country choices. */
export async function loadCountries(): Promise<
  Schemas['PaginatedCountriesResponseDto']
> {
  return serverFetch<Schemas['PaginatedCountriesResponseDto']>(
    withQuery('/countries', { page: 1, limit: 50 }),
  );
}
