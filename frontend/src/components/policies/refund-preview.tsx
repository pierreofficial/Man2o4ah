import { Price } from '@/components/money/price';
import {
  applicableTier,
  daysLeft,
  tierRows,
  type PolicyKind,
  type Tier,
} from './refund-tier';
import styles from './policies.module.css';

export type RefundPreviewProps = {
  /** What the refund preview endpoint returned. It decides the percent and the amount. */
  preview: { percent: number; amountMinor: number; currency: string };
  /** The booking's cancellation tiers. */
  tiers: readonly Tier[];
  /** The departure instant (flights) or the check-in date `YYYY-MM-DD` (hotels). */
  startIso: string;
  kind: PolicyKind;
  /** When the preview was fetched. */
  now: Date;
};

/** "If you cancel now": the tier that applies, its percent and the amount (FLT-09, HTL-10, PAY-02). */
export function RefundPreview({
  preview,
  tiers,
  startIso,
  kind,
  now,
}: RefundPreviewProps) {
  const tier = applicableTier(tiers, daysLeft(startIso, now));
  const row = tierRows(tiers, kind).find(
    (r) => r.daysBefore === (tier?.daysBefore ?? null),
  );
  // The backend is the authority. If its percent differs from ours (the tiers changed, or the
  // clock crossed a boundary), show its numbers without a tier that would contradict them.
  const showTier = row !== undefined && row.refundPercent === preview.percent;

  return (
    <dl className={`${styles.facts} type-body-sm`}>
      {showTier && (
        <>
          <dt>Cancellation tier</dt>
          <dd>{row.label}</dd>
        </>
      )}
      <dt>Refund</dt>
      <dd>
        <span className="num">{preview.percent}%</span> ·{' '}
        <Price amountMinor={preview.amountMinor} currency={preview.currency} />
      </dd>
    </dl>
  );
}
