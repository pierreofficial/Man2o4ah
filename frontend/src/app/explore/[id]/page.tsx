import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CalendarDays, MapPin, User } from 'lucide-react';
import { Icon } from '@/components/ui/icon';
import { TextLink } from '@/components/ui/text-link';
import { isApiError } from '@/lib/api/errors';
import { formatDayCount } from '@/components/itineraries/public-itineraries';
import { loadPublicItinerary, loadReferenceNames } from './data';
import styles from '@/components/itineraries/public-itineraries.module.css';

// ISR: public, rarely changing content (frontend.md section 6). No cookies,
// headers or searchParams here.
export const revalidate = 300;

export async function generateStaticParams() {
  return [];
}

type Params = { params: Promise<{ id: string }> };

async function findItinerary(id: string) {
  try {
    return await loadPublicItinerary(id);
  } catch (error) {
    if (isApiError(error) && error.statusCode === 404) return null;
    throw error;
  }
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const itinerary = await findItinerary(id);
  if (!itinerary) {
    return { title: 'Itinerary not found | Voyara', robots: { index: false } };
  }
  return {
    title: `${itinerary.title} | Voyara`,
    description: `A ${formatDayCount(itinerary.dayCount)} travel itinerary${
      itinerary.authorName ? ` by ${itinerary.authorName}` : ''
    }.`,
    robots: { index: true, follow: true },
  };
}

const dateFormat = new Intl.DateTimeFormat('en', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

function formatDate(iso: string): string {
  return dateFormat.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));
}

function formatMoney(amountMinor: number, currency: string): string {
  return `${currency} ${(amountMinor / 100).toLocaleString('en', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default async function PublicItineraryPage({ params }: Params) {
  const { id } = await params;
  const [itinerary, names] = await Promise.all([
    findItinerary(id),
    loadReferenceNames(),
  ]);
  if (!itinerary) notFound();

  const countries = itinerary.countryCodes
    .map((code) => names.countryNames.get(code) ?? code)
    .join(', ');
  const cityName = (cityId: string) => names.cityNames.get(cityId) ?? cityId;

  return (
    <main id="main" className={styles.page}>
      <div>
        <TextLink href="/explore">Back to Explore</TextLink>
      </div>

      <header className={styles.header}>
        <div className={styles.headerText}>
          <h1 className="type-page-title">{itinerary.title}</h1>
          <p className={`${styles.subtitle} type-body-sm`}>
            {itinerary.authorName ? (
              <span className={styles.metaItem}>
                <Icon icon={User} size={16} /> by {itinerary.authorName}
              </span>
            ) : null}
            {countries ? (
              <span className={styles.metaItem}>
                <Icon icon={MapPin} size={16} /> {countries}
              </span>
            ) : null}
            <span className={styles.metaItem}>
              <Icon icon={CalendarDays} size={16} />{' '}
              {formatDayCount(itinerary.dayCount)} from{' '}
              {formatDate(itinerary.startDate)}
            </span>
          </p>
        </div>
      </header>

      {itinerary.budget ? (
        <p className={`${styles.budget} type-body-sm`}>
          Estimated budget:{' '}
          <strong className="num">
            {formatMoney(
              itinerary.budget.total.amountMinor,
              itinerary.budget.total.currency,
            )}
          </strong>{' '}
          ({itinerary.budget.displayCurrency})
        </p>
      ) : null}

      <section aria-labelledby="itinerary-days-title" className={styles.days}>
        <h2 id="itinerary-days-title" className="type-section-title">
          Days
        </h2>
        <ol className={styles.dayList}>
          {itinerary.days.map((day) => (
            <li key={day._id} className={styles.dayCard}>
              <div className={styles.dayHead}>
                <span className={`${styles.dayNumber} num`}>
                  Day {day.dayNumber}
                </span>
                <span className="type-caption">
                  {formatDate(day.date)} · {cityName(day.cityId)}
                </span>
              </div>
              {day.notes ? (
                <p className={`${styles.dayNotes} type-body-sm`}>{day.notes}</p>
              ) : null}
              {day.activities.length > 0 ? (
                <ul className={styles.activityList}>
                  {day.activities.map((activity) => (
                    <li key={activity._id} className={styles.activity}>
                      <div className={styles.activityHead}>
                        <span
                          className={`${styles.activityName} type-card-name`}
                        >
                          {activity.name}
                        </span>
                        {activity.time ? (
                          <span
                            className={`${styles.activityTime} type-caption num`}
                          >
                            {activity.time}
                          </span>
                        ) : null}
                      </div>
                      {activity.description ? (
                        <p className={`${styles.activityText} type-body-sm`}>
                          {activity.description}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={`${styles.dayEmpty} type-body-sm`}>
                  No activities planned.
                </p>
              )}
            </li>
          ))}
        </ol>
      </section>

      <p className={`${styles.footerNote} type-body-sm`}>
        Want to make it yours?{' '}
        <Link href="/explore">Browse more itineraries</Link> or sign in to clone
        this one.
      </p>
    </main>
  );
}
