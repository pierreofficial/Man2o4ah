import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Pagination } from '@/components/ui/pagination';
import { requireRole } from '@/lib/auth';
import { loadCountries, loadMyItineraries } from './data';
import { MyItineraries } from './my-itineraries';
import { itinerariesHref, parsePage } from './my-itineraries-query';
import styles from './my-itineraries.module.css';

export const metadata: Metadata = {
  title: 'My itineraries | Voyara',
  robots: { index: false, follow: false },
};

type SearchParams = Record<string, string | string[] | undefined>;

export default async function MyItinerariesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireRole('user');
  const page = parsePage(await searchParams);
  const [data, countries] = await Promise.all([
    loadMyItineraries(page),
    loadCountries(),
  ]);

  if (data.total > 0 && page > data.totalPages) {
    redirect(itinerariesHref(data.totalPages));
  }
  if (data.total === 0 && page > 1) {
    redirect(itinerariesHref(1));
  }

  return (
    <main id="main" className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerText}>
          <h1 className="type-page-title">My itineraries</h1>
          <p className={`${styles.subtitle} type-body-sm`}>
            Plan, revisit and share your trips.
          </p>
        </div>
      </header>

      <MyItineraries
        items={data.items}
        countries={countries.items.map((country) => ({
          value: country._id,
          label: country.name,
        }))}
      />

      <div className={styles.paginationWrap}>
        <Pagination
          page={data.page}
          totalPages={data.totalPages}
          hrefFor={itinerariesHref}
        />
      </div>
    </main>
  );
}
