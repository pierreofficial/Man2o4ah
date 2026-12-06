import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BaggageRules } from '@/components/policies/baggage-rules';
import { CheckInOut } from '@/components/policies/check-in-out';
import { RefundPreview } from '@/components/policies/refund-preview';
import { RefundStatus } from '@/components/policies/refund-status';
import { TierList } from '@/components/policies/tier-list';
import { requireUser } from '@/lib/auth';
import { isComponentPreviewEnabled } from '../preview-enabled';
import styles from '../page.module.css';

export const metadata: Metadata = {
  title: 'Policies and refunds preview',
  robots: { index: false, follow: false },
};

const TIERS = [
  { daysBefore: 7, refundPercent: 80 },
  { daysBefore: 3, refundPercent: 50 },
  { daysBefore: 0, refundPercent: 10 },
];

const DEPARTURE = '2027-03-20T10:00:00.000Z';
/** Fixed, so the preview never changes: 4 days and 2 hours before the departure. */
const NOW = new Date('2027-03-16T08:00:00.000Z');

const SEGMENT = {
  direction: 'outbound' as const,
  flightNumber: 'MS777',
  freeBags: 1,
  maxBagWeightKg: 23,
  extraBagPriceMinor: 5000,
  maxExtraBagsPerPassenger: 2,
};

/** Development preview of the policy and refund components (FE-68), used by the Playwright spec. */
export default async function PoliciesPreviewPage() {
  if (!isComponentPreviewEnabled()) notFound();
  await requireUser();

  return (
    <main id="main" className={styles.page}>
      <h1 className="type-page-title">Policies and refunds preview</h1>
      <p className={`${styles.intro} type-body`}>
        Fixed sample values. The refund preview is calculated 4 days before the
        departure.
      </p>
      <section
        aria-labelledby="c-tiers"
        className={styles.section}
        data-testid="tiers"
      >
        <h2 id="c-tiers" className="type-section-title">
          Cancellation tiers
        </h2>
        <TierList tiers={TIERS} kind="flight" />
      </section>
      <section
        aria-labelledby="c-refund-preview"
        className={styles.section}
        data-testid="refund-preview"
      >
        <h2 id="c-refund-preview" className="type-section-title">
          If you cancel now
        </h2>
        <RefundPreview
          preview={{ percent: 50, amountMinor: 10000, currency: 'USD' }}
          tiers={TIERS}
          startIso={DEPARTURE}
          kind="flight"
          now={NOW}
        />
      </section>
      <section
        aria-labelledby="c-baggage"
        className={styles.section}
        data-testid="baggage"
      >
        <h2 id="c-baggage" className="type-section-title">
          Baggage
        </h2>
        <BaggageRules
          segments={[
            SEGMENT,
            {
              ...SEGMENT,
              direction: 'return',
              flightNumber: 'MS778',
              freeBags: 0,
              maxExtraBagsPerPassenger: 0,
            },
          ]}
          currency="USD"
        />
      </section>
      <section
        aria-labelledby="c-check-in-out"
        className={styles.section}
        data-testid="check-in-out"
      >
        <h2 id="c-check-in-out" className="type-section-title">
          Check-in and check-out
        </h2>
        <CheckInOut checkInTime="14:00" checkOutTime="11:00" />
      </section>
      <section
        aria-labelledby="c-refund-status"
        className={styles.section}
        data-testid="refund-status"
      >
        <h2 id="c-refund-status" className="type-section-title">
          Refund status
        </h2>
        <div className={styles.row}>
          <RefundStatus status="pending" />
          <RefundStatus status="refunded" />
          <RefundStatus status="failed" />
        </div>
      </section>
    </main>
  );
}
