import type { Schemas } from '@/lib/api/types';
import { formatDate, formatMoney } from '@/lib/format';
import styles from './planner.module.css';

const CATEGORY_LABELS: Record<string, string> = {
  food: 'Food',
  accommodation: 'Accommodation',
  in_city_transport: 'In-city transport',
  activities: 'Activities',
  intercity_transport: 'Intercity transport',
};

export type BudgetViewProps = {
  summary: Schemas['BudgetSummaryResponseDto'] | null;
  cityNames: Record<string, string>;
};

/** `?view=budget`: the owner's budget summary in their preferred currency. */
export function BudgetView({ summary, cityNames }: BudgetViewProps) {
  if (!summary) {
    return (
      <section aria-labelledby="budget-heading">
        <h2 id="budget-heading" className="type-section-title">
          Budget
        </h2>
        <p className={styles.note}>
          The budget summary is unavailable right now. Exchange rates could not
          be loaded, so totals cannot be shown.
        </p>
      </section>
    );
  }

  const cityName = (cityId: string) => cityNames[cityId] ?? cityId;

  return (
    <section className={styles.budgetView} aria-labelledby="budget-heading">
      <h2 id="budget-heading" className="type-section-title">
        Budget
      </h2>
      <p className={styles.budgetTotal} data-testid="budget-total">
        {formatMoney(summary.total.amountMinor, summary.total.currency)}
        <span className={`${styles.budgetNote} type-caption`}>
          {' '}
          in {summary.displayCurrency} · rates of{' '}
          {formatDate(summary.rateDate, 'short')}
        </span>
      </p>

      <div className={styles.budgetGrid}>
        <div className={styles.budgetSection}>
          <h3 className="type-box-title">By category</h3>
          {Object.entries(summary.byCategory).map(([key, money]) => (
            <p key={key} className={`${styles.budgetRow} type-body-sm`}>
              <span>{CATEGORY_LABELS[key] ?? key}</span>{' '}
              <strong>{formatMoney(money.amountMinor, money.currency)}</strong>
            </p>
          ))}
        </div>

        <div className={styles.budgetSection}>
          <h3 className="type-box-title">By day</h3>
          {summary.byDay.map((day) => (
            <p key={day.dayId} className={`${styles.budgetRow} type-body-sm`}>
              <span>
                Day {day.dayNumber} · {cityName(day.cityId)}
              </span>{' '}
              <strong>
                {formatMoney(day.total.amountMinor, day.total.currency)}
              </strong>
            </p>
          ))}
        </div>

        <div className={styles.budgetSection}>
          <h3 className="type-box-title">By city</h3>
          {summary.byCityGroup.map((group) => (
            <p
              key={`${group.cityId}-${group.fromDay}`}
              className={`${styles.budgetRow} type-body-sm`}
            >
              <span>
                {cityName(group.cityId)} · days {group.fromDay}–{group.toDay}
              </span>{' '}
              <strong>
                {formatMoney(group.total.amountMinor, group.total.currency)}
              </strong>
            </p>
          ))}
        </div>
      </div>
    </section>
  );
}
