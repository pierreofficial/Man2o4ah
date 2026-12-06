import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Price } from '@/components/money/price';
import { Duration } from '@/components/time/duration';
import { FlightTime } from '@/components/time/flight-time';
import { requireUser } from '@/lib/auth';
import { dayOffset, formatDateTime } from '@/lib/format';
import { isComponentPreviewEnabled } from '../preview-enabled';
import styles from '../page.module.css';

export const metadata: Metadata = {
  title: 'Prices and times preview',
  robots: { index: false, follow: false },
};

const CAIRO = 'Africa/Cairo';
const DUBAI = 'Asia/Dubai';

const DAYTIME = {
  departure: '2027-01-12T07:40:00Z',
  arrival: '2027-01-12T11:10:00Z',
};

/** Cairo 21:30 → Dubai 03:45 the next day. */
const OVERNIGHT = {
  departure: '2027-01-12T19:30:00Z',
  arrival: '2027-01-12T23:45:00Z',
};

/** Development preview of prices, flight times and timestamps (FE-64), used by the Playwright spec. */
export default async function PricesPreviewPage() {
  if (!isComponentPreviewEnabled()) notFound();
  await requireUser();

  return (
    <main id="main" className={styles.page}>
      <h1 className="type-page-title">Prices and times preview</h1>
      <p className={`${styles.intro} type-body`}>
        Fixed sample values. Amounts keep the currency they come with, flight
        times use each airport&apos;s zone, and other timestamps use Cairo time.
      </p>
      <section
        aria-labelledby="c-price"
        className={styles.section}
        data-testid="price"
      >
        <h2 id="c-price" className="type-section-title">
          Price
        </h2>
        <div className={styles.row}>
          <Price amountMinor={118000} currency="USD" size="lg" />
          <Price
            amountMinor={118000}
            currency="USD"
            prefix="From"
            suffix="/ night"
          />
        </div>
      </section>
      <section
        aria-labelledby="c-price-other"
        className={styles.section}
        data-testid="price-other-currencies"
      >
        <h2 id="c-price-other" className="type-section-title">
          Other currencies
        </h2>
        <div className={styles.row}>
          <Price amountMinor={5000} currency="JPY" size="xl" />
          <Price amountMinor={1234567} currency="KWD" />
        </div>
      </section>
      <section
        aria-labelledby="c-flight-time"
        className={styles.section}
        data-testid="flight-times"
      >
        <h2 id="c-flight-time" className="type-section-title">
          Flight times
        </h2>
        <div className={styles.row}>
          <FlightTime
            iso={DAYTIME.departure}
            timeZone={CAIRO}
            airportCode="CAI"
          />
          <FlightTime
            iso={DAYTIME.arrival}
            timeZone={DUBAI}
            airportCode="DXB"
          />
        </div>
      </section>
      <section
        aria-labelledby="c-overnight"
        className={styles.section}
        data-testid="overnight"
      >
        <h2 id="c-overnight" className="type-section-title">
          Overnight flight
        </h2>
        <div className={styles.row}>
          <FlightTime
            iso={OVERNIGHT.departure}
            timeZone={CAIRO}
            airportCode="CAI"
          />
          <FlightTime
            iso={OVERNIGHT.arrival}
            timeZone={DUBAI}
            airportCode="DXB"
            dayOffset={dayOffset(
              OVERNIGHT.departure,
              CAIRO,
              OVERNIGHT.arrival,
              DUBAI,
            )}
          />
          <Duration
            startIso={OVERNIGHT.departure}
            endIso={OVERNIGHT.arrival}
            icon
          />
        </div>
      </section>
      <section
        aria-labelledby="c-timestamps"
        className={styles.section}
        data-testid="timestamps"
      >
        <h2 id="c-timestamps" className="type-section-title">
          Timestamps
        </h2>
        <p className="type-body num" data-testid="timestamp-labelled">
          {formatDateTime(DAYTIME.departure)}
        </p>
        <p className="type-body-sm">Times are Cairo time.</p>
        <p className="type-body num" data-testid="timestamp-unlabelled">
          {formatDateTime(DAYTIME.departure, { zone: 'none' })}
        </p>
      </section>
    </main>
  );
}
