import { formatMoney } from '@/lib/format';
import styles from './price.module.css';

export type PriceProps = {
  /** Integer minor units, as the API sends them. */
  amountMinor: number;
  /** The currency the API sent with this amount. There is no default and nothing is converted. */
  currency: string;
  /** `md` in rows and cards, `lg` for totals, `xl` on the details price card. */
  size?: 'md' | 'lg' | 'xl';
  /** Short text before the amount, e.g. "From". */
  prefix?: string;
  /** Short text after the amount, e.g. "/ night". */
  suffix?: string;
};

const SIZES = { md: styles.md, lg: 'type-price', xl: 'type-price-lg' };

/** One amount in its own currency (DESIGN.md section 15.1). */
export function Price({
  amountMinor,
  currency,
  size = 'md',
  prefix,
  suffix,
}: PriceProps) {
  const affix = `type-caption ${styles.affix}`;
  return (
    <span className={styles.price}>
      {prefix && (
        <>
          <span className={affix}>{prefix}</span>{' '}
        </>
      )}
      <span className={`${SIZES[size]} ${styles.amount} num`}>
        {formatMoney(amountMinor, currency)}
      </span>
      {suffix && (
        <>
          {' '}
          <span className={affix}>{suffix}</span>
        </>
      )}
    </span>
  );
}
