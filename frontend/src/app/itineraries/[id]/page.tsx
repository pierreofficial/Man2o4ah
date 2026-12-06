import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { Schemas } from '@/lib/api/types';
import { isApiError } from '@/lib/api/errors';
import { requireUser } from '@/lib/auth';
import { ItineraryPlanner } from './itinerary-planner';
import {
  loadBudgetSummary,
  loadCities,
  loadCountries,
  loadItinerary,
} from './data';
import { parseView } from './planner';
import styles from './planner.module.css';

export const metadata: Metadata = {
  title: 'Itinerary planner | Voyara',
  robots: { index: false, follow: false },
};

type PageParams = { params: Promise<{ id: string }> };
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function ItineraryPlannerPage({
  params,
  searchParams,
}: PageParams & { searchParams: SearchParams }) {
  await requireUser();
  const { id } = await params;
  const search = await searchParams;
  const view = parseView(search.view);

  let itinerary: Schemas['ItineraryDetailResponseDto'];
  try {
    itinerary = await loadItinerary(id);
  } catch (error) {
    // Another user's, hidden or missing itinerary does not exist for this viewer.
    if (
      isApiError(error) &&
      (error.statusCode === 404 ||
        error.statusCode === 403 ||
        error.statusCode === 400)
    ) {
      notFound();
    }
    throw error;
  }

  const [countries, cities] = await Promise.all([
    loadCountries(),
    loadCities(),
  ]);

  const budgetSummary =
    view === 'budget' ? await loadBudgetSummary(id).catch(() => null) : null;

  const requestedDay = typeof search.day === 'string' ? search.day : undefined;
  const dayId =
    requestedDay && itinerary.days.some((day) => day._id === requestedDay)
      ? requestedDay
      : itinerary.days[0]?._id;

  return (
    <main id="main" className={styles.page}>
      <ItineraryPlanner
        itinerary={itinerary}
        countries={countries.items.map((country) => ({
          value: country._id,
          label: country.name,
        }))}
        cities={cities.items.map((city) => ({
          value: city._id,
          label: city.name,
        }))}
        initialView={view}
        initialDayId={dayId}
        budgetSummary={budgetSummary}
      />
    </main>
  );
}
