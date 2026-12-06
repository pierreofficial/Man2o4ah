import { Plane } from 'lucide-react';
import { Icon } from '@/components/ui/icon';
import { durationLabel, formatDuration, minutesBetween } from '@/lib/format';
import styles from './duration.module.css';

export type DurationProps = {
  /** UTC instants. The component computes the minutes, so local clock times can't be passed. */
  startIso: string;
  endIso: string;
  /** Show the plane icon (DESIGN.md section 7: flight duration). */
  icon?: boolean;
};

/** The time between two instants, `4h 15m`, read out in words (DESIGN.md section 15.1). */
export function Duration({ startIso, endIso, icon = false }: DurationProps) {
  const minutes = minutesBetween(startIso, endIso);
  return (
    <span className={styles.duration}>
      {icon && <Icon icon={Plane} size={16} />}
      <span className="num" aria-hidden="true">
        {formatDuration(minutes)}
      </span>
      {/* Not `aria-label`: ARIA doesn't allow naming a plain span, so it may go unread. */}
      <span className="visually-hidden">{durationLabel(minutes)}</span>
    </span>
  );
}
