import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ImageGallery } from '@/components/images/image-gallery';
import { isApiError } from '@/lib/api/errors';
import type { Schemas } from '@/lib/api/types';
import { formatDate, formatMoney } from '@/lib/format';
import { PublicItineraryActions } from './public-itinerary-actions';
import { loadCities, loadCountries, loadPublicItinerary } from './data';
import styles from './public-itinerary.module.css';

/** ISR: the page is public and changes rarely (frontend.md section 6). */
export const revalidate = 300;

export async function generateStaticParams() {
  return [];
}

type PageParams = { params: Promise<{ id: string }> };

export async function generateMetadata({
  params,
}: PageParams): Promise<Metadata> {
  const { id } = await params;
  try {
    const itinerary = await loadPublicItinerary(id);
    return {
      title: `${itinerary.title} | Voyara`,
      description: `Public itinerary: ${itinerary.title} by ${
        itinerary.authorName ?? 'a traveller'
      }.`,
    };
  } catch {
    return { title: 'Public itinerary | Voyara' };
  }
}

type PublicItinerary = Schemas['PublicItineraryDetailResponseDto'];
type Day = Schemas['ItineraryDayResponseDto'];

type DayGroup = {
  cityId: string;
  fromDay: number;
  toDay: number;
  checkIn?: string;
  checkOut?: string;
  days: Day[];
};

/**
 * Groups consecutive days by city and enriches them with the backend's
 * `cityGroups` stay dates. The days stay the source of truth, so a missing
 * city group can never hide a day.
 */
function groupDays(itinerary: PublicItinerary): DayGroup[] {
  const days = [...itinerary.days].sort((a, b) => a.dayNumber - b.dayNumber);
  const groups: DayGroup[] = [];
  for (const day of days) {
    const current = groups.at(-1);
    if (current && current.cityId === day.cityId) {
      current.toDay = day.dayNumber;
      current.days.push(day);
    } else {
      groups.push({
        cityId: day.cityId,
        fromDay: day.dayNumber,
        toDay: day.dayNumber,
        days: [day],
      });
    }
  }
  for (const group of groups) {
    const cityGroup = itinerary.cityGroups.find(
      (entry) => entry.fromDay === group.fromDay,
    );
    if (cityGroup) {
      group.checkIn = cityGroup.checkIn;
      group.checkOut = cityGroup.checkOut;
    }
  }
  return groups;
}

function dayCountLabel(count: number): string {
  return count === 1 ? '1 day' : `${count} days`;
}

const CATEGORY_LABELS: Record<string, string> = {
  food: 'Food',
  accommodation: 'Accommodation',
  in_city_transport: 'In-city transport',
  activities: 'Activities',
  intercity_transport: 'Intercity transport',
};

function modeLabel(mode: Schemas['TransportCostResponseDto']['mode']): string {
  return mode.charAt(0).toUpperCase() + mode.slice(1);
}

export default async function PublicItineraryPage({ params }: PageParams) {
  const { id } = await params;

  const itineraryPromise = loadPublicItinerary(id).catch((error: unknown) => {
    // Private, hidden, deactivated author or an invalid ID: the page does not exist.
    if (
      isApiError(error) &&
      (error.statusCode === 404 || error.statusCode === 400)
    ) {
      notFound();
    }
    throw error;
  });
  const [itinerary, countries, cities] = await Promise.all([
    itineraryPromise,
    loadCountries(),
    loadCities(),
  ]);

  const countryNames = new Map(
    countries.items.map((country) => [country._id, country.name]),
  );
  const cityNames = new Map(cities.items.map((city) => [city._id, city.name]));
  const cityName = (cityId: string) => cityNames.get(cityId) ?? cityId;

  const groups = groupDays(itinerary);
  const budget = itinerary.budget;

  return (
    <main id="main" className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Public itinerary</p>
        <h1 className="type-page-title">{itinerary.title}</h1>
        <div className={styles.meta}>
          <span>
            {itinerary.countryCodes
              .map((code) => countryNames.get(code) ?? code)
              .join(' · ') || 'No countries listed'}
          </span>
          <span>
            {itinerary.cityIds.map(cityName).join(' · ') || 'No cities listed'}
          </span>
          <span>{dayCountLabel(itinerary.dayCount)}</span>
          <span>Starts {formatDate(itinerary.startDate, 'medium')}</span>
        </div>
        <p className={styles.author}>
          by{' '}
          <Link href={`/authors/${itinerary.ownerId}`} prefetch={false}>
            {itinerary.authorName ?? 'Anonymous traveller'}
          </Link>
        </p>
        <PublicItineraryActions
          itineraryId={itinerary._id}
          ownerId={itinerary.ownerId}
        />
      </header>

      <section className={styles.plan} aria-labelledby="plan-heading">
        <h2 id="plan-heading" className="type-section-title">
          Plan
        </h2>
        {groups.length === 0 ? (
          <p className={styles.note}>No days planned yet.</p>
        ) : (
          groups.map((group) => (
            <section
              key={`${group.cityId}-${group.fromDay}`}
              className={styles.cityGroup}
              aria-labelledby={`city-${group.fromDay}`}
            >
              <div className={styles.cityHead}>
                <h3 id={`city-${group.fromDay}`} className="type-box-title">
                  {cityName(group.cityId)}
                </h3>
                <p className={`${styles.cityMeta} type-caption`}>
                  {group.fromDay === group.toDay
                    ? `Day ${group.fromDay}`
                    : `Days ${group.fromDay}–${group.toDay}`}
                  {group.checkIn
                    ? ` · Check-in ${formatDate(group.checkIn, 'short')}`
                    : ''}
                  {group.checkOut
                    ? ` · Check-out ${formatDate(group.checkOut, 'short')}`
                    : ''}
                </p>
              </div>

              {group.days.map((day) => {
                const transport = itinerary.transportCosts.filter(
                  (cost) => cost.dayId === day._id,
                );
                return (
                  <article
                    key={day._id}
                    className={styles.day}
                    aria-labelledby={`day-${day._id}`}
                  >
                    <h4
                      id={`day-${day._id}`}
                      className={`${styles.dayTitle} type-card-name`}
                    >
                      Day {day.dayNumber} · {formatDate(day.date, 'medium')}
                    </h4>
                    {day.notes ? (
                      <p className={styles.dayNotes}>{day.notes}</p>
                    ) : null}

                    {transport.length > 0 ? (
                      <ul className={styles.transport}>
                        {transport.map((cost) => (
                          <li key={cost._id}>
                            {modeLabel(cost.mode)} {cityName(cost.fromCityId)} →{' '}
                            {cityName(cost.toCityId)} ·{' '}
                            {formatMoney(cost.amountMinor, cost.currency)}
                          </li>
                        ))}
                      </ul>
                    ) : null}

                    {day.activities.length === 0 ? (
                      <p className={styles.note}>No activities planned.</p>
                    ) : (
                      <ul className={styles.activities}>
                        {day.activities.map((activity) => (
                          <li key={activity._id} className={styles.activity}>
                            <div className={styles.activityHead}>
                              <p className={styles.activityName}>
                                {activity.name}
                              </p>
                              {activity.time ? (
                                <span className={styles.activityMeta}>
                                  {activity.time}
                                </span>
                              ) : null}
                              {activity.cost ? (
                                <span className={styles.activityMeta}>
                                  {formatMoney(
                                    activity.cost.amountMinor,
                                    activity.cost.currency,
                                  )}
                                </span>
                              ) : null}
                            </div>
                            {activity.description ? (
                              <p className={styles.activityText}>
                                {activity.description}
                              </p>
                            ) : null}
                            <ImageGallery
                              label={`${activity.name} photos`}
                              images={activity.images.map((image, index) => ({
                                id: image._id,
                                url: image.url,
                                alt: `${activity.name} photo ${index + 1}`,
                              }))}
                            />
                          </li>
                        ))}
                      </ul>
                    )}
                  </article>
                );
              })}
            </section>
          ))
        )}
      </section>

      <section className={styles.budget} aria-labelledby="budget-heading">
        <h2 id="budget-heading" className="type-section-title">
          Budget
        </h2>
        {budget === null ? (
          <p className={styles.note}>
            The budget summary is unavailable right now. Exchange rates could
            not be loaded, so the itinerary totals cannot be shown.
          </p>
        ) : (
          <>
            <p className={styles.budgetTotal}>
              {formatMoney(budget.total.amountMinor, budget.total.currency)}
              <span className={`${styles.budgetNote} type-caption`}>
                {' '}
                in {budget.displayCurrency} · rates of{' '}
                {formatDate(budget.rateDate, 'short')}
              </span>
            </p>
            <div className={styles.budgetGrid}>
              <div>
                <h3 className="type-label">By category</h3>
                <dl className={styles.budgetList}>
                  {Object.entries(budget.byCategory).map(([key, money]) => (
                    <div key={key} className={styles.budgetRow}>
                      <dt>{CATEGORY_LABELS[key] ?? key}</dt>
                      <dd>{formatMoney(money.amountMinor, money.currency)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <div>
                <h3 className="type-label">By day</h3>
                <ul className={styles.budgetList}>
                  {budget.byDay.map((entry) => (
                    <li key={entry.dayId} className={styles.budgetRow}>
                      <span>
                        Day {entry.dayNumber} · {cityName(entry.cityId)}
                      </span>
                      <span>
                        {formatMoney(
                          entry.total.amountMinor,
                          entry.total.currency,
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="type-label">By city</h3>
                <ul className={styles.budgetList}>
                  {budget.byCityGroup.map((entry) => (
                    <li
                      key={`${entry.cityId}-${entry.fromDay}`}
                      className={styles.budgetRow}
                    >
                      <span>
                        {cityName(entry.cityId)} · days {entry.fromDay}–
                        {entry.toDay}
                      </span>
                      <span>
                        {formatMoney(
                          entry.total.amountMinor,
                          entry.total.currency,
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
