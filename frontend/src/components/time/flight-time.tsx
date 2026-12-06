import { formatDate, formatTime, localDate, zoneLabel } from '@/lib/format';
import styles from './flight-time.module.css';

export type FlightTimeProps = {
  /** The UTC instant, as the API sends it. */
  iso: string;
  /** The airport's IANA time zone (GEN-06), never the viewer's. */
  timeZone: string;
  airportCode?: string;
  showDate?: boolean;
  /** Days between the departure's and this time's local dates (`dayOffset` in `lib/format`). */
  dayOffset?: number;
};

function offsetWords(offset: number): string {
  if (offset === 1) return 'arrives the next day';
  if (offset === -1) return 'the previous day';
  return `${Math.abs(offset)} days ${offset > 0 ? 'later' : 'earlier'}`;
}

/** A flight time in its airport's own zone, with the date and offset (DESIGN.md section 15.1). */
export function FlightTime({
  iso,
  timeZone,
  airportCode,
  showDate = true,
  dayOffset = 0,
}: FlightTimeProps) {
  const meta = `type-caption ${styles.meta} num`;
  return (
    <time dateTime={iso} className={styles.time}>
      {airportCode && (
        <>
          <span className="type-label">{airportCode}</span>{' '}
        </>
      )}
      <span className="type-label num">{formatTime(iso, timeZone)}</span>
      {dayOffset !== 0 && (
        <>
          {' '}
          <span className="type-caption num" aria-hidden="true">
            {dayOffset > 0 ? `+${dayOffset}` : `−${-dayOffset}`}
          </span>
          <span className="visually-hidden">{offsetWords(dayOffset)}</span>
        </>
      )}{' '}
      {showDate && (
        <>
          <span className={meta}>
            {formatDate(localDate(iso, timeZone), 'short')}
          </span>{' '}
        </>
      )}
      <span className={meta}>{zoneLabel(iso, timeZone)}</span>
    </time>
  );
}
