import { Price } from '@/components/money/price';
import type { Schemas } from '@/lib/api/types';
import styles from './policies.module.css';

type Segment = Pick<
  Schemas['FlightSegmentPoliciesResponseDto'],
  | 'direction'
  | 'flightNumber'
  | 'freeBags'
  | 'maxBagWeightKg'
  | 'extraBagPriceMinor'
  | 'maxExtraBagsPerPassenger'
>;

export type BaggageRulesProps = {
  segments: readonly Segment[];
  /** The booking's currency: the policies response has none for the extra bag price. */
  currency: string;
};

const DIRECTION: Record<Segment['direction'], string> = {
  outbound: 'Outbound',
  return: 'Return',
};

function bags(count: number): string {
  if (count === 0) return 'None';
  return count === 1 ? '1 bag' : `${count} bags`;
}

/** Baggage allowance per flight (FLT-17): free bags, weight, and extra bags. */
export function BaggageRules({ segments, currency }: BaggageRulesProps) {
  return (
    <ul className={styles.segments}>
      {segments.map((segment) => (
        <li key={`${segment.direction}-${segment.flightNumber}`}>
          <p className={`${styles.segmentTitle} type-label`}>
            {DIRECTION[segment.direction]} · {segment.flightNumber}
          </p>
          <dl className={`${styles.facts} type-body-sm`}>
            <dt>Free checked bags</dt>
            <dd>{bags(segment.freeBags)}</dd>
            <dt>Max weight per bag</dt>
            <dd className="num">{segment.maxBagWeightKg} kg</dd>
            <dt>Extra bags</dt>
            <dd>
              {segment.maxExtraBagsPerPassenger === 0 ? (
                'Not available'
              ) : (
                <>
                  <Price
                    amountMinor={segment.extraBagPriceMinor}
                    currency={currency}
                    suffix="each"
                  />
                  , up to {bags(segment.maxExtraBagsPerPassenger)} per passenger
                </>
              )}
            </dd>
          </dl>
        </li>
      ))}
    </ul>
  );
}
