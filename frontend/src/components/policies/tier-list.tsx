import { tierRows, type PolicyKind, type Tier } from './refund-tier';
import styles from './policies.module.css';

export type TierListProps = {
  /** The booking's cancellation tiers, in any order. */
  tiers: readonly Tier[];
  /** Words the rows by departure (flights) or check-in (hotels). */
  kind: PolicyKind;
};

/** Cancellation tiers as "days before → refund %" (FLT-09, HTL-10), highest first. */
export function TierList({ tiers, kind }: TierListProps) {
  return (
    <ul className={`${styles.list} type-body-sm`}>
      {tierRows(tiers, kind).map((row) => (
        <li key={row.daysBefore ?? 'none'} className={styles.row}>
          <span>{row.label}</span>
          <span className={row.refundPercent === 0 ? styles.muted : undefined}>
            {row.refundPercent === 0
              ? 'No refund'
              : `${row.refundPercent}% refund`}
          </span>
        </li>
      ))}
    </ul>
  );
}
