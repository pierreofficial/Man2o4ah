import 'server-only';
import { serverFetch } from '@/lib/api/server';
import { withQuery } from '@/lib/api/query';
import type { Schemas } from '@/lib/api/types';

const REFERENCE_LIMIT = 50;

/** `GET /api/itineraries/{id}` (ITN-03): the owner's full planner document. */
export async function loadItinerary(
  id: string,
): Promise<Schemas['ItineraryDetailResponseDto']> {
  return serverFetch<Schemas['ItineraryDetailResponseDto']>(
    `/itineraries/${encodeURIComponent(id)}`,
  );
}

/** `GET /api/countries` (GEN-12) for the header's country choices. */
export async function loadCountries(): Promise<
  Schemas['PaginatedCountriesResponseDto']
> {
  return serverFetch<Schemas['PaginatedCountriesResponseDto']>(
    withQuery('/countries', { page: 1, limit: REFERENCE_LIMIT }),
  );
}

/** `GET /api/cities` (GEN-12) for day and transport city choices. */
export async function loadCities(): Promise<
  Schemas['PaginatedCitiesResponseDto']
> {
  return serverFetch<Schemas['PaginatedCitiesResponseDto']>(
    withQuery('/cities', { page: 1, limit: REFERENCE_LIMIT }),
  );
}

/** `GET /api/itineraries/{id}/budget-summary` (ITN-14/18) in the user's currency. */
export async function loadBudgetSummary(
  id: string,
): Promise<Schemas['BudgetSummaryResponseDto']> {
  return serverFetch<Schemas['BudgetSummaryResponseDto']>(
    `/itineraries/${encodeURIComponent(id)}/budget-summary`,
  );
}
