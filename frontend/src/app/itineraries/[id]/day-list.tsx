'use client';

import { ChevronDown, ChevronUp, GripVertical, Trash2 } from 'lucide-react';
import { IconButton } from '@/components/ui/icon-button';
import { formatDate, formatMoney } from '@/lib/format';
import { groupDays, type PlannerDay, type PlannerTransport } from './planner';
import styles from './planner.module.css';

export type DayListProps = {
  days: PlannerDay[];
  transport?: PlannerTransport[];
  cityNames: Record<string, string>;
  selectedDayId: string;
  onSelect: (dayId: string) => void;
  onMove: (dayId: string, direction: 'up' | 'down') => void;
  onReorder: (fromId: string, toId: string) => void;
  onDelete: (day: PlannerDay) => void;
};

/**
 * City-grouped day list with keyboard move controls and pointer drag-and-drop.
 * The groups (and their per-currency subtotals) are derived from the day order,
 * so a reorder regroups them immediately.
 */
export function DayList({
  days,
  transport = [],
  cityNames,
  selectedDayId,
  onSelect,
  onMove,
  onReorder,
  onDelete,
}: DayListProps) {
  const ordered = [...days].sort((a, b) => a.dayNumber - b.dayNumber);
  const groups = groupDays(ordered, transport);

  return (
    <div className={styles.groups}>
      {groups.map((group) => (
        <section
          key={`${group.cityId}-${group.fromDay}`}
          className={styles.group}
          aria-labelledby={`group-${group.fromDay}`}
        >
          <div className={styles.groupHead}>
            <h2 id={`group-${group.fromDay}`} className="type-box-title">
              {cityNames[group.cityId] ?? group.cityId}
            </h2>
            <p
              className={`${styles.groupMeta} type-caption`}
              data-testid="group-subtotal"
            >
              {group.days.length} {group.days.length === 1 ? 'day' : 'days'}
              {group.totals.length > 0
                ? ` · ${group.totals
                    .map((money) =>
                      formatMoney(money.amountMinor, money.currency),
                    )
                    .join(' · ')}`
                : ''}
            </p>
          </div>

          <ul className={styles.dayList}>
            {group.days.map((day) => {
              const index = ordered.findIndex((item) => item._id === day._id);
              const selected = day._id === selectedDayId;
              return (
                <li
                  key={day._id}
                  className={`${styles.dayItem} ${selected ? styles.daySelected : ''}`}
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.setData('text/plain', day._id);
                    event.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragOver={(event) => {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = 'move';
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    const fromId = event.dataTransfer.getData('text/plain');
                    if (fromId && fromId !== day._id)
                      onReorder(fromId, day._id);
                  }}
                >
                  <span className={styles.dragHandle} aria-hidden="true">
                    <GripVertical size={16} />
                  </span>
                  <button
                    type="button"
                    className={styles.daySelect}
                    onClick={() => onSelect(day._id)}
                    aria-current={selected ? 'true' : undefined}
                  >
                    <span className={styles.dayName}>Day {day.dayNumber}</span>
                    <span className={`${styles.dayDate} type-caption`}>
                      {formatDate(day.date, 'medium')}
                    </span>
                  </button>
                  <div className={styles.dayControls}>
                    <IconButton
                      icon={ChevronUp}
                      label={`Move day ${day.dayNumber} up`}
                      disabled={index === 0}
                      onClick={() => onMove(day._id, 'up')}
                    />
                    <IconButton
                      icon={ChevronDown}
                      label={`Move day ${day.dayNumber} down`}
                      disabled={index === ordered.length - 1}
                      onClick={() => onMove(day._id, 'down')}
                    />
                    <IconButton
                      icon={Trash2}
                      label={`Delete day ${day.dayNumber}`}
                      onClick={() => onDelete(day)}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
