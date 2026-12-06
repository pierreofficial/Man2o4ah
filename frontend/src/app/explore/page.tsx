import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Compass } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import { PublicItinerarySearch } from '@/components/itineraries/public-itinerary-search';
import { ItineraryCard } from '@/components/itineraries/itinerary-card';
import {
  exploreHref,
  parseExploreParams,
} from '@/components/itineraries/public-itineraries';
import { loadExplore, loadExploreCities, loadExploreCountries } from './data';
import styles from '@/components/itineraries/public-itineraries.module.css';

export const metadata: Metadata = {
  title: 'Explore | Voyara',
  description: 'Read public itineraries shared by travellers around the world.',
  robots: { index: true, follow: true },
};

type SearchParams = Record<string, string | string[] | undefined>;

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const { query, daysError } = parseExploreParams(params);

  const [countries, cities] = await Promise.all([
    loadExploreCountries(),
    // Every city stays selectable so country and city filters clear independently.
    loadExploreCities(),
  ]);
  const search = daysError
    ? null
    : await loadExplore({ ...query, page: query.page });

  if (search && search.total > 0 && search.page > search.totalPages) {
    redirect(exploreHref({ ...query, page: search.totalPages }));
  }
  if (search && search.total === 0 && query.page > 1) {
    redirect(exploreHref({ ...query, page: 1 }));
  }

  const countryNameByCode = new Map(
    countries.items.map((country) => [country._id, country.name]),
  );

  const showResults = !daysError && search !== null;

  return (
    <main id="main" className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerText}>
          <h1 className="type-page-title">Explore</h1>
          <p className={`${styles.subtitle} type-body-sm`}>
            Read public itineraries shared by travellers around the world.
          </p>
        </div>
      </header>

      <PublicItinerarySearch
        initialQuery={query}
        daysError={daysError}
        countries={countries.items.map((country) => ({
          value: country._id,
          label: country.name,
        }))}
        cities={cities.items.map((city) => ({
          value: city._id,
          label: city.name,
        }))}
        resultCount={search?.total ?? 0}
      />

      {showResults ? (
        search.items.length > 0 ? (
          <>
            <ul className={styles.list}>
              {search.items.map((itinerary) => (
                <li key={itinerary._id} className={styles.card}>
                  <ItineraryCard
                    id={itinerary._id}
                    title={itinerary.title}
                    dayCount={itinerary.dayCount}
                    titleAs="h2"
                    countries={itinerary.countryCodes
                      .map((code) => countryNameByCode.get(code))
                      .filter((name): name is string => Boolean(name))}
                  />
                </li>
              ))}
            </ul>
            <div className={styles.paginationWrap}>
              <Pagination
                page={search.page}
                totalPages={search.totalPages}
                hrefFor={(page) =>
                  exploreHref({
                    q: query.q,
                    country: query.country,
                    city: query.city,
                    minDays: query.minDays,
                    maxDays: query.maxDays,
                    page,
                  })
                }
              />
            </div>
          </>
        ) : (
          <EmptyState
            icon={Compass}
            title="No public itineraries"
            description="Try a different keyword, country or trip length."
            action={
              <Button variant="primary" href="/explore">
                Clear filters
              </Button>
            }
          />
        )
      ) : null}
    </main>
  );
}
