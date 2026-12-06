import styles from './policies.module.css';

export type CheckInOutProps = {
  /** `HH:mm`, the hotel's local time (HTL-09). */
  checkInTime: string;
  /** `HH:mm`, the hotel's local time. */
  checkOutTime: string;
};

/** A hotel's check-in and check-out times (HTL-02). */
export function CheckInOut({ checkInTime, checkOutTime }: CheckInOutProps) {
  return (
    <dl className={`${styles.facts} type-body-sm`}>
      <dt>Check-in</dt>
      <dd>
        from <time className="num">{checkInTime}</time>
      </dd>
      <dt>Check-out</dt>
      <dd>
        until <time className="num">{checkOutTime}</time>
      </dd>
    </dl>
  );
}
